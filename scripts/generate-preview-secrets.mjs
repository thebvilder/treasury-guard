import {readFile,writeFile,rename} from 'node:fs/promises';
import {randomBytes,randomUUID} from 'node:crypto';
const path='.env';
const original=await readFile(path,'utf8');
let lines=original.split('\n');
for(const name of ['DEMO_ACCESS_TOKEN','CRON_SECRET']){
 const existing=lines.find(x=>x.startsWith(name+'='))?.slice(name.length+1);
 if(existing&&existing.length>=32)continue;
 lines=lines.filter(x=>!x.startsWith(name+'='));
 lines.push(name+'='+randomBytes(32).toString('hex'));
}
const tmp=path+'.'+randomUUID()+'.tmp';
await writeFile(tmp,lines.join('\n')+'\n',{mode:0o600,flag:'wx'});
await rename(tmp,path);
console.log('Private preview credentials configured.');
