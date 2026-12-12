import {compile,blueNoise} from '../dist/index.js';
import {mkdirSync,writeFileSync} from 'node:fs';

const W=960,H=320,P=4,CX=697,CY=160;
const TAU=Math.PI*2;
const clamp=(x)=>Math.max(0,Math.min(1,x));
const R=103,r=43,tilt=.87,roll=-.38,ct=Math.cos(tilt),st=Math.sin(tilt),cr=Math.cos(roll),sr=Math.sin(roll);
// Orthographic rays intersect an actual tilted torus SDF. Geometry stays fixed;
// only directional illumination moves, so the threshold lattice does not crawl.
function local(x,y,z){const u=cr*x+sr*y,v=-sr*x+cr*y;return [u,ct*v+st*z,-st*v+ct*z];}
function sdf(x,y,z){const [u,v,w]=local(x,y,z);return Math.hypot(Math.hypot(u,v)-R,w)-r;}
const hits=new Map();
function hit(x,y){
 const key=y*W+x;if(hits.has(key))return hits.get(key);
 const px=x-CX,py=y-CY;let z=R+r+1,out=null;
 if(px*px+py*py<(R+r+2)**2){
 for(let i=0;i<80&&z>-(R+r+1);i++){
 const d=sdf(px,py,z);if(d<.015){
 const [u,v,w]=local(px,py,z),rho=Math.hypot(u,v),a=Math.atan2(v,u),b=Math.atan2(w,rho-R);
 const nu=Math.cos(b)*Math.cos(a),nv=Math.cos(b)*Math.sin(a),nw=Math.sin(b),vy=ct*nv-st*nw;
 out={nx:cr*nu-sr*vy,ny:sr*nu+cr*vy,nz:st*nv+ct*nw,a,b};break;
 }z-=Math.max(.02,d);
 }}
 hits.set(key,out);return out;
}
const map=blueNoise(32,217);
const source=(x,y,t)=>{
 const h=hit(x,y);if(!h)return 0;
 const p=t*TAU, lx=.68*Math.cos(p-.7),ly=.68*Math.sin(p-.7),lz=Math.sqrt(1-.68**2);
 const light=Math.max(0,h.nx*lx+h.ny*ly+h.nz*lz);
 const rim=(1-Math.max(0,h.nz))**2;
 // A subtle traveling band is real surface-angle modulation, not a separate overlay.
 const sweep=Math.max(0,Math.cos(h.a-p+h.b*.45))**8;
 return clamp(.07+.76*light+.18*rim+.13*sweep);
};
const result=compile({width:W,height:H,source,cell:{pitch:P,fill:.83},dither:{method:'custom',map},palette:['transparent','#b4b4bb'],motion:{duration:5600,fps:16},requireLoopClosure:true,maxBytes:2_500_000});
const body=result.svg.slice(result.svg.indexOf('<g '),-6);
// Custom geometric outlined wordmark, no external font or live SVG text.
const glyphs=[
'M0 0H60V14H16V33H60V81H0V67H44V47H0Z',
'M0 0H16V81H0Z',
'M0 0H60V14H16V33H52V47H16V67H60V81H0Z',
'M0 0H17L34 59L51 0H68L43 81H25Z',
'M0 0H60V14H16V33H52V47H16V67H60V81H0Z'
];
const offsets=[0,76,108,184,268];
const mark='<g fill="#e4e4e7" transform="translate(65 119) scale(1.12)">'+glyphs.map((d,i)=>'<path transform="translate('+offsets[i]+' 0)" d="'+d+'"/>').join('')+'</g>';
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="SIEVE: a dithered torus illuminated by a rotating light"><rect width="'+W+'" height="'+H+'" fill="#18181b"/>'+mark+body+'</svg>';
mkdirSync('assets',{recursive:true});mkdirSync('evidence',{recursive:true});
writeFileSync('assets/sieve-hero.svg',svg);
writeFileSync('evidence/hero.json',JSON.stringify({description:'Orthographic SDF torus; fixed blue-noise lattice; rotating analytic illumination; outlined wordmark',...result.report,svgBytes:Buffer.byteLength(svg)},null,2)+'\n');
console.log('SIEVE hero:',svg.length,'bytes;',result.report.strategy,';',result.report.intervals,'intervals;',result.report.loopSeamCells,'seam mismatches');
