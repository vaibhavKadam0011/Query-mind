const { appPool } = require('../config/appDatabase');
const { decryptSecret } = require('./credentialVault');

const PROVIDERS = ['grok', 'gemini', 'anthropic'];

function normalizeProvider(provider) {
  const value = String(provider || 'grok').toLowerCase();
  return PROVIDERS.includes(value) ? value : 'grok';
}

function defaultModel(provider) {
  if (provider === 'gemini') return process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  if (provider === 'anthropic') return process.env.ANTHROPIC_MODEL || 'claude-3-5-haiku-latest';
  return process.env.GROK_MODEL || 'grok-3-mini';
}

function envKey(provider) {
  if (provider === 'gemini') return process.env.GEMINI_API_KEY;
  if (provider === 'anthropic') return process.env.ANTHROPIC_API_KEY;
  return process.env.GROK_API_KEY || process.env.XAI_API_KEY;
}

async function getSavedSettings(userId) {
  const result = await appPool.query(`
    SELECT selected_provider, key_provider, encrypted_api_key, encryption_iv, encryption_tag
    FROM sqlmind_app.ai_provider_settings
    WHERE user_id = $1
  `, [userId]);
  return result.rows[0] || null;
}

async function resolveAiConfig(req) {
  const requestedProvider = normalizeProvider(req.get('x-ai-provider'));
  const temporaryKey = String(req.get('x-ai-api-key') || '').trim();
  const settings = req.user?.id ? await getSavedSettings(req.user.id) : null;
  const defaultProvider = normalizeProvider(process.env.DEFAULT_AI_PROVIDER || 'grok');
  const provider = normalizeProvider(req.get('x-ai-provider') || settings?.selected_provider || defaultProvider);

  if (temporaryKey) {
    return { provider: requestedProvider, apiKey: temporaryKey, model: defaultModel(requestedProvider), source: 'temporary' };
  }

  if (settings?.encrypted_api_key && settings.key_provider === provider) {
    return {
      provider,
      apiKey: decryptSecret({
        encrypted: settings.encrypted_api_key,
        iv: settings.encryption_iv,
        tag: settings.encryption_tag
      }),
      model: defaultModel(provider),
      source: 'saved'
    };
  }

   const key = envKey(provider);
   if (!key) {
     const providerUrls = {
       grok: 'https://console.x.ai/',
       gemini: 'https://aistudio.google.com/apikey',
       anthropic: 'https://console.anthropic.com/'
     };
     const url = providerUrls[provider] || '';
     const urlHint = url ? ` Get a key from ${url}` : '';
     throw new Error(`No API key configured for ${provider}. Add your key in AI Settings or set ${provider.toUpperCase()}_API_KEY in backend/.env.${urlHint}`);
   }

   return { provider, apiKey: key, model: defaultModel(provider), source: 'environment' };
}

async function callGemini(prompt, config) {
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || 'Gemini request failed');
  return data.candidates?.[0]?.content?.parts?.map((part) => part.text).join('').trim() || '';
}

async function callGrok(prompt, config) {
  try {
    const response = await fetch('https://api.x.ai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`
      },
      body: JSON.stringify({
        model: config.model,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.1
      })
    });
    const data = await response.json();
    if (!response.ok) {
      console.error('Grok API Error:', data);
      throw new Error(data.error?.message || `Grok request failed: ${response.status}`);
    }
    return data.choices?.[0]?.message?.content?.trim() || '';
  } catch (error) {
    console.error('Grok API Call Error:', error.message);
    throw error;
  }
}

async function callAnthropic(prompt, config) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': config.apiKey,
      'anthropic-version': process.env.ANTHROPIC_VERSION || '2023-06-01'
    },
    body: JSON.stringify({
      model: config.model,
      max_tokens: 1200,
      messages: [{ role: 'user', content: prompt }]
    })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || 'Anthropic request failed');
  return data.content?.map((part) => part.text).join('').trim() || '';
}

async function generateText(prompt, config) {
  if (config.provider === 'gemini') return callGemini(prompt, config);
  if (config.provider === 'anthropic') return callAnthropic(prompt, config);
  return callGrok(prompt, config);
}

module.exports = { resolveAiConfig, generateText, normalizeProvider };
