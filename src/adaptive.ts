import {compile,SieveError,type Request,type Result} from "./compiler.js";
export type AdaptiveRequest=Omit<Request,"temporalAudit"|"motion">&{motion:{duration:number;loop?:boolean};rates?:readonly number[];maxMismatch:number;subdivisions?:number};
export type Trial={fps:number;status:"eligible"|"refused";bytes?:number;maxMismatch?:number;code?:string};
export type AdaptiveResult=Result&{trials:Trial[]};
// Select from finite candidate lattices; this is sampled validation, not a continuous proof.
export function compileAdaptive(request:AdaptiveRequest):AdaptiveResult {
 const {rates=[12,18,24,30,48,60],maxMismatch,subdivisions=3,...base}=request;
 if(!rates.length||rates.length>16||rates.some(x=>!Number.isFinite(x)||x<=0||x>240)||!Number.isFinite(maxMismatch)||maxMismatch<0||maxMismatch>1)throw new SieveError("INVALID_INPUT","Invalid adaptive rates or mismatch budget");
 const trials:Trial[]=[];let best:Result|undefined;
 for(const fps of [...new Set(rates)].sort((a,b)=>a-b)){
 try{const result=compile({...base,motion:{...base.motion,fps},temporalAudit:{subdivisions,maxMismatch}});trials.push({fps,status:"eligible",bytes:result.report.bytes,maxMismatch:result.report.temporalAudit!.maxMismatchFraction});if(!best||result.report.bytes<best.report.bytes)best=result;}
 catch(e){if(!(e instanceof SieveError)||!["TEMPORAL_BUDGET","OUTPUT_BUDGET","SAMPLE_BUDGET"].includes(e.code))throw e;trials.push({fps,status:"refused",code:e.code});}}
 if(!best)throw new SieveError("NO_ELIGIBLE_LATTICE","No candidate meets the sampled temporal and resource budgets: "+JSON.stringify(trials));
 return {...best,trials};
}
