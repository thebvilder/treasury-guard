import {timingSafeEqual,createHash} from 'node:crypto';
export function authorized(header,secret){
 if(typeof header!=='string'||!header.startsWith('Bearer ')||typeof secret!=='string'||secret.length<32)return false;
 const digest=x=>createHash('sha256').update(x).digest();
 return timingSafeEqual(digest(header.slice(7)),digest(secret));
}
export function validPolicyBody(body){
 return body&&typeof body==='object'&&Number.isFinite(body.payrollUsd)&&body.payrollUsd>=0&&body.payrollUsd<=1e9;
}
