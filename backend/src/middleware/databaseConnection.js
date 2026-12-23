const { getConnection } = require('../config/database');

function requireDatabaseConnection(req, res, next) {
  const connectionId = req.get('x-connection-id');

  if (!connectionId) {
    return res.status(401).json({
      success: false,
      error: 'Connect a database before using SQLMind'
    });
  }

  const organizationId = req.get('x-organization-id');
  const connection = getConnection(connectionId, req.user.id, organizationId);
  if (!connection) {
    return res.status(401).json({
      success: false,
      error: 'Your database connection expired. Please reconnect.'
    });
  }

  req.db = connection.pool;
  req.databaseConnection = connection;
  next();
}

module.exports = requireDatabaseConnection;
