import {compile,fields} from '../dist/index.js';
import {mkdirSync,writeFileSync} from 'node:fs';
mkdirSync('examples',{recursive:true});mkdirSync('assets',{recursive:true});
for(const [name,source] of Object.entries({sphere:fields.sphere(),torus:fields.torus(),interference:fields.interference(),diamond:fields.diamond()})){
const r=compile({width:360,height:220,cell:{pitch:5,fill:.82},source,dither:{method:'bayer',size:4},palette:['transparent','#a1a1aa'],motion:{duration:4000,fps:12},requireLoopClosure:true});writeFileSync('examples/'+name+'.svg',r.svg);console.log(name,r.report.strategy,r.report.bytes);}
await import('./hero.mjs');
