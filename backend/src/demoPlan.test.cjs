'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {compile}=require('./demoPlan.cjs');
test('parameterizes filter values and caps rows',()=>{
 const p=compile({table:'employees',columns:['name'],filters:[{column:'department',op:'eq',value:"x'; DROP TABLE employees;--"}],limit:9999});
 assert.match(p.sql,/WHERE "department" = \$1 LIMIT 100$/);
 assert.doesNotMatch(p.sql,/DROP/);
 assert.equal(p.values[0],"x'; DROP TABLE employees;--");
});
test('aggregates and groups',()=>{
 const p=compile({table:'employees',columns:['department'],aggregates:[{fn:'AVG',column:'salary'}],groupBy:['department'],orderBy:[{column:'avg_salary',direction:'DESC'}]});
 assert.match(p.sql,/AVG\("salary"\) AS "avg_salary"/);
 assert.match(p.sql,/GROUP BY "department" ORDER BY "avg_salary" DESC/);
});
test('rejects arbitrary tables, columns, operators, and functions',()=>{
 for(const p of [{table:'pg_catalog.pg_user'},{table:'__proto__'},{table:'employees',columns:['name; DROP TABLE x']},{table:'employees',filters:[{column:'id',op:'x',value:1}]},{table:'employees',aggregates:[{fn:'pg_sleep',column:'id'}]},{table:'employees',filters:[{column:'salary',op:'gt',value:'1 OR true'}]}])assert.throws(()=>compile(p));
});
test('counts all rows',()=>assert.match(compile({table:'projects',aggregates:[{fn:'COUNT',column:'*'}]}).sql,/COUNT\(\*\) AS "count_all"/));
