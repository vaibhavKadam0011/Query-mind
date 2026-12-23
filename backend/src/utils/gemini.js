const { generateText } = require('./aiProvider');

async function generateSQL(userQuestion, schemaInfo, aiConfig) {
  try {
    const prompt = `You are a PostgreSQL expert. Convert the following natural language question into a PostgreSQL SELECT query.

Database Schema:
${schemaInfo}

User Question: "${userQuestion}"

Rules:
1. Return ONLY the SQL query, no explanations
2. Make sure the query is valid PostgreSQL
3. Use proper table and column names from the schema
4. Return the query in a single line

SQL Query:`;

    const sqlQuery = (await generateText(prompt, aiConfig)).trim();

    return sqlQuery;
  } catch (error) {
    throw new Error(`Failed to generate SQL: ${error.message}`);
  }
}

async function generateExplanation(sqlQuery, userQuestion, aiConfig) {
  try {
    const prompt = `Explain this SQL query in simple English that a non-technical person can understand.

Original Question: "${userQuestion}"
SQL Query: ${sqlQuery}

Provide a clear, concise explanation (2-3 sentences) of what this query does and what results it will return.`;

    const explanation = (await generateText(prompt, aiConfig)).trim();

    return explanation;
  } catch (error) {
    throw new Error(`Failed to generate explanation: ${error.message}`);
  }
}

async function generateFollowUpInsight({ question, sql, rows, columns, aiConfig }) {
  try {
    const sampleRows = JSON.stringify(rows.slice(0, 30), null, 2);
    const prompt = `You are a data analyst helping a non-technical user understand SQL query results.

Original SQL:
${sql || 'Not provided'}

Columns:
${(columns || []).map((column) => `- ${column.name || column}`).join('\n')}

Result sample, up to 30 rows:
${sampleRows}

User follow-up question:
"${question}"

Rules:
1. Answer from the provided result rows only.
2. If the user asks for a chart, describe the best chart type and what should be on each axis.
3. If the data is insufficient, say what additional query or column is needed.
4. Keep the answer concise but useful.`;

    return (await generateText(prompt, aiConfig)).trim();
  } catch (error) {
    throw new Error(`Failed to generate follow-up insight: ${error.message}`);
  }
}

module.exports = {
  generateSQL,
  generateExplanation,
  generateFollowUpInsight
};
