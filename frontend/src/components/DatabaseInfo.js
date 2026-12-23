import React, { useEffect, useMemo, useState } from 'react';
import { API_BASE_URL } from '../config/api';

const DatabaseInfo = ({ connectionId, organizationId, onError, onAskQuestion }) => {
  const [info, setInfo] = useState(null);
  const [selectedTable, setSelectedTable] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [sampleRows, setSampleRows] = useState({});
  const [sampleLoading, setSampleLoading] = useState('');

  const loadDatabaseInfo = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/sql/database-info`, {
        credentials: 'include',
        headers: {
          'X-Connection-ID': connectionId,
          'X-Organization-ID': organizationId
        }
      });
      const data = await response.json();
      if (!data.success) throw new Error(data.error || 'Could not load database information');

      setInfo(data);
      setSelectedTable((current) => current || data.tables[0]?.name || '');
    } catch (error) {
      onError(error.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDatabaseInfo();
    // Reload only when the selected connection changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectionId, organizationId]);

  const filteredTables = useMemo(() => {
    if (!info) return [];
    const term = search.trim().toLowerCase();
    if (!term) return info.tables;
    return info.tables.filter((table) =>
      table.name.toLowerCase().includes(term) ||
      table.columns.some((column) => column.name.toLowerCase().includes(term))
    );
  }, [info, search]);

  const table = info?.tables.find((item) => item.name === selectedTable);
  const relationships = info?.relationships || [];
  const tableRelationships = relationships.filter((item) =>
    item.sourceTable === selectedTable || item.targetTable === selectedTable
  );

  const allColumns = useMemo(() => {
    if (!info) return [];
    return info.tables.flatMap((item) => item.columns.map((column) => ({
      table: item.name,
      ...column
    })));
  }, [info]);

  const matchingColumns = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return [];
    return allColumns
      .filter((column) =>
        column.name.toLowerCase().includes(term) ||
        column.table.toLowerCase().includes(term) ||
        column.purpose.toLowerCase().includes(term)
      )
      .slice(0, 8);
  }, [allColumns, search]);

  const loadSampleRows = async (tableName) => {
    setSampleLoading(tableName);
    try {
      const response = await fetch(`${API_BASE_URL}/sql/tables/${encodeURIComponent(tableName)}/sample`, {
        credentials: 'include',
        headers: {
          'X-Connection-ID': connectionId,
          'X-Organization-ID': organizationId
        }
      });
      const data = await response.json();
      if (!data.success) throw new Error(data.error || 'Could not load sample rows');
      setSampleRows((current) => ({ ...current, [tableName]: data.rows || [] }));
    } catch (error) {
      onError(error.message);
    } finally {
      setSampleLoading('');
    }
  };

  if (loading && !info) {
    return (
      <div className="card database-info-loading">
        <div className="spinner" />
        <div><strong>Reading database structure</strong><p>Collecting tables, columns, keys, and documentation.</p></div>
      </div>
    );
  }

  if (!info) return null;

  return (
    <section className="database-info">
      <div className="database-overview card">
        <div className="database-title-row">
          <div className="database-avatar">DB</div>
          <div>
            <span className="connection-kicker">Connected database</span>
            <h2>{info.database.database}</h2>
            <p>PostgreSQL {info.database.version} · Schema <code>{info.database.schema}</code></p>
          </div>
          <button className="btn btn-small" onClick={loadDatabaseInfo} disabled={loading}>
            {loading ? 'Refreshing…' : '↻ Refresh metadata'}
          </button>
        </div>

        <div className="database-stats">
          <div><span>Tables</span><strong>{info.tables.length}</strong></div>
          <div><span>Columns</span><strong>{info.tables.reduce((total, item) => total + item.columns.length, 0)}</strong></div>
          <div><span>Database size</span><strong>{info.database.size}</strong></div>
          <div><span>Connected as</span><strong>{info.database.username}</strong></div>
        </div>
      </div>

      <div className="schema-explorer card">
        <aside className="table-browser">
          <div className="table-browser-heading">
            <div><span className="connection-kicker">Schema browser</span><h3>Tables</h3></div>
            <span>{filteredTables.length}</span>
          </div>
          <div className="schema-search">
            <span>⌕</span>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find table or column" />
          </div>
          {!!matchingColumns.length && (
            <div className="column-search-results">
              {matchingColumns.map((column) => (
                <button key={`${column.table}.${column.name}`} onClick={() => setSelectedTable(column.table)}>
                  <strong>{column.name}</strong>
                  <small>{column.table} · {column.type}</small>
                </button>
              ))}
            </div>
          )}
          <div className="table-list">
            {filteredTables.map((item) => (
              <button
                key={item.name}
                className={selectedTable === item.name ? 'table-list-item is-selected' : 'table-list-item'}
                onClick={() => setSelectedTable(item.name)}
              >
                <span className="table-glyph">▦</span>
                <span><strong>{item.name}</strong><small>{item.columns.length} columns</small></span>
                <span className="table-arrow">›</span>
              </button>
            ))}
            {!filteredTables.length && <p className="no-schema-results">No matching tables</p>}
          </div>
        </aside>

        <div className="table-detail">
          {table ? (
            <>
              <div className="table-detail-heading">
                <div>
                  <span className="connection-kicker">Table details</span>
                  <h2>{table.name}</h2>
                  <p>{table.description || `Stores ${table.name.replace(/_/g, ' ')} records in the public schema.`}</p>
                </div>
                <div className="table-detail-actions">
                  <button className="btn btn-small" onClick={() => onAskQuestion?.(`Show useful insights from the ${table.name} table`)}>
                    Ask about this table
                  </button>
                  <button className="btn btn-small" disabled={sampleLoading === table.name} onClick={() => loadSampleRows(table.name)}>
                    {sampleLoading === table.name ? 'Loading…' : 'Preview rows'}
                  </button>
                  <div className="table-meta"><strong>{table.estimatedRows.toLocaleString()}</strong><span>estimated rows</span></div>
                </div>
              </div>

              <div className="relationship-panel">
                <div className="columns-heading">
                  <h3>Relationships</h3><span>{tableRelationships.length || 0} links</span>
                </div>
                {tableRelationships.length ? (
                  <div className="relationship-list">
                    {tableRelationships.map((item) => (
                      <div className="relationship-item" key={item.constraintName}>
                        <span>{item.sourceTable}.{item.sourceColumn}</span>
                        <strong>→</strong>
                        <span>{item.targetTable}.{item.targetColumn}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="relationship-empty">No foreign-key relationships found for this table.</p>
                )}
              </div>

              {sampleRows[table.name] && (
                <div className="sample-preview">
                  <div className="columns-heading">
                    <h3>Sample rows</h3><span>{sampleRows[table.name].length} shown</span>
                  </div>
                  {sampleRows[table.name].length ? (
                    <div className="sample-table-wrapper">
                      <table>
                        <thead>
                          <tr>{Object.keys(sampleRows[table.name][0]).map((column) => <th key={column}>{column}</th>)}</tr>
                        </thead>
                        <tbody>
                          {sampleRows[table.name].map((row, index) => (
                            <tr key={index}>
                              {Object.keys(sampleRows[table.name][0]).map((column) => (
                                <td key={`${index}-${column}`}>{row[column] === null ? <span className="null">NULL</span> : String(row[column])}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : <p className="relationship-empty">This table has no rows to preview.</p>}
                </div>
              )}

              <div className="columns-heading">
                <h3>Columns</h3><span>{table.columns.length} fields</span>
              </div>
              <div className="column-list">
                {table.columns.map((column) => (
                  <div className="column-row" key={column.name}>
                    <div className="column-identity">
                      <span className="column-icon">{column.constraints.includes('PRIMARY KEY') ? '◇' : '·'}</span>
                      <div><strong>{column.name}</strong><code>{column.type}</code></div>
                    </div>
                    <p className="column-purpose">{column.purpose}</p>
                    <div className="column-rules">
                      {column.constraints.includes('PRIMARY KEY') && <span className="rule-badge key">Primary key</span>}
                      {column.constraints.includes('UNIQUE') && <span className="rule-badge">Unique</span>}
                      {column.references && <span className="rule-badge">→ {column.references}</span>}
                      {!column.nullable && <span className="rule-badge required">Required</span>}
                      {column.nullable && <span className="rule-badge muted">Optional</span>}
                      {column.default && <span className="rule-badge muted" title={column.default}>Has default</span>}
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="select-table-empty"><span>▦</span><h3>Select a table</h3><p>Choose a table to inspect its columns and rules.</p></div>
          )}
        </div>
      </div>
    </section>
  );
};

export default DatabaseInfo;
