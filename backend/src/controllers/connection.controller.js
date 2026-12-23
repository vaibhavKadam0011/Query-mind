const crypto = require('crypto');
const { appPool } = require('../config/appDatabase');
const { createConnection, closeConnection } = require('../config/database');
const { encryptSecret, decryptSecret } = require('../utils/credentialVault');

function publicSavedConnection(row) {
  return {
    id: row.id,
    label: row.label,
    provider: row.provider,
    healthStatus: row.health_status,
    healthMessage: row.health_message,
    healthCheckedAt: row.health_checked_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

async function saveCredential({ id, organizationId, userId, label, connectionString }) {
  const encrypted = encryptSecret(connectionString);
  const result = await appPool.query(`
    INSERT INTO sqlmind_app.saved_connections (
      id, organization_id, created_by, label,
      encrypted_url, encryption_iv, encryption_tag,
      health_status, health_message, health_checked_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,'healthy','Connection verified',NOW())
    RETURNING *
  `, [id, organizationId, userId, label, encrypted.encrypted, encrypted.iv, encrypted.tag]);
  return result.rows[0];
}

async function getSavedConnection(id, organizationId) {
  const result = await appPool.query(`
    SELECT * FROM sqlmind_app.saved_connections
    WHERE id = $1 AND organization_id = $2
  `, [id, organizationId]);
  return result.rows[0] || null;
}

async function connectDatabase(req, res) {
  try {
    const { mode = 'local', label, connectionString, saveConnection = false } = req.body;
    if (!['local', 'cloud'].includes(mode)) {
      return res.status(400).json({ success: false, error: 'Unsupported connection mode' });
    }
    if (mode === 'cloud' && !connectionString) {
      return res.status(400).json({ success: false, error: 'PostgreSQL connection URL is required' });
    }

    const savedConnectionId = mode === 'cloud' && saveConnection ? crypto.randomUUID() : null;
    const result = await createConnection({
      mode,
      label,
      connectionString,
      userId: req.user.id,
      organizationId: req.organizationId,
      savedConnectionId
    });

    let savedConnection = null;
    if (savedConnectionId) {
      const saved = await saveCredential({
        id: savedConnectionId,
        organizationId: req.organizationId,
        userId: req.user.id,
        label: result.connection.label,
        connectionString
      });
      savedConnection = publicSavedConnection(saved);
    }

    res.status(201).json({ success: true, ...result, savedConnection });
  } catch (error) {
    console.error('Database connection failed:', error.message);
    res.status(400).json({ success: false, error: `Could not connect to PostgreSQL: ${error.message}` });
  }
}

async function listSavedConnections(req, res) {
  const result = await appPool.query(`
    SELECT id, label, provider, health_status, health_message,
           health_checked_at, created_at, updated_at
    FROM sqlmind_app.saved_connections
    WHERE organization_id = $1
    ORDER BY updated_at DESC
  `, [req.organizationId]);
  res.json({ success: true, connections: result.rows.map(publicSavedConnection) });
}

async function connectSavedDatabase(req, res) {
  const saved = await getSavedConnection(req.params.savedConnectionId, req.organizationId);
  if (!saved) return res.status(404).json({ success: false, error: 'Saved connection not found' });

  try {
    const connectionString = decryptSecret({
      encrypted: saved.encrypted_url,
      iv: saved.encryption_iv,
      tag: saved.encryption_tag
    });
    const result = await createConnection({
      mode: 'cloud',
      label: saved.label,
      connectionString,
      userId: req.user.id,
      organizationId: req.organizationId,
      savedConnectionId: saved.id
    });
    await appPool.query(`
      UPDATE sqlmind_app.saved_connections
      SET health_status='healthy', health_message='Connection verified', health_checked_at=NOW(), updated_at=NOW()
      WHERE id=$1
    `, [saved.id]);
    res.json({ success: true, ...result });
  } catch (error) {
    await appPool.query(`
      UPDATE sqlmind_app.saved_connections
      SET health_status='unhealthy', health_message=$2, health_checked_at=NOW()
      WHERE id=$1
    `, [saved.id, error.message.slice(0, 240)]);
    res.status(400).json({ success: false, error: `Saved connection failed: ${error.message}` });
  }
}

async function rotateCredentials(req, res) {
  const saved = await getSavedConnection(req.params.savedConnectionId, req.organizationId);
  if (!saved) return res.status(404).json({ success: false, error: 'Saved connection not found' });
  if (!req.body.connectionString) {
    return res.status(400).json({ success: false, error: 'New PostgreSQL connection URL is required' });
  }

  try {
    const result = await createConnection({
      mode: 'cloud',
      label: saved.label,
      connectionString: req.body.connectionString,
      userId: req.user.id,
      organizationId: req.organizationId,
      savedConnectionId: saved.id
    });
    const encrypted = encryptSecret(req.body.connectionString);
    await appPool.query(`
      UPDATE sqlmind_app.saved_connections
      SET encrypted_url=$2, encryption_iv=$3, encryption_tag=$4,
          health_status='healthy', health_message='Credentials rotated and verified',
          health_checked_at=NOW(), updated_at=NOW()
      WHERE id=$1
    `, [saved.id, encrypted.encrypted, encrypted.iv, encrypted.tag]);
    res.json({ success: true, ...result });
  } catch (error) {
    res.status(400).json({ success: false, error: `New credentials could not connect: ${error.message}` });
  }
}

async function checkHealth(req, res) {
  const saved = await getSavedConnection(req.params.savedConnectionId, req.organizationId);
  if (!saved) return res.status(404).json({ success: false, error: 'Saved connection not found' });

  let temporaryId;
  try {
    const connectionString = decryptSecret({
      encrypted: saved.encrypted_url,
      iv: saved.encryption_iv,
      tag: saved.encryption_tag
    });
    const result = await createConnection({
      mode: 'cloud', label: saved.label, connectionString,
      userId: req.user.id, organizationId: req.organizationId, savedConnectionId: saved.id
    });
    temporaryId = result.connectionId;
    await appPool.query(`
      UPDATE sqlmind_app.saved_connections
      SET health_status='healthy', health_message='Connection verified', health_checked_at=NOW()
      WHERE id=$1
    `, [saved.id]);
    res.json({ success: true, health: { status: 'healthy', checkedAt: new Date().toISOString() } });
  } catch (error) {
    await appPool.query(`
      UPDATE sqlmind_app.saved_connections
      SET health_status='unhealthy', health_message=$2, health_checked_at=NOW()
      WHERE id=$1
    `, [saved.id, error.message.slice(0, 240)]);
    res.status(400).json({ success: false, error: error.message, health: { status: 'unhealthy' } });
  } finally {
    if (temporaryId) await closeConnection(temporaryId, req.user.id).catch(() => {});
  }
}

async function deleteSavedConnection(req, res) {
  const result = await appPool.query(`
    DELETE FROM sqlmind_app.saved_connections WHERE id=$1 AND organization_id=$2
  `, [req.params.savedConnectionId, req.organizationId]);
  if (!result.rowCount) return res.status(404).json({ success: false, error: 'Saved connection not found' });
  res.json({ success: true });
}

async function disconnectDatabase(req, res) {
  await closeConnection(req.params.connectionId, req.user.id);
  res.json({ success: true });
}

module.exports = {
  connectDatabase,
  listSavedConnections,
  connectSavedDatabase,
  rotateCredentials,
  checkHealth,
  deleteSavedConnection,
  disconnectDatabase
};
