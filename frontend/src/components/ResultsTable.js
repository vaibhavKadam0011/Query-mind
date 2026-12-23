import React from 'react';

const ResultsTable = ({ results }) => {
  if (!results || !results.data || results.data.length === 0) {
    return (
      <div className="card results-empty">
        <span className="empty-icon">0</span>
        <h3>No rows found</h3>
        <p>The query ran successfully but did not return any matching records.</p>
      </div>
    );
  }

  const columns = Object.keys(results.data[0]);

  return (
    <div className="card results-table">
      <div className="section-header">
        <div><h2>Query results</h2></div>
        <span className="row-count">{results.rowCount} {results.rowCount === 1 ? 'row' : 'rows'}</span>
      </div>
      {results.guardrails && (
        <div className="guardrail-panel">
          {results.guardrails.autoLimited && <span>Auto-limited to {results.guardrails.maxRows} rows</span>}
          {results.guardrails.timeoutMs && <span>Timeout {results.guardrails.timeoutMs / 1000}s</span>}
          {typeof results.guardrails.estimatedRows === 'number' && <span>Estimated scan {results.guardrails.estimatedRows.toLocaleString()} rows</span>}
          {(results.guardrails.warnings || []).map((warning) => <strong key={warning}>{warning}</strong>)}
        </div>
      )}
      <div className="table-wrapper">
        <table>
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={col}>{col}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {results.data.map((row, idx) => (
              <tr key={idx}>
                {columns.map((col) => (
                  <td key={`${idx}-${col}`}>
                    {formatValue(row[col])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

function formatValue(value) {
  if (value === null) return <span className="null">NULL</span>;
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export default ResultsTable;
