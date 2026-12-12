import {readFileSync} from 'node:fs';
import {screenNative,replayCoverage} from '../src/replay.mjs';
const [mode,path]=process.argv.slice(2);
const input=readFileSync(path,'utf8').trim();
if (mode==='native') {
  const rows=input.startsWith('[')?JSON.parse(input):input.split('\n').map(line=>JSON.parse(line));
  console.log(JSON.stringify(screenNative(rows),null,2));
} else if (mode==='coverage') {
  const {rows,policy,horizonDays}=JSON.parse(input);
  console.log(JSON.stringify(replayCoverage(rows,policy,horizonDays),null,2));
} else throw Error('Expected native or coverage and an input path');
