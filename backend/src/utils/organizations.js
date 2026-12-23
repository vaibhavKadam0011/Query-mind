const { appPool } = require('../config/appDatabase');

async function getMembership(userId, organizationId) {
  if (!organizationId) return null;
  const result = await appPool.query(`
    SELECT organization_id, user_id, role
    FROM sqlmind_app.organization_members
    WHERE organization_id = $1 AND user_id = $2
  `, [organizationId, userId]);
  return result.rows[0] || null;
}

async function requireMembership(req, res, next) {
  try {
    const organizationId = req.get('x-organization-id') || req.body.organizationId;
    const membership = await getMembership(req.user.id, organizationId);
    if (!membership) {
      return res.status(403).json({ success: false, error: 'You do not have access to this workspace' });
    }
    req.organizationId = organizationId;
    req.membership = membership;
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = { getMembership, requireMembership };
