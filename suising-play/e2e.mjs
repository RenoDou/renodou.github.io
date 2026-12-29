// 瀏覽器測試（Playwright + 本機假伺服器）。跑法：node --no-warnings e2e.mjs
// 測的是 tests/.site：public/ 的複本，加上「加了一行 script」的線上遊戲頁（duvet-alarm、d-war，來自 sync-research/live/）和測試專用頁。
// 每個「裝置」是一個獨立的瀏覽器 context（各自的 localStorage 和 cookie）。靜態頁面會帶上 public/_headers 的 CSP。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startServer, fakeCredential } from './devserver.mjs';
import { buildSite, launch, wire, LINES } from './tests/fixture.mjs';
// 預設是線上的樣子：每個遊戲頁都有上方導覽列（nav.js）和 sound.js。NAV=0 時測試網站的 games.json 全部寫 "nav": false、"sound": false，
// 用來確認「沒有導覽列」的舊行為（浮動的首頁／帳號按鈕、自己挑角落）沒有壞。
const BAR = process.env.NAV !== '0';
const HERE = import.meta.dirname;
const SHOTS = process.env.SHOTS || '';   // 設了就把自動接上的遊戲各截一張圖，人工看按鈕有沒有蓋到遊戲的介面

const site = buildSite();
const S = await startServer({ root: site, port: 8788, vars: { SAVE_GAP_MS: '0' } });
const B = S.url, db = S.env.DB.raw;
const browser = await launch();
const csp = [];                                   // 任何頁面出現 CSP 違規都算失敗
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(f, what, ms = 8000) { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error('timeout: ' + what); await sleep(100); } }

async function device(opts = {}) {
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 390, height: 780 }, hasTouch: true, isMobile: true, acceptDownloads: true });
  const seen = await wire(ctx);
  const open = async (path, init) => {
    const p = await ctx.newPage(); p.loads = 0; p.errors = []; p.setDefaultTimeout(10000);
    p.on('domcontentloaded', () => { p.loads++; });
    p.on('pageerror', (e) => p.errors.push(e.message));
    p.on('console', (m) => { const t = m.text(); if (/Content Security Policy|Refused to/i.test(t)) csp.push(path + ': ' + t.slice(0, 200)); });
    if (init) await p.addInitScript(init.fn, init.arg);
    await p.goto(B + path, { waitUntil: 'domcontentloaded' });
    await p.evaluate(() => window.SuisingAccount && SuisingAccount.ready);
    return p;
  };
  return { ctx, seen, open, close: () => ctx.close() };
}
// 第一次開頁面前先放一份本機存檔（模擬「以前就在這台裝置玩過」）
const seed = (key, value) => ({ fn: ([k, v]) => { if (!localStorage.getItem('seeded:' + k)) { localStorage.setItem('seeded:' + k, '1'); localStorage.setItem(k, v); } }, arg: [key, JSON.stringify(value)] });
async function signIn(p, claims, { tick = false } = {}) {
  const cred = await fakeCredential(claims);
  if (tick) { await p.evaluate(() => SuisingAccount.open()); await p.check('#sa-mkt-new'); }
  await p.evaluate((c) => SuisingAccount._onCredential(c), cred).catch(() => {});   // 這一步可能觸發重新整理
  await sleep(500);
  await p.waitForLoadState('domcontentloaded');
  await p.evaluate(() => SuisingAccount.ready);
  await sleep(300);
}
const cloud = (sub, game) => { const r = db.prepare('SELECT rev, score, data, prev_data FROM saves WHERE user_id = ? AND game = ?').get(sub, game); return r ? { ...r, data: JSON.parse(r.data), prev: r.prev_data && JSON.parse(r.prev_data) } : null; };
const lsJson = (p, key) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), key);
const dbg = (p) => p.evaluate(() => SuisingAccount._debug());
// 真的點一下畫面（算「有人在玩」），改掉存檔，然後同步
async function playAndSync(p, key, value) {
  await p.mouse.click(5, 300);
  await p.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [key, value]);
  await p.evaluate(() => SuisingAccount.sync());
}
// 模擬「放著沒關的舊分頁」想把自己的舊進度傳上去（沒有人碰畫面）
async function staleUpload(p, key, value) {
  if (value !== undefined) await p.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [key, value]);
  await p.evaluate(() => { window.dispatchEvent(new Event('online')); }).catch(() => {});
  await sleep(900); await p.waitForLoadState('domcontentloaded'); await p.evaluate(() => SuisingAccount.ready); await sleep(300);
}

const tests = [];
const T = (name, f) => tests.push([name, f]);

T('首頁：未登入卡片寫明名額和剩餘數；沒有「首頁」按鈕；深色頁尾在；說明卡蓋在最上層；360 和 430 寬不會橫向溢出', async () => {
  const d = await device({ viewport: { width: 360, height: 740 } });
  const p = await d.open('/');
  await until(() => p.locator('[data-sa-card]').isVisible(), 'card');
  assert.match(await p.textContent('[data-sa-card]'), /不登入也能玩。目前暫時只開放 100 個名額，還剩 \d+ 個。/);
  assert.equal(await p.locator('#sa-home').count(), 0, '首頁不該有「首頁」按鈕');
  const foot = p.locator('footer.site-foot');
  assert.match(await foot.textContent(), /我們致力於打造快速可靠的軟體服務。[\s\S]*法律聲明[\s\S]*使用規則[\s\S]*隱私權說明[\s\S]*Proactive AI SaaS LLC[\s\S]*Sheridan, Wyoming, USA[\s\S]*support@suising\.com[\s\S]*Support@RenoLab\.tv[\s\S]*© 2026 Suising 水星計畫/);
  assert.doesNotMatch(await foot.textContent(), /Bitfinex|更名|投資|Facebook|服務條款/);
  assert.deepEqual(await foot.evaluate((f) => [...f.querySelectorAll('a')].map((a) => a.getAttribute('href'))), ['/privacy', '/privacy', 'mailto:support@suising.com', 'mailto:Support@RenoLab.tv']);
  assert.equal(await p.evaluate(() => document.querySelectorAll('footer').length), 1, '整頁只有一個 <footer>（SEO 工具用它當定位點）'); assert.equal(await p.evaluate(() => document.querySelectorAll('title').length), 1);
  assert.equal(await foot.evaluate((e) => getComputedStyle(e).backgroundColor), 'rgb(11, 12, 16)');
  for (const w of [360, 430]) {
    await p.setViewportSize({ width: w, height: 740 });
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, '橫向溢出 @' + w);
    assert.equal(await foot.evaluate((e) => Math.round(e.getBoundingClientRect().width)), w, '頁尾要滿版');
  }
  // 說明卡和登入面板都要蓋在頁尾上面
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await p.click('#tile-duvet'); await until(() => p.locator('#dim').isVisible(), 'detail card'); await sleep(450);
  assert.equal(await p.evaluate(() => { const r = document.getElementById('c-play').getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).id; }), 'c-play');
  await p.click('#c-back');
  await p.click('[data-sa-card] button'); await until(() => p.locator('#sa-back').isVisible(), 'sheet'); await sleep(350);
  assert.equal(await p.evaluate(() => { const r = document.getElementById('sa-later').getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).id; }), 'sa-later');
  await p.keyboard.press('Escape'); assert.equal(await p.locator('#sa-back').isVisible(), false, 'Esc 可以關面板');
  // 首頁可以上下捲、不能縮放；兩指觸碰被擋掉
  assert.equal(await p.evaluate(() => getComputedStyle(document.body).touchAction), 'pan-y');
  assert.equal(await p.evaluate(() => { const t = (id) => new Touch({ identifier: id, target: document.body, clientX: 50 * id, clientY: 100 }); return document.body.dispatchEvent(new TouchEvent('touchstart', { touches: [t(1), t(2)], cancelable: true, bubbles: true })); }), false);
  assert.equal(await p.evaluate(() => { const t = new Touch({ identifier: 1, target: document.body, clientX: 50, clientY: 100 }); return document.body.dispatchEvent(new TouchEvent('touchstart', { touches: [t], cancelable: true, bubbles: true })); }), true, '單指不受影響');
  assert.deepEqual(p.errors, []); await d.close();
});

T('登入面板：順序、勾選框預設不勾、禮物標籤、可展開的說明、條款連結；登入後面板的開關和三種狀態', async () => {
  const d = await device(); const p = await d.open('/noscore');
  await p.evaluate(() => SuisingAccount.open());
  const kids = (sel) => p.evaluate((sel) => [...document.querySelector(sel).children].map((e) => e.id || e.tagName + ':' + e.className), sel);
  assert.deepEqual(await kids('.sa-sheet'), ['DIV:sa-main', 'DIV:sa-actions']);
  assert.deepEqual(await kids('.sa-main'), ['sa-title', 'P:', 'DIV:sa-box']);                              // 說明這一塊：標題、一句話、名額和同意
  assert.deepEqual(await kids('.sa-actions'), ['sa-google', 'sa-msg', 'sa-terms', 'sa-later']);           // 按鈕這一塊：永遠看得到
  assert.deepEqual(await kids('.sa-box'), ['sa-slots', 'LABEL:sa-check', 'BUTTON:sa-link sa-more', 'P:sa-soft sa-small sa-disc', 'sa-age-note']);
  assert.equal(await p.textContent('#sa-age-note'), '登入限 13 歲以上。未滿 18 歲請不要勾選通知。'); assert.equal(await p.locator('#sa-age').count(), 0, '預設沒有出生年那一步');
  assert.match(await p.textContent('#sa-slots'), /目前暫時只開放 100 個名額，還剩 \d+ 個。/);
  assert.equal(await p.isChecked('#sa-mkt-new'), false, '預設不勾');
  assert.equal((await p.textContent('.sa-check')).trim(), '有新遊戲和好康時通知我勾了送禮物');
  assert.equal(await p.locator('.sa-disc').isVisible(), false, '說明預設收起來');
  await p.click('.sa-more'); assert.equal(await p.textContent('.sa-disc'), '勾選代表你明確同意收到新遊戲與活動通知。沒勾也能登入和存檔；我們仍可能偶爾寄遊戲消息給你，你隨時可以在帳號面板關閉。');
  assert.doesNotMatch(await p.textContent('.sa-sheet'), /Meta|廣告|suising\.com/);
  assert.equal(await p.textContent('#sa-terms'), '登入即表示同意隱私權說明與使用規則，包含收到我們的遊戲與活動消息；可以隨時在帳號面板關閉。');
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.sa-sheet a')].map((a) => a.getAttribute('href'))), ['/privacy']);
  assert.equal(await p.textContent('#sa-later'), '先不要');
  await p.evaluate(() => SuisingAccount.open('remind')); assert.equal(await p.textContent('#sa-title'), '玩到這裡了，要不要把進度存起來？'); assert.equal(await p.textContent('#sa-later'), '先不要，繼續玩');
  await p.click('#sa-later');
  // 沒勾就登入 → notice
  await signIn(p, { sub: 'ui1', email: 'ui1@example.com', given_name: '小安' });
  const state = () => db.prepare("SELECT marketing, marketing_ver FROM users WHERE id='ui1'").get();
  const logN = () => db.prepare("SELECT COUNT(*) n FROM consent_log WHERE user_id='ui1'").get().n;
  assert.equal(state().marketing, 'notice'); assert.equal(state().marketing_ver, '4'); assert.equal(logN(), 1);
  assert.match(await p.getAttribute('[data-sa-slot] button.sa-acct', 'aria-label'), /^帳號：小安（已/, '圓形帳號按鈕：登入後的說明文字');
  assert.equal(await p.textContent('[data-sa-slot] button.sa-acct .sa-av b'), '小', '沒有大頭貼：名字的第一個字'); assert.equal(await p.locator('[data-sa-slot] button.sa-acct .sa-dot').count(), 1, '有狀態點');
  await p.click('[data-sa-slot] button');
  assert.equal(await p.isChecked('#sa-mkt'), true); assert.equal(await p.textContent('#sa-mkt-status'), '依登入說明接收，可隨時關閉');
  assert.equal((await p.textContent('.sa-check:has(#sa-mkt)')).trim(), '接收遊戲與活動消息');
  assert.match(await p.textContent('#sa-reward'), /這個遊戲的禮物：測試禮物（勾選/);
  await p.uncheck('#sa-mkt'); await until(async () => state().marketing === 'off', 'off');
  await until(async () => (await p.textContent('#sa-mkt-status')).startsWith('已關閉'), 'status off'); assert.equal(logN(), 2);
  assert.match(await p.textContent('.sa-toast'), /不會再寄消息給你/);
  await p.check('#sa-mkt'); await until(async () => state().marketing === 'explicit', 'explicit');
  await until(async () => (await p.textContent('#sa-mkt-status')) === '你已勾選同意', 'status explicit'); assert.equal(logN(), 3);
  // 這時才領到禮物（一次），面板顯示已送出
  await until(() => p.evaluate(() => window.gift === 1), 'gift'); assert.equal(await p.evaluate(() => window.giftGame), 'noscore');
  await p.evaluate(() => SuisingAccount.open()); assert.match(await p.textContent('#sa-reward'), /已經送出/);
  assert.equal(await p.getAttribute('#sa-export', 'href'), '/api/me/export');
  await p.keyboard.press('Escape');
  // 另一台裝置：同一個帳號（已經是明確同意）不會再領一次
  const d2 = await device(); const p2 = await d2.open('/noscore');
  await signIn(p2, { sub: 'ui1', email: 'ui1@example.com' }); await sleep(600);
  assert.equal(await p2.evaluate(() => window.gift), 0); assert.equal(db.prepare("SELECT COUNT(*) n FROM rewards WHERE user_id='ui1'").get().n, 1);
  // 登入時就勾 → 一開始就是 explicit，馬上領到禮物
  const d3 = await device(); const p3 = await d3.open('/noscore');
  await signIn(p3, { sub: 'ui2', email: 'ui2@example.com' }, { tick: true });
  assert.equal(db.prepare("SELECT marketing FROM users WHERE id='ui2'").get().marketing, 'explicit');
  await until(() => p3.evaluate(() => window.gift === 1), 'gift at sign-in');
  // 沒有寫 data-reward 的一行接法遊戲不會去領（不浪費領取資格）
  const p4 = await d3.open('/duvet-alarm'); await sleep(700);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM rewards WHERE user_id='ui2' AND game='duvet-alarm'").get().n, 0);
  await d.close(); await d2.close(); await d3.close();
});

T('名額滿了：面板和首頁卡片都寫清楚；Google 用戶端 ID 沒設定時不顯示登入（首頁按鈕仍在）', async () => {
  const full = await startServer({ root: site, port: 8789, vars: { USER_CAP: '3' } });
  full.env.DB.raw.exec("UPDATE meta SET v = 3 WHERE k = 'users'");
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 } }); await wire(ctx);
  const p = await ctx.newPage(); await p.goto(full.url + '/', { waitUntil: 'domcontentloaded' }); await p.evaluate(() => SuisingAccount.ready);
  await until(() => p.locator('[data-sa-card]').isVisible(), 'card');
  assert.match(await p.textContent('[data-sa-card]'), /目前 3 個名額已滿/);
  await p.click('[data-sa-card] button'); assert.match(await p.textContent('#sa-slots'), /目前暫時只開放 3 個名額，已經滿了。之前登入過的人仍然可以登入。/);
  await p.goto(full.url + '/noscore', { waitUntil: 'domcontentloaded' }); await p.evaluate(() => SuisingAccount.ready);
  await sleep(1300); await p.click('#tap');   // 要有進度才會問
  await p.click('#sa-home'); assert.match(await p.textContent('#sa-home-full'), /已經滿了/); assert.equal(await p.locator('#sa-home-go').count(), 1); assert.equal(await p.locator('#sa-home-stay').count(), 1);
  await ctx.close(); await full.close();

  const off = await startServer({ root: site, port: 8790, vars: { GOOGLE_CLIENT_ID: '' } });
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 780 } }); const seenOff = await wire(ctx2);
  const q = await ctx2.newPage(); await q.goto(off.url + '/', { waitUntil: 'domcontentloaded' });
  assert.equal(await q.evaluate(() => SuisingAccount.ready), false); assert.equal(await q.locator('[data-sa-card]').isVisible(), false);
  // 登入功能關閉：圓形帳號按鈕照樣在（首頁：頁面右上角），按了是「進度存在這台裝置」的說明，沒有 Google 按鈕
  assert.equal(await q.locator('button.sa-acct').count(), 1); assert.equal(await q.getAttribute('button.sa-acct', 'data-state'), 'off');
  await q.click('button.sa-acct'); assert.equal(await q.textContent('#sa-title'), '進度會自動存在這台裝置'); assert.match(await q.textContent('#sa-local-note'), /還沒開放/);
  assert.equal(await q.locator('#sa-google').count(), 0); assert.equal(seenOff.gsi || 0, 0, '沒有載入 Google 登入元件');
  await q.click('#sa-local-close'); assert.equal(await q.locator('#sa-back').isVisible(), false);
  await q.goto(off.url + '/duvet?start=play', { waitUntil: 'domcontentloaded' }); await q.waitForFunction(() => window.SuisingAccount); await q.evaluate(() => SuisingAccount.ready);
  await q.waitForSelector('[data-sa-slot] button.sa-acct[data-state="off"]');   // 登入功能關閉時帳號按鈕還在（按了是說明）；沒有導覽列時要等它挑好角落
  assert.equal(await q.locator('[data-sa-slot] button.sa-acct[data-state="off"]').count(), 1); assert.equal(await q.locator('button.sa-acct.can').count(), 0); assert.equal(await q.locator('#sa-home').count(), 1);
  await q.click('#sa-home'); await q.waitForURL(off.url + '/'); assert.equal(await q.locator('#sa-back').isVisible(), false, '直接回首頁，不問');
  await ctx2.close(); await off.close();
});

T('「首頁」按鈕：API 連不上時照樣出現、按了直接回首頁', async () => {
  const d = await device(); await d.ctx.route('**/api/**', (r) => r.abort());
  const p = await d.ctx.newPage(); await p.goto(B + '/noscore', { waitUntil: 'domcontentloaded' });
  assert.equal(await p.evaluate(() => SuisingAccount.ready), false);
  assert.equal((await p.textContent('#sa-home')).trim(), '首頁'); assert.equal(await p.getAttribute('#sa-home', 'aria-label'), '返回首頁');
  const box = await p.locator('#sa-home').boundingBox();
  if (BAR) { assert.equal(await p.locator('#sn-bar #sa-home').count(), 1, '首頁按鈕在導覽列裡'); assert.ok(box.x < 20 && box.y < 20 && box.height >= 26, '導覽列的左邊'); assert.equal(await p.locator('.sa-float').count(), 0); }
  else assert.ok(box.height >= 40 && box.x < 20 && box.y < 20, '左上角、至少 40px 高');
  await p.click('#tap'); await p.click('#sa-home'); await p.waitForURL(B + '/');
  await d.close();
});

T('「首頁」按鈕：未登入會問要不要存；繼續玩／直接回首頁（存檔不動）／登入並保存（伺服器有存檔後才回首頁）', async () => {
  const d = await device(); const p = await d.open('/noscore');
  await p.click('#sa-home'); await p.waitForURL(B + '/');   // 還沒有任何進度：不問，直接回首頁
  await p.goto(B + '/noscore', { waitUntil: 'domcontentloaded' }); await p.evaluate(() => SuisingAccount.ready);
  await sleep(1300); await p.click('#tap'); await p.click('#tap'); await p.click('#tap');   // 開頁面一秒之後的操作才算「有人在玩」
  await p.click('#sa-home');
  assert.equal(await p.textContent('#sa-title'), '要回首頁了，進度要存起來嗎？');
  assert.match(await p.textContent('.sa-sheet'), /現在的進度只存在這台裝置的瀏覽器裡。登入後會另外保存一份，換手機也拿得回來。/);
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.sa-sheet .sa-btn')].map((b) => b.textContent)), ['登入並保存', '不用，直接回首頁', '繼續玩']);
  await p.click('#sa-home-stay'); assert.equal(await p.locator('#sa-back').isVisible(), false); assert.equal(p.url(), B + '/noscore');
  await p.click('#tap'); assert.equal(await p.textContent('#n'), '4', '關掉面板後遊戲照常');
  await p.click('#sa-home'); await p.keyboard.press('Escape'); assert.equal(await p.locator('#sa-back').isVisible(), false);
  await p.click('#sa-home'); await p.click('#sa-home-go'); await p.waitForURL(B + '/');
  assert.deepEqual(await lsJson(p, 'noscore-a'), { n: 4 }, '本機存檔沒被動到'); assert.equal(db.prepare("SELECT COUNT(*) n FROM saves WHERE game='noscore' AND data LIKE '%\\\"n\\\\\":4%'").get().n, 0);
  // 登入並保存
  await p.goto(B + '/noscore', { waitUntil: 'domcontentloaded' }); await p.evaluate(() => SuisingAccount.ready);
  await p.click('#sa-home'); await p.click('#sa-home-login');
  assert.equal(await p.textContent('#sa-title'), '登入並保存'); assert.equal(await p.locator('#sa-mkt-new').count(), 1); assert.equal(await p.locator('#sa-terms').count(), 1); assert.equal(await p.locator('#sa-slots').count(), 1);
  await until(() => p.locator('#fake-google').count(), 'google button');
  await p.evaluate((c) => { window.__cred = c; }, await fakeCredential({ sub: 'home1', email: 'home1@example.com', given_name: '阿家' }));
  await p.click('#fake-google'); await p.waitForURL(B + '/');
  assert.deepEqual(JSON.parse(cloud('home1', 'noscore').data.ls['noscore-a']), { n: 4 });
  // 已登入：按「首頁」會先上傳再走
  await p.goto(B + '/noscore', { waitUntil: 'domcontentloaded' }); await p.evaluate(() => SuisingAccount.ready);
  await p.click('#tap'); await p.click('#sa-home');
  await until(() => p.locator('.sa-toast').count(), 'toast'); assert.equal(await p.textContent('.sa-toast'), '存好了。');
  await p.waitForURL(B + '/'); assert.deepEqual(JSON.parse(cloud('home1', 'noscore').data.ls['noscore-a']), { n: 5 });
  await d.close();
});

T('一行接法 × 線上的 duvet-alarm：本機進度 → 登入 → 第二台裝置登入後剛好重新整理一次拿到進度，不會一直重新整理；舊分頁蓋不掉新進度', async () => {
  const KEY = 'blanket-alarm-save-v1', me = { sub: 'al1', email: 'al1@example.com', given_name: 'Al' };
  const A = await device(); const pa = await A.open('/duvet-alarm', seed(KEY, { best: 333, ts: 1 }));
  assert.equal(await pa.textContent('#best'), '11:33');
  if (BAR) { assert.equal(await pa.locator('#sn-bar [data-sa-slot] button').count(), 1, '帳號按鈕在導覽列裡'); assert.equal(await pa.locator('.sa-float').count(), 0, '沒有浮動的按鈕'); }
  else assert.equal(await pa.locator('.sa-float [data-sa-slot] button').count(), 1, '沒有留位置的遊戲：帳號按鈕浮在角落');
  await signIn(pa, me);
  assert.equal(pa.loads, 1, '只有本機有進度：上傳，不用重新整理');
  assert.equal(JSON.parse(cloud('al1', 'duvet-alarm').data.ls[KEY]).best, 333); assert.equal(cloud('al1', 'duvet-alarm').score, 333); assert.equal(cloud('al1', 'duvet-alarm').rev, 1);

  const Bd = await device(); const pb = await Bd.open('/duvet-alarm');
  assert.equal(await pb.textContent('#best'), '-');
  await signIn(pb, me);
  assert.equal(await pb.textContent('#best'), '11:33', '第二台裝置拿到進度');
  assert.equal(pb.loads, 2, '剛好重新整理一次');
  assert.match(await pb.textContent('.sa-toast'), /已載入你之前保存的進度/);
  await sleep(2500); assert.equal(pb.loads, 2, '沒有再重新整理');
  await pb.reload({ waitUntil: 'domcontentloaded' }); await pb.evaluate(() => SuisingAccount.ready); await sleep(800);
  assert.equal(pb.loads, 3, '手動重新整理後也不會多跳一次'); assert.equal(cloud('al1', 'duvet-alarm').rev, 1, '沒有多餘的上傳');
  assert.equal((await dbg(pb)).state, 'idle');

  // B 玩出新紀錄；A 那個沒關的舊分頁（沒人碰）想上傳舊的
  await playAndSync(pb, KEY, { best: 500, ts: 2 });
  assert.equal(cloud('al1', 'duvet-alarm').rev, 2); assert.equal(JSON.parse(cloud('al1', 'duvet-alarm').data.ls[KEY]).best, 500);
  await staleUpload(pa, KEY, { best: 333, ts: 3 });
  assert.equal(JSON.parse(cloud('al1', 'duvet-alarm').data.ls[KEY]).best, 500, '舊分頁沒有蓋掉雲端的新進度'); assert.equal(cloud('al1', 'duvet-alarm').rev, 2);
  assert.equal(await pa.textContent('#best'), '14:20', '舊分頁改用雲端那份'); assert.equal(pa.loads, 2);
  assert.ok((await lsJson(pa, 'suising-backup:duvet-alarm')).snap.ls[KEY].includes('333'), '被換掉的本機那份留有備份');
  assert.deepEqual(pa.errors.concat(pb.errors), []);
  await A.close(); await Bd.close();
});

T('一行接法 × 線上的 d-war（橫式）：進度跟著帳號走，剛好重新整理一次；分數取 cleared 的星星總和', async () => {
  const KEY = 'duvet_defense_v1', me = { sub: 'dw1', email: 'dw1@example.com' }, vp = { viewport: { width: 780, height: 390 } };
  const A = await device(vp); const pa = await A.open('/d-war', seed(KEY, { fluff: 777, cleared: { 1: 3, 2: 2 }, ts: 1 }));
  assert.equal(await pa.textContent('#fluffNum'), '777');
  await signIn(pa, me);
  assert.equal(cloud('dw1', 'd-war').score, 5); assert.equal(pa.loads, 1);
  const Bd = await device(vp); const pb = await Bd.open('/d-war');
  assert.equal(await pb.textContent('#fluffNum'), '0');
  await signIn(pb, me);
  assert.equal(await pb.textContent('#fluffNum'), '777'); assert.equal(pb.loads, 2);
  assert.equal(await pb.locator('#stageList > *').nth(2).evaluate((e) => /lock|鎖/.test(e.className + e.textContent) && !/過了才會響/.test(e.textContent) ? 'locked' : e.textContent.includes('過了才會響') ? 'locked' : 'open'), 'open', '第三關解鎖了');
  await sleep(2000); assert.equal(pb.loads, 2); assert.equal(cloud('dw1', 'd-war').rev, 1);
  // d-war 自己有「回遊樂場」連結：不會再多一顆首頁按鈕；帳號按鈕沒有蓋到下方的操作按鈕
  if (BAR) {   // 有導覽列：首頁和帳號按鈕都在導覽列（橫式＝右邊的直條）裡；遊戲自己的「回遊樂場」備援連結被收掉
    assert.equal(await pb.locator('#sn-bar #sa-home').count(), 1); assert.equal(await pb.locator('#sa-home').count(), 1); assert.equal(await pb.locator('a.home[href="/"]').isVisible(), false);
    assert.equal(await pb.locator('#sn-bar [data-sa-slot] button').count(), 1); assert.equal(await pb.locator('.sa-float').count(), 0);
    const bar = await pb.locator('#sn-bar').boundingBox(), dock = await pb.locator('.dock').boundingBox(), big = await pb.locator('#bigBtn').boundingBox();
    for (const r of [dock, big]) assert.ok(r.x + r.width <= bar.x + 0.5 || r.y + r.height <= bar.y + 0.5 || r.y >= bar.y + bar.height - 0.5, '導覽列沒有蓋到下方按鈕');
  } else {
  assert.equal(await pb.locator('#sa-home').count(), 0); assert.equal(await pb.locator('a.home[href="/"]').count(), 1);
  const cb = await pb.locator('.sa-float [data-sa-slot]').boundingBox(), dock = await pb.locator('.dock').boundingBox(), big = await pb.locator('#bigBtn').boundingBox();
  assert.ok(cb.y + cb.height < dock.y && cb.y + cb.height < big.y, '帳號按鈕沒有蓋到下方按鈕');
  }
  assert.deepEqual(pa.errors.concat(pb.errors), []);
  await A.close(); await Bd.close();
});

T('一行接法 × 會在關頁時存檔的遊戲（zc-duvet）：關頁時的舊存檔蓋不掉雲端進度；重置不會被還原；舊分頁蓋不掉', async () => {
  const KEY = 'blanket-monster-save-v1', me = { sub: 'zc1', email: 'zc1@example.com' };
  const big = { e: 5200, total: 60000, taps: 39, tapLvl: 1, g: [5, 3, 1, 0, 0, 0, 0, 0, 0, 0], stage: 3, t: 100, nextEv: 4000, ts: Date.now() };
  const A = await device(); const pa = await A.open('/zc-duvet', seed(KEY, big));
  await signIn(pa, me);
  assert.ok(JSON.parse(cloud('zc1', 'zc-duvet').data.ls[KEY]).total >= 60000);
  const Bd = await device(); const pb = await Bd.open('/zc-duvet');
  await sleep(5600);                                           // 遊戲自己每 5 秒存一次：這時 B 已經有一份「沒人玩過的起始存檔」
  assert.ok((await lsJson(pb, KEY)).total < 100);
  await signIn(pb, me);
  assert.equal(pb.loads, 2, '剛好重新整理一次');
  assert.ok((await lsJson(pb, KEY)).total >= 60000, '關頁時遊戲把舊進度寫回去，也沒有蓋掉雲端那份');
  assert.notEqual(await pb.textContent('#stageName'), '一坨棉被');
  await sleep(5600); assert.equal(pb.loads, 2, '遊戲繼續自己存檔也不會再重新整理'); assert.ok((await lsJson(pb, KEY)).total >= 60000);
  assert.ok(JSON.parse(cloud('zc1', 'zc-duvet').data.ls[KEY]).total >= 60000);

  // B 按「重新開始」（按兩次確認）
  await until(async () => { for (const b of await pb.locator('.tabs button').all()) { await b.click(); if (await pb.locator('#reset').count()) return true; } return false; }, 'reset button');
  await pb.locator('#reset').scrollIntoViewIfNeeded(); await pb.click('#reset'); await pb.click('#reset');
  await sleep(5600);                                           // 遊戲把歸零後的狀態寫回 localStorage
  await pb.evaluate(() => SuisingAccount.sync());
  const afterReset = cloud('zc1', 'zc-duvet');
  assert.ok(JSON.parse(afterReset.data.ls[KEY]).total < 1000, '歸零後的進度傳上去了'); assert.ok(JSON.parse(afterReset.prev.ls[KEY]).total >= 60000, '伺服器留著歸零前那份');
  await pb.reload({ waitUntil: 'domcontentloaded' }); await pb.evaluate(() => SuisingAccount.ready); await sleep(800);
  assert.ok((await lsJson(pb, KEY)).total < 1000, '重新整理後重置沒有被還原'); assert.equal(pb.loads, 3);
  // A 還開著、記憶體裡是 60000 的舊進度，而且每 5 秒寫一次 localStorage
  await sleep(1000); await staleUpload(pa);
  assert.ok(JSON.parse(cloud('zc1', 'zc-duvet').data.ls[KEY]).total < 1000, '舊分頁沒有把重置蓋回去');
  assert.equal(pa.loads, 2); assert.ok((await lsJson(pa, KEY)).total < 1000, '舊分頁跟上了重置後的進度');
  await sleep(5600); assert.equal(pa.loads, 2); assert.ok(JSON.parse(cloud('zc1', 'zc-duvet').data.ls[KEY]).total < 1000);
  assert.deepEqual(pa.errors.concat(pb.errors), []);
  await A.close(); await Bd.close();
});

T('進階接法 × duvet（SuisingGame）：舊的本機存檔照樣能用；第二台裝置不用重新整理就拿到進度；禮物＝一小時產量；首頁按鈕；清單可以用手指捲', async () => {
  const KEY = 'blanket-monster-save-v1', me = { sub: 'dv1', email: 'dv1@example.com', given_name: 'Amy' };
  const big = { e: 5200, total: 60000, taps: 39, tapLvl: 1, g: [5, 3, 1, 0, 0, 0, 0, 0, 0, 0], stage: 3, t: 100, nextEv: 4000, ts: Date.now() };
  const A = await device(); const pa = await A.open('/duvet?start=play', seed(KEY, big));
  assert.notEqual(await pa.textContent('#stageName'), '一坨棉被', '原本的 localStorage 存檔照樣讀得到');
  assert.equal(await pa.locator('[data-sa-home] #sa-home').count(), 1); assert.equal(await pa.locator('.sa-float').count(), 0, 'duvet 的按鈕放在自己的頂列，不浮動');
  const perSec = await pa.evaluate(() => basePerSec()); assert.ok(perSec > 0);   // 送禮前的每秒產量
  await pa.evaluate(() => { window.__toasts = []; new MutationObserver(() => window.__toasts.push(document.getElementById('toast').textContent)).observe(document.getElementById('toast'), { childList: true, characterData: true, subtree: true }); });
  await signIn(pa, me, { tick: true });
  assert.equal(pa.loads, 1); assert.ok(cloud('dv1', 'duvet').data.total >= 60000); assert.ok(cloud('dv1', 'duvet').score >= 60000);
  // 禮物：勾了同意 → 一小時產量，只有一次
  await until(() => pa.evaluate(() => window.__toasts.some((t) => /謝啦。這一小時算我送你的。/.test(t))), 'gift toast');
  assert.equal(db.prepare("SELECT COUNT(*) n FROM rewards WHERE user_id='dv1' AND game='duvet'").get().n, 1);
  assert.ok(await pa.evaluate(() => S.e) >= 5200 + perSec * 3600 - 1, '能量多了一小時的產量');
  await pa.evaluate(() => SuisingAccount.sync());
  const afterGift = cloud('dv1', 'duvet').data.total;
  await pa.reload({ waitUntil: 'domcontentloaded' }); await pa.waitForFunction(() => window.SuisingAccount);   // 網址還帶著 ?start=play await pa.evaluate(() => SuisingAccount.ready); await sleep(800);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM rewards WHERE user_id='dv1'").get().n, 1); assert.ok(await pa.evaluate(() => S.total) < afterGift + perSec * 600, '重新整理不會再送一次');

  const Bd = await device(); const pb = await Bd.open('/duvet?start=play');
  await pb.waitForFunction(() => window.SuisingAccount);
  assert.equal(await pb.textContent('#stageName'), '一坨棉被');
  await signIn(pb, me);
  assert.equal(pb.loads, 1, '進階接法：不用重新整理'); assert.ok(await pb.evaluate(() => S.total) >= afterGift - 1); assert.notEqual(await pb.textContent('#stageName'), '一坨棉被');
  assert.match(await pb.textContent('.sa-toast'), /已載入你之前保存的進度/);
  await sleep(700); assert.doesNotMatch(await pb.textContent('#toast'), /謝啦/, '第二台裝置不會再領一次禮物');
  // 舊分頁（A，沒人碰）想上傳：被擋下並改用新的
  await pb.mouse.click(195, 300); await pb.evaluate(() => { S.total += 1e6; S.e += 1e6; save(); return SuisingAccount.sync(); });
  const top = cloud('dv1', 'duvet'); assert.ok(top.data.total >= 1e6);
  await staleUpload(pa);
  assert.ok(cloud('dv1', 'duvet').data.total >= top.data.total, '舊分頁沒有蓋掉新進度'); assert.ok(await pa.evaluate(() => S.total) >= 1e6, '舊分頁直接換成新進度'); assert.equal(pa.loads, 2);
  // 清單可以用手指上下捲；整頁不能縮放；兩指觸碰被擋掉
  assert.equal(await pb.evaluate(() => getComputedStyle(document.body).touchAction), 'none');
  assert.equal(await pb.evaluate(() => getComputedStyle(document.querySelector('.panel button')).touchAction), 'pan-y');
  const panel = await pb.locator('#panel').boundingBox(), cdp = await pb.context().newCDPSession(pb);
  assert.ok(await pb.evaluate(() => { const e = document.getElementById('panel'); return e.scrollHeight > e.clientHeight + 40; }), '清單內容要比框高才測得出來');
  const swipe = async (y0, y1) => {   // 用 CDP 送出真的觸控事件：按下、往上拖、放開
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: y0 }] });
    for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y: y0 + ((y1 - y0) * i) / 10 }] }); await sleep(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(300);
  };
  const scrollTop = () => pb.evaluate(() => document.getElementById('panel').scrollTop);
  await swipe(panel.y + panel.height - 40, panel.y + 30);
  assert.ok(await scrollTop() > 60, '手指在清單上往上滑，清單有捲動');
  // 對照組：把清單也設成 touch-action:none 就捲不動（確認這個測試真的測得到 touch-action）
  await pb.evaluate(() => { document.getElementById('panel').scrollTop = 0; });
  const st = await pb.addStyleTag({ content: '.panel,.panel *{touch-action:none!important}' });
  await swipe(panel.y + panel.height - 40, panel.y + 30); assert.equal(await scrollTop(), 0, '對照組：touch-action:none 時捲不動');
  await st.evaluate((e) => e.remove());
  assert.equal(await pb.evaluate(() => { const t = (id) => new Touch({ identifier: id, target: document.body, clientX: 60 * id, clientY: 300 }); return document.body.dispatchEvent(new TouchEvent('touchmove', { touches: [t(1), t(2)], cancelable: true, bubbles: true })); }), false, '兩指觸碰被擋掉');
  const before = await pb.evaluate(() => S.taps);
  const sc = await pb.locator('#scene').boundingBox(), sx = sc.x + sc.width / 2, sy = sc.y + sc.height * 0.4;
  await pb.touchscreen.tap(sx, sy); await pb.touchscreen.tap(sx + 10, sy); await pb.touchscreen.tap(sx, sy);
  assert.equal(await pb.evaluate(() => S.taps), before + 3, '連點照常算');
  // 已登入按首頁：上傳後回首頁
  const rev = cloud('dv1', 'duvet').rev;
  await pb.click('#sa-home'); await pb.waitForURL(B + '/'); assert.ok(cloud('dv1', 'duvet').rev > rev, '離開前上傳了');
  assert.deepEqual(pa.errors.concat(pb.errors), []);
  await A.close(); await Bd.close();
});

T('兩邊都有進度、沒有分數：出現「哪一份要留？」，兩份的摘要都在；選哪一份另一份都還原得回來；先不要決定不會動任何東西', async () => {
  const me = { sub: 'fk1', email: 'fk1@example.com' }, n = (p) => p.textContent('#n');
  const tap = async (p, k) => { await sleep(1300); for (let i = 0; i < k; i++) await p.click('#tap'); };   // 開頁面後的第一秒不算「有人在玩」
  const cloudN = () => JSON.parse(cloud('fk1', 'noscore').data.ls['noscore-a']).n;
  const A = await device(); const pa = await A.open('/noscore'); await tap(pa, 5); await signIn(pa, me); assert.equal(cloudN(), 5);
  if (BAR) { assert.equal(await pa.locator('#sn-bar [data-sa-slot] button').count(), 1); assert.equal(await pa.locator('#sn-bar #sa-home').count(), 1); assert.equal(await pa.locator('.sa-float').count(), 0); }
  else { assert.equal(await pa.locator('.sa-float.top-right [data-sa-slot] button').count(), 1); assert.equal(await pa.locator('.sa-float.top-left #sa-home').count(), 1); }

  // B：選帳號裡的 → 重新整理一次；本機那份可以還原
  const Bd = await device(); const pb = await Bd.open('/noscore'); await tap(pb, 2);
  await pb.evaluate(async (c) => { SuisingAccount._onCredential(c); }, await fakeCredential(me));
  await until(() => pb.locator('#sa-pick-cloud').isVisible(), 'fork sheet');
  assert.equal(await pb.textContent('#sa-title'), '哪一份要留？');
  assert.match(await pb.textContent('#sa-fork-cloud'), /帳號裡的進度上次遊玩：今天 \d\d:\d\d/); assert.match(await pb.textContent('#sa-fork-local'), /這台裝置的進度上次遊玩：今天 \d\d:\d\d/);
  assert.match(await pb.textContent('.sa-sheet'), /沒被選到的那一份會先留著/);
  assert.equal(cloudN(), 5); assert.equal(await n(pb), '2', '還沒選之前兩邊都不動');
  await pb.click('#sa-pick-cloud'); await sleep(700); await pb.evaluate(() => SuisingAccount.ready);
  assert.equal(await n(pb), '5'); assert.equal(pb.loads, 2); assert.equal(cloudN(), 5);
  await pb.click('[data-sa-slot] button'); await pb.click('#sa-restore'); assert.match(await pb.textContent('#sa-restore'), /再按一次確認還原/); await pb.click('#sa-restore');
  await sleep(700); await pb.evaluate(() => SuisingAccount.ready); await sleep(400);
  assert.equal(await n(pb), '2', '本機那份還原回來了'); assert.equal(pb.loads, 3);
  await until(async () => cloudN() === 2, 'restored copy uploaded'); assert.equal((await lsJson(pb, 'suising-backup:noscore')).snap.ls['noscore-a'], '{"n":5}', '被換下來的變成新的備份');

  // C：選這台裝置的 → 不重新整理；伺服器留著被蓋掉的那份，可以還原
  const C = await device(); const pc = await C.open('/noscore'); await tap(pc, 3);
  await pc.evaluate(async (c) => { SuisingAccount._onCredential(c); }, await fakeCredential(me));
  await until(() => pc.locator('#sa-pick-local').isVisible(), 'fork sheet C'); await pc.click('#sa-pick-local');
  await until(async () => cloudN() === 3, 'local wins'); assert.equal(pc.loads, 1); assert.equal(JSON.parse(cloud('fk1', 'noscore').prev.ls['noscore-a']).n, 2);
  await pc.reload({ waitUntil: 'domcontentloaded' }); await pc.evaluate(() => SuisingAccount.ready); await sleep(500);
  await pc.click('[data-sa-slot] button'); await pc.click('#sa-restore'); await pc.click('#sa-restore');
  await sleep(900); await pc.evaluate(() => SuisingAccount.ready);
  assert.equal(await n(pc), '2', '伺服器上的上一份還原回來了'); assert.equal(cloudN(), 2); assert.equal(JSON.parse(cloud('fk1', 'noscore').prev.ls['noscore-a']).n, 3);

  // D：先不要決定
  const D = await device(); const pd = await D.open('/noscore'); await tap(pd, 1);
  await pd.evaluate(async (c) => { SuisingAccount._onCredential(c); }, await fakeCredential(me));
  await until(() => pd.locator('#sa-pick-later').isVisible(), 'fork sheet D'); await pd.click('#sa-pick-later');
  assert.equal(await pd.locator('#sa-back').isVisible(), false); await tap(pd, 1); assert.equal(await n(pd), '2', '面板關掉後遊戲照常');
  await pd.evaluate(() => window.dispatchEvent(new Event('online'))); await sleep(500);
  assert.equal(cloudN(), 2); assert.equal(pd.loads, 1); assert.equal((await dbg(pd)).state, 'paused');
  await pd.reload({ waitUntil: 'domcontentloaded' }); await until(() => pd.locator('#sa-pick-later').isVisible(), '下次開頁面會再問');
  for (const d of [A, Bd, C, D]) await d.close();
});

T('管理頁：只有遊樂場的登入狀態（cookie）看不到任何東西；非管理者被拒；管理者登入後有三種狀態、每個遊戲一欄、伺服器產生的 CSV', async () => {
  const d = await device({ viewport: { width: 1200, height: 800 } });
  // 準備幾個人
  const home = await d.open('/');
  for (const [i, tick] of [[1, true], [2, false], [3, false], [4, true]]) {
    const dd = await device(); const pp = await dd.open('/noscore'); await signIn(pp, { sub: 'ad' + i, email: 'ad' + i + '@example.com', given_name: i === 1 ? '=1+1' : '玩家' + i }, { tick });
    if (i === 3) { await pp.click('[data-sa-slot] button'); await pp.uncheck('#sa-mkt'); await sleep(300); }
    await dd.close();
  }
  // 管理者先在遊樂場登入（有 cookie），再開管理頁：照樣要重新登入
  await signIn(home, { sub: 'boss', email: 'boss@example.com', given_name: '老闆' });
  const p = await d.open('/admin');
  await until(() => p.locator('#fake-google').count(), 'admin login button');
  assert.match(await p.textContent('#state'), /這一頁只有管理者看得到/); assert.equal(await p.locator('#board').isVisible(), false);
  assert.equal(await p.evaluate(() => fetch('/api/admin/users', { credentials: 'same-origin' }).then((r) => r.status)), 401, '帶著管理者的 cookie 直接打 API 也是 401');
  // 管理頁也有右上角的圓形帳號按鈕（account.js），但它不會在這一頁放第二顆 Google 登入按鈕，也不碰 Google 登入元件的設定
  await p.waitForSelector('header [data-sa-slot] button.sa-acct.in'); assert.equal(await p.locator('button.sa-acct').count(), 1, '管理頁：帳號按鈕在頁首留的位置裡，只有一顆'); assert.equal(await p.locator('.sa-float').count(), 0);
  assert.equal(await p.locator('button.sa-acct img').count(), 0, '管理頁的 CSP 不開外面的圖：用名字的第一個字');
  assert.equal(await p.evaluate(() => window.__gsiInits), 1, 'Google 登入元件只被管理頁自己設定一次'); assert.equal(await p.locator('#fake-google').count(), 1, '只有管理頁自己的那一顆 Google 按鈕');
  await p.click('button.sa-acct'); assert.match(await p.textContent('#sa-title'), /^嗨，/, '已經在遊樂場登入：帳號面板'); assert.equal(await p.locator('#sa-google').count(), 0);
  await p.click('#sa-logout'); await until(() => p.locator('button.sa-acct[data-state="on"]').count(), 'signed out on admin');
  await p.click('button.sa-acct'); assert.equal(await p.textContent('#sa-title'), '這顆是遊樂場的玩家帳號'); assert.equal(await p.locator('#sa-google').count(), 0, '沒登入：只有說明，沒有第二顆 Google 按鈕'); assert.equal(await p.locator('#fake-google').count(), 1);
  await p.click('#sa-local-close'); assert.equal(await p.locator('#sa-back').isVisible(), false); assert.equal(await p.evaluate(() => window.__gsiInits), 1);
  const headers = (await p.request.get(B + '/admin')).headers();
  assert.doesNotMatch(headers['content-security-policy'], /unsafe-inline'[^;]*;?\s*style-src|script-src[^;]*unsafe-inline/); assert.doesNotMatch(headers['content-security-policy'], /jsdelivr/); assert.equal(headers['content-security-policy'].includes(','), false, '只有一份政策');
  await p.evaluate((c) => { window.__cred = c; }, await fakeCredential({ sub: 'ad2', email: 'ad2@example.com' }));
  await p.click('#fake-google'); await until(async () => /沒有管理權限/.test(await p.textContent('#state')), 'non-admin rejected'); assert.equal(await p.locator('#board').isVisible(), false);
  await p.evaluate((c) => { window.__cred = c; }, await fakeCredential({ sub: 'boss', email: 'boss@example.com' }));
  await p.click('#fake-google'); await until(() => p.locator('#board').isVisible(), 'board');
  const total = db.prepare('SELECT COUNT(*) n FROM users').get().n, by = (s) => db.prepare('SELECT COUNT(*) n FROM users WHERE marketing = ?').get(s).n;
  assert.equal(await p.textContent('#t-users'), String(total)); assert.equal(await p.textContent('#t-explicit'), String(by('explicit'))); assert.equal(await p.textContent('#t-notice'), String(by('notice'))); assert.equal(await p.textContent('#t-off'), String(by('off')));
  assert.equal(await p.locator('#rows tr').count(), total);
  const heads = await p.evaluate(() => [...document.querySelectorAll('#head th')].map((t) => t.textContent));
  assert.deepEqual(heads.slice(0, 7), ['名字', '信箱', '地區', '行銷狀態', '註冊時間', '上次登入', '上次存檔']);
  for (const g of ['點點樂', '推幣機', 'noscore']) assert.ok(heads.includes(g), '遊戲欄位由 games.json 產生：' + g);
  assert.match(await p.textContent('#list-note'), /明確同意名單.*同意程度最高.*可聯絡名單.*取消連結.*兩份都不會出現/); assert.doesNotMatch(await p.textContent('main'), /廣告平台|Meta/);
  await p.fill('#q', 'ad3@'); assert.equal(await p.locator('#rows tr').count(), 1); assert.equal(await p.textContent('#rows .pill'), '已拒絕'); await p.fill('#q', '');
  await p.click('th[data-k="email"]'); assert.equal(await p.getAttribute('th[data-k="email"]', 'aria-sort'), 'ascending');
  const grab = async (id) => { const [dl] = await Promise.all([p.waitForEvent('download'), p.click(id)]); return { name: dl.suggestedFilename(), text: fs.readFileSync(await dl.path(), 'utf8') }; };
  const ex = await grab('#csv-explicit'); await until(async () => /已下載「明確同意名單-\d{4}-\d\d-\d\d\.csv」/.test(await p.textContent('#msg')), 'csv name');   // 這個無頭 Chromium 會把非英數檔名回報成 download，所以改看頁面自己給的檔名
  assert.ok(ex.text.includes('ad1@') && ex.text.includes('ad4@') && !ex.text.includes('ad2@') && !ex.text.includes('ad3@'));
  assert.ok(ex.text.includes('"\'=1+1"'), '公式開頭的名字被加上單引號');
  const co = await grab('#csv-contact'); assert.ok(co.text.includes('ad1@') && co.text.includes('ad2@') && co.text.includes('ad4@') && !co.text.includes('ad3@'));
  const all = await grab('#csv-all'); assert.ok(all.text.includes('ad3@') && all.text.includes('已拒絕') && all.text.includes('行銷狀態'));
  // 移除帳號（按兩次確認）
  await p.fill('#q', 'ad4@'); await p.click('#rows button'); await p.click('#rows button');
  await until(async () => db.prepare("SELECT COUNT(*) n FROM users WHERE id='ad4'").get().n === 0, 'removed');
  // 重新整理後憑證就不在了
  await p.reload({ waitUntil: 'domcontentloaded' }); await until(() => p.locator('#fake-google').count(), 'login again'); assert.equal(await p.locator('#board').isVisible(), false);
  assert.deepEqual(p.errors, []); await d.close();
});

T('CSP：duvet-coin 的 jsDelivr 模組沒有被擋；加了一行後頁面其餘內容和線上版一樣；隱私頁沒有佔位字', async () => {
  const d = await device(); const p = await d.ctx.newPage();
  p.on('console', (m) => { const t = m.text(); if (/Content Security Policy|Refused to/i.test(t)) csp.push('/duvet-coin: ' + t.slice(0, 200)); });
  // 新版 duvet-coin 的 account.js 是遊戲自己的 module 最後動態載入的（進階接法 SuisingGame），所以這裡要給真的函式庫，module 才跑得到那一行。
  // 沒有本機複本（CDN_DIR，預設 ../integ/cdn）時退回假的模組，只檢查「有被請求、沒被 CSP 擋」。
  const CDN_DIR = process.env.CDN_DIR || path.join(HERE, '../integ/cdn'), realCdn = fs.existsSync(path.join(CDN_DIR, 'three.module.js'));
  if (realCdn) await d.ctx.route(/cdn\.jsdelivr\.net/, (r) => { (d.seen.cdn = d.seen.cdn || []).push(r.request().url()); const f = path.join(CDN_DIR, r.request().url().split('/').pop()); if (fs.existsSync(f)) r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(f) }); else r.abort(); });
  await p.goto(B + '/duvet-coin', { waitUntil: 'domcontentloaded' }); await sleep(800);
  if (realCdn) await p.waitForFunction(() => !!window.SuisingAccount, null, { timeout: 15000 });
  // 新版 duvet-coin 多用了 three 的 RoundedBoxGeometry（同一個固定版本的 three，CSP 放行的是 three@0.160.0/ 整個目錄）
  assert.deepEqual([...new Set(d.seen.cdn || [])].sort(), ['https://cdn.jsdelivr.net/npm/cannon-es@0.20.0/dist/cannon-es.js', 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js', 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/geometries/RoundedBoxGeometry.js']);
  if (realCdn) { assert.ok(await p.evaluate(() => !!window.SuisingAccount && localStorage.getItem('suising-sync:duvet-coin') !== null), 'account.js 啟動了（遊戲動態載入）');
    if (BAR) { await sleep(500); assert.deepEqual(await p.evaluate(() => [document.querySelectorAll('#sn-bar #sa-home').length, document.querySelectorAll('#sa-home').length, document.querySelectorAll('.sa-float').length, document.querySelectorAll('#sn-bar .sx-btn').length]), [1, 1, 0, 1], '動態載入的 account.js：首頁按鈕換進導覽列，沒有浮動的'); } }
  const hdr = (await p.request.get(B + '/duvet')).headers()['content-security-policy'];
  assert.match(hdr, /frame-ancestors 'none'/); assert.match(hdr, /connect-src 'self' wss:\/\/play\.suising\.com https:\/\/accounts\.google\.com\/gsi\/ https:\/\/cloudflareinsights\.com;/); assert.match(hdr, /script-src [^;]*https:\/\/static\.cloudflareinsights\.com;/);
  const priv = await (await p.request.get(B + '/privacy')).text();
  assert.doesNotMatch(priv, /__[A-Z_]+__/); assert.match(priv, /Proactive AI SaaS LLC/); assert.match(priv, /support@suising\.com/); assert.match(priv, /https:\/\/suising\.com\/privacy/); assert.match(priv, /https:\/\/suising\.com\/terms/);
  assert.equal((await p.request.get(B + '/_headers')).status(), 404);
  await d.close();
});

/* ---------- 自動接上（伺服器插入 data-auto 標籤）：線上遊戲的最新複本，一個字都沒改 ---------- */
const AUTO = [
  { slug: 'd-maple', key: 'blanket-quest-save-v1', vp: { width: 780, height: 390 }, writesOnLoad: false, ownCard: true,
    play: async (p) => { await p.click('#iGo'); await sleep(600); await p.click('#pauseBtn'); await p.click('#pQuit'); await sleep(300); } },   // 進關卡 → 暫停 → 回地圖（遊戲這時才存檔）
  { slug: 'd-sort', key: 'suising-d-sort-save-v1', vp: { width: 390, height: 780 }, writesOnLoad: true, ownCard: true,
    play: async (p) => { await p.click('#playBtn'); await sleep(300); },
    bump: (o) => ({ ...o, cleared: 3, total: 3 }), pick: (x) => { const o = JSON.parse(x); return o.cleared + '/' + o.tip; } },   // 這個遊戲開頁面時會把存檔重寫一次，所以只比有意義的欄位
  { slug: 'd-ludo', key: 'suising-d-ludo-save-v1', vp: { width: 390, height: 780 }, writesOnLoad: false, ownCard: true,
    play: async (p) => { await p.click('#goBtn'); await sleep(400); await p.click('#dice'); await sleep(1500); } },
  { slug: 'd-snooze', key: 'suising-d-snooze-name-v1', vp: { width: 390, height: 780 }, writesOnLoad: false, raw: true, ownCard: false,   // 這個遊戲沒有自己的開始卡片：會出現共用的開始畫面
    play: async (p) => { await p.fill('#nameIn', '小安安'); await p.locator('#nameIn').blur(); await sleep(200); }, shows: async (p) => (await p.inputValue('#nameIn')) === '小安安' },
];
for (const g of AUTO) T('自動接上 × 線上的 ' + g.slug + '（沒有人改過它的 HTML）：回首頁連結被接管、認得存檔 key、第二台裝置第一次來就拿到進度且只重新整理一次', async () => {
  const me = { sub: 'auto-' + g.slug, email: g.slug + '@example.com', given_name: '阿自' }, KEYS = 'suising-keys:' + g.slug;
  const cloudVal = () => { const c = cloud(me.sub, g.slug); return c && c.data.ls ? c.data.ls[g.key] : null; };
  const A = await device({ viewport: g.vp }); const pa = await A.open('/' + g.slug);
  // 伺服器插入的標籤：只有一個、在 <head> 裡、是自動模式
  assert.deepEqual(await pa.evaluate(() => { const t = document.querySelectorAll('script[src="/account.js"]'); return [t.length, t[0].dataset.game, t[0].dataset.auto, !!t[0].closest('head'), t[0].dataset.keys]; }), [1, g.slug, '1', true, undefined]);
  assert.equal((await dbg(pa)).mode, 'mirror');
  assert.equal((await lsJson(pa, KEYS)) !== null, g.writesOnLoad, '第一次來：遊戲還沒存檔之前不認得任何 key');
  // 共用的開始畫面（start.js 也是伺服器自動插入的）：遊戲自己有「新手教學／直接開始玩」卡片時不出現，但事件和 SuisingStart 照樣有
  const enter = async (p) => { await sleep(600); if (await p.locator('#ss-play').count()) { await p.click('#ss-play'); await sleep(350); } };
  await sleep(1300);
  const ss = await pa.evaluate(() => ({ tags: document.querySelectorAll('script[src="/start.js"][data-auto]').length, api: !!window.SuisingStart, own: !!(window.SuisingStart && SuisingStart.own), mode: window.SuisingStart && SuisingStart.mode, shown: !!document.getElementById('ss-screen'), title: (document.querySelector('#ss-title') || {}).textContent || '' }));
  if (g.ownCard) assert.deepEqual(ss, { tags: 1, api: true, own: true, mode: 'play', shown: false, title: '' }, '遊戲有自己的開始卡片：共用的開始畫面讓位');
  else {
    assert.deepEqual([ss.tags, ss.api, ss.own, ss.mode, ss.shown], [1, true, false, null, true], '遊戲沒有自己的開始卡片：出現共用的開始畫面');
    assert.equal(ss.title, (await (await fetch(B + '/games.json')).json()).find((x) => x.slug === g.slug).title, '標題來自 games.json');
    if (SHOTS) await pa.screenshot({ path: SHOTS + '/auto-start-' + g.slug + '.png' });
    await pa.click('#ss-play'); await sleep(350);
    assert.deepEqual(await pa.evaluate(() => [!!document.getElementById('ss-screen'), SuisingStart.mode]), [false, 'play']);
  }
  if (BAR) { assert.equal(await pa.locator('#sa-home').count(), 1, '首頁只有導覽列那一顆'); assert.equal(await pa.locator('#sn-bar #sa-home').count(), 1); assert.equal(await pa.locator('#sn-bar button.sa-acct').count(), 1); assert.equal(await pa.locator('#sn-bar .sx-btn').count(), 1); assert.equal(await pa.locator('.sa-float').count(), 0); }
  else assert.equal(await pa.locator('#sa-home').count(), 0, '遊戲自己有回首頁連結：不再多加一顆');
  assert.ok(await pa.locator('a[href="/"]').count() >= 1);
  await g.play(pa);
  assert.deepEqual(await lsJson(pa, KEYS), [g.key], '遊戲一存檔就認得它的 key');
  if (SHOTS) await pa.screenshot({ path: SHOTS + '/auto-' + g.slug + '.png' });
  // 帳號按鈕沒有蓋到遊戲裡看得到的按鈕、連結
  const chip = BAR ? null : await pa.locator('.sa-float [data-sa-slot]').boundingBox();
  if (chip) assert.equal(await pa.locator('.sa-float [data-sa-slot] button').isVisible(), true, '帳號按鈕看得到（沒有被開始畫面的樣式藏起來）');
  if (chip) assert.deepEqual(await pa.evaluate((c) => [...document.querySelectorAll('button,a,input')].filter((e) => !e.closest('.sa-float,.sa-back') && e.offsetParent).map((e) => [e, e.getBoundingClientRect()])
    .filter(([e, r]) => r.width > 1 && r.left < c.x + c.width && r.right > c.x && r.top < c.y + c.height && r.bottom > c.y && getComputedStyle(e).visibility !== 'hidden').map(([e]) => e.id || e.textContent.trim().slice(0, 10)), chip), [], '帳號按鈕蓋到了遊戲的元件');
  // 未登入按遊戲自己的「回遊樂場」：被接管，問要不要存
  const link = pa.locator('a[href="/"]').first();
  await link.click(); await until(() => pa.locator('#sa-home-stay').isVisible(), 'home sheet');
  assert.equal(await pa.textContent('#sa-title'), '要回首頁了，進度要存起來嗎？'); assert.equal(pa.url(), B + '/' + g.slug);
  await pa.click('#sa-home-stay'); assert.equal(await pa.locator('#sa-back').isVisible(), false);
  const before = await pa.evaluate((k) => localStorage.getItem(k), g.key);
  await link.click(); await pa.click('#sa-home-go'); await pa.waitForURL(B + '/');
  if (!g.onHide) assert.equal(await pa.evaluate((k) => localStorage.getItem(k), g.key) !== null, true, '本機存檔還在');
  assert.equal(cloud(me.sub, g.slug), null);
  // 回到遊戲（第二次來：key 已經認得）→ 登入 → 上傳
  await pa.goto(B + '/' + g.slug, { waitUntil: 'domcontentloaded' }); await pa.evaluate(() => SuisingAccount.ready); await enter(pa);
  const loadsA = pa.loads;
  await signIn(pa, me);
  await until(async () => cloudVal() !== null, 'uploaded'); assert.equal(pa.loads, loadsA, '只有本機有進度：上傳，不重新整理');
  assert.deepEqual(Object.keys(cloud(me.sub, g.slug).data.ls), [g.key]);
  const valA = cloudVal(), same = (x) => g.raw ? x : g.pick ? g.pick(x) : JSON.stringify({ ...JSON.parse(x), ts: 0 });

  // 第二台裝置，從來沒開過這個遊戲：登入時從雲端那份認得 key，拿到進度，剛好重新整理一次
  const Bd = await device({ viewport: g.vp }); const pb = await Bd.open('/' + g.slug);
  await sleep(500); await signIn(pb, me);
  assert.equal(pb.loads, 2, '剛好重新整理一次');
  assert.equal(same(await pb.evaluate((k) => localStorage.getItem(k), g.key)), same(valA), '進度到了第二台裝置');
  assert.deepEqual(await lsJson(pb, KEYS), [g.key]);
  if (g.shows) assert.equal(await g.shows(pb), true, '遊戲畫面用的是載回來的進度');
  await sleep(2500); assert.equal(pb.loads, 2, '沒有一直重新整理');
  await pb.reload({ waitUntil: 'domcontentloaded' }); await pb.evaluate(() => SuisingAccount.ready); await sleep(1200);
  assert.equal(pb.loads, 3); assert.equal((await dbg(pb)).state, 'idle');
  // A 繼續玩並同步；B 第二次之後來（key 已經認得）：開頁面就載回，也是只重新整理一次
  const cur = g.raw ? null : JSON.parse(await pa.evaluate((k) => localStorage.getItem(k), g.key));
  const next = g.raw ? '阿被被' : JSON.stringify(g.bump ? g.bump(cur) : { ...cur, saTest: 42 });
  await pa.mouse.click(3, 3); await pa.evaluate(([k, v]) => localStorage.setItem(k, v), [g.key, next]); await pa.evaluate(() => SuisingAccount.sync());
  await until(async () => cloudVal() === next, 'A second upload');
  await pb.goto(B + '/' + g.slug, { waitUntil: 'domcontentloaded' }); await sleep(900); await pb.waitForLoadState('domcontentloaded'); await pb.evaluate(() => SuisingAccount.ready); await sleep(400);
  assert.equal(pb.loads, 5, '開頁面一次＋載回新進度重新整理一次');
  assert.equal(same(await pb.evaluate((k) => localStorage.getItem(k), g.key)), same(next));
  await sleep(2000); assert.equal(pb.loads, 5);
  // 已登入按遊戲自己的回首頁連結：先上傳再走
  // （這台剛開頁面，遊戲的說明卡還蓋著，所以直接對連結送出點擊事件）
  const revB = cloud(me.sub, g.slug).rev;
  //  共用的開始畫面開著時，底下遊戲的連結點不到，要點開始畫面上的「回首頁」；它一樣會被接管）
  await pb.evaluate(() => (document.getElementById('ss-home') || document.querySelector('a[href="/"]')).click()); await pb.waitForURL(B + '/');
  assert.ok(cloud(me.sub, g.slug).rev >= revB);
  assert.deepEqual(pa.errors.concat(pb.errors), []);
  await A.close(); await Bd.close();
});

T('自動接上：這台裝置本來就有進度（這支程式還不認得那個 key）→ 登入時不會被雲端默默蓋掉，而是問「哪一份要留？」', async () => {
  for (const [slug, key, old] of [['d-ludo', 'suising-d-ludo-save-v1', null], ['d-sort', 'suising-d-sort-save-v1', { cleared: 9, best: {}, cur: 10, tip: true, total: 9, ts: 5 }]]) {
    const me = { sub: 'auto-' + slug, email: slug + '@example.com' };   // 上一組測試留下的帳號，雲端已經有進度
    const mine = old || { ...JSON.parse(cloud(me.sub, slug).data.ls[key]), stats: { wins: 7, games: 9 } };
    const C = await device(); const pc = await C.open('/' + slug, seed(key, mine));
    await sleep(600);
    if (slug === 'd-ludo') assert.equal(await lsJson(pc, 'suising-keys:' + slug), null, 'd-ludo 開頁面不會存檔：這時還不認得 key');
    const rev = cloud(me.sub, slug).rev;
    await pc.evaluate(async (c) => { SuisingAccount._onCredential(c); }, await fakeCredential(me));
    await until(() => pc.locator('#sa-pick-later').isVisible(), slug + ' fork sheet');
    assert.equal(await pc.textContent('#sa-title'), '哪一份要留？'); assert.equal(pc.loads, 1);
    assert.equal(cloud(me.sub, slug).rev, rev, '雲端沒被動'); assert.equal((await lsJson(pc, key)).stats ? (await lsJson(pc, key)).stats.wins : (await lsJson(pc, key)).cleared, old ? 9 : 7, '本機沒被動');
    await pc.click('#sa-pick-local'); await until(async () => cloud(me.sub, slug).rev > rev, 'local kept and uploaded');
    assert.ok(cloud(me.sub, slug).prev, '被換掉的雲端那份留著可以還原'); assert.equal(pc.loads, 1);
    await C.close();
  }
});

T('自動標籤先跑、頁面後來才設定 SuisingGame：只剩進階接法一種；同步的是 SuisingGame 的資料', async () => {
  const me = { sub: 'aa1', email: 'aa1@example.com' };
  const d = await device(); const p = await d.open('/autoapi');
  assert.equal(await p.evaluate(() => document.querySelectorAll('script[src="/account.js"]').length), 1);
  assert.equal((await dbg(p)).mode, 'api');
  await sleep(1300); await p.click('#tap'); await p.click('#tap');
  await signIn(p, me);
  assert.deepEqual(cloud('aa1', 'autoapi').data, { total: 2 }, '存的是 SuisingGame.get() 的物件，不是 localStorage 的複本'); assert.equal(cloud('aa1', 'autoapi').score, 2);
  const d2 = await device(); const p2 = await d2.open('/autoapi'); await signIn(p2, me);
  assert.equal(await p2.evaluate(() => S.total), 2); assert.equal(p2.loads, 1, '進階接法：不用重新整理');
  assert.equal(await p.locator('#sa-home').count(), 1, '頁面沒有自己的回首頁連結：有浮動的首頁按鈕');
  await d.close(); await d2.close();
});

/* ---------- 橫式遊戲：面板要整張用得到（一般橫拿 844×390；手機直拿、遊戲把自己轉 90 度的 390×844） ---------- */
// 「用得到」＝面板裡每一顆指定的按鈕都完整在螢幕內，而且真的點得到（最上層就是它）。
const usable = (p, ids) => p.evaluate((ids) => ids.map((id) => {
  const e = document.getElementById(id); if (!e) return id + ': 不存在';
  const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  if (r.width < 8 || r.height < 8) return id + ': 看不到';
  // 螢幕的大小用 documentElement.clientWidth/Height：有導覽列時 innerWidth/innerHeight 是「扣掉導覽列之後」的大小，而這裡的座標是整個螢幕的
  const W = document.documentElement.clientWidth, H = document.documentElement.clientHeight, bar = document.getElementById('sn-bar'), b = bar && bar.getBoundingClientRect();
  if (r.left < -0.5 || r.top < -0.5 || r.right > W + 0.5 || r.bottom > H + 0.5) return id + ': 超出螢幕 ' + [r.left, r.top, r.right, r.bottom].map(Math.round);
  if (b && r.left < b.right - 0.5 && r.right > b.left + 0.5 && r.top < b.bottom - 0.5 && r.bottom > b.top + 0.5) return id + ': 壓到導覽列 ' + [r.left, r.top, r.right, r.bottom].map(Math.round);
  const top = document.elementFromPoint(x, y); return top && (top === e || e.contains(top) || top.contains(e) && top.closest('.sa-sheet')) ? '' : id + ': 被 ' + (top ? top.id || top.className || top.tagName : '?') + ' 蓋住';
}).filter(Boolean), ids);
for (const [w, h, rotated] of [[844, 390, false], [390, 844, true]]) T('橫式遊戲 ' + w + '×' + h + (rotated ? '（直拿，遊戲自己轉 90 度）' : '') + '：d-maple 和 d-war 的登入面板、回首頁面板、「哪一份要留」都整張用得到', async () => {
  const tag = w + 'x' + h, shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: SHOTS + '/land-' + name + '-' + tag + '.png' }); };
  const inRoot = (p) => p.evaluate(() => { const b = document.getElementById('sa-back'); return [b.classList.contains('sa-in'), b.classList.contains('sa-wide'), b.parentNode === document.body]; });
  const want = rotated ? [true, true, false] : [false, true, true];   // 轉過的：放進遊戲的根節點；兩種都用兩欄版面
  // ---- d-maple（伺服器自動接上；沒有分數，所以會出現「哪一份要留」）----
  const me = { sub: 'land-' + tag, email: 'land' + tag + '@example.com' };
  const mapleSave = async (p) => { await sleep(1300); await p.click('#iGo'); await sleep(600); await p.click('#pauseBtn'); await p.click('#pQuit'); await sleep(300); };
  const A = await device({ viewport: { width: w, height: h } }); const pa = await A.open('/d-maple');
  assert.equal(await pa.evaluate(() => /^matrix\(0, 1, -1, 0/.test(getComputedStyle(document.getElementById('root') || document.body.firstElementChild).transform)), rotated, '這個尺寸下遊戲' + (rotated ? '有' : '沒有') + '把自己轉 90 度');
  await mapleSave(pa);
  await pa.evaluate(() => SuisingAccount.open()); await sleep(400);
  assert.deepEqual(await inRoot(pa), want); assert.deepEqual(await usable(pa, ['fake-google', 'sa-later', 'sa-mkt-new']), [], '登入面板');
  assert.match(await pa.textContent('#sa-terms'), /登入即表示同意/); await pa.click('.sa-more'); assert.deepEqual(await usable(pa, ['fake-google', 'sa-later']), [], '展開說明後按鈕還是按得到');
  await shot(pa, 'maple-signin'); await pa.click('#sa-later'); assert.equal(await pa.locator('#sa-back').isVisible(), false);
  await pa.locator('a[href="/"]').first().click(); await until(() => pa.locator('#sa-home-stay').isVisible(), 'home sheet');
  await sleep(350); assert.deepEqual(await inRoot(pa), want); assert.deepEqual(await usable(pa, ['sa-home-login', 'sa-home-go', 'sa-home-stay']), [], '回首頁面板'); await shot(pa, 'maple-home');
  await pa.click('#sa-home-login'); await sleep(300); assert.deepEqual(await usable(pa, ['fake-google', 'sa-home-go', 'sa-later']), [], '「登入並保存」那一張'); await shot(pa, 'maple-home-signin');
  await pa.click('#sa-later');
  const chip = await pa.locator(BAR ? '#sn-bar button.sa-acct' : '.sa-float [data-sa-slot] button').boundingBox();
  if (chip) assert.ok(chip.x >= 0 && chip.y >= 0 && chip.x + chip.width <= w && chip.y + chip.height <= h, '帳號按鈕在螢幕內');
  await signIn(pa, me); await until(async () => cloud(me.sub, 'd-maple'), 'A uploaded');
  const Bd = await device({ viewport: { width: w, height: h } }); const pb = await Bd.open('/d-maple'); await mapleSave(pb);
  await pb.mouse.click(w - 5, h - 5); await pb.evaluate(() => { const k = 'blanket-quest-save-v1', o = JSON.parse(localStorage.getItem(k)); o.saTest = 1; localStorage.setItem(k, JSON.stringify(o)); });
  await pb.evaluate(async (c) => { SuisingAccount._onCredential(c); }, await fakeCredential(me));
  await until(() => pb.locator('#sa-pick-later').isVisible(), 'fork sheet'); await sleep(350);
  assert.deepEqual(await inRoot(pb), want); assert.deepEqual(await usable(pb, ['sa-pick-cloud', 'sa-pick-local', 'sa-pick-later']), [], '「哪一份要留？」'); await shot(pb, 'maple-fork');
  await pb.click('#sa-pick-local'); await until(async () => cloud(me.sub, 'd-maple').rev >= 2, 'local kept');
  assert.equal(await pb.locator('#sa-back').isVisible(), false);
  // ---- d-war（線上版自己接的 account.js）----
  const C = await device({ viewport: { width: w, height: h } }); const pc = await C.open('/d-war-live', seed('duvet_defense_v1', { fluff: 777, cleared: { 1: 3 }, ts: 1 }));
  await pc.waitForFunction(() => window.SuisingAccount); await pc.evaluate(() => SuisingAccount.ready); await sleep(900);
  assert.equal(await pc.evaluate(() => /^matrix\(0, 1, -1, 0/.test(getComputedStyle(document.getElementById('app')).transform)), rotated);
  await pc.evaluate(() => SuisingAccount.open()); await sleep(400);
  assert.deepEqual(await inRoot(pc), want); assert.deepEqual(await usable(pc, ['fake-google', 'sa-later', 'sa-mkt-new']), [], 'd-war 登入面板'); await shot(pc, 'war-signin'); await pc.click('#sa-later');
  await pc.evaluate(() => document.querySelector('a[href="/"]').click()); await until(() => pc.locator('#sa-home-stay').isVisible(), 'd-war home sheet');
  await sleep(350); assert.deepEqual(await usable(pc, ['sa-home-login', 'sa-home-go', 'sa-home-stay']), [], 'd-war 回首頁面板'); await shot(pc, 'war-home');
  await pc.keyboard.press('Escape'); assert.equal(await pc.locator('#sa-back').isVisible(), false);
  assert.deepEqual(pa.errors.concat(pb.errors, pc.errors), []);
  await A.close(); await Bd.close(); await C.close();
});

T('直式的小螢幕（360×560）：面板不會超出螢幕，說明太長時自己捲，按鈕一直按得到', async () => {
  const d = await device({ viewport: { width: 360, height: 560 } }); const p = await d.open('/noscore');
  await p.evaluate(() => SuisingAccount.open()); await sleep(350); await p.click('.sa-more');
  assert.deepEqual(await usable(p, ['fake-google', 'sa-later']), []);
  const box = await p.locator('.sa-sheet').boundingBox(); assert.ok(box.y >= 0 && box.y + box.height <= 560.5, '面板整張在螢幕內');
  assert.equal(await p.evaluate(() => { const m = document.querySelector('.sa-main'); return m.scrollHeight >= m.clientHeight && getComputedStyle(m).overflowY; }), 'auto');
  await d.close();
});

T('連點不會被吃掉：120ms 間隔連點五下，duvet 的購買按鈕買五次；帳號面板裡的按鈕也算五下', async () => {
  const KEY = 'blanket-monster-save-v1', rich = { e: 1e12, total: 1e12, taps: 50, tapLvl: 0, g: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], stage: 0, t: 100, nextEv: 9e9, ts: Date.now() };
  const d = await device(); const p = await d.open('/duvet?start=play', seed(KEY, rich));
  await p.waitForFunction(() => window.SuisingAccount); await sleep(500);
  const tapFive = async (sel) => { const b = await p.locator(sel).boundingBox(); for (let i = 0; i < 5; i++) { await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await sleep(120); } await sleep(200); };
  assert.equal(await p.evaluate(() => S.tapLvl), 0);
  await tapFive('[data-buy="tap"]');
  assert.equal(await p.evaluate(() => S.tapLvl), 5, '連點五下買到五級');
  assert.equal(await p.evaluate(() => /touchend/.test(document.documentElement.innerHTML.replace(/\/\*[\s\S]*?\*\//g, ''))), false, 'duvet 已經沒有 touchend 那一層');
  await p.evaluate(() => { SuisingAccount.open(); window.__n = 0; document.getElementById('sa-later').addEventListener('click', (e) => { e.stopImmediatePropagation(); window.__n++; }, true); document.getElementById('sa-mkt-new').addEventListener('change', () => { window.__c = (window.__c || 0) + 1; }); }); await sleep(350);
  await tapFive('#sa-later');
  assert.equal(await p.evaluate(() => window.__n), 5, '面板裡的按鈕連點五下算五下');
  await tapFive('#sa-mkt-new'); assert.equal(await p.evaluate(() => window.__c), 5); assert.equal(await p.isChecked('#sa-mkt-new'), true, '勾選框點五下：最後是勾著的');
  assert.equal(await p.evaluate(() => { const t = (id) => new Touch({ identifier: id, target: document.body, clientX: 60 * id, clientY: 300 }); return document.body.dispatchEvent(new TouchEvent('touchstart', { touches: [t(1), t(2)], cancelable: true, bubbles: true })); }), false, '兩指觸碰仍然被擋掉');
  await d.close();
});

T('MARKETING_MODE=optin：條款那一行不提收消息；沒勾登入後開關是關的', async () => {
  const srv = await startServer({ root: site, port: 8789, vars: { MARKETING_MODE: 'optin', SAVE_GAP_MS: '0' } });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 } }); await wire(ctx);
  const p = await ctx.newPage(); await p.goto(srv.url + '/noscore', { waitUntil: 'domcontentloaded' }); await p.evaluate(() => SuisingAccount.ready);
  await p.evaluate(() => SuisingAccount.open());
  assert.equal(await p.textContent('#sa-terms'), '登入即表示同意隱私權說明與使用規則。');
  await p.click('.sa-more'); assert.equal(await p.textContent('.sa-disc'), '勾選代表你明確同意收到新遊戲與活動通知。沒勾也能登入和存檔，你隨時可以在帳號面板關閉。');
  await p.evaluate((c) => SuisingAccount._onCredential(c), await fakeCredential({ sub: 'op1', email: 'op1@example.com' })); await sleep(600);
  assert.equal(srv.env.DB.raw.prepare("SELECT marketing FROM users WHERE id='op1'").get().marketing, 'none');
  await p.evaluate(() => SuisingAccount.open());
  assert.equal(await p.isChecked('#sa-mkt'), false); assert.equal(await p.textContent('#sa-mkt-status'), '沒有開啟：不會寄消息給你。');
  await p.check('#sa-mkt'); await until(async () => srv.env.DB.raw.prepare("SELECT marketing FROM users WHERE id='op1'").get().marketing === 'explicit', 'explicit');
  await ctx.close(); await srv.close();
});

T('AGE_GATE=on：先選出生年才有登入按鈕；未滿 13 不能登入且 24 小時內不重問；13–17 沒有通知勾選；18 以上照常', async () => {
  const srv = await startServer({ root: site, port: 8789, vars: { AGE_GATE: 'on', SAVE_GAP_MS: '0' } }), gdb = srv.env.DB.raw, year = new Date().getFullYear();
  const fresh = async () => { const ctx = await browser.newContext({ viewport: { width: 390, height: 780 } }); await wire(ctx); const p = await ctx.newPage(); p.logins = [];
    p.on('request', (r) => { if (r.url().includes('/api/login')) p.logins.push(r.postData()); });
    await p.goto(srv.url + '/noscore', { waitUntil: 'domcontentloaded' }); await p.evaluate(() => SuisingAccount.ready); await p.evaluate(() => SuisingAccount.open()); return p; };
  // 一開始：只有出生年，沒有登入按鈕、沒有勾選框，也沒有任何年齡門檻的字
  let p = await fresh();
  assert.equal(await p.textContent('.sa-check'), '你是哪一年出生的？請選擇' + [...Array(101)].map((_, i) => year - i).join(''));
  assert.equal(await p.inputValue('#sa-age'), '', '沒有預設選項');
  assert.deepEqual([await p.locator('#sa-google').count(), await p.locator('#sa-mkt-new').count(), await p.locator('#sa-terms').count(), await p.locator('#sa-later').count()], [0, 0, 0, 1]);
  assert.doesNotMatch((await p.textContent('.sa-sheet')).replace(/\d{4}/g, ''), /13|18|歲|未滿|成年/, '畫面上沒有透露門檻');
  // 18 以上
  await p.selectOption('#sa-age', String(year - 30)); await until(() => p.locator('#fake-google').count(), 'google');
  assert.deepEqual([await p.locator('#sa-mkt-new').count(), await p.locator('.sa-tag').count(), await p.locator('#sa-age-note').count()], [1, 1, 0]);
  await p.check('#sa-mkt-new'); await p.evaluate((c) => { window.__cred = c; }, await fakeCredential({ sub: 'ag-adult', email: 'adult@example.com' })); await p.click('#fake-google'); await until(() => p.evaluate(() => !!SuisingAccount.user()), 'adult signed in');
  assert.deepEqual({ ...gdb.prepare("SELECT teen, marketing FROM users WHERE id='ag-adult'").get() }, { teen: 0, marketing: 'explicit' });
  assert.equal(JSON.parse(p.logins[0]).ageBand, 'adult'); assert.doesNotMatch(p.logins[0], new RegExp(String(year - 30)), '出生年沒有送出去');
  // 13–17：可以登入，但沒有通知勾選、沒有禮物標籤；帳號面板也沒有開關
  p = await fresh(); await p.selectOption('#sa-age', String(year - 15)); await until(() => p.locator('#fake-google').count(), 'google');
  assert.deepEqual([await p.locator('#sa-mkt-new').count(), await p.locator('.sa-tag').count(), await p.locator('.sa-more').count()], [0, 0, 0]);
  await p.evaluate((c) => { window.__cred = c; }, await fakeCredential({ sub: 'ag-teen', email: 'teen@example.com' })); await p.click('#fake-google'); await until(() => p.evaluate(() => !!SuisingAccount.user()), 'teen signed in');
  assert.deepEqual({ ...gdb.prepare("SELECT teen, marketing FROM users WHERE id='ag-teen'").get() }, { teen: 1, marketing: 'none' }); assert.equal(JSON.parse(p.logins[0]).ageBand, 'teen');
  await sleep(500); assert.equal(gdb.prepare("SELECT COUNT(*) n FROM rewards WHERE user_id='ag-teen'").get().n, 0);
  await p.evaluate(() => SuisingAccount.open()); assert.equal(await p.locator('#sa-mkt').count(), 0); assert.equal(await p.textContent('#sa-mkt-status'), '這個帳號不會收到遊戲與活動消息。');
  assert.equal(await p.evaluate(() => fetch('/api/marketing', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"state":"explicit"}' }).then((r) => r.status)), 403, '直接打 API 也開不了');
  // 未滿 13：沒有登入按鈕；什麼都沒送到伺服器；24 小時內再打開還是同一句話、不重問
  p = await fresh(); await p.selectOption('#sa-age', String(year - 9)); await until(() => p.locator('#sa-age-no').count(), 'child message');
  assert.equal(await p.textContent('#sa-age-no'), '你可以不登入繼續玩，進度會留在這台裝置上。');
  assert.deepEqual([await p.locator('#sa-google').count(), await p.locator('#fake-google').count(), await p.locator('#sa-age').count(), await p.locator('#sa-later').count()], [0, 0, 0, 1]);
  await p.click('#sa-later'); await p.evaluate(() => SuisingAccount.open());
  assert.equal(await p.locator('#sa-age-no').count(), 1); assert.equal(await p.locator('#sa-age').count(), 0, '不重問');
  await p.reload({ waitUntil: 'domcontentloaded' }); await p.evaluate(() => SuisingAccount.ready); await p.evaluate(() => SuisingAccount.open());
  assert.equal(await p.locator('#sa-age-no').count(), 1, '重新整理後也一樣'); assert.equal(await p.locator('#sa-age').count(), 0);
  assert.doesNotMatch(await p.evaluate(() => JSON.stringify(localStorage)), new RegExp(String(year - 9)), '出生年沒有存在裝置上');
  await p.keyboard.press('Escape'); await sleep(1300); await p.click('#tap'); await p.click('#sa-home');   // 回首頁的「登入並保存」也一樣
  await p.click('#sa-home-login'); assert.equal(await p.locator('#sa-age-no').count(), 1); assert.equal(await p.locator('#sa-home-go').count(), 1);
  assert.deepEqual(p.logins, []); assert.equal(gdb.prepare('SELECT COUNT(*) n FROM users').get().n, 2);
  await p.evaluate(() => localStorage.setItem('suising-age-wait', String(Date.now() - 25 * 3600 * 1000))); await p.evaluate(() => SuisingAccount.open());
  assert.equal(await p.locator('#sa-age').count(), 1, '過了 24 小時才會再問');
  await srv.close();
});

T('首頁：遊戲格子是寫在 HTML 裡的真連結；Enter 打開說明卡；排行膠囊；48 個遊戲時格子仍然整齊', async () => {
  const raw = await (await fetch(B + '/')).text();
  const slugs = JSON.parse(fs.readFileSync(site + '/games.json', 'utf8')).map((g) => g.slug).filter((x) => !['zc-duvet', 'noscore', 'autoapi', 'd-war-live'].includes(x));
  assert.deepEqual([...raw.matchAll(/<a class="tile" id="tile-[a-z0-9-]+" href="\/([a-z0-9-]+)"/g)].map((m) => m[1]), slugs, '原始碼裡就有每個遊戲的連結（不用跑 JavaScript）');
  assert.equal((raw.match(/<title>/g) || []).length, 1); assert.equal((raw.match(/<footer/g) || []).length, 1); assert.ok(raw.indexOf('<!-- tiles:end -->') < raw.indexOf('<footer'));
  // 鍵盤：Tab 到格子、按 Enter → 打開說明卡（不直接跳走），卡片上的「開始玩」才是連結
  const d = await device({ viewport: { width: 360, height: 740 } }); const p = await d.open('/');
  await p.focus('#tile-d-sort'); await p.keyboard.press('Enter'); await until(() => p.locator('#dim').isVisible(), 'card');
  assert.equal(p.url(), B + '/'); assert.equal(await p.getAttribute('#c-play', 'href'), '/d-sort'); assert.equal(await p.evaluate(() => document.activeElement.id), 'c-play');
  { const hasRank = !!JSON.parse(fs.readFileSync(new URL('./public/games.json', import.meta.url), 'utf8')).find((g) => g.slug === 'd-sort').rank; assert.equal(await p.locator('#c-rank-head').isVisible(), hasRank, '有排行資料才畫，沒有就什麼都不畫'); }
  await p.keyboard.press('Escape'); assert.equal(await p.evaluate(() => document.activeElement.id), 'tile-d-sort', '關掉後焦點回到格子');
  assert.equal(await p.getAttribute('#tile-d-sort', 'href'), '/d-sort'); assert.equal(await p.getAttribute('#tile-duvet img', 'loading'), 'lazy');
  await d.close();
  // 48 個遊戲、各種長度的排行
  const base = JSON.parse(fs.readFileSync(site + '/games.json', 'utf8')).slice(0, 12), ranks = ['全球下載第3', '台灣付費第12', '日本付費下載第5', '韓國年度下載第8', '日本11月下載第2', 'Reno 指定', '', '這是一個故意寫得非常非常長的排行說明文字超過上限'];
  const many = [...Array(48)].map((_, i) => ({ ...base[i % 12], slug: 'fake-' + i, title: '假遊戲 ' + i, short: i % 7 === 0 ? '很長的短名字測試' : '遊戲' + i, rank: ranks[i % ranks.length] || undefined,
    rankAll: i === 0 ? ['全球下載第3', ...[...Array(20)].map((_, k) => '美國下載第' + (k + 1))] : ranks[i % ranks.length] ? [ranks[i % ranks.length], '台灣下載第9'] : undefined,
    rankNote: i === 0 ? '這是替代版本：原作沒有授權，所以做了玩法相近的版本。' + 'x'.repeat(120) : undefined, tags: [ranks[i % ranks.length] || '標籤', '益智'] }));
  for (const vw of [360, 430]) {
    const d2 = await device({ viewport: { width: vw, height: 780 } }); await d2.ctx.route('**/games.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(many) }));
    const q = await d2.open('/'); await until(async () => (await q.locator('#games .tile').count()) === 48, '48 tiles');
    const info = await q.evaluate(() => { const t = [...document.querySelectorAll('#games .tile')]; return { heights: [...new Set(t.map((e) => Math.round(e.getBoundingClientRect().height)))], lefts: [...new Set(t.map((e) => Math.round(e.getBoundingClientRect().left)))].length,
      over: document.documentElement.scrollWidth > innerWidth, pills: t.map((e) => { const r = e.querySelector('.rank'); return r.className + '|' + r.textContent; }).slice(0, 8), fit: t.every((e) => { const a = e.getBoundingClientRect(), r = e.querySelector('.rank').getBoundingClientRect(); return r.left >= a.left - 6.5 && r.right <= a.right + 6.5; }), full: t.slice(0, 5).every((e) => { const r = e.querySelector('.rank'); return r.scrollWidth <= r.clientWidth + 1; }),
      lazy: t.every((e) => !e.querySelector('img') || e.querySelector('img').loading === 'lazy'), style: (() => { const c = getComputedStyle(t[0].querySelector('.rank')); return [c.backgroundColor, c.borderTopStyle, c.borderTopWidth, c.whiteSpace, c.textOverflow]; })(), reno: getComputedStyle(t[5].querySelector('.rank')).backgroundColor }; });
    assert.equal(info.heights.length, 1, '每個格子一樣高（有沒有排行都一樣）：' + info.heights); assert.equal(info.lefts, 3, '三欄'); assert.equal(info.over, false, '沒有橫向溢出 @' + vw); assert.equal(info.fit, true, '膠囊最多比格子左右各寬 6px（不會碰到隔壁）'); assert.equal(info.full, true, '規格裡的五種排行字樣都完整顯示、沒有被截斷 @' + vw); assert.equal(info.lazy, true);
    assert.deepEqual(info.pills, ['rank|全球下載第3', 'rank|台灣付費第12', 'rank|日本付費下載第5', 'rank|韓國年度下載第8', 'rank|日本11月下載第2', 'rank reno|Reno 指定', 'rank none|', 'rank|這是一個故意寫得非常非常長的排行']);
    assert.match(info.style[2], /^1(\.5)?px$/); info.style[2] = '1.5px';   // 1.5px 在一倍螢幕上會算成 1px
    assert.deepEqual(info.style, ['rgb(246, 206, 107)', 'solid', '1.5px', 'nowrap', 'ellipsis']); assert.equal(info.reno, 'rgb(246, 166, 181)');
    if (SHOTS) await q.screenshot({ path: SHOTS + '/home-48-' + vw + '.png', fullPage: true });
    await q.click('#tile-fake-0'); await until(() => q.locator('#dim').isVisible(), 'card'); await sleep(400);
    assert.equal(await q.textContent('#c-rank-head'), '同類玩法的榜上位置（2026/12 調查）'); assert.deepEqual(await q.evaluate(() => [document.querySelector('#tile-fake-0 .rank').title, document.querySelector('#tile-fake-0 .rank').getAttribute('aria-label'), document.querySelector('#tile-fake-5 .rank').title]), ['同類玩法：全球下載第3', '同類玩法：全球下載第3', '']); assert.equal(await q.locator('#c-rank li').count(), 12, '最多 12 筆');
    assert.equal((await q.textContent('#c-rank-note')).length, 80); assert.deepEqual(await q.evaluate(() => [...document.querySelectorAll('#c-tags span')].map((x) => x.textContent)), ['益智'], '和排行一樣的標籤不重複顯示');
    assert.equal(await q.evaluate(() => { const c = document.querySelector('#dim .card').getBoundingClientRect(), b = document.getElementById('c-play').getBoundingClientRect(); return c.top >= 0 && b.bottom <= innerHeight && c.right <= innerWidth + 0.5; }), true, '說明卡整張在螢幕內');
    if (SHOTS) await q.screenshot({ path: SHOTS + '/home-card-' + vw + '.png' });
    await q.click('#c-back'); await q.click('#tile-fake-6'); await until(() => q.locator('#dim').isVisible(), 'card 6'); assert.equal(await q.locator('#c-rank-head').isVisible(), false); await q.click('#c-back');
    await q.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await sleep(200);
    assert.equal(await q.evaluate(() => Math.round(document.querySelector('footer.site-foot').getBoundingClientRect().bottom) <= innerHeight + 1), true, '捲到底看得到頁尾');
    assert.deepEqual(q.errors, []); await d2.close();
  }
});

let pass = 0; const failed = [];
for (const [name, f] of tests) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) continue;
  const t0 = Date.now();
  try { await f(); pass++; console.log('  ok   ' + name + '  (' + ((Date.now() - t0) / 1000).toFixed(1) + 's)'); }
  catch (e) { failed.push(name); console.log('  FAIL ' + name + '\n       ' + String((e && e.stack) || e).split('\n').slice(0, +(process.env.LINES || 5)).join('\n       ')); }
}
if (csp.length) { failed.push('CSP 違規'); console.log('  FAIL CSP 違規：\n       ' + [...new Set(csp)].join('\n       ')); } else console.log('  ok   所有頁面都沒有 CSP 違規訊息');
console.log('\n給各遊戲的那一行（測試用的就是這幾行）：\n  ' + Object.values(LINES).join('\n  '));
console.log('\n瀏覽器測試: ' + pass + ' / ' + tests.length + ' passed' + (failed.length ? '，失敗：' + failed.join('；') : ''));
await browser.close(); await S.close();
fs.rmSync(site, { recursive: true, force: true });   // 測試用網站是每次重建的，跑完就刪
process.exit(failed.length ? 1 : 0);
