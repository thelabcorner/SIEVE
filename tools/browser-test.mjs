import {chromium} from 'playwright-core';
import {PNG} from 'pngjs';
import {compile,fields} from '../dist/index.js';
import {existsSync,writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
const executablePath=process.env.CHROME_PATH??['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium','/usr/bin/google-chrome'].find(existsSync);
const browser=await chromium.launch(executablePath?{executablePath,headless:true}:{headless:true});
const server=spawn(process.execPath,['tools/server.mjs'],{env:{...process.env,PORT:'9299'},stdio:'pipe'});
let probes=0,failures=[],cases=[];
try{
 await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(new Error('server timeout')),10000);server.stdout.on('data',()=>{clearTimeout(t);resolve()});server.on('exit',()=>{clearTimeout(t);reject(new Error('server exited'))});});
 const page=await browser.newPage({viewport:{width:800,height:600},deviceScaleFactor:1});
 const req={width:96,height:64,cell:{pitch:4,fill:.75},source:fields.sphere(),motion:{duration:1000,fps:8},palette:['transparent','#ffffff']};
 for(const strategy of ['cohorts','frames','auto'])for(const loop of [true,false]){
 const r=compile({...req,strategy,motion:{...req.motion,loop},source:loop?fields.sphere():(_x,_y,t)=>t});
 await page.setContent('<body style="margin:0;background:#000">'+r.svg+'</body>');await page.evaluate(()=>document.querySelector('svg').pauseAnimations());
 for(let k=0;k<=r.report.intervals;k++){
 // Probe inside intervals; finite endpoint separately. Avoid exact browser timing boundaries.
 const t=k===r.report.intervals?1.025:(k+.2)/r.report.intervals;
 await page.evaluate(t=>document.querySelector('svg').setCurrentTime(t),t);
 const img=PNG.sync.read(await page.locator('svg').screenshot({animations:'allow'}));
 let mismatch=0;for(let y=0;y<r.report.rows;y++)for(let x=0;x<r.report.columns;x++){const i=y*r.report.columns+x,j=((y*4+2)*img.width+x*4+2)*4;if((img.data[j]>127)!==Boolean(r.states[k][i]))mismatch++;}
 probes++;if(mismatch)failures.push({strategy,loop,k,mismatch});
 }cases.push({strategy,loop,bytes:r.report.bytes});
 }
 const staticR=compile({...req,width:128,height:128,source:fields.constant(.5),motion:undefined,cell:{pitch:4,fill:1}});
 await page.setContent('<body style="margin:0;background:#000">'+staticR.svg+'</body>');const staticImg=PNG.sync.read(await page.locator('svg').screenshot());
 for(let y=0;y<32;y++)for(let x=0;x<32;x++){const j=((y*4+2)*128+x*4+2)*4;assert.equal(staticImg.data[j]>127,Boolean(staticR.states[0][y*32+x]));}probes++;
 await page.goto('http://127.0.0.1:9299');await page.waitForFunction(()=>document.getElementById('status').textContent.startsWith('Compiled'));
 const adapter=await page.evaluate(async()=>{const {sampleSvg}=await import('/dist/browser.js');const opts={width:16,height:16};const f=await sampleSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="8" height="16" fill="black"/></svg>',opts);let refused=0;for(const s of ['<script/>','<image href="https://example.com/a.png"/>','<rect onload="alert(1)"/>','<rect fill="url(https://example.com/x)"/>'])try{await sampleSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">'+s+'</svg>',opts);}catch{refused++;}return {inside:f(3,3,0,opts),outside:f(13,3,0,opts),refused};});
 assert.deepEqual(adapter,{inside:1,outside:0,refused:4});
 const animated=compile({...req,source:(_x,_y,t)=>t<.5?0:1,motion:{duration:1000,fps:4,loop:true}});
 await page.setContent('<body style="margin:0;background:#000"><img width="96" height="64" src="data:image/svg+xml;base64,'+Buffer.from(animated.svg).toString('base64')+'"></body>');
 await page.locator('img').evaluate(img=>img.decode());const first=PNG.sync.read(await page.locator('img').screenshot()).data;await page.waitForTimeout(550);const second=PNG.sync.read(await page.locator('img').screenshot()).data;
 assert.notDeepEqual(first,second,'standalone image must visibly animate');
 await page.goto('http://127.0.0.1:9299');await page.waitForFunction(()=>document.getElementById('status').textContent.startsWith('Compiled'));await page.getByRole('button',{name:'Pause'}).click();await page.locator('#seek').fill('12');assert.match(await page.locator('#mode').textContent(),/STATIC/);
 mkdirSync('evidence',{recursive:true});await page.screenshot({path:'evidence/playground.png'});
 const evidence={browser:browser.version(),probes,cases,failures,adapter,standaloneImagePlayback:true,playgroundSmoke:true};writeFileSync('evidence/chromium.json',JSON.stringify(evidence,null,2)+'\n');console.log(JSON.stringify(evidence,null,2));assert.equal(failures.length,0,'sampled state mismatches');
}finally{server.kill();await browser.close();}
