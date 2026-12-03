import {randomUUID} from 'node:crypto';
import {connectDatabase,migrate,databaseStore} from '../src/database.mjs';
const org=randomUUID();
let sql;
try{
 sql=connectDatabase();
 await sql.query('SELECT 1 AS ok');
 await migrate(sql);
 console.log('Neon connection and schema verified.');
 const store=databaseStore(sql,{organizationId:org,organizationName:'Treasury Guard synthetic smoke test'});
 const wallet='11111111111111111111111111111111';
 const at=new Date().toISOString();
 const alert={code:'PROJECTED_PAYROLL_SHORTFALL',severity:'warning',coverage:.935};
 await store.save(wallet,{at,report:{coverage:1.1,stressedCoverage:.935},liquidity:{results:[]},alerts:[alert],events:[{key:'test-alert',type:'opened',at,alert}],brief:{source:'test',summary:'Synthetic scenario only'}},{payrollUsd:10000});
 const read=await store.load(wallet);
 if(read.report.stressedCoverage!==.935||read.history.length!==1||read.alerts[0].code!==alert.code)throw Error('Round-trip mismatch');
 console.log('Synthetic scan and alert persistence verified.');
}catch(e){console.error('Database verification failed.',e.code??e.name);process.exitCode=1;}
finally{if(sql){try{await sql.query('DELETE FROM organizations WHERE id=$1',[org]);}catch{console.error('Synthetic test row cleanup unsuccessful.');process.exitCode=1;}}}
