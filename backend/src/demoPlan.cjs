'use strict';
const schema = Object.freeze({
  employees: { id: 'number', name: 'text', department: 'text', salary: 'number', hire_date: 'date' },
  departments: { id: 'number', name: 'text', location: 'text' },
  projects: { id: 'number', name: 'text', description: 'text', start_date: 'date', end_date: 'date', status: 'text' },
  employee_departments: { id: 'number', name: 'text', department: 'text', salary: 'number', hire_date: 'date', location: 'text' }
});
const maxRows = 100;
const own = (obj,key) => typeof key === 'string' && Object.hasOwn(obj,key);
const fail = () => { throw new Error('Unsupported query plan. Try a simpler question about the demo dataset.'); };
const arr = (value,limit=12) => { if(value == null)return []; if(!Array.isArray(value)||value.length>limit)fail(); return value; };
const ident = s => '"' + s + '"';
function compile(plan) {
  if (!plan || typeof plan !== 'object' || !own(schema,plan.table)) fail();
  const fields = schema[plan.table];
  const col = name => { if(!own(fields,name))fail(); return ident(name); };
  const columns = arr(plan.columns).map(c=>{col(c);return c;});
  const group = arr(plan.groupBy).map(c=>{col(c);return c;});
  const aggs = arr(plan.aggregates,5).map(a=>{
    if(!a || !['COUNT','SUM','AVG','MIN','MAX'].includes(a.fn))fail();
    const c=a.column;
    if(c==='*'&&a.fn!=='COUNT')fail();
    if(c!=='*')col(c);
    if(['SUM','AVG'].includes(a.fn)&&fields[c]!=='number')fail();
    return {sql:a.fn+'('+(c==='*'?'*':col(c))+')', key:a.fn.toLowerCase()+'_'+(c==='*'?'all':c)};
  });
  if(new Set(columns).size!==columns.length || new Set(group).size!==group.length || new Set(aggs.map(a=>a.key)).size!==aggs.length)fail();
  if(aggs.length && columns.some(c=>!group.includes(c)))fail();
  if(!aggs.length&&group.length)fail();
  const selected=aggs.length?[...columns,...aggs.map(a=>a.key)]:columns.length?columns:Object.keys(fields);
  const projection=aggs.length?[...columns.map(col),...aggs.map(a=>a.sql+' AS '+ident(a.key))].join(', '):selected.map(col).join(', ');
  const values=[];
  const operators={eq:'=',neq:'<>',gt:'>',gte:'>=',lt:'<',lte:'<=',contains:'ILIKE'};
  const conditions=arr(plan.filters,8).map(f=>{
    if(!f||!own(operators,f.op))fail();
    const c=col(f.column);
    let v=f.value;
    if(fields[f.column]==='number') {if(f.op==='contains'||typeof v!=='number'||!Number.isFinite(v))fail();}
    else if(typeof v!=='string'||v.length>150)fail();
    if(fields[f.column]==='date'&&(!/^\d{4}-\d{2}-\d{2}$/.test(v)||f.op==='contains'))fail();
    if(f.op==='contains') {if(fields[f.column]!=='text')fail();v='%'+v+'%';}
    values.push(v);
    return c+' '+operators[f.op]+' $'+values.length;
  });
  const orders=arr(plan.orderBy,5).map(o=>{
    if(!o||!selected.includes(o.column)||!['ASC','DESC'].includes(o.direction))fail();
    return ident(o.column)+' '+o.direction;
  });
  let limit=plan.limit??maxRows;
  if(!Number.isInteger(limit)||limit<1)fail();
  limit=Math.min(limit,maxRows);
  const sql='SELECT '+projection+' FROM "querymind_demo".'+ident(plan.table)+(conditions.length?' WHERE '+conditions.join(' AND '):'')+(group.length?' GROUP BY '+group.map(col).join(', '):'')+(orders.length?' ORDER BY '+orders.join(', '):'')+' LIMIT '+limit;
  return {sql,values,limit,columns:selected};
}
module.exports={schema,compile,maxRows};
