const { appPool } = require('../config/appDatabase');
const { encryptSecret } = require('../utils/credentialVault');

const PROVIDERS = ['grok', 'gemini', 'anthropic'];

function publicSettings(row) {
  return {
    selectedProvider: row?.selected_provider || 'grok',
    keyProvider: row?.key_provider || null,
    hasSavedKey: Boolean(row?.encrypted_api_key),
    rememberKey: Boolean(row?.remember_key)
  };
}

async function getSettings(req, res) {
  const result = await appPool.query(`
    SELECT selected_provider, key_provider, encrypted_api_key, remember_key
    FROM sqlmind_app.ai_provider_settings
    WHERE user_id = $1
  `, [req.user.id]);

  res.json({ success: true, settings: publicSettings(result.rows[0]) });
}

async function updateSettings(req, res) {
  const selectedProvider = String(req.body.selectedProvider || 'grok').toLowerCase();
  const rememberKey = Boolean(req.body.rememberKey);
  const apiKey = String(req.body.apiKey || '').trim();

  if (!PROVIDERS.includes(selectedProvider)) {
    return res.status(400).json({ success: false, error: 'Unsupported AI provider' });
  }

  let encrypted = null;
  if (rememberKey && apiKey) {
    encrypted = encryptSecret(apiKey);
  }

  if (encrypted) {
    await appPool.query(`
      INSERT INTO sqlmind_app.ai_provider_settings (
        user_id, selected_provider, encrypted_api_key, encryption_iv,
        encryption_tag, key_provider, remember_key
      ) VALUES ($1,$2,$3,$4,$5,$6,TRUE)
      ON CONFLICT (user_id) DO UPDATE SET
        selected_provider = EXCLUDED.selected_provider,
        encrypted_api_key = EXCLUDED.encrypted_api_key,
        encryption_iv = EXCLUDED.encryption_iv,
        encryption_tag = EXCLUDED.encryption_tag,
        key_provider = EXCLUDED.key_provider,
        remember_key = TRUE,
        updated_at = NOW()
    `, [req.user.id, selectedProvider, encrypted.encrypted, encrypted.iv, encrypted.tag, selectedProvider]);
  } else {
    await appPool.query(`
      INSERT INTO sqlmind_app.ai_provider_settings (user_id, selected_provider, remember_key)
      VALUES ($1,$2,FALSE)
      ON CONFLICT (user_id) DO UPDATE SET
        selected_provider = EXCLUDED.selected_provider,
        remember_key = FALSE,
        updated_at = NOW()
    `, [req.user.id, selectedProvider]);
  }

  res.json({
    success: true,
    settings: {
      selectedProvider,
      keyProvider: encrypted ? selectedProvider : null,
      hasSavedKey: Boolean(encrypted),
      rememberKey
    }
  });
}

async function forgetKey(req, res) {
  await appPool.query(`
    UPDATE sqlmind_app.ai_provider_settings
    SET encrypted_api_key = NULL,
        encryption_iv = NULL,
        encryption_tag = NULL,
        key_provider = NULL,
        remember_key = FALSE,
        updated_at = NOW()
    WHERE user_id = $1
  `, [req.user.id]);
  res.json({ success: true });
}

module.exports = { getSettings, updateSettings, forgetKey };
