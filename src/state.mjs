// Local development state, not a replacement for production PostgreSQL.
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {isAddress} from './solana.mjs';
export function localStore(directory){
 const path=wallet=>{if(!isAddress(wallet))throw new Error('Invalid wallet');return join(directory,wallet+'.json');};
 return {
  async load(wallet){try{return JSON.parse(await readFile(path(wallet),'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw e;}},
  async save(wallet,state){await mkdir(directory,{recursive:true,mode:0o700});const target=path(wallet);const tmp=target+'.'+randomUUID()+'.tmp';await writeFile(tmp,JSON.stringify(state),{mode:0o600,flag:'wx'});await rename(tmp,target);}
 };
}
