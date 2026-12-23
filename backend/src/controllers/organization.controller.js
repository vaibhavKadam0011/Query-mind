const crypto = require('crypto');
const { appPool } = require('../config/appDatabase');
const { slugify } = require('../utils/auth');
const { getMembership } = require('../utils/organizations');

async function listOrganizations(req, res) {
  const result = await appPool.query(`
    SELECT o.id, o.name, o.slug, m.role
    FROM sqlmind_app.organization_members m
    JOIN sqlmind_app.organizations o ON o.id = m.organization_id
    WHERE m.user_id = $1 ORDER BY o.created_at
  `, [req.user.id]);
  res.json({ success: true, organizations: result.rows });
}

async function createOrganization(req, res) {
  const name = String(req.body.name || '').trim();
  if (name.length < 2 || name.length > 120) {
    return res.status(400).json({ success: false, error: 'Workspace name must be 2-120 characters' });
  }

  const id = crypto.randomUUID();
  const client = await appPool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`INSERT INTO sqlmind_app.organizations (id, name, slug, created_by) VALUES ($1,$2,$3,$4)`,
      [id, name, slugify(name), req.user.id]);
    await client.query(`INSERT INTO sqlmind_app.organization_members (organization_id,user_id,role) VALUES ($1,$2,'owner')`,
      [id, req.user.id]);
    await client.query('COMMIT');
    res.status(201).json({ success: true, organization: { id, name, role: 'owner' } });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function addMember(req, res) {
  const membership = await getMembership(req.user.id, req.params.organizationId);
  if (!membership || !['owner', 'admin'].includes(membership.role)) {
    return res.status(403).json({ success: false, error: 'Only workspace owners and admins can add members' });
  }

  const email = String(req.body.email || '').trim().toLowerCase();
  const role = ['admin', 'member'].includes(req.body.role) ? req.body.role : 'member';
  const user = await appPool.query('SELECT id, name, email FROM sqlmind_app.users WHERE email = $1', [email]);
  if (!user.rowCount) return res.status(404).json({ success: false, error: 'No SQLMind account uses this email' });

  await appPool.query(`
    INSERT INTO sqlmind_app.organization_members (organization_id, user_id, role)
    VALUES ($1,$2,$3)
    ON CONFLICT (organization_id,user_id) DO UPDATE SET role = EXCLUDED.role
  `, [req.params.organizationId, user.rows[0].id, role]);
  res.json({ success: true, member: { ...user.rows[0], role } });
}

module.exports = { listOrganizations, createOrganization, addMember };
