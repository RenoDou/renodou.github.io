// 管理頁的瀏覽器測試：管理頁只在管理專用的主機上（ADMIN_HOST），用自己的 Google 用戶端 ID（ADMIN_CLIENT_ID），不載入 account.js。
// 用法：node --no-warnings tests/admin.test.mjs   （PORT 可以換連接埠；瀏覽器會把 admin.localhost 連到本機）
// 不需要線上遊戲的複本：直接用 public/。
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch, wire } from './fixture.mjs';
import { startServer, fakeCredential } from '../devserver.mjs';

const PORT = +(process.env.PORT || 8932), ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../public');
const PLAY = 'http://localhost:' + PORT, ADMIN = 'http://admin.localhost:' + PORT;
const srv = await startServer({ root: ROOT, port: PORT, vars: { SAVE_GAP_MS: '0', ADMIN_HOST: 'admin.localhost', ADMIN_CLIENT_ID: 'admin-client', SITE_ORIGIN: PLAY } });
const db = srv.env.DB.raw, browser = await launch();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(f, what, ms = 8000) { const t = Date.now(); for (;;) { if (await f()) return; if (Date.now() - t > ms) throw new Error('timeout: ' + what); await sleep(60); } }
const nowSec = () => Math.floor(Date.now() / 1000);
const adminCred = (claims) => fakeCredential({ aud: 'admin-client', iat: nowSec(), ...claims });
const boss = { sub: 'boss', email: 'boss@example.com', given_name: '老闆' };
async function page(url) {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 }, acceptDownloads: true }); const seen = await wire(ctx);
  const p = await ctx.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e)));
  const res = await p.goto(url, { waitUntil: 'domcontentloaded' });
  return { ctx, p, res, seen };
}
let pass = 0; const failed = [];
async function T(name, f) { try { await f(); pass++; console.log('  ok   ' + name); } catch (e) { failed.push(name); console.log('  FAIL ' + name + '\n       ' + String(e && e.stack || e).split('\n').slice(0, 5).join('\n       ')); } }

// 準備幾個玩家（從遊樂場主機登入）
for (const [i, tick] of [[1, true], [2, false], [3, false], [4, true]]) {
  const r = await fetch(PLAY + '/api/login', { method: 'POST', headers: { origin: PLAY, 'content-type': 'application/json' },
    body: JSON.stringify({ credential: await fakeCredential({ sub: 'ad' + i, email: 'ad' + i + '@example.com', given_name: i === 1 ? '=1+1' : i === 2 ? '<img src=x onerror=window.__xss=1>' : '玩家' + i }), marketing: tick, ver: '4' }) });
  assert.equal(r.status, 200);
  if (i === 3) assert.equal((await fetch(PLAY + '/api/marketing', { method: 'POST', headers: { origin: PLAY, 'content-type': 'application/json', cookie: r.headers.get('set-cookie').split(';')[0] }, body: JSON.stringify({ state: 'off' }) })).status, 200);
}

await T('遊樂場主機上沒有管理頁，也沒有管理 API；遊戲頁上的程式拿管理憑證去打也沒用', async () => {
  const { ctx, p, res } = await page(PLAY + '/admin');
  assert.equal(res.status(), 404); assert.equal(await p.locator('#state').count(), 0);
  await p.goto(PLAY + '/', { waitUntil: 'domcontentloaded' });
  const tok = await adminCred(boss);
  // 同一個來源：404（那裡沒有這些路徑）
  assert.deepEqual(await p.evaluate(async (t) => [(await fetch('/api/admin/users', { headers: { authorization: 'Bearer ' + t } })).status, (await fetch('/api/admin/config')).status,
    (await fetch('/api/admin/remove', { method: 'POST', headers: { authorization: 'Bearer ' + t, 'content-type': 'application/json' }, body: '{"id":"ad1"}' })).status], tok), [404, 404, 404]);
  // 跨來源打管理主機：瀏覽器擋掉（沒有 CORS 標頭）；不用預檢的寫法送得出去，但伺服器看來源不對也不做事
  const cross = await p.evaluate(async ([A, t]) => {
    const out = [];
    try { await fetch(A + '/api/admin/users', { headers: { authorization: 'Bearer ' + t } }); out.push('read'); } catch (e) { out.push('blocked'); }
    try { await fetch(A + '/api/admin/remove', { method: 'POST', mode: 'no-cors', headers: { 'content-type': 'text/plain' }, body: '{"id":"ad1"}' }); out.push('sent'); } catch (e) { out.push('blocked'); }
    return out;
  }, [ADMIN, tok]);
  assert.equal(cross[0], 'blocked'); assert.equal(db.prepare('SELECT COUNT(*) n FROM users').get().n, 4, '沒有人被移除');
  await ctx.close();
});

await T('管理主機：嚴格的 CSP、不載入 account.js；玩家登入的憑證和非管理者都被拒；管理者登入後看得到名單、能下載和移除', async () => {
  const { ctx, p, res, seen } = await page(ADMIN + '/admin');
  assert.equal(res.status(), 200);
  const h = res.headers();
  assert.match(h['content-security-policy'], /^default-src 'none'/); assert.doesNotMatch(h['content-security-policy'], /script-src[^;]*unsafe-inline|jsdelivr/); assert.equal(h['content-security-policy'].includes(','), false, '只有一份政策');
  assert.equal(h['cache-control'], 'no-store'); assert.equal(h['x-frame-options'], 'DENY');
  await until(() => p.locator('#fake-google').count(), 'admin login button');
  assert.match(await p.textContent('#state'), /這一頁只有管理者看得到/); assert.equal(await p.locator('#board').isVisible(), false);
  assert.equal(await p.locator('button.sa-acct, .sa-float, [data-sa-slot]').count(), 0, '沒有遊樂場的帳號按鈕'); assert.equal(await p.evaluate(() => typeof window.SuisingAccount), 'undefined');
  assert.equal(await p.evaluate(() => window.__gsi.client_id), 'admin-client', 'Google 登入用的是管理專用的用戶端 ID'); assert.equal(await p.evaluate(() => window.__gsiInits), 1);
  // 寫在頁面裡的 script 跑不起來（CSP）
  assert.equal(await p.evaluate(() => { const s = document.createElement('script'); s.textContent = 'window.__inline = 1'; document.head.appendChild(s); return window.__inline; }), undefined);
  // 管理主機上沒有別的東西
  assert.deepEqual(await p.evaluate(async () => { const o = []; for (const u of ['/duvet', '/account.js', '/api/me', '/api/status', '/games.json']) o.push((await fetch(u)).status); return o; }), [404, 404, 404, 404, 404]);
  // 管理者本人、但發給玩家登入用戶端的憑證：不收
  await p.evaluate((c) => { window.__cred = c; }, await fakeCredential({ ...boss, iat: nowSec() }));
  await p.click('#fake-google'); await until(async () => /登入已過期/.test(await p.textContent('#state')), 'player-audience token rejected'); assert.equal(await p.locator('#board').isVisible(), false);
  // 管理用的憑證、但不是管理者
  await p.evaluate((c) => { window.__cred = c; }, await adminCred({ sub: 'ad2', email: 'ad2@example.com' }));
  await p.click('#fake-google'); await until(async () => /沒有管理權限/.test(await p.textContent('#state')), 'non-admin rejected'); assert.equal(await p.locator('#board').isVisible(), false);
  // 太舊的管理憑證
  await p.evaluate((c) => { window.__cred = c; }, await adminCred({ ...boss, iat: nowSec() - 700 }));
  await p.click('#fake-google'); await until(async () => /登入已過期/.test(await p.textContent('#state')), 'stale token rejected');
  // 管理者
  await p.evaluate((c) => { window.__cred = c; }, await adminCred(boss));
  await p.click('#fake-google'); await until(() => p.locator('#board').isVisible(), 'board');
  assert.equal(await p.textContent('#t-users'), '4'); assert.equal(await p.locator('#rows tr').count(), 4); assert.match(await p.textContent('#who'), /boss@example\.com/);
  // 名字裡的標籤只會被當成字
  assert.equal(await p.evaluate(() => window.__xss), undefined); assert.equal(await p.locator('#rows img').count(), 0); assert.ok((await p.textContent('#rows')).includes('<img src=x onerror=window.__xss=1>'));
  const heads = await p.evaluate(() => [...document.querySelectorAll('#head th')].map((t) => t.textContent));
  assert.deepEqual(heads.slice(0, 7), ['名字', '信箱', '地區', '行銷狀態', '註冊時間', '上次登入', '上次存檔']);
  await p.fill('#q', 'ad3@'); assert.equal(await p.locator('#rows tr').count(), 1); assert.equal(await p.textContent('#rows .pill'), '已拒絕'); await p.fill('#q', '');
  const grab = async (id) => { const [dl] = await Promise.all([p.waitForEvent('download'), p.click(id)]); return fs.readFileSync(await dl.path(), 'utf8'); };
  const ex = await grab('#csv-explicit');
  assert.ok(ex.includes('ad1@') && ex.includes('ad4@') && !ex.includes('ad2@') && !ex.includes('ad3@')); assert.ok(ex.includes('"\'=1+1"'), '公式開頭的名字被加上單引號');
  assert.ok(ex.includes(PLAY + '/api/unsub?t='), '取消連結指向遊樂場主機'); assert.equal(ex.includes('admin.localhost'), false);
  const all = await grab('#csv-all'); assert.ok(all.includes('ad3@') && all.includes('已拒絕'));
  await p.fill('#q', 'ad4@'); await p.click('#rows button'); await p.click('#rows button');
  await until(() => db.prepare("SELECT COUNT(*) n FROM users WHERE id='ad4'").get().n === 0, 'removed');
  assert.equal(await p.getAttribute('a[href^="https://play.suising.com/"]', 'rel'), 'noopener noreferrer');
  // 重新整理後憑證就不在了；憑證沒有落地
  assert.deepEqual(await p.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie]), [0, 0, '']);
  await p.reload({ waitUntil: 'domcontentloaded' }); await until(() => p.locator('#fake-google').count(), 'login again'); assert.equal(await p.locator('#board').isVisible(), false);
  assert.equal(seen.cdn, undefined, '管理頁不碰 jsDelivr'); assert.deepEqual(p.errors, []);
  await ctx.close();
});

await browser.close(); await srv.close();
console.log('\nadmin: ' + pass + ' / ' + (pass + failed.length) + ' passed' + (failed.length ? '，失敗：' + failed.join('；') : ''));
process.exit(failed.length ? 1 : 0);
