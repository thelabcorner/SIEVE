import http from 'node:http';
import {createReadStream,statSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
const roots=['playground','dist','examples'].map(x=>resolve(x)),types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
const port=Number(process.env.PORT??9298);
http.createServer((req,res)=>{try{const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=resolve('.'+(path==='/'?'/playground/index.html':path));if(!roots.some(r=>file.startsWith(r+sep))||!statSync(file).isFile())throw new Error();res.setHeader('Content-Type',types[extname(file)]??'application/octet-stream');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-store');createReadStream(file).pipe(res);}catch{res.writeHead(404);res.end('Not found');}}).listen(port,'127.0.0.1',()=>console.log('SIEVE playground: http://127.0.0.1:'+port));
