const crypto = require('crypto');
const { appPool } = require('../config/appDatabase');

function publicHistory(row) {
  return {
    id: row.id,
    question: row.question,
    sql: row.generated_sql,
    status: row.status,
    rowCount: row.row_count,
    errorMessage: row.error_message,
    connectionLabel: row.connection_label,
    connectionMode: row.connection_mode,
    executedAt: row.executed_at,
    createdAt: row.created_at
  };
}

function publicSavedQuestion(row) {
  return {
    id: row.id,
    title: row.title,
    question: row.question,
    sql: row.sql,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

async function listHistory(req, res) {
  const limit = Math.min(Number(req.query.limit || 30), 100);
  const result = await appPool.query(`
    SELECT id, question, generated_sql, status, row_count, error_message,
           connection_label, connection_mode, executed_at, created_at
    FROM sqlmind_app.query_history
    WHERE organization_id = $1
    ORDER BY created_at DESC
    LIMIT $2
  `, [req.organizationId, limit]);

  res.json({ success: true, history: result.rows.map(publicHistory) });
}

async function deleteHistory(req, res) {
  const result = await appPool.query(`
    DELETE FROM sqlmind_app.query_history
    WHERE id = $1 AND organization_id = $2
  `, [req.params.historyId, req.organizationId]);

  if (!result.rowCount) return res.status(404).json({ success: false, error: 'History item not found' });
  res.json({ success: true });
}

async function listSavedQuestions(req, res) {
  const result = await appPool.query(`
    SELECT id, title, question, sql, created_at, updated_at
    FROM sqlmind_app.saved_questions
    WHERE organization_id = $1
    ORDER BY updated_at DESC
  `, [req.organizationId]);

  res.json({ success: true, savedQuestions: result.rows.map(publicSavedQuestion) });
}

async function createSavedQuestion(req, res) {
  const title = String(req.body.title || '').trim();
  const question = String(req.body.question || '').trim();
  const sql = String(req.body.sql || '').trim() || null;

  if (title.length < 2 || title.length > 120) {
    return res.status(400).json({ success: false, error: 'Saved question title must be 2-120 characters' });
  }
  if (!question) {
    return res.status(400).json({ success: false, error: 'Question is required' });
  }

  const id = crypto.randomUUID();
  const result = await appPool.query(`
    INSERT INTO sqlmind_app.saved_questions (id, organization_id, created_by, title, question, sql)
    VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING id, title, question, sql, created_at, updated_at
  `, [id, req.organizationId, req.user.id, title, question, sql]);

  res.status(201).json({ success: true, savedQuestion: publicSavedQuestion(result.rows[0]) });
}

async function updateSavedQuestion(req, res) {
  const title = String(req.body.title || '').trim();
  const question = String(req.body.question || '').trim();
  const sql = String(req.body.sql || '').trim() || null;

  if (title.length < 2 || title.length > 120) {
    return res.status(400).json({ success: false, error: 'Saved question title must be 2-120 characters' });
  }
  if (!question) {
    return res.status(400).json({ success: false, error: 'Question is required' });
  }

  const result = await appPool.query(`
    UPDATE sqlmind_app.saved_questions
    SET title = $3, question = $4, sql = $5, updated_at = NOW()
    WHERE id = $1 AND organization_id = $2
    RETURNING id, title, question, sql, created_at, updated_at
  `, [req.params.savedQuestionId, req.organizationId, title, question, sql]);

  if (!result.rowCount) return res.status(404).json({ success: false, error: 'Saved question not found' });
  res.json({ success: true, savedQuestion: publicSavedQuestion(result.rows[0]) });
}

async function deleteSavedQuestion(req, res) {
  const result = await appPool.query(`
    DELETE FROM sqlmind_app.saved_questions
    WHERE id = $1 AND organization_id = $2
  `, [req.params.savedQuestionId, req.organizationId]);

  if (!result.rowCount) return res.status(404).json({ success: false, error: 'Saved question not found' });
  res.json({ success: true });
}

module.exports = {
  listHistory,
  deleteHistory,
  listSavedQuestions,
  createSavedQuestion,
  updateSavedQuestion,
  deleteSavedQuestion
};
