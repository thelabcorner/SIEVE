import {compile,fields,blueNoise} from '../dist/index.js';
import {performance} from 'node:perf_hooks';
import {gzipSync} from 'node:zlib';
import {writeFileSync,mkdirSync} from 'node:fs';
const cases=[];
for(const [name,width,height,pitch,fps,source] of [['small',320,200,5,12,fields.sphere()],['editorial',640,360,4,18,fields.interference()],['grid-256',512,512,2,24,fields.torus()]]){
 const t=performance.now(),r=compile({width,height,cell:{pitch},motion:{duration:2000,fps},source,palette:['transparent','#d4d4d8'],maxBytes:64_000_000});cases.push({name,ms:+(performance.now()-t).toFixed(2),gzipBytes:gzipSync(r.svg).length,...r.report});}
const t=performance.now();blueNoise(32,217);const evidence={node:process.version,platform:process.platform,arch:process.arch,blueNoise32Ms:+(performance.now()-t).toFixed(2),cases};console.log(JSON.stringify(evidence,null,2));mkdirSync('evidence',{recursive:true});writeFileSync('evidence/benchmark.json',JSON.stringify(evidence,null,2)+'\n');
