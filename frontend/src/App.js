import React, { useEffect, useState } from 'react';
import QueryInput from './components/QueryInput';
import DatabaseConnection from './components/DatabaseConnection';
import DatabaseInfo from './components/DatabaseInfo';
import AuthScreen from './components/AuthScreen';
import WorkspaceLibrary from './components/WorkspaceLibrary';
import FollowUpInsights from './components/FollowUpInsights';
import AiProviderSettings from './components/AiProviderSettings';
import SQLDisplay from './components/SQLDisplay';
import ResultsTable from './components/ResultsTable';
import Explanation from './components/Explanation';
import UserSettings from './components/UserSettings';
import { API_BASE_URL } from './config/api';

const readJsonResponse = async (response) => {
  const contentType = response.headers.get('content-type') || '';

  if (!contentType.includes('application/json')) {
    throw new Error(`Server returned an unexpected response (${response.status})`);
  }

  return response.json();
};

function App() {
  const [query, setQuery] = useState('');
  const [sql, setSQL] = useState('');
  const [results, setResults] = useState(null);
  const [explanation, setExplanation] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [databaseStatus, setDatabaseStatus] = useState({ connected: false, tables: 0 });
  const [connectionId, setConnectionId] = useState('');
  const [connection, setConnection] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const [activeView, setActiveView] = useState('workspace');
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [organizations, setOrganizations] = useState([]);
  const [activeOrganizationId, setActiveOrganizationId] = useState('');
  const [savedConnections, setSavedConnections] = useState([]);
  const [savedLoading, setSavedLoading] = useState(false);
  const [historyId, setHistoryId] = useState('');
  const [queryHistory, setQueryHistory] = useState([]);
  const [savedQuestions, setSavedQuestions] = useState([]);
  const [draftQuestion, setDraftQuestion] = useState('');
  const [followUpLoading, setFollowUpLoading] = useState(false);
   const [aiSettings, setAiSettings] = useState({ hasSavedKey: false });
   const [aiSettingsLoading, setAiSettingsLoading] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const activeOrganization = organizations.find((item) => item.id === activeOrganizationId);

  const resetWorkspace = () => {
    setConnectionId('');
    setConnection(null);
    setDatabaseStatus({ connected: false, tables: 0 });
    setActiveView('workspace');
    handleReset();
  };

  const apiFetch = (path, options = {}) => {
    const headers = {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(activeOrganizationId ? { 'X-Organization-ID': activeOrganizationId } : {}),
      ...(options.headers || {})
    };

    return fetch(`${API_BASE_URL}${path}`, {
      ...options,
      credentials: 'include',
      headers
    });
  };

  const handleAuthenticated = (data) => {
    setUser(data.user);
    setOrganizations(data.organizations || []);
    setActiveOrganizationId(data.organizations?.[0]?.id || '');
    setError('');
  };

   const aiHeaders = () => {
     const headers = {};
     const defaultProvider = process.env.REACT_APP_DEFAULT_AI_PROVIDER || 'grok';
     if (defaultProvider) {
       headers['X-AI-Provider'] = defaultProvider;
     }
     return headers;
   };

  const loadSession = async () => {
    setAuthLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/auth/me`, { credentials: 'include' });
      const data = await readJsonResponse(response);
      if (data.success) handleAuthenticated(data);
    } catch {
      setUser(null);
      setOrganizations([]);
      setActiveOrganizationId('');
    } finally {
      setAuthLoading(false);
    }
  };

  const loadSavedConnections = async (organizationId = activeOrganizationId) => {
    if (!organizationId) return;
    setSavedLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/connections/saved`, {
        credentials: 'include',
        headers: { 'X-Organization-ID': organizationId }
      });
      const data = await readJsonResponse(response);
      if (!data.success) throw new Error(data.error || 'Could not load saved connections');
      setSavedConnections(data.connections || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavedLoading(false);
    }
  };

  const loadAiSettings = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/ai-settings`, { credentials: 'include' });
      const data = await readJsonResponse(response);
      if (data.success) {
        setAiSettings(data.settings);
      }
    } catch (err) {
      console.error('Could not load AI settings:', err);
    }
  };

  const loadWorkspaceLibrary = async (organizationId = activeOrganizationId) => {
    if (!organizationId) return;
    try {
      const [historyResponse, savedResponse] = await Promise.all([
        fetch(`${API_BASE_URL}/workspace/history`, {
          credentials: 'include',
          headers: { 'X-Organization-ID': organizationId }
        }),
        fetch(`${API_BASE_URL}/workspace/saved-questions`, {
          credentials: 'include',
          headers: { 'X-Organization-ID': organizationId }
        })
      ]);
      const historyData = await readJsonResponse(historyResponse);
      const savedData = await readJsonResponse(savedResponse);
      if (historyData.success) setQueryHistory(historyData.history || []);
      if (savedData.success) setSavedQuestions(savedData.savedQuestions || []);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadSession();
    // Check the existing cookie only once when the app opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (user && activeOrganizationId) {
      loadSavedConnections(activeOrganizationId);
      loadWorkspaceLibrary(activeOrganizationId);
      loadAiSettings();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, activeOrganizationId]);

  const fetchSchema = async (activeConnectionId) => {
    try {
      const response = await apiFetch('/sql/schema', {
        headers: { 'X-Connection-ID': activeConnectionId }
      });
      const data = await readJsonResponse(response);
      if (data.success) {
        setDatabaseStatus({ connected: true, tables: Object.keys(data.schema || {}).length });
      } else {
        console.error('Failed to fetch schema:', data.error);
      }
    } catch (err) {
      console.error('Error fetching schema:', err);
    }
  };

  const handleDatabaseConnect = async (options) => {
    setConnecting(true);
    setError('');

    try {
      const response = await apiFetch('/connections', {
        method: 'POST',
        body: JSON.stringify({ ...options, organizationId: activeOrganizationId })
      });
      const data = await readJsonResponse(response);

      if (!data.success) {
        setError(data.error || 'Could not connect to the database');
        return;
      }

      setConnectionId(data.connectionId);
      setConnection(data.connection);
      setDatabaseStatus({ connected: true, tables: data.connection.tables || 0 });
      setActiveView('workspace');
      if (data.savedConnection) setSavedConnections((items) => [data.savedConnection, ...items]);
      await fetchSchema(data.connectionId);
    } catch (err) {
      setError(`Could not connect to PostgreSQL: ${err.message}`);
    } finally {
      setConnecting(false);
    }
  };

  const handleSavedConnect = async (savedConnectionId) => {
    setConnecting(true);
    setError('');

    try {
      const response = await apiFetch(`/connections/saved/${savedConnectionId}/connect`, { method: 'POST' });
      const data = await readJsonResponse(response);
      if (!data.success) throw new Error(data.error || 'Could not connect saved database');

      setConnectionId(data.connectionId);
      setConnection(data.connection);
      setDatabaseStatus({ connected: true, tables: data.connection.tables || 0 });
      setActiveView('workspace');
      await loadSavedConnections();
      await fetchSchema(data.connectionId);
    } catch (err) {
      setError(err.message);
    } finally {
      setConnecting(false);
    }
  };

  const handleHealthCheck = async (savedConnectionId) => {
    setError('');
    try {
      const response = await apiFetch(`/connections/saved/${savedConnectionId}/health`, { method: 'POST' });
      const data = await readJsonResponse(response);
      if (!data.success) throw new Error(data.error || 'Health check failed');
    } catch (err) {
      setError(err.message);
    } finally {
      await loadSavedConnections();
    }
  };

  const handleRotateCredentials = async (savedConnectionId, connectionString) => {
    setConnecting(true);
    setError('');

    try {
      const response = await apiFetch(`/connections/saved/${savedConnectionId}/credentials`, {
        method: 'PATCH',
        body: JSON.stringify({ connectionString })
      });
      const data = await readJsonResponse(response);
      if (!data.success) throw new Error(data.error || 'Credential rotation failed');

      setConnectionId(data.connectionId);
      setConnection(data.connection);
      setDatabaseStatus({ connected: true, tables: data.connection.tables || 0 });
      setActiveView('workspace');
      await loadSavedConnections();
      await fetchSchema(data.connectionId);
    } catch (err) {
      setError(err.message);
    } finally {
      setConnecting(false);
    }
  };

  const handleDeleteSaved = async (savedConnectionId) => {
    setError('');
    try {
      const response = await apiFetch(`/connections/saved/${savedConnectionId}`, { method: 'DELETE' });
      const data = await readJsonResponse(response);
      if (!data.success) throw new Error(data.error || 'Could not delete saved connection');
      setSavedConnections((items) => items.filter((item) => item.id !== savedConnectionId));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDatabaseDisconnect = async () => {
    if (connectionId) {
      apiFetch(`/connections/session/${connectionId}`, { method: 'DELETE' }).catch(() => {});
    }
    resetWorkspace();
  };

  const handleOrganizationChange = (event) => {
    if (connectionId) {
      apiFetch(`/connections/session/${connectionId}`, { method: 'DELETE' }).catch(() => {});
    }
    setActiveOrganizationId(event.target.value);
    resetWorkspace();
  };

  const handleLogout = async () => {
    try {
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: 'POST',
        credentials: 'include'
      });
    } finally {
      setUser(null);
      setOrganizations([]);
      setActiveOrganizationId('');
      setSavedConnections([]);
      setQueryHistory([]);
      setSavedQuestions([]);
      resetWorkspace();
    }
  };

  const handleConvertSQL = async (question) => {
    setLoading(true);
    setError('');
    setSQL('');
    setResults(null);
    setExplanation('');

    try {
      const response = await apiFetch('/sql/convert', {
        method: 'POST',
        headers: { 'X-Connection-ID': connectionId, ...aiHeaders() },
        body: JSON.stringify({ question })
      });

      const data = await readJsonResponse(response);

      if (!data.success) {
        setError(data.error || 'Failed to convert question to SQL');
        return;
      }

      setQuery(question);
      setSQL(data.sql);
      setHistoryId(data.historyId || '');
      await loadWorkspaceLibrary();
    } catch (err) {
      setError(`Cannot reach the backend at ${API_BASE_URL}: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleExecuteSQL = async () => {
    if (!sql) {
      setError('No SQL query to execute');
      return;
    }

    setLoading(true);
    setError('');
    setResults(null);

    try {
      const response = await apiFetch('/sql/execute', {
        method: 'POST',
        headers: { 'X-Connection-ID': connectionId },
        body: JSON.stringify({ sql, historyId })
      });

      const data = await readJsonResponse(response);

      if (!data.success) {
        setError(data.error || 'Failed to execute query');
        return;
      }

      setResults(data);
      await loadWorkspaceLibrary();
      generateExplanation();
    } catch (err) {
      setError(`Cannot reach the backend at ${API_BASE_URL}: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const generateExplanation = async () => {
    try {
      const response = await apiFetch('/sql/explain', {
        method: 'POST',
        headers: { 'X-Connection-ID': connectionId, ...aiHeaders() },
        body: JSON.stringify({ sql, question: query })
      });

      const data = await readJsonResponse(response);

      if (data.success) {
        setExplanation(data.explanation);
      }
    } catch (err) {
      console.error('Error generating explanation:', err);
    }
  };

  const handleReset = () => {
    setQuery('');
    setSQL('');
    setResults(null);
    setExplanation('');
    setHistoryId('');
    setDraftQuestion('');
    setFollowUpLoading(false);
    setError('');
  };

  const handleUseQuestion = (questionText) => {
    setDraftQuestion(questionText);
    setActiveView('workspace');
    setSQL('');
    setResults(null);
    setExplanation('');
    setHistoryId('');
  };

  const handleAskAboutTable = (questionText) => {
    handleUseQuestion(questionText);
  };

  const handleFollowUp = async (followUpQuestion) => {
    if (!results?.data?.length) return '';
    setFollowUpLoading(true);
    setError('');

    try {
      const response = await apiFetch('/sql/follow-up', {
        method: 'POST',
        headers: { 'X-Connection-ID': connectionId, ...aiHeaders() },
        body: JSON.stringify({
          question: followUpQuestion,
          sql: results.executedSQL || sql,
          rows: results.data,
          columns: results.columns
        })
      });
      const data = await readJsonResponse(response);
      if (!data.success) throw new Error(data.error || 'Could not generate follow-up insight');
      return data.answer;
    } catch (err) {
      setError(err.message);
      return '';
    } finally {
      setFollowUpLoading(false);
    }
  };

  const handleUseSQL = (questionText, savedSQL) => {
    setQuery(questionText);
    setDraftQuestion(questionText);
    setSQL(savedSQL);
    setResults(null);
    setExplanation('');
    setHistoryId('');
    setActiveView('workspace');
  };

  const handleSaveQuestion = async ({ title, question: savedQuestion, sql: savedSQL }) => {
    setError('');
    try {
      const response = await apiFetch('/workspace/saved-questions', {
        method: 'POST',
        body: JSON.stringify({ title, question: savedQuestion, sql: savedSQL })
      });
      const data = await readJsonResponse(response);
      if (!data.success) throw new Error(data.error || 'Could not save question');
      setSavedQuestions((items) => [data.savedQuestion, ...items]);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteSavedQuestion = async (savedQuestionId) => {
    setError('');
    try {
      const response = await apiFetch(`/workspace/saved-questions/${savedQuestionId}`, { method: 'DELETE' });
      const data = await readJsonResponse(response);
      if (!data.success) throw new Error(data.error || 'Could not delete saved question');
      setSavedQuestions((items) => items.filter((item) => item.id !== savedQuestionId));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteHistory = async (itemHistoryId) => {
    setError('');
    try {
      const response = await apiFetch(`/workspace/history/${itemHistoryId}`, { method: 'DELETE' });
      const data = await readJsonResponse(response);
      if (!data.success) throw new Error(data.error || 'Could not delete history item');
      setQueryHistory((items) => items.filter((item) => item.id !== itemHistoryId));
    } catch (err) {
      setError(err.message);
    }
  };


  return (
    <div className="app">
      <header className="header">
        <nav className="nav-shell" aria-label="Main navigation">
          <a className="brand" href="/" aria-label="SQLMind home">
            <span className="brand-mark">S</span>
            <span>SQLMind</span>
          </a>
          <div className="nav-actions">
            {user && (
              <>
                <select className="org-select" value={activeOrganizationId} onChange={handleOrganizationChange} aria-label="Active workspace">
                  {organizations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
                <span className="user-pill">{user.name}</span>
              </>
            )}
            <span className={`status-pill ${databaseStatus.connected ? 'is-online' : ''}`}>
              <span className="status-dot" />
              {databaseStatus.connected ? connection?.label || 'Database connected' : 'No database connected'}
            </span>
            {connectionId && <button className="switch-database" onClick={handleDatabaseDisconnect}>Switch database</button>}
            {user && <button className="switch-database" onClick={() => setShowSettings(true)}>Settings</button>}
            {user && <button className="switch-database" onClick={handleLogout}>Logout</button>}
            <span className="version-badge">Beta</span>
          </div>
        </nav>

        <div className="hero">
          <div className="hero-copy">
            <span className="eyebrow"><span>✦</span> AI-powered analytics</span>
            <h1>Ask your database.<br /><span>Get answers in seconds.</span></h1>
            <p>Turn everyday questions into safe PostgreSQL queries—without writing a single line of SQL.</p>
          </div>
          <div className="hero-metrics" aria-label="Product information">
            <div><strong>{databaseStatus.tables || '—'}</strong><span>Tables ready</span></div>
            <div><strong>{activeOrganization?.role || 'Secure'}</strong><span>Workspace access</span></div>
            <div><strong>Gemini</strong><span>AI engine</span></div>
          </div>
        </div>
      </header>

      <main className="container">
        {error && (
          <div className="error-message">
            <span><strong>Something went wrong.</strong> {error}</span>
            <button onClick={() => setError('')} aria-label="Dismiss error">×</button>
          </div>
        )}

        {authLoading ? (
          <div className="card loading-state">
            <div className="spinner" />
            <div>
              <strong>Checking your session</strong>
              <p>Opening your secure SQLMind workspace.</p>
            </div>
          </div>
        ) : !user ? (
          <AuthScreen onAuthenticated={handleAuthenticated} onError={setError} />
        ) : !connectionId ? (
          <DatabaseConnection
            onConnect={handleDatabaseConnect}
            onSavedConnect={handleSavedConnect}
            onHealthCheck={handleHealthCheck}
            onRotateCredentials={handleRotateCredentials}
            onDeleteSaved={handleDeleteSaved}
            loading={connecting}
            savedConnections={savedConnections}
            savedLoading={savedLoading}
          />
        ) : <>
          <div className="workspace-tabs" role="tablist" aria-label="Database workspace views">
            <button
              role="tab"
              aria-selected={activeView === 'workspace'}
              className={activeView === 'workspace' ? 'is-active' : ''}
              onClick={() => setActiveView('workspace')}
            ><span>✦</span> Query workspace</button>
            <button
              role="tab"
              aria-selected={activeView === 'database'}
              className={activeView === 'database' ? 'is-active' : ''}
              onClick={() => setActiveView('database')}
            ><span>▦</span> Database info <small>{databaseStatus.tables}</small></button>
            <button
              role="tab"
              aria-selected={activeView === 'library'}
              className={activeView === 'library' ? 'is-active' : ''}
              onClick={() => setActiveView('library')}
            ><span>☆</span> Library <small>{savedQuestions.length}</small></button>
          </div>

          {activeView === 'database' ? (
            <DatabaseInfo
              connectionId={connectionId}
              organizationId={activeOrganizationId}
              onError={setError}
              onAskQuestion={handleAskAboutTable}
            />
          ) : activeView === 'library' ? (
            <WorkspaceLibrary
              history={queryHistory}
              savedQuestions={savedQuestions}
              currentQuestion={query}
              currentSQL={sql}
              onUseQuestion={handleUseQuestion}
              onUseSQL={handleUseSQL}
              onSaveQuestion={handleSaveQuestion}
              onDeleteSavedQuestion={handleDeleteSavedQuestion}
              onDeleteHistory={handleDeleteHistory}
              loading={loading}
            />
          ) : <div className="main-grid">
          <div className="left-panel">
            <AiProviderSettings
              settings={aiSettings}
            />
            <QueryInput
              onSubmit={handleConvertSQL}
              loading={loading}
              onReset={handleReset}
              draftQuestion={draftQuestion}
            />

            {sql && (
              <SQLDisplay
                sql={sql}
                onExecute={handleExecuteSQL}
                loading={loading}
              />
            )}
          </div>

          <div className="right-panel">
            {results && (
              <>
                <ResultsTable results={results} />
                {explanation && <Explanation text={explanation} />}
                <FollowUpInsights onAsk={handleFollowUp} loading={followUpLoading} />
              </>
            )}

            {loading && (
              <div className="card loading-state">
                <div className="spinner" />
                <div>
                  <strong>Working on your request</strong>
                  <p>SQLMind is reading your schema and preparing the answer.</p>
                </div>
              </div>
            )}

            {!results && !loading && sql && (
              <div className="card info-state">
                <span className="empty-icon">↗</span>
                <h3>Your query is ready</h3>
                <p>Review the generated SQL, then run it to see your results.</p>
              </div>
            )}

            {!results && !loading && !sql && (
              <div className="card empty-state">
                <div className="empty-visual" aria-hidden="true">
                  <span className="query-line line-one" />
                  <span className="query-line line-two" />
                  <span className="query-line line-three" />
                  <span className="sparkle">✦</span>
                </div>
                <span className="eyebrow">Results workspace</span>
                <h2>Your answers will appear here</h2>
                <p>Ask a question on the left to generate SQL, run it safely, and explore the returned data.</p>
                <div className="trust-row">
                  <span>✓ Read-only queries</span>
                  <span>✓ Schema-aware</span>
                </div>
              </div>
            )}
          </div>
        </div>}
        </>}
      </main>

      <footer className="footer">
        <div className="footer-inner">
          <div className="brand brand-footer"><span className="brand-mark">S</span><span>SQLMind</span></div>
          <p>Natural language in. Trusted data out.</p>
          <span>Powered by Gemini · PostgreSQL</span>
        </div>
      </footer>

      {showSettings && (
        <UserSettings
          user={user}
          onClose={() => setShowSettings(false)}
          onError={setError}
          onSuccess={(updatedUser) => {
            setUser(updatedUser);
            setShowSettings(false);
          }}
        />
      )}
    </div>
  );
}

export default App;
