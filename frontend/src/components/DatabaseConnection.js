import React, { useState } from 'react';

const DatabaseConnection = ({
  onConnect,
  onSavedConnect,
  onHealthCheck,
  onRotateCredentials,
  onDeleteSaved,
  loading,
  savedConnections = [],
  savedLoading = false
}) => {
  const [mode, setMode] = useState('local');
  const [label, setLabel] = useState('');
  const [connectionString, setConnectionString] = useState('');
  const [saveConnection, setSaveConnection] = useState(false);
  const [showUrl, setShowUrl] = useState(false);
  const [rotatingId, setRotatingId] = useState('');
  const [rotationUrl, setRotationUrl] = useState('');

  const handleSubmit = (event) => {
    event.preventDefault();

    if (mode === 'local') {
      onConnect({ mode: 'local', label: 'Local PostgreSQL' });
      return;
    }

    onConnect({ mode: 'cloud', label, connectionString, saveConnection });
  };

  const handleRotate = (event) => {
    event.preventDefault();
    if (!rotatingId || !rotationUrl.trim()) return;
    onRotateCredentials(rotatingId, rotationUrl);
    setRotationUrl('');
    setRotatingId('');
  };

  return (
    <section className="connection-workspace">
      <div className="connection-intro">
        <span className="eyebrow">Database workspace</span>
        <h2>Connect your PostgreSQL database</h2>
        <p>Choose a database source. SQLMind will inspect its schema and prepare a secure, temporary query workspace.</p>
      </div>

      <div className="connection-card card">
        <div className="connection-heading">
          <div>
            <span className="connection-kicker">Choose connection type</span>
            <h3>Where is your database running?</h3>
          </div>
          <span className="secure-note">⌁ Credentials encrypted</span>
        </div>

        {!!savedConnections.length && (
          <div className="saved-connections">
            <div className="saved-heading">
              <div>
                <span className="connection-kicker">Saved workspace connections</span>
                <h3>Reconnect without pasting credentials</h3>
              </div>
              {savedLoading && <span className="saved-loading">Refreshing…</span>}
            </div>
            <div className="saved-list">
              {savedConnections.map((item) => (
                <div className="saved-connection-card" key={item.id}>
                  <div className="saved-connection-main">
                    <span className={`health-dot ${item.healthStatus === 'healthy' ? 'healthy' : item.healthStatus === 'unhealthy' ? 'unhealthy' : ''}`} />
                    <div>
                      <strong>{item.label}</strong>
                      <small>{item.provider || 'postgresql'} · {item.healthStatus || 'unknown'}{item.healthCheckedAt ? ` · checked ${new Date(item.healthCheckedAt).toLocaleString()}` : ''}</small>
                      {item.healthMessage && <p>{item.healthMessage}</p>}
                    </div>
                  </div>
                  <div className="saved-actions">
                    <button type="button" className="btn btn-small" disabled={loading} onClick={() => onSavedConnect(item.id)}>Connect</button>
                    <button type="button" className="btn btn-small" disabled={loading} onClick={() => onHealthCheck(item.id)}>Health</button>
                    <button type="button" className="btn btn-small" disabled={loading} onClick={() => setRotatingId(rotatingId === item.id ? '' : item.id)}>Rotate</button>
                    <button type="button" className="btn btn-small danger" disabled={loading} onClick={() => onDeleteSaved(item.id)}>Delete</button>
                  </div>
                  {rotatingId === item.id && (
                    <form className="rotation-form" onSubmit={handleRotate}>
                      <input
                        value={rotationUrl}
                        onChange={(event) => setRotationUrl(event.target.value)}
                        placeholder="New postgresql:// connection URL"
                        autoComplete="off"
                      />
                      <button className="btn btn-primary" disabled={!rotationUrl.trim() || loading}>Verify & save</button>
                    </form>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="connection-tabs" role="tablist" aria-label="Database location">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'local'}
            className={mode === 'local' ? 'connection-tab is-selected' : 'connection-tab'}
            onClick={() => setMode('local')}
          >
            <span className="connection-tab-icon">⌂</span>
            <span><strong>Local PostgreSQL</strong><small>On this computer</small></span>
            <span className="radio-mark" />
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'cloud'}
            className={mode === 'cloud' ? 'connection-tab is-selected' : 'connection-tab'}
            onClick={() => setMode('cloud')}
          >
            <span className="connection-tab-icon">☁</span>
            <span><strong>Cloud PostgreSQL</strong><small>Neon, Supabase, Render & more</small></span>
            <span className="radio-mark" />
          </button>
        </div>

        <form className="connection-form" onSubmit={handleSubmit}>
          {mode === 'local' ? (
            <div className="local-connection-panel">
              <div className="local-database-icon">PG</div>
              <div>
                <strong>Use project database</strong>
                <p>Connects with the PostgreSQL settings already configured securely in <code>backend/.env</code>.</p>
                <div className="connection-chips">
                  <span>localhost</span><span>Port 5432</span><span>Private</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="cloud-fields">
              <div className="form-field">
                <label htmlFor="connection-label">Connection name <small>Optional</small></label>
                <input
                  id="connection-label"
                  value={label}
                  onChange={(event) => setLabel(event.target.value)}
                  placeholder="Production analytics"
                  maxLength="60"
                />
              </div>
              <div className="form-field">
                <label htmlFor="connection-url">PostgreSQL connection URL</label>
                <div className="secret-input">
                  <input
                    id="connection-url"
                    type={showUrl ? 'text' : 'password'}
                    value={connectionString}
                    onChange={(event) => setConnectionString(event.target.value)}
                    placeholder="postgresql://user:password@host/database?sslmode=require"
                    autoComplete="off"
                    required
                  />
                  <button type="button" onClick={() => setShowUrl(!showUrl)}>{showUrl ? 'Hide' : 'Show'}</button>
                </div>
                <small className="field-help">Copy this URL from your cloud database provider. It is not saved in your browser.</small>
              </div>
              <div className="provider-row">
                <span>Works with</span><strong>Neon</strong><strong>Supabase</strong><strong>Render</strong><strong>Railway</strong>
              </div>
              <label className="save-connection-toggle">
                <input
                  type="checkbox"
                  checked={saveConnection}
                  onChange={(event) => setSaveConnection(event.target.checked)}
                />
                <span>
                  <strong>Save this connection</strong>
                  <small>Credentials are encrypted server-side and never shown again.</small>
                </span>
              </label>
            </div>
          )}

          <div className="connection-actions">
            <div className="privacy-note"><span>✓</span><p><strong>{mode === 'cloud' && saveConnection ? 'Encrypted saved connection' : 'Temporary connection'}</strong><br />{mode === 'cloud' && saveConnection ? 'Use health checks and rotation later from this workspace.' : 'Automatically expires after 30 minutes of inactivity.'}</p></div>
            <button className="btn btn-primary connect-button" disabled={loading || (mode === 'cloud' && !connectionString.trim())}>
              {loading ? 'Testing connection…' : <>Connect database <span>→</span></>}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
};

export default DatabaseConnection;
