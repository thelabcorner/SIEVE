import {compile,fields} from '../dist/index.js';
import {mkdirSync,writeFileSync} from 'node:fs';
mkdirSync('examples',{recursive:true});mkdirSync('assets',{recursive:true});
for(const [name,source] of Object.entries({sphere:fields.sphere(),torus:fields.torus(),interference:fields.interference(),diamond:fields.diamond()})){
const r=compile({width:360,height:220,cell:{pitch:5,fill:.82},source,dither:{method:'bayer',size:4},palette:['transparent','#a1a1aa'],motion:{duration:4000,fps:12},requireLoopClosure:true});writeFileSync('examples/'+name+'.svg',r.svg);console.log(name,r.report.strategy,r.report.bytes);}
const hero=compile({width:960,height:240,cell:{pitch:6,fill:.78},source:(x,y,t,c)=>fields.interference({frequency:26})(x-280,y,t,c),palette:['transparent','#71717a'],motion:{duration:4000,fps:12}});
const body=hero.svg.slice(hero.svg.indexOf('<g '),-6);
writeFileSync('assets/sieve-hero.svg','<svg xmlns="http://www.w3.org/2000/svg" width="960" height="240" viewBox="0 0 960 240"><rect width="960" height="240" rx="8" fill="#18181b"/>'+body+'<text x="48" y="122" font-family="monospace" font-size="76" font-weight="700" letter-spacing="8" fill="#fafafa">SIEVE</text><text x="52" y="155" font-family="monospace" font-size="14" letter-spacing="2" fill="#a1a1aa">SPATIAL / TEMPORAL QUANTIZATION</text></svg>');
