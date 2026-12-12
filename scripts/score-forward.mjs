import {readFileSync} from 'node:fs';
import {timing} from '../src/timing.mjs';
const read=path=>JSON.parse(readFileSync(path));
const [timestamps,...paths]=process.argv.slice(2);
console.log(JSON.stringify(timing(paths.map(read),timestamps==='-'?{}:read(timestamps)),null,2));
