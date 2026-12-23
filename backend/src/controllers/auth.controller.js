const crypto = require('crypto');
const { appPool } = require('../config/appDatabase');
const {
  hashPassword,
  verifyPassword,
  createSessionToken,
  hashSessionToken,
  parseCookies,
  slugify
} = require('../utils/auth');
const { issueVerificationCode, verifyCode } = require('../utils/emailVerification');
const { buildGoogleAuthUrl, getGoogleProfile } = require('../utils/googleOAuth');

const SESSION_MS = 7 * 24 * 60 * 60 * 1000;

function devVerificationPayload(code) {
  if (process.env.NODE_ENV !== 'production' && (process.env.EMAIL_DELIVERY_MODE || 'console') === 'console') {
    return { devVerificationCode: code };
  }
  return {};
}

function setSessionCookie(res, token) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `sqlmind_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MS / 1000}${secure}`);
}

async function createSession(client, userId) {
  const token = createSessionToken();
  await client.query(`
    INSERT INTO sqlmind_app.sessions (token_hash, user_id, expires_at)
    VALUES ($1, $2, $3)
  `, [hashSessionToken(token), userId, new Date(Date.now() + SESSION_MS)]);
  return token;
}

async function getOrganizations(userId) {
  const result = await appPool.query(`
    SELECT o.id, o.name, o.slug, m.role
    FROM sqlmind_app.organization_members m
    JOIN sqlmind_app.organizations o ON o.id = m.organization_id
    WHERE m.user_id = $1
    ORDER BY o.created_at
  `, [userId]);
  return result.rows;
}

async function register(req, res) {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const organizationName = String(req.body.organizationName || `${name}'s Workspace`).trim();

  if (name.length < 2 || name.length > 120) {
    return res.status(400).json({ success: false, error: 'Enter your full name' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ success: false, error: 'Enter a valid email address' });
  }
  if (password.length < 10 || password.length > 200) {
    return res.status(400).json({ success: false, error: 'Password must be at least 10 characters' });
  }

  const client = await appPool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query('SELECT 1 FROM sqlmind_app.users WHERE email = $1', [email]);
    if (existing.rowCount) {
      await client.query('ROLLBACK');
      return res.status(409).json({ success: false, error: 'An account with this email already exists' });
    }

    const userId = crypto.randomUUID();
    const organizationId = crypto.randomUUID();
    const passwordHash = await hashPassword(password);
    const organizationSlug = slugify(organizationName);

    await client.query(`
      INSERT INTO sqlmind_app.users (id, name, email, password_hash, email_verified, auth_provider)
      VALUES ($1, $2, $3, $4, FALSE, 'password')
    `, [userId, name, email, passwordHash]);
    await client.query(`
      INSERT INTO sqlmind_app.organizations (id, name, slug, created_by)
      VALUES ($1, $2, $3, $4)
    `, [organizationId, organizationName, organizationSlug, userId]);
    await client.query(`
      INSERT INTO sqlmind_app.organization_members (organization_id, user_id, role)
      VALUES ($1, $2, 'owner')
    `, [organizationId, userId]);

    await client.query('COMMIT');
    const verificationCode = await issueVerificationCode(userId, email);
    res.status(201).json({
      success: true,
      requiresVerification: true,
      email,
      message: 'Verification code sent to your email',
      ...devVerificationPayload(verificationCode)
    });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function login(req, res) {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const result = await appPool.query('SELECT * FROM sqlmind_app.users WHERE email = $1', [email]);
  const user = result.rows[0];

  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return res.status(401).json({ success: false, error: 'Incorrect email or password' });
  }
  if (!user.email_verified) {
    let verificationCode = '';
    verificationCode = await issueVerificationCode(user.id, user.email).catch((error) => {
      console.error('Failed to resend verification code:', error.message);
      return '';
    });
    return res.status(403).json({
      success: false,
      requiresVerification: true,
      email: user.email,
      error: 'Verify your email before logging in. A new code was sent.',
      ...devVerificationPayload(verificationCode)
    });
  }

  const token = await createSession(appPool, user.id);
  setSessionCookie(res, token);
  res.json({
    success: true,
    user: { id: user.id, name: user.name, email: user.email, emailVerified: user.email_verified },
    organizations: await getOrganizations(user.id)
  });
}

async function me(req, res) {
  res.json({
    success: true,
    user: {
      id: req.user.id,
      name: req.user.name,
      email: req.user.email,
      emailVerified: req.user.email_verified
    },
    organizations: await getOrganizations(req.user.id)
  });
}

async function verifyEmail(req, res) {
  const email = String(req.body.email || '').trim().toLowerCase();
  const code = String(req.body.code || '').trim();

  if (!email || !code) {
    return res.status(400).json({ success: false, error: 'Email and verification code are required' });
  }

  const result = await appPool.query('SELECT id, name, email, email_verified FROM sqlmind_app.users WHERE email = $1', [email]);
  const user = result.rows[0];
  if (!user) return res.status(404).json({ success: false, error: 'Account not found' });

  const ok = await verifyCode(user.id, code);
  if (!ok) return res.status(400).json({ success: false, error: 'Invalid or expired verification code' });

  const token = await createSession(appPool, user.id);
  setSessionCookie(res, token);
  res.json({
    success: true,
    user: { id: user.id, name: user.name, email: user.email, emailVerified: true },
    organizations: await getOrganizations(user.id)
  });
}

async function resendVerification(req, res) {
  const email = String(req.body.email || '').trim().toLowerCase();
  const result = await appPool.query('SELECT id, email, email_verified FROM sqlmind_app.users WHERE email = $1', [email]);
  const user = result.rows[0];
  if (!user) return res.status(404).json({ success: false, error: 'Account not found' });
  if (user.email_verified) return res.json({ success: true, message: 'Email is already verified' });

  const verificationCode = await issueVerificationCode(user.id, user.email);
  res.json({ success: true, message: 'Verification code sent', ...devVerificationPayload(verificationCode) });
}

async function googleUrl(req, res) {
  try {
    res.json({ success: true, url: buildGoogleAuthUrl() });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: `${error.message}. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env, then restart the backend.`
    });
  }
}

async function googleCallback(req, res) {
  const frontendUrl = process.env.FRONTEND_URL || process.env.CORS_ORIGIN || 'http://localhost:3000';
  try {
    const code = String(req.query.code || '');
    if (!code) throw new Error('Google did not return an authorization code');

    const profile = await getGoogleProfile(code);
    const email = String(profile.email || '').toLowerCase();
    const name = profile.name || email.split('@')[0];
    if (!email || !profile.sub) throw new Error('Google profile is missing email information');

    const client = await appPool.connect();
    let user;
    try {
      await client.query('BEGIN');
      const existing = await client.query('SELECT * FROM sqlmind_app.users WHERE email = $1 OR google_sub = $2 LIMIT 1', [email, profile.sub]);
      user = existing.rows[0];

      if (!user) {
        const userId = crypto.randomUUID();
        const organizationId = crypto.randomUUID();
        const organizationName = `${name}'s Workspace`;
        const organizationSlug = slugify(organizationName);
        const passwordHash = await hashPassword(crypto.randomBytes(32).toString('hex'));

        await client.query(`
          INSERT INTO sqlmind_app.users (id, name, email, password_hash, email_verified, auth_provider, google_sub)
          VALUES ($1,$2,$3,$4,TRUE,'google',$5)
        `, [userId, name, email, passwordHash, profile.sub]);
        await client.query(`
          INSERT INTO sqlmind_app.organizations (id, name, slug, created_by)
          VALUES ($1,$2,$3,$4)
        `, [organizationId, organizationName, organizationSlug, userId]);
        await client.query(`
          INSERT INTO sqlmind_app.organization_members (organization_id, user_id, role)
          VALUES ($1,$2,'owner')
        `, [organizationId, userId]);
        user = { id: userId, name, email, email_verified: true };
      } else {
        await client.query(`
          UPDATE sqlmind_app.users
          SET email_verified = TRUE,
              auth_provider = CASE WHEN auth_provider = 'password' THEN 'password_google' ELSE auth_provider END,
              google_sub = COALESCE(google_sub, $2),
              updated_at = NOW()
          WHERE id = $1
        `, [user.id, profile.sub]);
      }

      const token = await createSession(client, user.id);
      await client.query('COMMIT');
      setSessionCookie(res, token);
      res.redirect(`${frontendUrl}/?google_login=success`);
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Google login failed:', error.message);
    res.redirect(`${frontendUrl}/?google_login=failed`);
  }
}

async function logout(req, res) {
  const token = parseCookies(req.headers.cookie).sqlmind_session;
  if (token) {
    await appPool.query('DELETE FROM sqlmind_app.sessions WHERE token_hash = $1', [hashSessionToken(token)]);
  }
  res.setHeader('Set-Cookie', 'sqlmind_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
  res.json({ success: true });
}

async function updateProfile(req, res) {
  const userId = req.user.id;
  const { name, currentPassword, newPassword } = req.body;

  // Validate input
  if (!name && !newPassword) {
    return res.status(400).json({ success: false, error: 'Provide at least one field to update' });
  }

  if (name && (name.length < 2 || name.length > 120)) {
    return res.status(400).json({ success: false, error: 'Name must be between 2 and 120 characters' });
  }

  if (newPassword) {
    if (newPassword.length < 10 || newPassword.length > 200) {
      return res.status(400).json({ success: false, error: 'Password must be at least 10 characters' });
    }
    if (!currentPassword) {
      return res.status(400).json({ success: false, error: 'Current password is required to change password' });
    }
  }

  const client = await appPool.connect();
  try {
    await client.query('BEGIN');

    // Get current user
    const userResult = await client.query('SELECT * FROM sqlmind_app.users WHERE id = $1', [userId]);
    const user = userResult.rows[0];
    if (!user) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, error: 'User not found' });
    }

    // If changing password, verify current password
    if (newPassword) {
      const passwordValid = await verifyPassword(currentPassword, user.password_hash);
      if (!passwordValid) {
        await client.query('ROLLBACK');
        return res.status(401).json({ success: false, error: 'Current password is incorrect' });
      }
    }

    // Update user
    const updates = [];
    const values = [];
    let paramCount = 1;

    if (name) {
      updates.push(`name = $${paramCount}`);
      values.push(name);
      paramCount++;
    }

    if (newPassword) {
      const newPasswordHash = await hashPassword(newPassword);
      updates.push(`password_hash = $${paramCount}`);
      values.push(newPasswordHash);
      paramCount++;
    }

    updates.push(`updated_at = NOW()`);
    values.push(userId);

    await client.query(
      `UPDATE sqlmind_app.users SET ${updates.join(', ')} WHERE id = $${paramCount}`,
      values
    );

    await client.query('COMMIT');

    res.json({
      success: true,
      user: {
        id: user.id,
        name: name || user.name,
        email: user.email,
        emailVerified: user.email_verified
      },
      message: 'Profile updated successfully'
    });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  register,
  login,
  me,
  logout,
  verifyEmail,
  resendVerification,
  googleUrl,
  googleCallback,
  updateProfile
};
