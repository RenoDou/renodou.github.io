// 開始畫面、新手教學、和 account.js 共存、各尺寸不溢出。用法：node --no-warnings tests/start.test.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { buildSite, launch, device, SHOTS } from './site.mjs';
import { startServer, fakeCredential } from '../devserver.mjs';

const FONTS = process.env.FONTS === '1';
fs.mkdirSync(SHOTS, { recursive: true });
const srv = await startServer({ root: buildSite(), port: +(process.env.PORT || 8931), vars: { SAVE_GAP_MS: '0' } });
const U = srv.url, browser = await launch();
let pass = 0, fail = 0; const results = [];
async function test(name, fn) {
  try { await fn(); pass++; results.push('ok   ' + name); console.log('ok   ' + name); }
  catch (e) { fail++; results.push('FAIL ' + name + '\n     ' + String(e.message).split('\n').slice(0, 6).join('\n     ')); console.log('FAIL ' + name + '\n', e.message); }
}
const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, name + '.png') });
const settle = (page, ms = 350) => page.waitForTimeout(ms);
async function open(slug, w, h, opts = {}) {
  const d = await device(browser, w, h, FONTS);
  if (opts.init) await d.ctx.addInitScript(opts.init);
  await d.page.goto(U + '/' + slug + (opts.q || ''), { waitUntil: 'load' });
  if (FONTS) await d.page.evaluate(() => document.fonts.ready);
  await settle(d.page, 500);
  return d;
}
const center = async (page, sel) => { const b = await page.locator(sel).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const tapSel = async (page, sel) => { const c = await center(page, sel); await page.touchscreen.tap(c.x, c.y); };
const topAt = (page, x, y) => page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? (e.closest('.ss-screen') ? 'start' : e.closest('.sa-back') ? 'sheet' : e.closest('.ss-tut') ? 'tut' : 'game') : 'none'; }, [x, y]);
// 預設是線上的樣子：有上方導覽列（nav.js）和 sound.js。NAV=0：games.json 全部寫 "nav": false、"sound": false，確認沒有導覽列時的舊行為沒有壞。
const BAR = process.env.NAV !== '0';
const overflow = (page, rootSel) => page.evaluate((rootSel) => {
  // 螢幕的大小用 documentElement.clientWidth/Height：有導覽列時 innerWidth/innerHeight 是扣掉導覽列之後的大小，而下面的座標是整個螢幕的
  const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight, bad = [];
  const bar = document.getElementById('sn-bar'), nb = bar && bar.getBoundingClientRect();
  if (document.scrollingElement.scrollWidth > vw + 1) bad.push('page scrollWidth ' + document.scrollingElement.scrollWidth);
  if (document.scrollingElement.scrollHeight > vh + 1 && rootSel !== 'main') bad.push('page scrollHeight ' + document.scrollingElement.scrollHeight);
  const root = document.querySelector(rootSel); if (!root) return ['no ' + rootSel];
  for (const e of root.querySelectorAll('*')) {
    if (e.closest('svg') && e.tagName !== 'svg') continue;
    const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
    if (e.classList.contains('ss-ring') || e.classList.contains('ss-blk')) continue;
    if (r.left < -1 || r.right > vw + 1 || (rootSel !== 'main' && (r.top < -1 || r.bottom > vh + 1))) bad.push((e.id || e.className || e.tagName) + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round));
    if (nb && r.left < nb.right - 1 && r.right > nb.left + 1 && r.top < nb.bottom - 1 && r.bottom > nb.top + 1) bad.push('壓到導覽列 ' + (e.id || e.className || e.tagName) + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round));
    if ((e.tagName === 'BUTTON' || e.tagName === 'H1' || e.tagName === 'P') && e.scrollWidth > e.clientWidth + 1 && cs.overflow === 'visible') bad.push('text overflow ' + (e.id || e.className));
  }
  return bad;
}, rootSel);
const dashed = (page) => page.evaluate(() => {
  const vw = innerWidth, vh = innerHeight; let html = 0, svg = 0, soft = 0;
  for (const el of document.querySelectorAll('*')) {
    const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || r.right < 0 || r.bottom < 0 || r.left > vw || r.top > vh) continue;
    let hid = false; for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const c = getComputedStyle(e); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity === 0) hid = true; } if (hid) continue;
    const cs = getComputedStyle(el);
    if (el instanceof SVGElement) { if (cs.strokeDasharray && cs.strokeDasharray !== 'none' && cs.stroke !== 'none' && !/^1(px)?$/.test(cs.strokeDasharray)) svg++; continue; }
    let d = false; for (const s of ['Top', 'Right', 'Bottom', 'Left']) if (/dashed|dotted/.test(cs['border' + s + 'Style']) && parseFloat(cs['border' + s + 'Width']) > 0) d = true;
    for (const ps of ['::before', '::after']) { const p = getComputedStyle(el, ps); if (p.content !== 'none' && /dashed|dotted/.test(p.borderTopStyle) && parseFloat(p.borderTopWidth) > 0) d = true; }
    if (d) { if (/rgba\(160, 136, 118/.test(cs.borderTopColor)) soft++; else html++; }
  }
  return { html, svg, soft };
});

/* ---------- 1. 第一次進來：開始畫面出現、擋住底下的遊戲 ---------- */
await test('duvet 第一次進來：開始畫面在最上面，兩顆按鈕，新手教學是主要按鈕', async () => {
  const { page, ctx, errors } = await open('duvet', 390, 780);
  assert.equal(await page.locator('#ss-screen').isVisible(), true);
  assert.deepEqual(await page.locator('#ss-acts button').allInnerTexts().then((a) => a.map((t) => t.replace(/\s+/g, ' ').replace(/ [1-5]$/, ''))), ['新手教學 約 30 秒', '直接開始玩']);
  assert.match(await page.locator('#ss-tutorial').getAttribute('class'), /ss-main/);
  assert.equal(await page.locator('.ss-title').innerText(), '棉被點點樂');
  if (BAR) {   // 有導覽列：開始畫面自己不放「回首頁」，導覽列上那顆在開始畫面開著時照樣看得到；喇叭和首頁各一顆、都在導覽列裡
    assert.equal(await page.locator('#ss-home').count(), 0); assert.equal(await page.locator('.ss-top').count(), 0);
    assert.equal(await page.locator('#sn-bar a.sa-home').isVisible(), true); assert.equal(await page.locator('#sn-bar a.sa-home').getAttribute('href'), '/');
    assert.equal(await page.locator('.sx-btn').count(), 1); assert.equal(await page.locator('#sn-bar .sx-btn').count(), 1); assert.equal(await page.locator('.sa-float').count(), 0);
    const sb = await page.locator('#ss-screen').boundingBox(), nb = await page.locator('#sn-bar').boundingBox(); assert.ok(sb.y >= nb.y + nb.height - 0.5, '開始畫面排在導覽列下面');
  } else assert.equal(await page.locator('#ss-home').getAttribute('href'), '/');
  assert.equal(await page.evaluate(() => document.querySelector('.ss-icon img').naturalWidth > 0), true);
  await shot(page, '01-start-first-390x780');
  // 點底下場景的位置：遊戲收不到
  const sc = await page.evaluate(() => { const r = document.getElementById('scene').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.bottom - 12 }; });
  assert.equal(await topAt(page, sc.x, sc.y), 'start');
  for (let i = 0; i < 3; i++) { await page.touchscreen.tap(sc.x, sc.y); await page.waitForTimeout(60); }
  await page.mouse.click(sc.x, sc.y);
  assert.equal(await page.evaluate(() => S.taps), 0, '底下的遊戲不該收到點擊');
  assert.equal(await page.locator('#ss-screen').isVisible(), true);
  // 鍵盤：Esc 沒作用；Tab 只在開始畫面裡繞；焦點移不到底下
  await page.keyboard.press('Escape'); assert.equal(await page.locator('#ss-screen').isVisible(), true);
  const seen = new Set();
  for (let i = 0; i < 8; i++) { await page.keyboard.press('Tab'); seen.add(await page.evaluate(() => (document.activeElement.closest('.ss-screen') ? 'in:' : document.activeElement.closest('#sn-bar') ? 'bar:' : 'OUT:') + (document.activeElement.id || document.activeElement.className.split(' ')[0]))); }
  assert.deepEqual([...seen].filter((s) => s.startsWith('OUT')), []);   // 有導覽列時 Tab 也會走到導覽列的首頁／喇叭／登入（bar:），但走不到底下的遊戲
  assert.ok(seen.size >= 3, 'Tab 應該繞過回首頁和兩顆按鈕：' + [...seen]);
  if (BAR) assert.ok(seen.has('bar:sa-home') && seen.has('bar:sx-btn') && seen.has('in:ss-tutorial') && seen.has('in:ss-play'), 'Tab：導覽列 → 開始畫面的按鈕：' + [...seen]);
  await page.evaluate(() => document.getElementById('scene').focus());
  assert.equal(await page.evaluate(() => !!document.activeElement.closest('.ss-screen')), true, '焦點被拉回開始畫面');
  // 首頁按鈕藏起來；還沒有發事件
  assert.equal(await page.evaluate((bar) => { const h = bar ? document.querySelector('#sn-bar .sa-home') : document.getElementById('sa-home'); return h ? getComputedStyle(h).visibility : 'none'; }, BAR), BAR ? 'visible' : 'hidden', BAR ? '導覽列上的首頁在開始畫面開著時照樣看得到' : '浮動的首頁按鈕藏起來');
  assert.deepEqual(await page.evaluate(() => window.__ev), []);
  assert.equal(await page.evaluate(() => SuisingStart.mode), null);
  assert.deepEqual(errors, []);
  await ctx.close();
});

/* ---------- 2. 直接開始玩 ---------- */
await test('「直接開始玩」：發出 suising:start {mode:play, first:true}，畫面收起來，遊戲可以玩；重新整理後變成「繼續玩」', async () => {
  const { page, ctx, errors } = await open('duvet', 390, 780);
  await tapSel(page, '#ss-play'); await settle(page);
  assert.deepEqual(await page.evaluate(() => window.__ev), [['suising:start', { game: 'duvet', mode: 'play', first: true }]]);
  assert.equal(await page.locator('#ss-screen').count(), 0);
  assert.deepEqual(await page.evaluate(() => SuisingStart.ready.then((d) => [d.mode, SuisingStart.mode, SuisingStart.first])), ['play', 'play', true]);
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('sa-home')).visibility), 'visible');
  await tapSel(page, '#scene'); await tapSel(page, '#scene');
  assert.equal(await page.evaluate(() => S.taps), 2);
  await shot(page, '02-duvet-play-390x780');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('suising-start:duvet')).seen), 1);
  await page.evaluate(() => save());
  await page.reload({ waitUntil: 'load' }); await settle(page, 500);
  assert.deepEqual(await page.locator('#ss-acts button').allInnerTexts().then((a) => a.map((t) => t.replace(/\s+/g, ' ').replace(/ [1-5]$/, ''))), ['繼續玩', '新手教學 約 30 秒']);
  assert.match(await page.locator('#ss-play').getAttribute('class'), /ss-main/);
  await shot(page, '03-start-returning-390x780');
  await page.keyboard.press('Enter'); await settle(page);       // 焦點在主要按鈕上：Enter 就進去
  assert.deepEqual(await page.evaluate(() => window.__ev), [['suising:start', { game: 'duvet', mode: 'play', first: false }]]);
  assert.equal(await page.evaluate(() => S.taps), 2, '存檔還在');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await test('舊玩家（只有存檔、沒有旗標）也算玩過：看到「繼續玩」，舊存檔自動轉成新格式（欄位只多不少）', async () => {
  const old = { e: 1234, total: 5000, taps: 77, tapLvl: 1, g: [3, 1, 0, 0, 0, 0, 0, 0, 0, 0], ach: { tap1: 1 }, seen: {}, fails: 0, events: 0, buff: null, t: 50, nextEv: 999, stage: 2, snoozeUntil: 0, ts: 0 };
  const { page, ctx, errors } = await open('duvet', 390, 780, { init: `if(!localStorage.getItem('blanket-monster-save-v1'))localStorage.setItem('blanket-monster-save-v1', ${JSON.stringify(JSON.stringify(old))})` });
  assert.equal((await page.locator('#ss-play').innerText()).replace(/\s+[1-5]$/, ''), '繼續玩');
  await tapSel(page, '#ss-play'); await settle(page);
  assert.deepEqual(await page.evaluate(() => window.__ev[0][1]), { game: 'duvet', mode: 'play', first: false });
  const s = await page.evaluate(() => { save(); return JSON.parse(localStorage.getItem('blanket-monster-save-v1')); });
  // 改版（24 型態＋魔王）後：舊存檔載入時自動轉成新格式。舊欄位都還在，道具補到 12 格，舊的第 2 個型態（棉被怪）變成新的第 6 個
  for (const k of Object.keys(old)) assert.ok(k in s, '舊欄位還在：' + k);
  assert.equal(s.v, 2); assert.equal(s.taps, 77); assert.deepEqual(s.g, old.g.concat([0, 0])); assert.equal(s.stage, 6); assert.equal(await page.textContent('#stageName'), '棉被怪'); assert.ok(s.total >= 5000 && s.total < 5600); for (const k of Object.keys(old.ach)) assert.equal(s.ach[k], 1, '舊成就還在：' + k); assert.equal(s.wins, 6);
  await shot(page, '04-duvet-oldsave-play-390x780');
  assert.deepEqual(errors, []);
  await ctx.close();
});

/* ---------- 3. 棉被點點樂的互動教學 ---------- */
await test('duvet 互動教學：戳五下 → 看能量 → 買打哈欠 → 看進化 → 按貪睡鍵 → 結束（45 秒內）', async () => {
  const { page, ctx, errors } = await open('duvet', 390, 780);
  const t0 = Date.now();
  await tapSel(page, '#ss-tutorial'); await settle(page, 600);
  assert.deepEqual(await page.evaluate(() => window.__ev), [['suising:start', { game: 'duvet', mode: 'tutorial', first: true }]]);
  assert.equal(await page.locator('#ss-coach').isVisible(), true);
  assert.match(await page.locator('#ss-text').innerText(), /戳我 5 下/);
  await shot(page, '05-tut-1-poke');
  // 洞外面點不到遊戲：點「圖鑑」分頁不會換頁
  await tapSel(page, '#tab-dex'); await settle(page, 100);
  assert.equal(await page.evaluate(() => tab), 'shop', '教學中洞外面的東西點不到');
  const sc = await center(page, '#scene');
  for (let i = 0; i < 5; i++) { await page.touchscreen.tap(sc.x, sc.y - 30); await page.waitForTimeout(140); if (i === 1) { assert.match(await page.locator('#ss-text').innerText(), /再 3 下/); await shot(page, '05-tut-1b-poke-count'); } }
  assert.equal(await page.evaluate(() => S.taps), 5);
  await settle(page);
  assert.match(await page.locator('#ss-text').innerText(), /賴床能量/); await shot(page, '06-tut-2-energy');
  // 這一步是「看」：洞裡也點不到，要按下一步
  await tapSel(page, '#ss-next'); await settle(page, 600);
  assert.match(await page.locator('#ss-text').innerText(), /打哈欠/); await shot(page, '07-tut-3-buy');
  assert.equal(await page.evaluate(() => S.g[0]), 0);
  await tapSel(page, '#buy0'); await settle(page);
  assert.equal(await page.evaluate(() => S.g[0]), 1, '真的買到了');
  assert.match(await page.locator('#ss-text').innerText(), /進化進度/); await shot(page, '08-tut-4-stage');
  await tapSel(page, '#ss-next'); await settle(page, 600);
  assert.match(await page.locator('#ss-text').innerText(), /貪睡鍵/); await shot(page, '09-tut-5-snooze');
  await tapSel(page, '#snz'); await settle(page);
  assert.ok(await page.evaluate(() => S.snoozeUntil > Date.now()), '貪睡鍵按下去了');
  assert.match(await page.locator('#ss-text').innerText(), /教完了/); await shot(page, '10-tut-6-end');
  assert.equal(await page.locator('#ss-skip').isVisible(), false);
  assert.equal(await page.locator('#ss-next').innerText(), '開始玩');
  await tapSel(page, '#ss-next'); await settle(page);
  const secs = (Date.now() - t0) / 1000;
  assert.ok(secs < 45, '教學花了 ' + secs + ' 秒');
  assert.deepEqual(await page.evaluate(() => window.__ev[1]), ['suising:tutorial-end', { game: 'duvet', completed: true }]);
  assert.equal(await page.locator('#ss-tut').isVisible(), false);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('suising-start:duvet')).tut), 1);
  assert.equal(await page.evaluate(() => tutOn), false);
  await tapSel(page, '#tab-dex'); assert.equal(await page.evaluate(() => tab), 'dex', '教學結束後一切照常');
  await shot(page, '11-duvet-after-tutorial-dex');
  console.log('     （自動操作跑完教學 ' + secs.toFixed(1) + ' 秒）');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await test('duvet 教學可以隨時跳過；跳過後遊戲照常、隨機事件恢復', async () => {
  const { page, ctx, errors } = await open('duvet', 390, 780);
  await tapSel(page, '#ss-tutorial'); await settle(page, 600);
  const sc = await center(page, '#scene');
  await page.touchscreen.tap(sc.x, sc.y - 30); await settle(page, 200);
  await tapSel(page, '#ss-skip'); await settle(page);
  assert.deepEqual(await page.evaluate(() => window.__ev[1]), ['suising:tutorial-end', { game: 'duvet', completed: false }]);
  assert.equal(await page.locator('#ss-tut').isVisible(), false);
  assert.equal(await page.evaluate(() => tutOn), false);
  await page.waitForTimeout(400);
  await page.touchscreen.tap(sc.x, sc.y - 30);
  assert.equal(await page.evaluate(() => S.taps), 2);
  await page.waitForTimeout(400);   // 遊戲原本就有的防放大：350ms 內的第二下 click 會被吃掉
  await tapSel(page, '#tab-ach'); assert.equal(await page.evaluate(() => tab), 'ach');
  await shot(page, '12-duvet-ach-tab');
  // 之後從程式再叫一次教學（例如遊戲裡的「怎麼玩」）
  await page.waitForTimeout(400); await tapSel(page, '#tab-shop');
  await page.evaluate(() => SuisingStart.tutorial()); await settle(page, 600);
  assert.equal(await page.locator('#ss-coach').isVisible(), true);
  assert.deepEqual(errors, []);
  await ctx.close();
});

/* ---------- 4. 不用寫程式的投影片教學 ---------- */
await test('投影片教學（JSON）：純文字 → 打亮 → 要求點擊的打亮 ×2 → 結束', async () => {
  const { page, ctx, errors } = await open('zz-slides', 390, 780);
  await shot(page, '20-slides-start');
  await tapSel(page, '#ss-tutorial'); await settle(page, 500);
  assert.equal(await page.locator('#ss-text').innerText(), '這是測試機。\n三步就教完。');
  assert.equal(await page.locator('.ss-dots i').count(), 5);
  await shot(page, '21-slides-1-text');
  // 沒有目標的一步：整個畫面都擋住
  await tapSel(page, '#tap'); assert.equal(await page.evaluate(() => n), 0);
  await tapSel(page, '#ss-next'); await settle(page, 500);
  await shot(page, '22-slides-2-look');
  await tapSel(page, '#score'); await settle(page, 300);
  assert.equal(await page.locator('#ss-text').innerText(), '上面這個數字是分數。', '「看」的步驟點目標不會往下');
  await tapSel(page, '#ss-next'); await settle(page, 600);
  assert.equal(await page.locator('#ss-text').innerText(), '戳一下中間那塊。');
  assert.equal(await page.locator('#ss-next').isVisible(), false); assert.equal(await page.locator('#ss-do').isVisible(), true);
  await shot(page, '23-slides-3-tap-required');
  // 點洞外面（商店）沒有用
  await tapSel(page, '#shop'); await settle(page, 300);
  assert.equal(await page.evaluate(() => shop), 0); assert.equal(await page.locator('#ss-text').innerText(), '戳一下中間那塊。');
  await tapSel(page, '#tap'); await settle(page, 600);
  assert.equal(await page.evaluate(() => n), 1, '目標真的收到那一下');
  assert.equal(await page.locator('#ss-text').innerText(), '再按一下商店。');
  await shot(page, '24-slides-4-tap-click');
  await tapSel(page, '#shop'); await settle(page, 500);
  assert.equal(await page.evaluate(() => shop), 1, 'click 型的目標也收到');
  assert.equal(await page.locator('#ss-next').innerText(), '開始玩');
  await tapSel(page, '#ss-next'); await settle(page);
  assert.deepEqual(await page.evaluate(() => window.__ev), [['suising:start', { game: 'zz-slides', mode: 'tutorial', first: true }], ['suising:tutorial-end', { game: 'zz-slides', completed: true }]]);
  assert.deepEqual(await page.evaluate(() => window.evs.map((e) => e[0])), ['suising:start', 'suising:tutorial-end'], 'window 上也聽得到');
  assert.equal(await page.locator('#ss-tut').isVisible(), false);
  await tapSel(page, '#tap'); assert.equal(await page.evaluate(() => n), 2);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await test('開始畫面的按鈕連點也有反應（遊戲的 350ms 防放大不會把點擊吃掉）；鍵盤不會漏到遊戲', async () => {
  const { page, ctx } = await open('zz-slides', 390, 780);
  await page.keyboard.press('a'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => window.keys || 0), 0, '開始畫面開著時遊戲收不到按鍵');
  await ctx.close();
  const d = await open('zz-slides', 390, 780);
  const c = await center(d.page, '.ss-title');
  await d.page.touchscreen.tap(c.x, c.y); await d.page.waitForTimeout(80);     // 先點一下空白處，再馬上點按鈕
  await tapSel(d.page, '#ss-play'); await settle(d.page);
  assert.equal(await d.page.evaluate(() => window.__ev.length), 1, '350ms 內的第二下仍然算數');
  await d.page.keyboard.press('a'); assert.equal(await d.page.evaluate(() => window.keys || 0), 1, '進去之後鍵盤恢復');
  await d.ctx.close();
});

await test('網址參數：?start=play 和邀請連結（data-skip-if）直接進遊戲，不顯示開始畫面', async () => {
  const a = await open('zz-land', 844, 390, { q: '?room=ABCD' });
  assert.equal(await a.page.locator('#ss-screen').count(), 0);
  assert.deepEqual(await a.page.evaluate(() => window.__ev[0][1]), { game: 'zz-land', mode: 'play', first: true });
  await a.ctx.close();
  const b = await open('zz-slides', 390, 780, { q: '?start=tutorial' });
  assert.equal(await b.page.locator('#ss-screen').count(), 0); assert.equal(await b.page.locator('#ss-coach').isVisible(), true);
  await b.ctx.close();
});

await test('SuisingStart.show()：再叫一次開始畫面（玩過的版本），再選一次會再發事件', async () => {
  const { page, ctx } = await open('zz-slides', 390, 780);
  await tapSel(page, '#ss-play'); await settle(page);
  await page.evaluate(() => SuisingStart.show()); await settle(page);
  assert.equal(await page.locator('#ss-screen').isVisible(), true);
  assert.equal((await page.locator('#ss-play').innerText()).replace(/\s+[1-5]$/, ''), '繼續玩');
  await tapSel(page, '#tap'); assert.equal(await page.evaluate(() => n), 0);
  await tapSel(page, '#ss-play'); await settle(page);
  assert.equal(await page.evaluate(() => window.__ev.length), 2);
  await ctx.close();
});

/* ---------- 5. 和 account.js 共存 ---------- */
const CHIP = BAR ? '#sn-bar button.sa-acct' : '#ss-chip:not([hidden])';   // 有導覽列：圓形帳號按鈕（字在 aria-label）；沒有：開始畫面自己的文字按鈕
const chipText = (page) => BAR ? page.locator(CHIP).getAttribute('aria-label') : page.locator(CHIP).innerText();   // 登入按鈕：有導覽列時在導覽列上，沒有時在開始畫面自己那一排
await test('和 account.js：登入按鈕出現在開始畫面，面板疊在開始畫面上面，Esc 只關面板，登入後按鈕更新', async () => {
  const { page, ctx, errors } = await open('zz-slides', 390, 780);
  await page.waitForSelector(CHIP);
  if (BAR) await page.waitForSelector(CHIP + '.can');
  assert.equal(await chipText(page), '登入保存進度');
  if (BAR) { assert.equal(await page.locator('.sa-float').count(), 0, '沒有浮動的按鈕'); assert.equal(await page.locator('#ss-chip').count(), 0, '開始畫面自己不放登入按鈕'); assert.equal(await page.locator('button.sa-acct').count(), 1); }
  else assert.equal(await page.evaluate(() => [...document.querySelectorAll('.sa-float')].every((f) => getComputedStyle(f).visibility === 'hidden')), true, '浮動的首頁／帳號按鈕在開始畫面時藏起來');
  await tapSel(page, CHIP); await settle(page, 500);
  assert.equal(await page.locator('.sa-back').isVisible(), true);
  const sb = await page.locator('.sa-sheet').boundingBox();
  assert.equal(await topAt(page, sb.x + sb.width / 2, sb.y + 30), 'sheet', '面板在開始畫面上面');
  await shot(page, '30-account-sheet-over-start');
  assert.equal(await page.locator('#fake-google').isVisible(), true);
  await page.keyboard.press('Escape'); await settle(page, 200);
  assert.equal(await page.locator('.sa-back').isVisible(), false); assert.equal(await page.locator('#ss-screen').isVisible(), true);
  await tapSel(page, CHIP); await settle(page, 500);
  await page.evaluate((c) => { window.__cred = c; }, await fakeCredential({ sub: 'ux1', email: 'ux1@example.com', given_name: '阿被' }));
  await page.locator('#fake-google').click(); await page.waitForFunction(() => SuisingAccount.user());
  await settle(page, 600);
  assert.equal(await page.locator('#ss-screen').isVisible(), true, '登入完還在開始畫面');
  if (BAR) assert.match(await chipText(page), /^帳號：阿被（/); else assert.equal(await chipText(page), '已保存 · 阿被');
  await shot(page, '31-start-signed-in');
  await tapSel(page, '#ss-play'); await settle(page, 400);
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('sa-home')).visibility), 'visible');
  assert.equal(await page.locator('button.sa-acct').first().isVisible(), true);
  await shot(page, '32-slides-play-signed-in');
  // 首頁按鈕的確認面板也是新樣式
  await page.locator('#sa-home').click(); await settle(page, 500);
  await shot(page, '33-home-sheet');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await test('duvet 在開始畫面上也看得到登入按鈕（account.js 是動態載入的）；帳號面板的框線是新樣式', async () => {
  const { page, ctx, errors } = await open('duvet', 390, 780);
  await page.waitForSelector(CHIP);
  await tapSel(page, CHIP); await settle(page, 500);
  assert.equal(await page.locator('.sa-back').isVisible(), true);
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('.sa-back *')].filter((e) => /dashed/.test(getComputedStyle(e).borderTopStyle) && parseFloat(getComputedStyle(e).borderTopWidth) > 0).length), 0);
  await shot(page, '34-duvet-account-sheet');
  assert.deepEqual(errors, []);
  await ctx.close();
});

/* ---------- 6. 各尺寸不溢出＋截圖 ---------- */
const SIZES = [[360, 640], [390, 780], [430, 932], [667, 375], [844, 390], [932, 430]];
for (const [w, h] of SIZES) {
  await test(`開始畫面 ${w}x${h}：不溢出、不捲動（第一次／玩過／教學卡）`, async () => {
    const slug = w > h ? 'zz-land' : 'duvet';
    const { page, ctx } = await open(slug, w, h);
    assert.deepEqual(await overflow(page, '#ss-screen'), []);
    const bs = await page.evaluate(() => [...document.querySelectorAll('#ss-acts button:not(.si-more)')].map((b) => { const r = b.getBoundingClientRect(); return [r.width, r.height]; }));
    for (const [bw, bh] of bs) { assert.ok(bh >= 48, '按鈕高度 ' + bh); assert.ok(bw >= 200, '按鈕寬度 ' + bw); }
    const g = await page.evaluate(() => { const r = document.querySelector('.ss-acts').getBoundingClientRect(), t = (document.querySelector('.ss-top') || document.querySelector('.ss-acts')).getBoundingClientRect(), s = document.getElementById('ss-screen').getBoundingClientRect(); return [t.left - s.left, s.right - t.right, r.left - s.left, s.right - r.right]; });
    assert.ok(g.every((x) => x >= 15.5), '左右留 16px：' + g);
    await shot(page, `40-start-first-${w}x${h}`);
    await tapSel(page, '#ss-play'); await settle(page);
    await page.reload({ waitUntil: 'load' }); await settle(page, 500);
    assert.deepEqual(await overflow(page, '#ss-screen'), []);
    await shot(page, `41-start-returning-${w}x${h}`);
    await tapSel(page, '#ss-tutorial'); await settle(page, 600);
    assert.deepEqual(await overflow(page, '#ss-tut'), []);
    await shot(page, `42-tutorial-${w}x${h}`);
    if (slug === 'zz-land') {
      await tapSel(page, '#ss-next'); await settle(page, 500); assert.deepEqual(await overflow(page, '#ss-tut'), []);
      await tapSel(page, '#ss-next'); await settle(page, 600); assert.deepEqual(await overflow(page, '#ss-tut'), []);
      await shot(page, `43-tutorial-tap-${w}x${h}`);
      const cb = await page.locator('#ss-coach').boundingBox(), tb = await page.locator('#tap').boundingBox();
      await page.touchscreen.tap(tb.x + 30, tb.y + (cb.y > tb.y + tb.height / 2 ? 20 : tb.height - 20)); await settle(page, 600);
      assert.equal(await page.locator('#ss-text').innerText(), '再按一下商店。');
    } else {
      // duvet：每一步的說明卡都在畫面裡，而且不會蓋住要點的目標
      const sc = await center(page, '#scene');
      for (let i = 0; i < 5; i++) { await page.touchscreen.tap(sc.x, sc.y - 30); await page.waitForTimeout(120); }
      await settle(page); await tapSel(page, '#ss-next'); await settle(page, 600);
      assert.deepEqual(await overflow(page, '#ss-tut'), []);
      const hit = await page.evaluate(() => { const r = document.getElementById('buy0').getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e && (e.id || e.tagName); });
      await shot(page, `43-tutorial-buy-${w}x${h}`);
      assert.match(String(hit), /buy0|^EM$/, '購買按鈕沒被蓋住：' + hit);
      await tapSel(page, '#buy0'); await settle(page); await tapSel(page, '#ss-next'); await settle(page, 600);
      const hit2 = await page.evaluate(() => { const r = document.getElementById('snz').getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e && e.id; });
      assert.equal(hit2, 'snz');
      await shot(page, `44-tutorial-snooze-${w}x${h}`);
    }
    await ctx.close();
  });
}

await test('橫式遊戲直著拿：開始畫面提醒轉橫', async () => {
  const { page, ctx } = await open('zz-land', 390, 780);
  assert.equal(await page.locator('.ss-turn').innerText(), '這款要把手機轉橫著玩');
  assert.deepEqual(await overflow(page, '#ss-screen'), []);
  await shot(page, '45-start-landscape-game-held-portrait');
  await ctx.close();
});

/* ---------- 7. 框線規則：虛線數量 ---------- */
await test('框線：duvet 遊玩畫面的虛線框（HTML）只剩場景外框一個；首頁和帳號面板沒有虛線框', async () => {
  const { page, ctx } = await open('duvet', 390, 780);
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('#ss-screen *')].filter((e) => /dashed/.test(getComputedStyle(e).borderTopStyle)).length), 0, '開始畫面本身沒有虛線框');
  await tapSel(page, '#ss-play'); await settle(page);
  const d = await dashed(page); console.log('     duvet 遊玩畫面：', JSON.stringify(d));
  assert.equal(d.html, 1, '只剩場景外框');
  await tapSel(page, '#tab-dex'); await settle(page, 200); await shot(page, '50-duvet-dex');
  const d2 = await dashed(page); assert.equal(d2.html, 1);
  await ctx.close();
  const h = await open('', 390, 780);
  assert.equal((await dashed(h.page)).html, 0);
  await shot(h.page, '51-home');
  await h.page.locator('.tile').first().click(); await settle(h.page, 500);
  assert.equal((await dashed(h.page)).html, 0);
  await shot(h.page, '52-home-card');
  assert.deepEqual(await overflow(h.page, 'main'), []);
  await h.page.locator('#c-back').click();
  await h.page.locator('.sa-card .sa-btn').click(); await settle(h.page, 500);
  assert.equal((await dashed(h.page)).html, 0);
  await shot(h.page, '53-home-account-sheet');
  await h.ctx.close();
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
fs.writeFileSync(path.join(SHOTS, 'last-run.txt'), results.join('\n') + '\n\n' + pass + ' passed, ' + fail + ' failed\n');
await browser.close(); await srv.close();
process.exit(fail ? 1 : 0);
