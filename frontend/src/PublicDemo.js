import React, { useState } from 'react';
import QueryInput from './components/QueryInput';
import SQLDisplay from './components/SQLDisplay';
import ResultsTable from './components/ResultsTable';

const base = process.env.REACT_APP_API_URL || '/api';
async function request(path, payload) {
  const response=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  let data;
  try { data=await response.json(); }
  catch { throw new Error('The free cloud server may be waking up. Please try again shortly.'); }
  if(!response.ok) throw new Error(data.error || 'Request failed. Try again.');
  return data;
}
export default function PublicDemo(){
  const [plan,setPlan]=useState(null);
  const [results,setResults]=useState(null);
  const [loading,setLoading]=useState(false);
  const [executing,setExecuting]=useState(false);
  const [error,setError]=useState('');
  const reset=()=>{setPlan(null);setResults(null);setError('');};
  async function generate(question){
    reset();setLoading(true);
    try{setPlan(await request('/generate',{question}));}
    catch(e){setError(e.message);}
    finally{setLoading(false);}
  }
  async function execute(){
    if(!plan)return;
    setExecuting(true);setError('');setResults(null);
    try{setResults(await request('/execute',{id:plan.id}));}
    catch(e){setError(e.message);}
    finally{setExecuting(false);}
  }
  return <div className="app">
    <header className="header"><div className="nav-shell">
      <div className="brand"><span>QueryMind</span></div>
      <span className="status-pill">Public demo · PostgreSQL</span>
    </div></header>
    <main className="container">
      <section className="hero">
        <div className="hero-copy"><h1>Ask your database. Get answers in seconds.</h1><p>Turn natural language into verified, read-only SQL using Groq AI and live Neon PostgreSQL.</p></div>
        <div className="hero-metrics"><span>3 sample tables</span><span>100 row limit</span></div>
      </section>
      <div className="info-state"><strong>Demo workspace:</strong> Fictional sample data only. Questions are sent to Groq; do not enter private information. The free server may take a minute to wake up.</div>
      {error && <div className="error-message" role="alert">{error}</div>}
      <div className="main-grid">
        <div className="left-panel">
          <QueryInput onSubmit={generate} loading={loading||executing} onReset={reset}/>
          <div className="card"><h2>Available dataset</h2>
            <p><strong>employees</strong> — name, department, salary, hire_date</p>
            <p><strong>departments</strong> — name, location</p>
            <p><strong>projects</strong> — name, description, start_date, end_date, status</p>
            <p><strong>employee_departments</strong> — employee and department location view</p>
          </div>
        </div>
        <div className="right-panel">
          {loading && <div className="card loading-state">Generating a safe query with Groq…</div>}
          {!plan && !loading && <div className="card empty-state"><h2>Start with a question</h2><p>Your generated SQL and live database results will appear here.</p></div>}
          {plan && <>
            <SQLDisplay sql={plan.sql} onExecute={execute} loading={executing}/>
            {plan.parameters.length>0 && <div className="card"><h2>Bound parameters</h2><pre>{JSON.stringify(plan.parameters,null,2)}</pre></div>}
            <div className="card explanation"><h2>AI query explanation</h2><p>{plan.explanation}</p></div>
            {results && <ResultsTable results={results}/>}
          </>}
        </div>
      </div>
    </main>
    <footer className="footer">QueryMind · Live sample database · Read-only queries</footer>
  </div>;
}
