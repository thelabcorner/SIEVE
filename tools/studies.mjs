import {compile,blueNoise,bayer} from '../dist/index.js';
import {mkdirSync,writeFileSync} from 'node:fs';
const W=480,H=320,P=4,N=W/P,M=H/P,TAU=2*Math.PI;
const clamp=x=>Math.max(0,Math.min(1,x));
const phase=t=>t===1?0:t*TAU;
const map=blueNoise(32,217);
const dir=(a)=>[.65*Math.cos(a),.65*Math.sin(a),.76];
function rot(x,y,z,a,b){const c=Math.cos(a),s=Math.sin(a),u=x*c+z*s,v=-x*s+z*c;return [u,y*Math.cos(b)-v*Math.sin(b),y*Math.sin(b)+v*Math.cos(b)]}
const crystal=(x,y,t)=>{
 const a=phase(t),X=(x-W/2)/106,Y=(y-H/2)/106;
 // Octahedral / cube intersection: convex plane clipping along orthographic rays.
 const normals=[];for(const i of [-1,1])for(const j of [-1,1])for(const k of [-1,1])normals.push([i,j,k,1.65]);
 for(let i=0;i<3;i++)for(const s of [-1,1]){const v=[0,0,0,.91];v[i]=s;normals.push(v);}
 let near=Infinity,far=-Infinity,n=null;for(const [i,j,k,d] of normals){const [u,v,w]=rot(i,j,k,a,.55),q=d-u*X-v*Y;if(Math.abs(w)<1e-9){if(q<0)return 0;continue}const z=q/w;if(w>0){if(z<near){near=z;n=[u,v,w]}}else far=Math.max(far,z);if(far>near)return 0;}
 if(!n)return 0;const l=[-.48,-.65,.65],mag=Math.hypot(...n),illum=clamp((n[0]*l[0]+n[1]*l[1]+n[2]*l[2])/mag);
 return .12+.82*illum;
};
function projectedCurve(curve,{radius=10,scale=100,tilt=.55,points=420}={}){
 let last=-1,values=new Float32Array(N*M),depth=new Float32Array(N*M);
 return (x,y,t)=>{const a=phase(t);if(a!==last){last=a;values.fill(0);depth.fill(-Infinity);
 for(let i=0;i<points;i++){const u=i/points*TAU,[a0,b0,c0]=curve(u);const [xx,yy,zz]=rot(a0,b0,c0,a,tilt);const px=W/2+scale*xx,py=H/2+scale*yy;
 const x0=Math.max(0,Math.floor((px-radius)/P)),x1=Math.min(N-1,Math.floor((px+radius)/P)),y0=Math.max(0,Math.floor((py-radius)/P)),y1=Math.min(M-1,Math.floor((py+radius)/P));
 for(let j=y0;j<=y1;j++)for(let k=x0;k<=x1;k++){const dx=((k+.5)*P-px)/radius,dy=((j+.5)*P-py)/radius,r2=dx*dx+dy*dy;if(r2>=1)continue;const nz=Math.sqrt(1-r2),z=zz*scale+nz*radius,id=j*N+k;if(z<depth[id])continue;depth[id]=z;values[id]=clamp(.10+.75*Math.max(0,-.5*dx-.48*dy+.72*nz)+.08*Math.cos(u*3-a));}}
 }return values[Math.floor(y/P)*N+Math.floor(x/P)]??0;};
}
const knot=projectedCurve(u=>{const r=.82+.33*Math.cos(3*u);return [r*Math.cos(2*u),r*Math.sin(2*u),.33*Math.sin(3*u)]},{radius:14,scale:104});
const lattice=(x,y,t)=>{const a=phase(t),u=(x-W/2)/110,v=(y-H/2)/110,r=Math.hypot(u,v);if(r>1.25)return 0;const z=.78*Math.sin(a),k=5.3;const f=Math.sin(k*u)*Math.cos(k*v)+Math.sin(k*v)*Math.cos(k*z)+Math.sin(k*z)*Math.cos(k*u);return clamp((1-r/1.25)*1.8)*clamp(1-Math.abs(f)/.65);};
const contours=(x,y,t)=>{const a=phase(t),u=(x-W/2)/144,v=(y-H/2)/118,r=Math.hypot(u,v);if(r>1.12)return 0;const h=.45*Math.exp(-((u-.28*Math.cos(a))**2+(v-.28*Math.sin(a))**2)*7)+.53*Math.exp(-((u+.4)**2+(v-.12)**2)*4)+.16*Math.cos(u*5+v*4+a);const q=Math.abs(Math.sin(h*TAU*8));return clamp(1-r/1.12)*clamp((.52-q)*3.5)*2.4;};
const caustic=(x,y,t)=>{const a=phase(t),u=(x-W/2)/142,v=(y-H/2)/142,r=Math.hypot(u,v);if(r>1.1)return 0;let sum=0;for(let k=0;k<5;k++){const th=k*TAU/5;sum+=Math.cos(15*Math.hypot(u-.32*Math.cos(th+a),v-.32*Math.sin(th+a))+k*.35);}return clamp((sum/5+.14)*1.8)*clamp((1.1-r)*3);};
const cases=[['01-crystal','Crystal',crystal,{method:'custom',map}],['02-trefoil','Trefoil',knot,{method:'custom',map}],['03-gyroid','Gyroid',lattice,{method:'custom',map}],['04-contours','Contours',contours,{method:'bayer',size:4}],['05-caustic','Interference',caustic,{method:'custom',map}]];
mkdirSync('examples/studies',{recursive:true});
const reports=[];
for(const [name,title,source,dither] of cases){const r=compile({width:W,height:H,source,cell:{pitch:P,fill:.84},dither,palette:['transparent','#d4d4d8'],motion:{duration:4800,fps:16},requireLoopClosure:true,maxBytes:4_000_000});const svg=r.svg.replace(/(<svg[^>]*>)/,'$1<rect width="100%" height="100%" fill="#18181b"/>');writeFileSync('examples/studies/'+name+'.svg',svg);reports.push({name,title,...r.report,svgBytes:Buffer.byteLength(svg)});console.log(name,svg.length,r.report.loopSeamCells);}
writeFileSync('examples/studies/index.html','<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>SIEVE / Studies</title><style>body{margin:0;background:#101012;color:#d4d4d8;font:12px monospace}main{max-width:1480px;margin:auto;padding:24px}header{display:flex;align-items:center;justify-content:space-between;margin-bottom:22px}h1{font-size:22px;letter-spacing:4px;margin:0}small{color:#71717a}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,350px),1fr));gap:16px}a{color:inherit;text-decoration:none;display:block;border:1px solid #303036;border-radius:5px;overflow:hidden}img{display:block;width:100%;height:auto}footer{padding:12px;display:flex;justify-content:space-between}</style><main><header><h1>SIEVE</h1><small>STUDIES / 01–05</small></header><section>'+cases.map(([name,title],i)=>'<a href="'+name+'.svg"><img src="'+name+'.svg" alt="'+title+'"><footer><span>'+String(i+1).padStart(2,'0')+' / '+title+'</span><small>SVG ↗</small></footer></a>').join('')+'</section></main>');
writeFileSync('examples/studies/report.json',JSON.stringify(reports,null,2)+'\n');
