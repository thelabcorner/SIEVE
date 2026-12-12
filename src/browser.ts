import {fields,type Field} from "./fields.js";
const SVG="http://www.w3.org/2000/svg";
const tags=new Set(["svg","g","path","rect","circle","ellipse","line","polyline","polygon","defs","linearGradient","radialGradient","stop","clipPath"]);
const attrs=new Set("xmlns viewBox width height x y x1 x2 y1 y2 cx cy r rx ry fx fy fr d points transform fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset opacity id offset stop-color stop-opacity gradientUnits gradientTransform spreadMethod clip-path clip-rule clipPathUnits preserveAspectRatio".split(" "));
export type SvgSamplingOptions={width:number;height:number;channel?:"alpha"|"luminance"|"darkness"};
// Conservative static SVG profile: no script, event handlers, CSS, fonts, image, use, foreignObject, external references or animation.
export async function sampleSvg(xml:string,o:SvgSamplingOptions):Promise<Field>{
 if(typeof xml!=="string"||xml.length>2_000_000||/<!DOCTYPE|<!ENTITY|<\?/i.test(xml))throw new Error("Unsupported SVG declaration or size");
 if(!Number.isInteger(o.width)||!Number.isInteger(o.height)||o.width<1||o.height<1||o.width*o.height>4_194_304)throw new RangeError("Invalid raster sample dimensions");
 if(o.channel!==undefined&&!["alpha","luminance","darkness"].includes(o.channel))throw new RangeError("Invalid SVG channel");
 const doc=new DOMParser().parseFromString(xml,"image/svg+xml"),root=doc.documentElement;
 if(root.namespaceURI!==SVG||root.localName!=="svg"||doc.querySelector("parsererror"))throw new Error("Invalid SVG");
 const ids=new Set<string>(),refs:string[]=[];
 for(const el of [root,...root.querySelectorAll("*")]){
 if(el.namespaceURI!==SVG||!tags.has(el.localName)||el!==root&&el.localName==="svg")throw new Error("Unsupported SVG element: "+el.localName);
 for(const a of el.attributes){
 if(!attrs.has(a.name)||a.namespaceURI&&a.name!=="xmlns")throw new Error("Unsupported SVG attribute: "+a.name);
 if(a.name==="id"){if(!/^[A-Za-z_][\w.-]*$/.test(a.value)||ids.has(a.value))throw new Error("Invalid or duplicate id");ids.add(a.value);}
 if(/url\s*\(/i.test(a.value)){const m=/^url\(\s*#([A-Za-z_][\w.-]*)\s*\)$/.exec(a.value);if(!m||!["fill","stroke","clip-path"].includes(a.name))throw new Error("External or unsupported SVG reference");refs.push(m[1]);}
 if(/(?:javascript:|data:|https?:|\\)/i.test(a.value)&&a.name!=="xmlns")throw new Error("Unsupported SVG attribute value");
 }
 }
 for(const ref of refs)if(!ids.has(ref))throw new Error("Unresolved SVG reference: "+ref);
 if(!root.hasAttribute("viewBox")){const w=Number(root.getAttribute("width")),h=Number(root.getAttribute("height"));if(!(w>0&&h>0))throw new Error("SVG must have viewBox or numeric dimensions");root.setAttribute("viewBox","0 0 "+w+" "+h);}
 root.setAttribute("width",String(o.width));root.setAttribute("height",String(o.height));
 // Serialize only the validated root; document-level processing instructions are never rendered.
 const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(root)],{type:"image/svg+xml"}));
 try{const image=new Image();image.src=url;await image.decode();const canvas=document.createElement("canvas");canvas.width=o.width;canvas.height=o.height;const ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)throw new Error("Canvas unavailable");ctx.drawImage(image,0,0,o.width,o.height);const rgba=ctx.getImageData(0,0,o.width,o.height).data,out=new Float32Array(o.width*o.height);
 for(let i=0;i<out.length;i++){const j=i*4,alpha=rgba[j+3]/255,l=(.2126*rgba[j]+.7152*rgba[j+1]+.0722*rgba[j+2])/255;out[i]=alpha*(o.channel==="luminance"?l:o.channel==="darkness"?1-l:1);}return fields.image(out,o.width,o.height);
 }finally{URL.revokeObjectURL(url);}
}
