import React, { useState } from 'react';

const WorkspaceLibrary = ({
  history = [],
  savedQuestions = [],
  currentQuestion,
  currentSQL,
  onUseQuestion,
  onUseSQL,
  onSaveQuestion,
  onDeleteSavedQuestion,
  onDeleteHistory,
  loading
}) => {
  const [title, setTitle] = useState('');

  const handleSaveCurrent = (event) => {
    event.preventDefault();
    onSaveQuestion({
      title,
      question: currentQuestion,
      sql: currentSQL
    });
    setTitle('');
  };

  return (
    <section className="library-grid">
      <div className="card library-panel">
        <div className="library-heading">
          <div>
            <span className="connection-kicker">Reusable insights</span>
            <h2>Saved questions</h2>
          </div>
          <span>{savedQuestions.length}</span>
        </div>

        <form className="save-current-form" onSubmit={handleSaveCurrent}>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Name this question, e.g. Salary overview"
            maxLength="120"
          />
          <button className="btn btn-primary" disabled={loading || !title.trim() || !currentQuestion}>
            Save current
          </button>
        </form>

        <div className="library-list">
          {savedQuestions.map((item) => (
            <article className="library-item" key={item.id}>
              <div>
                <strong>{item.title}</strong>
                <p>{item.question}</p>
                {item.sql && <code>{item.sql}</code>}
              </div>
              <div className="library-actions">
                <button className="btn btn-small" onClick={() => onUseQuestion(item.question)}>Ask</button>
                {item.sql && <button className="btn btn-small" onClick={() => onUseSQL(item.question, item.sql)}>Use SQL</button>}
                <button className="btn btn-small danger" onClick={() => onDeleteSavedQuestion(item.id)}>Delete</button>
              </div>
            </article>
          ))}
          {!savedQuestions.length && (
            <div className="library-empty">
              <span>☆</span>
              <h3>No saved questions yet</h3>
              <p>Generate a useful query, give it a title, and save it for your workspace.</p>
            </div>
          )}
        </div>
      </div>

      <div className="card library-panel">
        <div className="library-heading">
          <div>
            <span className="connection-kicker">Audit trail</span>
            <h2>Query history</h2>
          </div>
          <span>{history.length}</span>
        </div>

        <div className="library-list history-list">
          {history.map((item) => (
            <article className="library-item" key={item.id}>
              <div>
                <div className="history-meta">
                  <span className={`history-status ${item.status}`}>{item.status}</span>
                  <span>{new Date(item.createdAt).toLocaleString()}</span>
                  {typeof item.rowCount === 'number' && <span>{item.rowCount} rows</span>}
                </div>
                <p>{item.question}</p>
                {item.sql && <code>{item.sql}</code>}
                {item.errorMessage && <small className="history-error">{item.errorMessage}</small>}
              </div>
              <div className="library-actions">
                <button className="btn btn-small" onClick={() => onUseQuestion(item.question)}>Ask again</button>
                {item.sql && <button className="btn btn-small" onClick={() => onUseSQL(item.question, item.sql)}>Use SQL</button>}
                <button className="btn btn-small danger" onClick={() => onDeleteHistory(item.id)}>Delete</button>
              </div>
            </article>
          ))}
          {!history.length && (
            <div className="library-empty">
              <span>↺</span>
              <h3>No query history yet</h3>
              <p>Your generated and executed queries will appear here automatically.</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default WorkspaceLibrary;
