import {makeThreshold,quantize,type Dither} from "./dither.js";
import type {Field,SampleContext} from "./fields.js";
export type Strategy="auto"|"cohorts"|"frames";
export type Cell={pitch:number;fill?:number;shape?:"square"|"circle"};
export type Motion={duration:number;fps?:number;loop?:boolean};
export type Request={width:number;height:number;source:Field;cell:Cell;dither?:Dither;palette?:readonly string[];motion?:Motion;strategy?:Strategy;maxSamples?:number;maxBytes?:number;supersample?:number;requireLoopClosure?:boolean;temporalAudit?:{subdivisions?:number;maxMismatch?:number}};
export type TemporalAudit={probes:number;maxMismatchFraction:number;meanMismatchFraction:number;worstPhase:number;changedSamples:number;claim:"sampled hold error only"};
export type Report={strategy:"static"|"cohorts"|"frames";width:number;height:number;columns:number;rows:number;cells:number;intervals:number;sampleCount:number;durationMs:number;fps:number;bytes:number;staticCells:number;dynamicCells:number;changedCells:number;loopSeamCells:number;cohorts:number;candidateBytes:Partial<Record<"cohorts"|"frames",number>>;skippedCandidates:("cohorts"|"frames")[];temporalAudit?:TemporalAudit;frameError:"zero at sampled grid states";continuousError:"not certified"};
export type Result={svg:string;report:Report;frame:(index:number)=>string;states:readonly Uint8Array[]};
export class SieveError extends Error {constructor(public readonly code:string,message:string){super(message);this.name="SieveError";}}
const fail=(code:string,msg:string):never=>{throw new SieveError(code,msg);};
const fmt=(x:number)=>String(Math.round(x*1e6)/1e6);
const color=(x:string)=>/^(?:#[\da-fA-F]{3,4}|#[\da-fA-F]{6}|#[\da-fA-F]{8}|transparent|currentColor)$/.test(x);
const root=(w:number,h:number,p:number,body:string)=>'<svg xmlns="http://www.w3.org/2000/svg" width="'+fmt(w)+'" height="'+fmt(h)+'" viewBox="0 0 '+fmt(w)+' '+fmt(h)+'"><g transform="scale('+fmt(p)+')">'+body+'</g></svg>';
const path=(d:string,fill:string,inner="")=>'<path fill="'+fill+'" d="'+(d||"M0 0")+'"'+(inner?'>'+inner+'</path>':'/>');
type Geometry={cols:number;rows:number;fill:number;shape:"square"|"circle"};
function geometry(ids:number[],g:Geometry):string {
 const a:string[]=[],pad=(1-g.fill)/2,r=g.fill/2,f=fmt(g.fill);
 // ids are sorted in row-major order; only contiguous full-coverage squares merge.
 for(let k=0;k<ids.length;k++){const id=ids[k],x=id%g.cols,y=Math.floor(id/g.cols);
 if(g.shape==="circle"){a.push("M"+fmt(x+.5-r)+" "+fmt(y+.5)+"a"+fmt(r)+" "+fmt(r)+" 0 1 0 "+f+" 0a"+fmt(r)+" "+fmt(r)+" 0 1 0 -"+f+" 0z");continue;}
 let len=1;if(g.fill===1){while(k+1<ids.length&&ids[k+1]===id+len&&x+len<g.cols){k++;len++;}}
 const width=g.fill===1?String(len):f;
 a.push("M"+fmt(x+pad)+" "+fmt(y+pad)+"h"+width+"v"+f+"h-"+width+"z");}
 return a.join("");
}
function animate(attr:string,values:string[],intervals:number,duration:number,loop:boolean):string {
 const v:string[]=[values[0]],times:string[]=["0"];
 for(let k=1;k<values.length;k++)if(values[k]!==v[v.length-1]){v.push(values[k]);times.push(fmt(k/intervals));}
 if(v.length===1)return "";
 return '<animate attributeName="'+attr+'" calcMode="discrete" dur="'+fmt(duration)+'ms" repeatCount="'+(loop?"indefinite":"1")+'" fill="freeze" keyTimes="'+times.join(";")+'" values="'+v.join(";")+'"/>';
}
function buckets(state:Uint8Array,levels:number,mask?:Uint8Array){const b=Array.from({length:levels},()=>[] as number[]);for(let i=0;i<state.length;i++)if(!mask||mask[i])b[state[i]].push(i);return b;}
function emitStatic(ids:number[],g:Geometry,fill:string,id:string):string {
 if(!ids.length||fill==="transparent")return "";
 const d=geometry(ids,g),plain=path(d,fill);
 // Only exact whole-grid repeated tiles; never approximate spatial periodicity.
 if(ids.length<16)return plain;
 const mask=new Uint8Array(g.cols*g.rows);for(const i of ids)mask[i]=1;
 let best=plain;
 for(const s of [2,4,8,16,32,64]){if(g.cols%s||g.rows%s||s>=Math.max(g.cols,g.rows))continue;let valid=true;
 for(let y=0;y<g.rows&&valid;y++)for(let x=0;x<g.cols;x++)if(mask[y*g.cols+x]!==mask[(y%s)*g.cols+x%s]){valid=false;break;}
 if(!valid)continue;const tile:number[]=[];for(let y=0;y<s;y++)for(let x=0;x<s;x++)if(mask[y*g.cols+x])tile.push(y*s+x);
 const candidate='<defs><pattern id="'+id+'" patternUnits="userSpaceOnUse" width="'+s+'" height="'+s+'">'+path(geometry(tile,{...g,cols:s,rows:s}),fill)+'</pattern></defs><rect width="'+g.cols+'" height="'+g.rows+'" fill="url(#'+id+')"/>';
 if(candidate.length<best.length)best=candidate;
 }return best;
}
export function compile(req:Request):Result {
 const {width:w,height:h,source,cell}=req,p=cell?.pitch,f=cell?.fill??.8,shape=cell?.shape??"square",pal=[...(req.palette??["transparent","currentColor"])],d=req.dither??{method:"bayer"},motion=req.motion,loop=motion?.loop!==false;
 if(![w,h,p,f].every(Number.isFinite)||w<=0||h<=0||p<.000001||p>w||p>h||f<.00001||f>1||!["square","circle"].includes(shape)||typeof source!=="function")fail("INVALID_INPUT","Invalid dimensions, cell, or source");
 if(pal.length<2||pal.length>256||pal.some(x=>typeof x!=="string"||!color(x)))fail("INVALID_PALETTE","Palette must contain 2..256 hex, transparent, or currentColor entries");
 const cols=Math.floor(w/p+1e-10),rows=Math.floor(h/p+1e-10),cells=cols*rows,g:Geometry={cols,rows,fill:f,shape};
 const duration=motion?.duration??0,fps=motion?.fps??24,ss=req.supersample??1,strategy=req.strategy??"auto";
 if(!["auto","cohorts","frames"].includes(strategy)||!Number.isInteger(ss)||ss<1||ss>8||!Number.isFinite(duration)||!Number.isFinite(fps)||fps<=0||fps>240||(motion&&duration<=0))fail("INVALID_INPUT","Invalid motion, supersample or strategy");
 const intervals=motion?Math.max(1,Math.ceil(duration*fps/1000)):0,total=cells*(intervals+1),budget=req.maxSamples??16_000_000,maxBytes=req.maxBytes??16_000_000;
 const sub=req.temporalAudit?.subdivisions??2,auditLimit=req.temporalAudit?.maxMismatch;
 if(req.temporalAudit&&(!motion||!Number.isInteger(sub)||sub<2||sub>16||auditLimit!==undefined&&(!Number.isFinite(auditLimit)||auditLimit<0||auditLimit>1)))fail("INVALID_INPUT","Temporal audit requires motion, 2..16 subdivisions and mismatch in [0,1]");
 const auditProbes=req.temporalAudit?intervals*(sub-1):0,sampleCount=(total+cells*auditProbes)*ss*ss;
 if(!Number.isSafeInteger(budget)||budget<1||budget>64_000_000||!Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>64_000_000||!Number.isSafeInteger(sampleCount)||sampleCount>budget||intervals>10000||cells>1_048_576)fail("SAMPLE_BUDGET","Sampling budget exceeded (maximum grid: 1,048,576 cells)");
 const map=makeThreshold(d),values=new Float32Array(cells),states:Uint8Array[]=[];
 const sampleAt=(t:number)=>{const ctx:SampleContext={width:w,height:h,phase:t,seconds:t*duration/1000};
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){let v=0;for(let sy=0;sy<ss;sy++)for(let sx=0;sx<ss;sx++){const sample=source((x+(sx+.5)/ss)*p,(y+(sy+.5)/ss)*p,t,ctx);if(!Number.isFinite(sample))fail("NONFINITE_FIELD","Nonfinite field at cell "+x+","+y+" phase "+t);v+=Math.max(0,Math.min(1,sample));}values[y*cols+x]=v/(ss*ss);}
 return quantize(values,cols,rows,d,pal.length,map);};
 for(let k=0;k<=intervals;k++)states.push(sampleAt(intervals?k/intervals:0));
 let seam=0;if(motion&&loop){for(let i=0;i<cells;i++)if(states[0][i]!==states[intervals][i])seam++;if(seam&&req.requireLoopClosure)fail("LOOP_SEAM",seam+" cells differ at loop endpoint");states[intervals]=states[0].slice();}
 let temporalAudit:TemporalAudit|undefined;
 if(auditProbes){let max=0,sum=0,worst=0;
 for(let k=0;k<intervals;k++)for(let j=1;j<sub;j++){const phase=(k+j/sub)/intervals,truth=sampleAt(phase),held=states[k];let count=0;for(let i=0;i<cells;i++)if(truth[i]!==held[i])count++;
 sum+=count;if(count>max){max=count;worst=phase;}}
 temporalAudit={probes:auditProbes,maxMismatchFraction:max/cells,meanMismatchFraction:sum/(cells*auditProbes),worstPhase:worst,changedSamples:sum,claim:"sampled hold error only"};
 if(auditLimit!==undefined&&temporalAudit.maxMismatchFraction>auditLimit)fail("TEMPORAL_BUDGET","Observed hold error "+temporalAudit.maxMismatchFraction+" exceeds "+auditLimit);}
 const dynamic=new Uint8Array(cells),staticMask=new Uint8Array(cells);let dyn=0,changed=0;
 for(let i=0;i<cells;i++){for(let k=1;k<states.length;k++)if(states[k][i]!==states[k-1][i]){dynamic[i]=1;changed++;}if(dynamic[i])dyn++;else staticMask[i]=1;}
 const staticBuckets=buckets(states[0],pal.length,staticMask);
 const base=staticBuckets.map((ids,j)=>emitStatic(ids,g,pal[j],"s"+j)).join("");
 const render=(state:Uint8Array)=>root(w,h,p,buckets(state,pal.length).map((ids,j)=>emitStatic(ids,g,pal[j],"f"+j)).join(""));
 const frame=(i:number)=>{if(!Number.isInteger(i)||i<0||i>=states.length)fail("FRAME_INDEX","Frame index out of range");return render(states[i]);};
 let svg=root(w,h,p,base),chosen:Report["strategy"]="static",cohorts=0;const candidateBytes:Report["candidateBytes"]={},skippedCandidates:Report["skippedCandidates"]=[];
 if(svg.length>maxBytes)fail("OUTPUT_BUDGET","Static geometry exceeds output budget");
 const baseBytes=svg.length;
 const encode=(body:string)=>root(w,h,p,base+body);
 if(dyn){
 let best:string|undefined;
 if(strategy!=="cohorts"){
 const perColor=Array.from({length:pal.length},()=>[] as string[]);
 let lowerBound=baseBytes;
 frames: for(const st of states){const b=buckets(st,pal.length,dynamic);for(let j=0;j<pal.length;j++)if(pal[j]!=="transparent"){const prev=perColor[j].at(-1),next=geometry(b[j],g)||"M0 0";if(next!==prev)lowerBound+=next.length;if(lowerBound>maxBytes)break frames;perColor[j].push(next===prev?prev:next);}}
 if(lowerBound<=maxBytes){const body=perColor.map((ds,j)=>ds.length?path(ds[0],pal[j],animate("d",ds,intervals,duration,loop)):"").join("");
 const candidate=encode(body);candidateBytes.frames=candidate.length;if(candidate.length<=maxBytes){best=candidate;chosen="frames";}}
 else skippedCandidates.push("frames");}
 if(strategy!=="frames"){
 const groups=new Map<string,number[]>();for(let i=0;i<cells;i++)if(dynamic[i]){let key="";for(const st of states)key+=String.fromCharCode(st[i]);const group=groups.get(key);if(group)group.push(i);else groups.set(key,[i]);}
 cohorts=groups.size;const parts:string[]=[];let length=baseBytes;
 groupsLoop: for(const [key,ids] of groups){const geo=geometry(ids,g),colors=new Set(Array.from(key,c=>c.charCodeAt(0)));
 for(const j of colors){if(pal[j]==="transparent")continue;const vis=Array.from(key,c=>c.charCodeAt(0)===j?"visible":"hidden");const part='<path d="'+geo+'" fill="'+pal[j]+'" visibility="'+vis[0]+'">'+animate("visibility",vis,intervals,duration,loop)+'</path>';length+=part.length;if(length>maxBytes)break groupsLoop;parts.push(part);}}
 if(length<=maxBytes){const candidate=encode(parts.join(""));candidateBytes.cohorts=candidate.length;if(best===undefined||candidate.length<best.length){best=candidate;chosen="cohorts";}}else skippedCandidates.push("cohorts");}
 if(best===undefined)fail("OUTPUT_BUDGET","No eligible encoding fits the output budget of "+maxBytes+" bytes");
 svg=best!;
 }
 if(svg.length>maxBytes)fail("OUTPUT_BUDGET","Smallest eligible output is "+svg.length+" bytes; budget "+maxBytes);
 return {svg,states,frame,report:{strategy:chosen,width:w,height:h,columns:cols,rows,cells,intervals,sampleCount,durationMs:duration,fps:intervals?intervals*1000/duration:0,bytes:svg.length,staticCells:cells-dyn,dynamicCells:dyn,changedCells:changed,loopSeamCells:seam,cohorts,candidateBytes,skippedCandidates,temporalAudit,frameError:"zero at sampled grid states",continuousError:"not certified"}};
}
