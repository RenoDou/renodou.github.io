// 測試用網站：public/ 的複本，加上「加了一行」的線上遊戲頁（來自 sync-research/live/），以及兩個只在測試裡存在的頁面。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SITE = path.join(HERE, '.site');
const LIVE = process.env.LIVE_DIR || path.join(HERE, '../../sync-research/live');

// GAMES.md 裡寫給各遊戲的那一行（測試用的就是這幾行）
export const LINES = {
  'duvet-alarm': '<script src="/account.js" data-game="duvet-alarm" data-keys="blanket-alarm-save-v1" data-score="best" data-home="bottom-left" data-chip="bottom-right"></script>',
  'd-war': '<script src="/account.js" data-game="d-war" data-keys="duvet_defense_v1" data-score="cleared,fluff" data-home="top-left:46" data-chip="top-right:46"></script>',
};
const LIVE2 = process.env.LIVE2_DIR || path.join(HERE, '../../live2');
export const AUTO_GAMES = ['d-maple', 'd-sort', 'd-ludo', 'd-snooze', 'd-doku', 'd-run', 'd-army'];
const addLine = (html, line) => { const i = html.indexOf('</title>') + 8; if (i < 8) throw new Error('no <title>'); return html.slice(0, i) + '\n' + line + html.slice(i); };

export function buildSite() {
  fs.rmSync(SITE, { recursive: true, force: true });
  fs.cpSync(path.join(HERE, '../public'), SITE, { recursive: true });
  for (const slug of Object.keys(LINES)) {
    fs.mkdirSync(path.join(SITE, slug), { recursive: true });
    fs.writeFileSync(path.join(SITE, slug, 'index.html'), addLine(fs.readFileSync(path.join(LIVE, slug + '.html'), 'utf8'), LINES[slug]));
  }
  // 線上遊戲的最新複本，一個字都不改（LIVE2_DIR 是剛從 https://play.suising.com/<slug> 抓的）：由 worker 自動插入 account.js
  for (const slug of AUTO_GAMES) {
    fs.mkdirSync(path.join(SITE, slug), { recursive: true });
    fs.copyFileSync(path.join(LIVE2, slug + '.html'), path.join(SITE, slug, 'index.html'));
  }
  // d-war 的線上最新版（它自己已經接了 account.js）：放在另一個網址，給橫式面板的測試用
  fs.mkdirSync(path.join(SITE, 'd-war-live'), { recursive: true });
  fs.copyFileSync(path.join(LIVE2, 'd-war.html'), path.join(SITE, 'd-war-live', 'index.html'));
  // zc-duvet：把 duvet 改成一行接法（拿掉 SuisingGame）。這個遊戲每 5 秒和關頁時都會存檔，用來驗證「舊頁面把舊進度寫回去」的防護。
  let d = fs.readFileSync(path.join(HERE, '../public/duvet/index.html'), 'utf8');
  const a = d.indexOf('window.SuisingGame={'), b = d.indexOf('if(window.claude&&window.claude.hot&&window.claude.hot.ready)');
  if (a < 0 || b < 0) throw new Error('duvet markers');
  d = d.slice(0, a) + d.slice(b);
  d = d.replace(/<script src="\/start\.js"[^>]*><\/script>\n?/, '');   // 這一頁不要開始畫面
  d = addLine(d, '<script src="/account.js" data-game="zc-duvet" data-keys="blanket-monster-save-v1" data-score="total"></script>');
  fs.mkdirSync(path.join(SITE, 'zc-duvet')); fs.writeFileSync(path.join(SITE, 'zc-duvet/index.html'), d);
  // noscore：沒有分數的小遊戲（按一下 +1，馬上寫 localStorage），用來測「哪一份要留？」。plain：完全沒有留位置的頁面。
  fs.mkdirSync(path.join(SITE, 'noscore'));
  fs.writeFileSync(path.join(SITE, 'noscore/index.html'), '<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>noscore</title>\n' +
    '<script src="/account.js" data-game="noscore" data-keys="noscore-*" data-reward="測試禮物"></script></head><body style="margin:0;background:#F8EFDF"><button id="tap" style="margin:80px 20px;font-size:24px">+1</button><output id="n"></output>\n' +
    '<script>var n=0,gift=0;try{n=JSON.parse(localStorage.getItem("noscore-a")).n||0}catch(e){}var o=document.getElementById("n");o.textContent=n;window.loads=(+sessionStorage.getItem("loads")||0)+1;sessionStorage.setItem("loads",window.loads);' +
    'document.getElementById("tap").addEventListener("click",function(){n++;o.textContent=n;localStorage.setItem("noscore-a",JSON.stringify({n:n}))});addEventListener("suising:reward",function(e){window.gift=(window.gift||0)+1;window.giftGame=e.detail.game});</script></body></html>');
  // autoapi：頁面沒有提到 account.js（所以伺服器會自動插入），但在 body 裡設定了 window.SuisingGame。最後只能剩一種接法。
  fs.mkdirSync(path.join(SITE, 'autoapi'));
  fs.writeFileSync(path.join(SITE, 'autoapi/index.html'), '<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><title>autoapi</title></head><body style="margin:0;background:#F8EFDF"><button id="tap" style="margin:120px 20px;font-size:24px">+1</button>' +
    '<script>var S={total:0};try{S=JSON.parse(localStorage.getItem("autoapi-save"))||S}catch(e){}function save(){localStorage.setItem("autoapi-save",JSON.stringify(S))}save();' +
    'document.getElementById("tap").addEventListener("click",function(){S.total++;save()});window.SuisingGame={game:"autoapi",get:function(){return S},set:function(d){S=d;save()},score:function(d){return d&&d.total||0}};</script></body></html>');
  const games = JSON.parse(fs.readFileSync(path.join(SITE, 'games.json'), 'utf8'));
  // 這幾頁測的是登入和存檔，不要共用的開始畫面擋在前面（"start": false）；自動加開始畫面的行為由線上遊戲那幾組測試負責
  games.push({ slug: 'zc-duvet', title: 'zc-duvet', start: false }, { slug: 'noscore', title: 'noscore', start: false }, { slug: 'autoapi', title: 'autoapi', start: false });
  for (const g of games) if (g.slug in LINES) g.start = false;
  games.push({ slug: 'd-war-live', title: 'd-war-live', start: false });
  if (process.env.NAV === '0') for (const g of games) { g.nav = false; g.sound = false; }   // NAV=0：沒有導覽列和 sound.js 的舊行為
  fs.writeFileSync(path.join(SITE, 'games.json'), JSON.stringify(games));
  return SITE;
}

// Playwright：從 /opt/node-tools 載入；Chromium 在 /opt/pw-browsers/chromium
export async function launch() {
  const { chromium } = createRequire('/opt/node-tools/node_modules/playwright/index.js')('/opt/node-tools/node_modules/playwright/index.js');
  return chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' }).catch(() => chromium.launch());
}
// 測試環境沒有外網：字型直接放掉；Google 登入元件換成假的（按鈕按下去會把 window.__cred 交給 callback）；jsDelivr 只記錄有沒有被請求
export const FAKE_GSI = "window.google={accounts:{id:{initialize:function(c){window.__gsi=c;window.__gsiInits=(window.__gsiInits||0)+1},renderButton:function(box){var b=document.createElement('button');b.type='button';b.id='fake-google';b.textContent='Google 登入（測試）';b.onclick=function(){window.__gsi.callback({credential:window.__cred})};box.appendChild(b)},prompt:function(){}}}};";
export async function wire(ctx, seen = {}) {
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await ctx.route(/accounts\.google\.com\/gsi\/client/, (r) => { seen.gsi = (seen.gsi || 0) + 1; r.fulfill({ contentType: 'text/javascript', body: FAKE_GSI }); });
  await ctx.route(/cdn\.jsdelivr\.net/, (r) => { (seen.cdn = seen.cdn || []).push(r.request().url()); r.fulfill({ contentType: 'text/javascript', body: 'export default {};' }); });
  return seen;
}
