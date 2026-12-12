export type Threshold = { readonly size: number; readonly ranks: Uint16Array };
export type Dither = {method:"bayer"|"blue-noise"|"white-noise"|"clustered"|"atkinson"|"floyd-steinberg"|"custom"; size?:number;seed?:number;map?:Threshold;serpentine?:boolean};
export const clamp=(v:number,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
export function random(seed:number){let a=seed>>>0;return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;}}
function sizeCheck(n:number){if(!Number.isInteger(n)||n<2||n>64)throw new RangeError("Threshold size must be an integer from 2 to 64");}
export function bayer(n=4):Threshold {sizeCheck(n);if(n&(n-1))throw new RangeError("Bayer size must be a power of two");let a=new Uint16Array([0]),s=1;while(s<n){const b=new Uint16Array(s*s*4);for(let y=0;y<s;y++)for(let x=0;x<s;x++){const v=a[y*s+x]*4;b[y*2*s+x]=v;b[y*2*s+x+s]=v+2;b[(y+s)*2*s+x]=v+3;b[(y+s)*2*s+x+s]=v+1;}a=b;s*=2;}return {size:n,ranks:a};}
export function whiteNoise(n=32,seed=1):Threshold {sizeCheck(n);const a=Uint16Array.from({length:n*n},(_,i)=>i),rng=random(seed);for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return {size:n,ranks:a};}
export function clustered(n=4):Threshold {sizeCheck(n);const center=(n-1)/2;const indices=Array.from({length:n*n},(_,i)=>i).sort((a,b)=>((a%n-center)**2+(Math.floor(a/n)-center)**2)-((b%n-center)**2+(Math.floor(b/n)-center)**2)||a-b);const ranks=new Uint16Array(n*n);indices.forEach((i,r)=>ranks[i]=r);return {size:n,ranks};}
// Ulichney-style three-phase void-and-cluster, toroidal Gaussian.
export function blueNoise(n=32,seed=1,sigma=1.5):Threshold {
 sizeCheck(n);if(!Number.isFinite(sigma)||sigma<0.5||sigma>4)throw new RangeError("sigma must be 0.5..4");
 const N=n*n,kernel=new Float64Array(N),ranks=new Uint16Array(N),rng=random(seed);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)kernel[y*n+x]=Math.exp(-(Math.min(x,n-x)**2+Math.min(y,n-y)**2)/(2*sigma*sigma));
 let bits=new Uint8Array(N),energy=new Float64Array(N);
 const flip=(i:number,value:number)=>{const delta=value-bits[i];if(!delta)return;bits[i]=value;const ox=i%n,oy=(i/n)|0;for(let y=0;y<n;y++){const row=((y-oy+n)%n)*n;for(let x=0;x<n;x++)energy[y*n+x]+=delta*kernel[row+(x-ox+n)%n];}};
 const extreme=(value:number,max:boolean)=>{let best=-1,v=max?-Infinity:Infinity;for(let i=0;i<N;i++)if(bits[i]===value&&(max?energy[i]>v+1e-11:energy[i]<v-1e-11)){best=i;v=energy[i];}return best;};
 const count=Math.max(1,Math.floor(N*.1));let chosen=0;while(chosen<count){const i=Math.floor(rng()*N);if(!bits[i]){flip(i,1);chosen++;}}
 for(let iter=0;iter<N*4;iter++){const c=extreme(1,true);flip(c,0);const v=extreme(0,false);flip(v,1);if(c===v)break;}
 const initial=bits.slice(),initialEnergy=energy.slice();
 for(let rank=count-1;rank>=0;rank--){const i=extreme(1,true);ranks[i]=rank;flip(i,0);}
 bits=initial;energy=initialEnergy;
 for(let rank=count;rank<N;rank++){const i=extreme(0,false);ranks[i]=rank;flip(i,1);}
 return {size:n,ranks};
}
export function validateThreshold(m:Threshold){sizeCheck(m.size);const N=m.size*m.size;if(m.ranks.length!==N)throw new RangeError("Invalid threshold length");const seen=new Uint8Array(N);for(const r of m.ranks){if(!Number.isInteger(r)||r<0||r>=N||seen[r])throw new RangeError("Threshold ranks must be a permutation");seen[r]=1;}return m;}
export function makeThreshold(d:Dither):Threshold|null {switch(d.method){case"bayer":return bayer(d.size??4);case"blue-noise":return blueNoise(d.size??32,d.seed);case"white-noise":return whiteNoise(d.size??32,d.seed);case"clustered":return clustered(d.size??4);case"custom":if(!d.map)throw new Error("Custom threshold requires map");return validateThreshold(d.map);case"atkinson":case"floyd-steinberg":return null;default:throw new Error("Unknown dithering method");}}
export function quantize(values:Float32Array,w:number,h:number,d:Dither,levels=2,map=makeThreshold(d),out=new Uint8Array(w*h)):Uint8Array {
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||!Number.isInteger(levels)||levels<2||levels>256||values.length!==w*h||out.length!==w*h)throw new RangeError("Invalid quantizer dimensions or levels");
 const top=levels-1;
 if(map){const s=map.size,N=s*s;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,v=clamp(values[i])*top,q=Math.floor(v);out[i]=q+Number(v-q>(map.ranks[(y%s)*s+x%s]+.5)/N);}return out;}
 const stride=w+4,e=new Float64Array(stride*3);
 const at=d.method==="atkinson";if(!at&&d.method!=="floyd-steinberg")throw new Error("Invalid diffusion method");
 for(let y=0;y<h;y++){const dir=d.serpentine!==false&&y%2?-1:1,cur=(y%3)*stride,next=((y+1)%3)*stride,after=((y+2)%3)*stride;
 for(let k=0;k<w;k++){const x=dir===1?k:w-1-k,j=x+2,i=y*w+x,v=clamp(values[i]*top+e[cur+j],0,top),q=Math.round(v),err=v-q;out[i]=q;
 if(at){const z=err/8;e[cur+j+dir]+=z;e[cur+j+2*dir]+=z;e[next+j-dir]+=z;e[next+j]+=z;e[next+j+dir]+=z;e[after+j]+=z;}
 else{e[cur+j+dir]+=err*7/16;e[next+j-dir]+=err*3/16;e[next+j]+=err*5/16;e[next+j+dir]+=err/16;}}
 e.fill(0,cur,cur+stride);}
 return out;
}
