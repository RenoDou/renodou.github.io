import { createRequire } from 'module'; import http from 'http'; import fs from 'fs';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
const srv = http.createServer((q,r)=>{ if(!/^\/(\?|$)/.test(q.url)){r.writeHead(404);r.end();return;} r.writeHead(200,{'content-type':'text/html; charset=utf-8'}); r.end(fs.readFileSync(process.argv[2])); }).listen(46111);
const b = await chromium.launch({ args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:1, hasTouch:true })).newPage(); const errs=[];
p.on('pageerror',e=>errs.push(e.message));
await p.addInitScript(()=>{ localStorage.setItem('blanket-pusher-tut','1'); });
await p.goto('http://localhost:46111/?debug',{waitUntil:'load'}); await p.waitForFunction(()=>window.__pusher,{timeout:120000});
await p.waitForTimeout(5000);
const st=await p.locator('#stage').boundingBox();
for(let i=0;i<12;i++){ await p.mouse.click(st.x+st.width*(.3+.04*i), st.y+st.height*.5); await p.waitForTimeout(700); }
await p.screenshot({path:'a1.png'});
const btns = await p.evaluate(()=>[...document.querySelectorAll('.bottom button, .tray button')].map(x=>x.textContent.trim().slice(0,8)));
for (const name of ['裝備','升級','任務','收藏冊']) { const ok = await p.evaluate(n=>{ const b=[...document.querySelectorAll('button')].find(x=>x.offsetParent && x.textContent.trim().startsWith(n)); if(b){b.click();return true;} return false; },name); await p.waitForTimeout(1200); if(ok) await p.screenshot({path:'sheet-'+(['裝備','升級','任務','收藏冊'].indexOf(name))+'.png'}); await p.evaluate(()=>{ const c=document.getElementById('closeSheet'); c&&c.click(); }); await p.waitForTimeout(500); }
const eq = await p.evaluate(()=>({ EQ: typeof __pusher.EQ, J: typeof __pusher.J, keys: Object.keys(__pusher.EQ||{}).slice(0,30) }));
for (const id of ['xjR','nuke']){ await p.evaluate(i=>{ try{ i==='nuke'?__pusher.forcePenalty(i,0):__pusher.XC.spawn(i);}catch(e){} },id); await p.waitForTimeout(4000); }
console.log(JSON.stringify({btns,eq,errs:errs.slice(0,8)})); await b.close(); srv.close();
