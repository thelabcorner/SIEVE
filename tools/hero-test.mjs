import {chromium} from 'playwright-core';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {PNG} from 'pngjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const path='assets/sieve-hero.svg',svg=readFileSync(path,'utf8');
assert.doesNotMatch(svg,/<(?:script|image|foreignObject|text)\b/i);
assert.match(svg,/<animate\b/);
assert.ok(Buffer.byteLength(svg)<1_000_000);
const executablePath=process.env.CHROME_PATH??['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium','/usr/bin/google-chrome'].find(existsSync);
const browser=await chromium.launch(executablePath?{executablePath,headless:true}:{headless:true});
try{
 const page=await browser.newPage({viewport:{width:960,height:320},deviceScaleFactor:1});
 await page.setContent('<body style="margin:0">'+svg+'</body>');
 await page.evaluate(()=>document.querySelector('svg').pauseAnimations());
 const frames=[];
 for(const t of [.02,1.4,2.8,4.2,5.62]){
 await page.evaluate(t=>document.querySelector('svg').setCurrentTime(t),t);
 const bytes=await page.locator('svg').screenshot();const img=PNG.sync.read(bytes);
 let left=0,right=0;for(let y=0;y<img.height;y++)for(let x=0;x<img.width;x++){const i=(y*img.width+x)*4;if(img.data[i]>80){if(x<480)left++;else right++;}}
 frames.push({t,hash:createHash('sha256').update(bytes).digest('hex'),left,right});if(t===.02)writeFileSync('evidence/hero-preview.png',bytes);
 }
 assert.equal(frames[0].hash,frames.at(-1).hash,'Loop seam');
 assert.equal(new Set(frames.slice(0,4).map(x=>x.hash)).size,4,'Distinct phases');
 assert.equal(new Set(frames.map(x=>x.left)).size,1,'Wordmark stays still');
 assert.ok(frames.every(f=>f.right>4000),'Artwork visible');
 await page.setContent('<body style="margin:0"><img width="960" height="320" src="data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64')+'"></body>');
 await page.locator('img').evaluate(i=>i.decode());
 const a=await page.locator('img').screenshot();await page.waitForTimeout(1000);const b=await page.locator('img').screenshot();assert.notDeepEqual(a,b);
 const result={browser:browser.version(),bytes:Buffer.byteLength(svg),frames,standaloneImagePlayback:true};writeFileSync('evidence/hero-browser.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
}finally{await browser.close();}
