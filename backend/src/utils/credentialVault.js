const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const keyFile = path.join(__dirname, '../../.credential-key');
let cachedKey;

function getKey() {
  if (cachedKey) return cachedKey;

  if (process.env.CREDENTIAL_ENCRYPTION_KEY) {
    cachedKey = crypto.createHash('sha256').update(process.env.CREDENTIAL_ENCRYPTION_KEY).digest();
    return cachedKey;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('CREDENTIAL_ENCRYPTION_KEY is required in production');
  }

  if (!fs.existsSync(keyFile)) {
    fs.writeFileSync(keyFile, crypto.randomBytes(32), { mode: 0o600 });
  }

  cachedKey = fs.readFileSync(keyFile);
  return cachedKey;
}

function encryptSecret(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);

  return {
    encrypted: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64')
  };
}

function decryptSecret(payload) {
  const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), Buffer.from(payload.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(payload.tag, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(payload.encrypted, 'base64')),
    decipher.final()
  ]).toString('utf8');
}

module.exports = { encryptSecret, decryptSecret };
