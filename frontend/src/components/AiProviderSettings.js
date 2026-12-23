import React from 'react';

const AiProviderSettings = ({ settings }) => {
  const defaultProvider = process.env.REACT_APP_DEFAULT_AI_PROVIDER || 'grok';
  const providerNames = {
    grok: 'Grok',
    gemini: 'Gemini',
    anthropic: 'Anthropic'
  };
  const providerKeys = {
    grok: 'GROK_API_KEY',
    gemini: 'GEMINI_API_KEY',
    anthropic: 'ANTHROPIC_API_KEY'
  };

  const displayName = providerNames[defaultProvider] || 'Grok';
  const envKey = providerKeys[defaultProvider] || 'GROK_API_KEY';

  return (
    <div className="card ai-settings">
      <div className="ai-settings-heading">
        <div>
          <span className="connection-kicker">AI provider</span>
          <h2>{displayName} API Configuration</h2>
        </div>
        <span>{displayName}</span>
      </div>

      <div className="ai-settings-note">
        <p>{displayName} API key is configured via the backend environment file (<code>{envKey}</code>).</p>
        <span>{settings?.hasSavedKey ? '✓ Encrypted API key is saved' : 'Using server environment configuration'}</span>
      </div>
    </div>
  );
};

export default AiProviderSettings;
