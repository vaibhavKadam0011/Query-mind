import React, { useEffect, useState } from 'react';

const QueryInput = ({ onSubmit, loading, onReset, draftQuestion = '' }) => {
  const [input, setInput] = useState('');

  useEffect(() => {
    if (draftQuestion) setInput(draftQuestion);
  }, [draftQuestion]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (input.trim()) {
      onSubmit(input);
    }
  };

  const handleReset = () => {
    setInput('');
    onReset();
  };

  return (
    <div className="card query-input">
      <div className="card-heading">
        <div>
          <h2>What would you like to know?</h2>
        </div>
        <span className="keyboard-hint">⌘ Enter</span>
      </div>
      <form onSubmit={handleSubmit}>
        <div className="input-group">
          <label htmlFor="database-question">Question for your database</label>
          <textarea
            id="database-question"
            placeholder="e.g. Show the highest-paid employees in Engineering"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && input.trim()) handleSubmit(e);
            }}
            disabled={loading}
            rows="4"
          />
          <span className="input-meta">Use plain English—SQLMind understands your database schema.</span>
        </div>
        <div className="button-group">
          <button type="submit" disabled={loading || !input.trim()} className="btn btn-primary">
            {loading ? 'Generating…' : <><span>Generate SQL</span><span aria-hidden="true">→</span></>}
          </button>
          <button type="button" onClick={handleReset} className="btn btn-secondary">
            Clear
          </button>
        </div>
      </form>
      <div className="examples">
        <p className="examples-title">Try an example</p>
        <ul>
          <li onClick={() => setInput('Show all employees in the Engineering department')}>
            <span>Engineering team</span><small>View every employee</small>
          </li>
          <li onClick={() => setInput('List employees with salary greater than 80000')}>
            <span>Salary insights</span><small>Above 80,000</small>
          </li>
          <li onClick={() => setInput('Count how many employees are in each department')}>
            <span>Team breakdown</span><small>Count by department</small>
          </li>
        </ul>
      </div>
    </div>
  );
};

export default QueryInput;
