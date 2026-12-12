import {compile,fields} from '/dist/index.js';
let current;
self.onmessage=({data})=>{const {id,type,options,index}=data;try{if(type==='compile'){const candidate=compile({...options,source:fields[options.source]()});current=candidate;self.postMessage({id,type,svg:candidate.svg,report:candidate.report,frame:candidate.frame(0)});}else if(type==='frame'&&current){self.postMessage({id,type,svg:current.frame(index)});}}catch(e){self.postMessage({id,type,error:e.message});}};
