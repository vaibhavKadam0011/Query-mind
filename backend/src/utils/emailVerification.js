const crypto = require('crypto');
const { appPool } = require('../config/appDatabase');

const CODE_TTL_MS = 10 * 60 * 1000;

function hashCode(code) {
  return crypto.createHash('sha256').update(String(code)).digest('hex');
}

function createCode() {
  return String(crypto.randomInt(100000, 1000000));
}

async function sendVerificationEmail(email, code) {
  // Production hook: wire this to Resend/SendGrid/SMTP later.
  // For local dev, logging is safer than silently pretending delivery happened.
  if (process.env.EMAIL_DELIVERY_MODE === 'console' || process.env.NODE_ENV !== 'production') {
    console.log(`[SQLMind] Verification code for ${email}: ${code}`);
    return;
  }

  throw new Error('Email delivery is not configured. Set EMAIL_DELIVERY_MODE=console for development or add a mail provider.');
}

async function issueVerificationCode(userId, email) {
  const code = createCode();
  await appPool.query(`
    INSERT INTO sqlmind_app.email_verification_codes (id, user_id, code_hash, expires_at)
    VALUES ($1, $2, $3, $4)
  `, [crypto.randomUUID(), userId, hashCode(code), new Date(Date.now() + CODE_TTL_MS)]);
  await sendVerificationEmail(email, code);
  return code;
}

async function verifyCode(userId, code) {
  const result = await appPool.query(`
    SELECT id
    FROM sqlmind_app.email_verification_codes
    WHERE user_id = $1
      AND code_hash = $2
      AND consumed_at IS NULL
      AND expires_at > NOW()
    ORDER BY created_at DESC
    LIMIT 1
  `, [userId, hashCode(code)]);

  const row = result.rows[0];
  if (!row) return false;

  await appPool.query('UPDATE sqlmind_app.email_verification_codes SET consumed_at = NOW() WHERE id = $1', [row.id]);
  await appPool.query('UPDATE sqlmind_app.users SET email_verified = TRUE, updated_at = NOW() WHERE id = $1', [userId]);
  return true;
}

module.exports = { issueVerificationCode, verifyCode };
