// 瀏覽器測試（Playwright + 本機假伺服器）。跑法：node --no-warnings e2e.mjs
// 測的是 tests/.site：public/ 的複本，加上「加了一行 script」的線上遊戲頁（duvet-alarm、d-war，來自 sync-research/live/）和測試專用頁。
// 每個「裝置」是一個獨立的瀏覽器 context（各自的 localStorage 和 cookie）。靜態頁面會帶上 public/_headers 的 CSP。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startServer, fakeCredential } from './devserver.mjs';
import { buildSite, launch, wire, LINES } from './tests/fixture.mjs';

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
    const p = await ctx.newPage(); p.loads = 0; p.errors = [];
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
  assert.match(await foot.textContent(), /我們致力於打造快速可靠的軟體服務。[\s\S]*法律聲明[\s\S]*Proactive AI SaaS LLC[\s\S]*Sheridan, Wyoming, USA[\s\S]*support@suising\.com[\s\S]*Support@RenoLab\.tv[\s\S]*© 2026 Suising 水星計畫/);
  assert.doesNotMatch(await foot.textContent(), /Bitfinex|更名|投資/);
  assert.equal(await foot.locator('a[href="https://suising.com/terms"]').count(), 1); assert.equal(await foot.locator('a[href="https://suising.com/privacy"]').count(), 1);
  assert.equal(await foot.locator('a[href="https://www.facebook.com/magedotfund"][target="_blank"][rel="noopener noreferrer"]').count(), 1);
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
  const kids = await p.evaluate(() => [...document.querySelector('.sa-sheet').children].map((e) => e.id || e.tagName + ':' + e.className));
  assert.deepEqual(kids, ['sa-title', 'P:', 'DIV:sa-box', 'sa-google', 'sa-msg', 'sa-terms', 'sa-later']);
  assert.match(await p.textContent('#sa-slots'), /目前暫時只開放 100 個名額，還剩 \d+ 個。/);
  assert.equal(await p.isChecked('#sa-mkt-new'), false, '預設不勾');
  assert.equal((await p.textContent('.sa-check')).trim(), '有新遊戲和好康時通知我勾了送禮物');
  assert.equal(await p.locator('.sa-disc').isVisible(), false, '說明預設收起來');
  await p.click('.sa-more'); assert.match(await p.textContent('.sa-disc'), /^勾選代表你明確同意：.*Meta、Google 等廣告平台.*隨時可以在帳號面板關閉。$/);
  assert.equal(await p.textContent('#sa-terms'), '登入即表示同意服務條款與隱私權說明，包含收到我們的遊戲與活動消息；可以隨時在帳號面板關閉。');
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('#sa-terms a')].map((a) => a.getAttribute('href'))), ['https://suising.com/terms', '/privacy']);
  assert.equal(await p.textContent('#sa-later'), '先不要');
  await p.evaluate(() => SuisingAccount.open('remind')); assert.equal(await p.textContent('#sa-title'), '玩到這裡了，要不要把進度存起來？'); assert.equal(await p.textContent('#sa-later'), '先不要，繼續玩');
  await p.click('#sa-later');
  // 沒勾就登入 → notice
  await signIn(p, { sub: 'ui1', email: 'ui1@example.com', given_name: '小安' });
  const state = () => db.prepare("SELECT marketing, marketing_ver FROM users WHERE id='ui1'").get();
  const logN = () => db.prepare("SELECT COUNT(*) n FROM consent_log WHERE user_id='ui1'").get().n;
  assert.equal(state().marketing, 'notice'); assert.equal(state().marketing_ver, '3'); assert.equal(logN(), 1);
  assert.match(await p.textContent('[data-sa-slot]'), /已保存 · 小安/);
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
  await p.click('#sa-home'); assert.match(await p.textContent('#sa-home-full'), /已經滿了/); assert.equal(await p.locator('#sa-home-go').count(), 1); assert.equal(await p.locator('#sa-home-stay').count(), 1);
  await ctx.close(); await full.close();

  const off = await startServer({ root: site, port: 8790, vars: { GOOGLE_CLIENT_ID: '' } });
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 780 } }); await wire(ctx2);
  const q = await ctx2.newPage(); await q.goto(off.url + '/', { waitUntil: 'domcontentloaded' });
  assert.equal(await q.evaluate(() => SuisingAccount.ready), false); assert.equal(await q.locator('[data-sa-card]').isVisible(), false);
  await q.goto(off.url + '/duvet', { waitUntil: 'domcontentloaded' }); await q.waitForFunction(() => window.SuisingAccount); await q.evaluate(() => SuisingAccount.ready);
  assert.equal(await q.locator('[data-sa-slot] button').count(), 0, '登入功能關閉時沒有登入按鈕'); assert.equal(await q.locator('#sa-home').count(), 1);
  await q.click('#sa-home'); await q.waitForURL(off.url + '/'); assert.equal(await q.locator('#sa-back').count(), 0, '直接回首頁，不問');
  await ctx2.close(); await off.close();
});

T('「首頁」按鈕：API 連不上時照樣出現、按了直接回首頁', async () => {
  const d = await device(); await d.ctx.route('**/api/**', (r) => r.abort());
  const p = await d.ctx.newPage(); await p.goto(B + '/noscore', { waitUntil: 'domcontentloaded' });
  assert.equal(await p.evaluate(() => SuisingAccount.ready), false);
  assert.equal((await p.textContent('#sa-home')).trim(), '首頁'); assert.equal(await p.getAttribute('#sa-home', 'aria-label'), '返回首頁');
  const box = await p.locator('#sa-home').boundingBox(); assert.ok(box.height >= 40 && box.x < 20 && box.y < 20, '左上角、至少 40px 高');
  await p.click('#tap'); await p.click('#sa-home'); await p.waitForURL(B + '/');
  await d.close();
});

T('「首頁」按鈕：未登入會問要不要存；繼續玩／直接回首頁（存檔不動）／登入並保存（伺服器有存檔後才回首頁）', async () => {
  const d = await device(); const p = await d.open('/noscore');
  await p.click('#tap'); await p.click('#tap'); await p.click('#tap');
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
  assert.equal(await pa.locator('.sa-float [data-sa-slot] button').count(), 1, '沒有留位置的遊戲：帳號按鈕浮在角落');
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
  // 首頁按鈕和帳號按鈕都在，且沒有蓋到下方的操作按鈕
  const hb = await pb.locator('#sa-home').boundingBox(), dock = await pb.locator('.dock').boundingBox(), big = await pb.locator('#bigBtn').boundingBox();
  assert.ok(hb.y + hb.height < dock.y && hb.y + hb.height < big.y, '首頁按鈕沒有蓋到下方按鈕');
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
  const A = await device(); const pa = await A.open('/duvet', seed(KEY, big));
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
  await pa.reload({ waitUntil: 'domcontentloaded' }); await pa.waitForFunction(() => window.SuisingAccount); await pa.evaluate(() => SuisingAccount.ready); await sleep(800);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM rewards WHERE user_id='dv1'").get().n, 1); assert.ok(await pa.evaluate(() => S.total) < afterGift + perSec * 600, '重新整理不會再送一次');

  const Bd = await device(); const pb = await Bd.open('/duvet');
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
  assert.equal(await pa.locator('.sa-float.top-right [data-sa-slot] button').count(), 1); assert.equal(await pa.locator('.sa-float.top-left #sa-home').count(), 1);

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
  assert.equal(await p.evaluate(() => typeof window.SuisingAccount), 'undefined', '管理頁不載入 account.js');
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
  assert.match(await p.textContent('#list-note'), /明確同意名單.*廣告平台.*可聯絡名單.*取消連結.*已拒絕的人兩份都不會出現/);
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
  await p.goto(B + '/duvet-coin', { waitUntil: 'domcontentloaded' }); await sleep(800);
  assert.deepEqual((d.seen.cdn || []).sort(), ['https://cdn.jsdelivr.net/npm/cannon-es@0.20.0/dist/cannon-es.js', 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js']);
  assert.ok(await p.evaluate(() => !!window.SuisingAccount && localStorage.getItem('suising-sync:duvet-coin') !== null), 'account.js 在 <head> 啟動了');
  const hdr = (await p.request.get(B + '/duvet')).headers()['content-security-policy'];
  assert.match(hdr, /frame-ancestors 'none'/); assert.match(hdr, /connect-src 'self' wss:\/\/play\.suising\.com https:\/\/accounts\.google\.com\/gsi\/;/);
  const priv = await (await p.request.get(B + '/privacy')).text();
  assert.doesNotMatch(priv, /__[A-Z_]+__/); assert.match(priv, /Proactive AI SaaS LLC/); assert.match(priv, /support@suising\.com/); assert.match(priv, /https:\/\/suising\.com\/privacy/); assert.match(priv, /https:\/\/suising\.com\/terms/);
  assert.equal((await p.request.get(B + '/_headers')).status(), 404);
  await d.close();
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
