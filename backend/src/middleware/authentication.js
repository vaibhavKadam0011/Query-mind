const { appPool } = require('../config/appDatabase');
const { hashSessionToken, parseCookies } = require('../utils/auth');

async function requireAuthentication(req, res, next) {
  try {
    const token = parseCookies(req.headers.cookie).sqlmind_session;
    if (!token) {
      return res.status(401).json({ success: false, error: 'Sign in to continue' });
    }

    const result = await appPool.query(`
      SELECT u.id, u.name, u.email, u.email_verified
      FROM sqlmind_app.sessions s
      JOIN sqlmind_app.users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > NOW()
    `, [hashSessionToken(token)]);

    if (!result.rowCount) {
      return res.status(401).json({ success: false, error: 'Your session expired. Sign in again.' });
    }

    req.user = result.rows[0];
    req.sessionToken = token;
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = requireAuthentication;
