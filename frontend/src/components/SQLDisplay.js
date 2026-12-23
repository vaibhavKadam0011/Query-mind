import React, { useState } from 'react';

const SQLDisplay = ({ sql, onExecute, loading }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(sql);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="card sql-display">
      <div className="section-header">
        <div>
          <h2>Generated SQL</h2>
        </div>
        <button
          className="btn btn-small"
          onClick={handleCopy}
          title="Copy SQL"
        >
          {copied ? '✓ Copied' : 'Copy code'}
        </button>
      </div>
      <div className="code-window">
        <div className="code-toolbar"><span>PostgreSQL</span><span className="safe-label">✓ Safety checked</span></div>
        <pre><code>{sql}</code></pre>
      </div>
      <div className="button-group">
        <button
          className="btn btn-primary"
          onClick={onExecute}
          disabled={loading}
        >
          {loading ? 'Running…' : <><span>Run query</span><span aria-hidden="true">▶</span></>}
        </button>
      </div>
    </div>
  );
};

export default SQLDisplay;
