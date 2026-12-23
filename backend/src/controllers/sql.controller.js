const crypto = require('crypto');
const { appPool } = require('../config/appDatabase');
const { generateSQL, generateExplanation, generateFollowUpInsight } = require('../utils/gemini');
const { validateSQLSecurity } = require('../utils/security');
const { resolveAiConfig } = require('../utils/aiProvider');

const MAX_QUERY_ROWS = Number(process.env.MAX_QUERY_ROWS || 500);
const QUERY_TIMEOUT_MS = Number(process.env.QUERY_TIMEOUT_MS || 8000);
const EXPENSIVE_QUERY_ROW_LIMIT = Number(process.env.EXPENSIVE_QUERY_ROW_LIMIT || 100000);

function describeColumn(column) {
  if (column.description) return column.description;

  const name = column.column_name.toLowerCase();
  const readable = name.replace(/_/g, ' ');

  if (name === 'id') return 'Unique identifier for each record';
  if (name.endsWith('_id')) return `Reference to the related ${readable.replace(/ id$/, '')} record`;
  if (name === 'created_at') return 'Date and time when the record was created';
  if (name === 'updated_at') return 'Date and time when the record was last updated';
  if (name.includes('email')) return 'Email address associated with the record';
  if (name.includes('name')) return `Human-readable ${readable}`;
  if (name.includes('status')) return 'Current state or lifecycle status of the record';
  if (name.includes('description')) return 'Detailed description of the record';
  if (name.includes('salary') || name.includes('amount') || name.includes('price')) return `Numeric value representing ${readable}`;
  if (name.includes('date')) return `Calendar date for ${readable}`;
  if (name.includes('location') || name.includes('address')) return `Location information for the record`;

  return `Stores the ${readable} value for this record`;
}

function formatDataType(column) {
  if (column.character_maximum_length) {
    return `${column.data_type}(${column.character_maximum_length})`;
  }
  if (column.numeric_precision && ['numeric', 'decimal'].includes(column.data_type)) {
    const scale = column.numeric_scale !== null ? `,${column.numeric_scale}` : '';
    return `${column.data_type}(${column.numeric_precision}${scale})`;
  }
  return column.data_type;
}

function quoteIdentifier(identifier) {
  return `"${String(identifier).replace(/"/g, '""')}"`;
}

function hasLimitClause(sql) {
  return /\blimit\b/i.test(sql);
}

function hasWhereClause(sql) {
  return /\bwhere\b/i.test(sql);
}

function applyAutoLimit(sql) {
  const trimmed = sql.trim().replace(/;+\s*$/, '');
  if (hasLimitClause(trimmed)) {
    return { sql: trimmed, autoLimited: false };
  }
  return { sql: `${trimmed} LIMIT ${MAX_QUERY_ROWS}`, autoLimited: true };
}

function inspectPlanNode(node, state) {
  if (!node) return;
  const rows = Number(node['Plan Rows'] || 0);
  state.estimatedRows += rows;

  if (node['Node Type'] === 'Seq Scan') {
    state.fullTableScans.push({
      table: node['Relation Name'],
      estimatedRows: rows
    });
  }

  if (node.Plans) {
    node.Plans.forEach((child) => inspectPlanNode(child, state));
  }
}

async function analyzeQueryPlan(db, sql) {
  const result = await db.query(`EXPLAIN (FORMAT JSON) ${sql}`);
  const plan = result.rows[0]['QUERY PLAN'][0].Plan;
  const state = { estimatedRows: 0, fullTableScans: [] };
  inspectPlanNode(plan, state);

  const warnings = [];
  state.fullTableScans.forEach((scan) => {
    if (scan.estimatedRows > 1000 || !hasWhereClause(sql)) {
      warnings.push(`Full table scan on ${scan.table || 'a table'}${scan.estimatedRows ? ` (~${scan.estimatedRows.toLocaleString()} rows estimated)` : ''}`);
    }
  });

  return {
    estimatedRows: state.estimatedRows,
    fullTableScans: state.fullTableScans,
    warnings
  };
}

async function getDatabaseInfo(req, res) {
  try {
    const [summaryResult, tablesResult, columnsResult, relationshipsResult] = await Promise.all([
      req.db.query(`
        SELECT
          current_database() AS database,
          current_user AS username,
          current_schema() AS schema,
          current_setting('server_version') AS version,
          pg_size_pretty(pg_database_size(current_database())) AS size
      `),
      req.db.query(`
        SELECT
          t.table_name,
          obj_description((quote_ident(t.table_schema) || '.' || quote_ident(t.table_name))::regclass, 'pg_class') AS description,
          COALESCE(s.n_live_tup, 0)::bigint AS estimated_rows
        FROM information_schema.tables t
        LEFT JOIN pg_stat_user_tables s
          ON s.schemaname = t.table_schema AND s.relname = t.table_name
        WHERE t.table_schema = 'public' AND t.table_type = 'BASE TABLE'
        ORDER BY t.table_name
      `),
      req.db.query(`
        SELECT
          c.table_name,
          c.column_name,
          c.ordinal_position,
          c.data_type,
          c.character_maximum_length,
          c.numeric_precision,
          c.numeric_scale,
          c.is_nullable = 'YES' AS nullable,
          c.column_default,
          pd.description,
          COALESCE(
            string_agg(DISTINCT tc.constraint_type, ', ') FILTER (WHERE tc.constraint_type IS NOT NULL),
            ''
          ) AS constraints,
          MAX(ccu.table_name || '.' || ccu.column_name)
            FILTER (WHERE tc.constraint_type = 'FOREIGN KEY') AS references_column
        FROM information_schema.columns c
        LEFT JOIN information_schema.key_column_usage kcu
          ON kcu.table_schema = c.table_schema
          AND kcu.table_name = c.table_name
          AND kcu.column_name = c.column_name
        LEFT JOIN information_schema.table_constraints tc
          ON tc.constraint_schema = kcu.constraint_schema
          AND tc.constraint_name = kcu.constraint_name
        LEFT JOIN information_schema.constraint_column_usage ccu
          ON ccu.constraint_schema = tc.constraint_schema
          AND ccu.constraint_name = tc.constraint_name
        LEFT JOIN pg_catalog.pg_statio_all_tables st
          ON st.schemaname = c.table_schema AND st.relname = c.table_name
        LEFT JOIN pg_catalog.pg_description pd
          ON pd.objoid = st.relid AND pd.objsubid = c.ordinal_position
        WHERE c.table_schema = 'public'
        GROUP BY
          c.table_name, c.column_name, c.ordinal_position, c.data_type,
          c.character_maximum_length, c.numeric_precision, c.numeric_scale,
          c.is_nullable, c.column_default, pd.description
        ORDER BY c.table_name, c.ordinal_position
      `),
      req.db.query(`
        SELECT
          tc.table_name AS source_table,
          kcu.column_name AS source_column,
          ccu.table_name AS target_table,
          ccu.column_name AS target_column,
          tc.constraint_name
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu
          ON tc.constraint_name = kcu.constraint_name
          AND tc.table_schema = kcu.table_schema
        JOIN information_schema.constraint_column_usage ccu
          ON ccu.constraint_name = tc.constraint_name
          AND ccu.table_schema = tc.table_schema
        WHERE tc.constraint_type = 'FOREIGN KEY'
          AND tc.table_schema = 'public'
        ORDER BY tc.table_name, kcu.column_name
      `)
    ]);

    const columnsByTable = {};
    columnsResult.rows.forEach((column) => {
      if (!columnsByTable[column.table_name]) columnsByTable[column.table_name] = [];
      columnsByTable[column.table_name].push({
        name: column.column_name,
        type: formatDataType(column),
        nullable: column.nullable,
        default: column.column_default,
        constraints: column.constraints ? column.constraints.split(', ') : [],
        references: column.references_column,
        purpose: describeColumn(column)
      });
    });

    res.json({
      success: true,
      database: summaryResult.rows[0],
      relationships: relationshipsResult.rows.map((item) => ({
        sourceTable: item.source_table,
        sourceColumn: item.source_column,
        targetTable: item.target_table,
        targetColumn: item.target_column,
        constraintName: item.constraint_name
      })),
      tables: tablesResult.rows.map((table) => ({
        name: table.table_name,
        description: table.description,
        estimatedRows: Number(table.estimated_rows),
        columns: columnsByTable[table.table_name] || []
      }))
    });
  } catch (error) {
    console.error('Error fetching database information:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch database information' });
  }
}

async function getTableSample(req, res) {
  try {
    const tableName = String(req.params.tableName || '').trim();
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(tableName)) {
      return res.status(400).json({ success: false, error: 'Invalid table name' });
    }

    const exists = await req.db.query(`
      SELECT 1
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = $1 AND table_type = 'BASE TABLE'
    `, [tableName]);

    if (!exists.rowCount) {
      return res.status(404).json({ success: false, error: 'Table not found' });
    }

    const result = await req.db.query(`SELECT * FROM ${quoteIdentifier(tableName)} LIMIT 5`);
    res.json({
      success: true,
      table: tableName,
      rows: result.rows,
      columns: result.fields.map((field) => ({ name: field.name, type: field.dataTypeID }))
    });
  } catch (error) {
    console.error('Error fetching table sample:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch sample rows' });
  }
}

// Get database schema
async function getSchema(req, res) {
  try {
    const query = `
      SELECT table_name, column_name, data_type 
      FROM information_schema.columns 
      WHERE table_schema = 'public' 
      ORDER BY table_name, ordinal_position;
    `;
    
    const result = await req.db.query(query);
    
    // Format schema info
    const schemaInfo = {};
    result.rows.forEach(row => {
      if (!schemaInfo[row.table_name]) {
        schemaInfo[row.table_name] = [];
      }
      schemaInfo[row.table_name].push(`${row.column_name} (${row.data_type})`);
    });

    res.json({
      success: true,
      schema: schemaInfo
    });
  } catch (error) {
    console.error('Error fetching schema:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch database schema'
    });
  }
}

// Convert natural language to SQL
async function convertToSQL(req, res) {
  try {
    const { question } = req.body;

    if (!question || question.trim() === '') {
      return res.status(400).json({
        success: false,
        error: 'Question is required'
      });
    }

    // Get database schema for context
    const schemaQuery = `
      SELECT table_name, column_name, data_type 
      FROM information_schema.columns 
      WHERE table_schema = 'public' 
      ORDER BY table_name, ordinal_position;
    `;
    
    const schemaResult = await req.db.query(schemaQuery);
    let schemaInfo = 'Available Tables:\n';
    let currentTable = '';
    
    schemaResult.rows.forEach(row => {
      if (row.table_name !== currentTable) {
        currentTable = row.table_name;
        schemaInfo += `\n${row.table_name}:\n`;
      }
      schemaInfo += `  - ${row.column_name} (${row.data_type})\n`;
    });

    // Generate SQL from natural language
    const aiConfig = await resolveAiConfig(req);
    const generatedSQL = await generateSQL(question, schemaInfo, aiConfig);

    // Validate security
    const securityCheck = validateSQLSecurity(generatedSQL);

    if (!securityCheck.isValid) {
      await appPool.query(`
        INSERT INTO sqlmind_app.query_history (
          id, organization_id, user_id, connection_label, connection_mode,
          question, generated_sql, status, error_message
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'failed', $8)
      `, [
        crypto.randomUUID(),
        req.organizationId,
        req.user.id,
        req.databaseConnection?.label || null,
        req.databaseConnection?.mode || null,
        question.trim(),
        generatedSQL,
        securityCheck.reason
      ]).catch((error) => console.error('Failed to record query history:', error.message));

      return res.status(403).json({
        success: false,
        error: securityCheck.reason
      });
    }

    const historyId = crypto.randomUUID();
    await appPool.query(`
      INSERT INTO sqlmind_app.query_history (
        id, organization_id, user_id, connection_label, connection_mode,
        question, generated_sql, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'generated')
    `, [
      historyId,
      req.organizationId,
      req.user.id,
      req.databaseConnection?.label || null,
      req.databaseConnection?.mode || null,
      question.trim(),
      generatedSQL
    ]).catch((error) => console.error('Failed to record query history:', error.message));

    res.json({
      success: true,
      sql: generatedSQL,
      question: question,
      historyId
    });
  } catch (error) {
    console.error('Error converting to SQL:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to convert to SQL'
    });
  }
}

// Execute SQL query
async function executeQuery(req, res) {
  try {
    const { sql, historyId } = req.body;

    if (!sql || sql.trim() === '') {
      return res.status(400).json({
        success: false,
        error: 'SQL query is required'
      });
    }

    // Validate security
    const securityCheck = validateSQLSecurity(sql);

    if (!securityCheck.isValid) {
      if (historyId) {
        await appPool.query(`
          UPDATE sqlmind_app.query_history
          SET status = 'failed', error_message = $3
          WHERE id = $1 AND organization_id = $2
        `, [historyId, req.organizationId, securityCheck.reason])
          .catch((error) => console.error('Failed to update query history:', error.message));
      }

      return res.status(403).json({
        success: false,
        error: securityCheck.reason
      });
    }

    const limited = applyAutoLimit(sql);
    const plan = await analyzeQueryPlan(req.db, limited.sql);

    if (plan.estimatedRows > EXPENSIVE_QUERY_ROW_LIMIT && !hasWhereClause(limited.sql)) {
      const message = `Query looks too expensive: estimated ${plan.estimatedRows.toLocaleString()} rows without a WHERE filter`;
      if (historyId) {
        await appPool.query(`
          UPDATE sqlmind_app.query_history
          SET status = 'failed', error_message = $3
          WHERE id = $1 AND organization_id = $2
        `, [historyId, req.organizationId, message])
          .catch((error) => console.error('Failed to update query history:', error.message));
      }
      return res.status(422).json({ success: false, error: message, guardrails: plan });
    }

    // Execute query with timeout
    const client = await req.db.connect();
    let result;
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL statement_timeout = ${Math.max(1000, QUERY_TIMEOUT_MS)}`);
      result = await client.query(limited.sql);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }

    if (historyId) {
      await appPool.query(`
        UPDATE sqlmind_app.query_history
        SET status = 'executed', row_count = $3, error_message = NULL, executed_at = NOW()
        WHERE id = $1 AND organization_id = $2
      `, [historyId, req.organizationId, result.rowCount])
        .catch((error) => console.error('Failed to update query history:', error.message));
    } else {
      await appPool.query(`
        INSERT INTO sqlmind_app.query_history (
          id, organization_id, user_id, connection_label, connection_mode,
          question, generated_sql, status, row_count, executed_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'executed', $8, NOW())
      `, [
        crypto.randomUUID(),
        req.organizationId,
        req.user.id,
        req.databaseConnection?.label || null,
        req.databaseConnection?.mode || null,
        'Manual SQL execution',
        sql,
        result.rowCount
      ]).catch((error) => console.error('Failed to record query history:', error.message));
    }

    res.json({
      success: true,
      data: result.rows,
      rowCount: result.rowCount,
      columns: result.fields.map(f => ({ name: f.name, type: f.dataTypeID })),
      executedSQL: limited.sql,
      guardrails: {
        autoLimited: limited.autoLimited,
        maxRows: MAX_QUERY_ROWS,
        timeoutMs: QUERY_TIMEOUT_MS,
        estimatedRows: plan.estimatedRows,
        warnings: plan.warnings,
        fullTableScans: plan.fullTableScans
      }
    });
  } catch (error) {
    console.error('Error executing query:', error);
    if (req.body.historyId) {
      await appPool.query(`
        UPDATE sqlmind_app.query_history
        SET status = 'failed', error_message = $3
        WHERE id = $1 AND organization_id = $2
      `, [req.body.historyId, req.organizationId, error.message || 'Failed to execute query'])
        .catch((historyError) => console.error('Failed to update query history:', historyError.message));
    }
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to execute query'
    });
  }
}

// Generate explanation
async function generateQueryExplanation(req, res) {
  try {
    const { sql, question } = req.body;

    if (!sql || sql.trim() === '') {
      return res.status(400).json({
        success: false,
        error: 'SQL query is required'
      });
    }

    const aiConfig = await resolveAiConfig(req);
    const explanation = await generateExplanation(sql, question || '', aiConfig);

    res.json({
      success: true,
      explanation: explanation
    });
  } catch (error) {
    console.error('Error generating explanation:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to generate explanation'
    });
  }
}

async function followUpInsight(req, res) {
  try {
    const { question, sql, rows = [], columns = [] } = req.body;
    if (!question || !String(question).trim()) {
      return res.status(400).json({ success: false, error: 'Follow-up question is required' });
    }
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ success: false, error: 'Run a query before asking follow-up questions' });
    }

    const aiConfig = await resolveAiConfig(req);
    const answer = await generateFollowUpInsight({
      question: String(question).trim(),
      sql,
      rows: rows.slice(0, 50),
      columns,
      aiConfig
    });

    res.json({ success: true, answer });
  } catch (error) {
    console.error('Error generating follow-up insight:', error);
    res.status(500).json({ success: false, error: error.message || 'Failed to generate follow-up insight' });
  }
}

module.exports = {
  getDatabaseInfo,
  getTableSample,
  getSchema,
  convertToSQL,
  executeQuery,
  generateQueryExplanation,
  followUpInsight
};
