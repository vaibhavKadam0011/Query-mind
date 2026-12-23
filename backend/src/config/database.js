const crypto = require('crypto');
const { Pool } = require('pg');
const { validateCloudDatabaseUrl } = require('../utils/networkSecurity');

const connections = new Map();
const CONNECTION_TTL_MS = 30 * 60 * 1000;
const MAX_CONNECTIONS = 50;

function environmentConfig() {
  return {
    host: process.env.DATABASE_HOST || 'localhost',
    port: Number(process.env.DATABASE_PORT || 5432),
    database: process.env.DATABASE_NAME || 'sqlmind_db',
    user: process.env.DATABASE_USER || 'postgres',
    password: process.env.DATABASE_PASSWORD
  };
}

function buildPoolConfig(options) {
  const common = {
    max: 5,
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 30000,
    application_name: 'sqlmind'
  };

  if (options.mode === 'cloud') {
    if (!/^postgres(?:ql)?:\/\//i.test(options.connectionString || '')) {
      throw new Error('Enter a valid PostgreSQL connection URL');
    }

    return {
      ...common,
      connectionString: options.connectionString.trim(),
      enableChannelBinding: true
    };
  }

  return { ...common, ...environmentConfig() };
}

async function createConnection(options = {}) {
  if (connections.size >= MAX_CONNECTIONS) {
    throw new Error('Connection limit reached. Disconnect an existing database and try again.');
  }

  const safeOptions = { ...options };
  if (safeOptions.mode === 'cloud') {
    safeOptions.connectionString = await validateCloudDatabaseUrl(safeOptions.connectionString);
  }

  const pool = new Pool(buildPoolConfig(safeOptions));

  try {
    const result = await pool.query(`
      SELECT
        current_database() AS database,
        current_user AS username,
        inet_server_addr()::text AS host,
        (SELECT COUNT(*)::int FROM information_schema.tables WHERE table_schema = 'public') AS table_count
    `);

    const connectionId = crypto.randomUUID();
    const details = result.rows[0];
    const label = safeOptions.label?.trim() || (safeOptions.mode === 'cloud' ? details.database : 'Local PostgreSQL');

    pool.on('error', (error) => {
      console.error(`Database pool error (${connectionId}):`, error.message);
    });

    connections.set(connectionId, {
      pool,
      label,
      mode: safeOptions.mode === 'cloud' ? 'cloud' : 'local',
      userId: safeOptions.userId,
      organizationId: safeOptions.organizationId,
      savedConnectionId: safeOptions.savedConnectionId || null,
      createdAt: Date.now(),
      lastUsedAt: Date.now()
    });

    return {
      connectionId,
      connection: {
        label,
        mode: safeOptions.mode === 'cloud' ? 'cloud' : 'local',
        database: details.database,
        username: details.username,
        host: details.host || (safeOptions.mode === 'cloud' ? 'Cloud PostgreSQL' : 'localhost'),
        tables: details.table_count
      }
    };
  } catch (error) {
    await pool.end().catch(() => {});
    throw error;
  }
}

function getConnection(connectionId, userId, organizationId) {
  const connection = connections.get(connectionId);
  if (!connection) return null;

  if (connection.userId !== userId || connection.organizationId !== organizationId) return null;

  if (Date.now() - connection.lastUsedAt > CONNECTION_TTL_MS) {
    connections.delete(connectionId);
    connection.pool.end().catch(() => {});
    return null;
  }

  connection.lastUsedAt = Date.now();
  return connection;
}

async function closeConnection(connectionId, userId) {
  const connection = connections.get(connectionId);
  if (!connection) return false;
  if (connection.userId !== userId) return false;

  connections.delete(connectionId);
  await connection.pool.end();
  return true;
}

const cleanupTimer = setInterval(() => {
  for (const [connectionId, connection] of connections) {
    if (Date.now() - connection.lastUsedAt > CONNECTION_TTL_MS) {
      connections.delete(connectionId);
      connection.pool.end().catch(() => {});
    }
  }
}, 5 * 60 * 1000);

cleanupTimer.unref();

module.exports = {
  createConnection,
  getConnection,
  closeConnection
};
