// 測試用網站：ux-build/public 的複本，加兩個只在測試裡存在的頁面（zz-slides：不用寫程式的投影片教學；zz-land：橫式）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SITE = path.join(HERE, '.site');
export const SHOTS = process.env.SHOTS || path.join(HERE, '.shots');   // 截圖放這裡（人工看用）
const GUARD = `['touchstart','touchmove'].forEach(function(t){document.addEventListener(t,function(e){if(e.touches.length>1)e.preventDefault()},{passive:false})});
document.addEventListener('dblclick',function(e){e.preventDefault()},{passive:false});
var lastEnd=0;document.addEventListener('touchend',function(e){var n=Date.now();if(n-lastEnd<350&&!(e.target.closest&&e.target.closest('.panel,.sa-sheet,a,input,textarea,select')))e.preventDefault();lastEnd=n},{passive:false});`;
const page = (slug, hold, extra = '') => `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${slug}</title>
<script src="/account.js" data-game="${slug}" data-keys="${slug}-save"></script>
<script src="/start.js" data-game="${slug}" data-title="棉被測試機" data-tagline="這是測試用的。牠知道，牠不在乎。" data-icon="/icons/duvet-alarm.svg" data-tutorial="#tutorial-data" data-hold="${hold}" ${extra}></script>
<style>*{box-sizing:border-box;margin:0;touch-action:manipulation}html,body{height:100%;touch-action:none}body{background:#F8EFDF;color:#5A3A2E;font-family:sans-serif;display:flex;flex-direction:column;gap:16px;padding:70px 16px 16px}
#score{font-size:40px;font-weight:900;align-self:flex-start;padding:4px 12px}#tap{flex:1;border-radius:22px;border:2.5px dashed #5A3A2E;background:#FFF9EE;font-size:22px}#shop{min-height:48px;border-radius:999px;border:2px solid #5A3A2E;background:#F6A6B5;font-size:16px;font-weight:900}</style></head>
<body><div id="score">0</div><button id="tap">戳這裡</button><button id="shop">商店（0）</button>
<script type="application/json" id="tutorial-data">{"steps":[
 {"text":"這是測試機。\\n三步就教完。"},
 {"text":"上面這個數字是分數。","target":"#score"},
 {"text":"戳一下中間那塊。","target":"#tap","action":"tap"},
 {"text":"再按一下商店。","target":"#shop","action":"tap"},
 {"text":"好了，就這樣。"}
]}</script>
<script>${GUARD}
var n=0,shop=0,keys=0;window.evs=[];
try{n=JSON.parse(localStorage.getItem('${slug}-save')).n||0}catch(e){}
function draw(){document.getElementById('score').textContent=n;document.getElementById('shop').textContent='商店（'+shop+'）'}draw();
document.getElementById('tap').addEventListener('pointerdown',function(e){e.preventDefault();n++;localStorage.setItem('${slug}-save',JSON.stringify({n:n}));draw()});
document.getElementById('shop').addEventListener('click',function(){shop++;draw()});
document.addEventListener('keydown',function(){keys++;window.keys=keys});
['suising:start','suising:tutorial-end'].forEach(function(t){window.addEventListener(t,function(e){window.evs.push([t,e.detail])})});
</script></body></html>`;
export function buildSite() {
  fs.rmSync(SITE, { recursive: true, force: true });
  fs.cpSync(path.join(HERE, '../public'), SITE, { recursive: true });
  for (const [slug, hold, extra] of [['zz-slides', '直式', ''], ['zz-land', '橫式', 'data-skip-if="room"']]) {
    fs.mkdirSync(path.join(SITE, slug)); fs.writeFileSync(path.join(SITE, slug, 'index.html'), page(slug, hold, extra));
  }
  const games = JSON.parse(fs.readFileSync(path.join(SITE, 'games.json'), 'utf8'));
  games.push({ slug: 'zz-slides', title: 'zz-slides' }, { slug: 'zz-land', title: 'zz-land' });
  if (process.env.NAV === '0') for (const g of games) { g.nav = false; g.sound = false; }   // NAV=0：沒有導覽列和 sound.js 的舊行為
  fs.writeFileSync(path.join(SITE, 'games.json'), JSON.stringify(games));
  return SITE;
}
export const FAKE_GSI = "window.google={accounts:{id:{initialize:function(c){window.__gsi=c},renderButton:function(box){var b=document.createElement('button');b.type='button';b.id='fake-google';b.textContent='Google 登入（測試）';b.onclick=function(){window.__gsi.callback({credential:window.__cred})};box.appendChild(b)},prompt:function(){}}}};";
export async function launch() {
  const { chromium } = await import('/opt/node-tools/node_modules/playwright/index.mjs');
  const args = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  return chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }).catch(() => chromium.launch({ args }));
}
export async function device(browser, w = 390, h = 780, fonts = false) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  if (!fonts) await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await ctx.route(/accounts\.google\.com\/gsi\/client/, (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE_GSI }));
  await ctx.addInitScript(() => { window.__ev = []; ['suising:start', 'suising:tutorial-end'].forEach((t) => document.addEventListener(t, (e) => window.__ev.push([t, e.detail]))); });
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  return { ctx, page, errors };
}
