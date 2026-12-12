import {clamp} from "./dither.js";
export type SampleContext={width:number;height:number;phase:number;seconds:number};
export type Field=(x:number,y:number,t:number,ctx:SampleContext)=>number;
const tau=Math.PI*2;
export const fields={
 constant:(v:number):Field=>()=>v,
 gradient:(angle=0):Field=>(x,y,_t,c)=>clamp(.5+((x/c.width-.5)*Math.cos(angle)+(y/c.height-.5)*Math.sin(angle))),
 sphere:(o:{radius?:number;ambient?:number;rotation?:number}={}):Field=>(x,y,t,c)=>{const r=o.radius??Math.min(c.width,c.height)*.36,dx=(x-c.width/2)/r,dy=(y-c.height/2)/r,q=dx*dx+dy*dy;if(q>=1)return 0;const z=Math.sqrt(1-q),a=t*tau*(o.rotation??1),light=.52*z+.56*(dx*Math.cos(a)+dy*Math.sin(a));return clamp((o.ambient??.12)+Math.max(0,light));},
 torus:(o:{radius?:number;thickness?:number}={}):Field=>(x,y,t,c)=>{const r=o.radius??Math.min(c.width,c.height)*.32,a=t*tau,dx=(x-c.width/2)/r,dy=(y-c.height/2)/r,xx=dx*Math.cos(a)+dy*Math.sin(a),yy=-dx*Math.sin(a)+dy*Math.cos(a),q=Math.abs(Math.hypot(xx,yy/(.62+.17*Math.cos(a)))-1)/(o.thickness??.35);return q>=1?0:clamp(.12+.85*Math.sqrt(1-q*q)*(.7+.3*Math.cos(Math.atan2(yy,xx)-a)));},
 interference:(o:{frequency?:number;cycles?:number}={}):Field=>(x,y,t,c)=>{const s=Math.min(c.width,c.height)*.48,dx=(x-c.width/2)/s,dy=(y-c.height/2)/s,r=Math.hypot(dx,dy);return clamp(1-r)*(.5+.5*Math.cos(r*(o.frequency??24)-tau*t*(o.cycles??2)+2*Math.sin(Math.atan2(dy,dx)*3)));},
 diamond:():Field=>(x,y,t,c)=>{const s=Math.min(c.width,c.height)*.43,dx=(x-c.width/2)/s,dy=(y-c.height/2)/s,r=Math.abs(dx)+Math.abs(dy);return r>1||r<.5?0:clamp(.55+.55*Math.sin(dx*5+dy*2-t*tau));},
 multiply:(a:Field,b:Field):Field=>(x,y,t,c)=>a(x,y,t,c)*b(x,y,t,c),
 max:(...a:Field[]):Field=>(x,y,t,c)=>{let m=0;for(const f of a)m=Math.max(m,f(x,y,t,c));return m;},
 transform:(source:Field,inverse:(x:number,y:number,t:number,c:SampleContext)=>readonly[number,number]):Field=>(x,y,t,c)=>{const [u,v]=inverse(x,y,t,c);return source(u,v,t,c);},
 image:(data:ArrayLike<number>,w:number,h:number):Field=>{if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||data.length!==w*h)throw new RangeError("Invalid scalar image");const copy=Float32Array.from(data);if(copy.some(v=>!Number.isFinite(v)))throw new RangeError("Nonfinite image");return(x,y,_t,c)=>{if(x<0||y<0||x>=c.width||y>=c.height)return 0;return copy[Math.min(h-1,Math.floor(y/c.height*h))*w+Math.min(w-1,Math.floor(x/c.width*w))];};}
};
