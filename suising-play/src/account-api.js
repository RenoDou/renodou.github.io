// 棉被怪遊樂場：Google 登入與雲端存檔（第二版，資料放 D1）。
// 靜態檔由 ASSETS 提供；/api/* 由這支程式處理。資料表見 migrations/0001_init.sql。
// 設定（wrangler.jsonc）：
//   DB                 D1 資料庫綁定
//   GOOGLE_CLIENT_ID   Google OAuth 用戶端 ID；留空＝登入功能關閉
//   ADMIN_EMAILS       可以用管理頁的 Google 信箱，多個用逗號分隔
//   USER_CAP           開放的註冊名額（預設 100）
//   SAVE_GAP_MS        （選填，測試用）同一遊戲兩次寫入的最短間隔，預設 5000
//   MARKETING_MODE     （選填）notice（預設）＝登入即可寄遊戲消息、可隨時關閉，勾選是明確同意；
//                      optin＝只有勾選的人才會被聯絡（新帳號的狀態是 none）
//   AGE_GATE           （選填）off（預設）＝登入面板只寫一行「登入限 13 歲以上」；on＝登入前先選出生年（見 login）
//
// 重點規則：
//   - 存檔一個人一個遊戲一列，寫入時伺服器比對 rev，舊分頁蓋不掉新進度（回 409 並附上目前那份）。
//   - 行銷狀態只會被「使用者自己的動作」改動，存檔和一般登入都碰不到那個欄位。
//   - 管理功能（/api/admin/*）只認 Authorization: Bearer <Google ID token>，完全不看 cookie。

const GAME_ID = /^[a-z0-9][a-z0-9-]{1,23}$/;
const MAX_SAVE_BYTES = 32 * 1024;          // 單一遊戲存檔上限（UTF-8 位元組）
const MAX_BODY_BYTES = MAX_SAVE_BYTES + 4096;
const SCORE_MAX = 1e60;                     // 和 account.js 的上限一樣（放置類遊戲的累積量會到 1e24 以上）
const SAVE_GAP_MS = 5000;                  // 同一帳號同一遊戲兩次寫入的最短間隔
const MAX_SAVES_PER_DAY = 1000;            // 同一帳號同一遊戲每天最多寫入幾次（正常遊玩約每小時 35 次）
const SESSION_DAYS = 180;
const MAX_SESSIONS = 10;                   // 一個帳號最多同時登入幾台裝置，超過就把最舊的登出
const COOKIE = '__Host-sp_session';        // __Host- 前綴：其他 *.suising.com 的站塞不進這個 cookie
const GOOGLE_CERTS = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_ISS = ['accounts.google.com', 'https://accounts.google.com'];
// 行銷狀態 users.marketing：explicit 明確同意（勾選）｜notice 未拒絕（依登入說明，可聯絡）｜none 未同意（不聯絡）｜off 已拒絕
const modeOf = (env) => (env.MARKETING_MODE === 'optin' ? 'optin' : 'notice');
const gateOn = (env) => env.AGE_GATE === 'on';

/* ---------- 流量限制（第一道防線） ---------- */
// 記在這個 isolate 的記憶體裡，不耗任何 D1 讀寫。每個 isolate 各算各的，所以實際上限會比下面的數字寬鬆；
// 要嚴格的全站上限，請在 Cloudflare 後台對 /api/* 再加一條 rate-limiting 規則。
// 會寫入資料庫的動作另外有資料庫層的限制：存檔（每個遊戲 5 秒一次、每天 1000 次）、登入憑證只能用一次、每個帳號最多 10 個登入狀態。
const LIMITS = {            // [次數, 幾秒內]
  login: [20, 60],          // 每個 IP 每分鐘 20 次登入嘗試
  me: [240, 60],            // 每個 IP 每分鐘 240 次 /api/me、/api/status
  session: [120, 60],       // 每個登入狀態（cookie）每分鐘 120 次 /api/me
  unsub: [30, 60],          // 每個 IP 每分鐘 30 次取消訂閱
};
const buckets = new Map();
function limited(kind, id, now) {   // 回傳 0＝放行；否則＝還要等幾秒
  if (!id) return 0;                // 沒有 CF-Connecting-IP（本機測試）就不算 IP 的限制
  const max = LIMITS[kind][0], win = LIMITS[kind][1] * 1000, key = kind + ':' + id;
  let b = buckets.get(key);
  if (!b || now - b.t >= win) { if (buckets.size > 20000) buckets.clear(); b = { t: now, n: 0 }; buckets.set(key, b); }
  b.n++;
  return b.n > max ? Math.max(1, Math.ceil((b.t + win - now) / 1000)) : 0;
}
const tooMany = (wait) => fail(429, 'rate_limited', '太頻繁了，等一下再試。', { retryAfter: wait });

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
  });
const fail = (status, error, message, extra = {}) => json({ ok: false, error, message, ...extra }, status);

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const randomHex = (bytes) => hex(crypto.getRandomValues(new Uint8Array(bytes)));
async function sha256(text) {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}
function b64urlBytes(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
const b64urlJson = (s) => JSON.parse(new TextDecoder().decode(b64urlBytes(s)));
const q = (env, sql, ...args) => env.DB.prepare(sql).bind(...args);
const capOf = (env) => Math.max(0, Math.floor(Number(env.USER_CAP)) || 100);
const gapOf = (env) => (env.SAVE_GAP_MS === undefined || env.SAVE_GAP_MS === '' ? SAVE_GAP_MS : Math.max(0, Number(env.SAVE_GAP_MS) || 0));

/* ---------- Google 登入憑證 ---------- */
// 公鑰快取一小時；遇到沒看過的 kid 會重新抓一次（最多每分鐘一次）。
let certCache = { at: 0, keys: [] };
async function googleKeys(refresh) {
  const age = Date.now() - certCache.at;
  if (certCache.keys.length && age < (refresh ? 60 * 1000 : 3600 * 1000)) return certCache.keys;
  const res = await fetch(GOOGLE_CERTS);
  if (!res.ok) { if (certCache.keys.length) return certCache.keys; throw new Error('certs'); }
  certCache = { at: Date.now(), keys: (await res.json()).keys || [] };
  return certCache.keys;
}
// 驗證 Google ID token。成功回傳 payload，失敗回傳 null。登入和管理頁用同一套規則。
async function verifyGoogle(credential, env) {
  if (typeof credential !== 'string' || credential.length > 4096) return null;
  const parts = credential.split('.');
  if (parts.length !== 3) return null;
  let header, payload;
  try { header = b64urlJson(parts[0]); payload = b64urlJson(parts[1]); } catch (e) { return null; }
  if (!header || !payload || typeof header !== 'object' || typeof payload !== 'object') return null;
  if (header.alg !== 'RS256') return null;
  // 不用連網就能判斷的先檢查（沒設定用戶端 ID、aud 不對、過期…），都過了才去抓 Google 的公鑰
  if (!env.GOOGLE_CLIENT_ID || payload.aud !== env.GOOGLE_CLIENT_ID) return null;
  if (!GOOGLE_ISS.includes(payload.iss)) return null;
  if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
  if (!payload.sub || !payload.email || payload.email_verified !== true) return null;
  let jwk = (await googleKeys(false)).find((k) => k.kid === header.kid);
  if (!jwk) jwk = (await googleKeys(true)).find((k) => k.kid === header.kid);
  if (!jwk) return null;
  let ok = false;
  try {
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlBytes(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
  } catch (e) { return null; }
  if (!ok) return null;
  return payload;
}

/* ---------- 遊戲清單：只接受 games.json 裡有的 slug ---------- */
// 從靜態檔 /games.json 讀，記在記憶體 5 分鐘。新增遊戲只要改那一個檔，不用另外維護名單。
let gamesCache = { at: 0, list: null };
async function gameList(env, url) {
  if (gamesCache.list && Date.now() - gamesCache.at < 5 * 60 * 1000) return gamesCache.list;
  try {
    const res = await env.ASSETS.fetch(new Request(url.origin + '/games.json'));
    const arr = await res.json();
    const list = (Array.isArray(arr) ? arr : []).filter((g) => g && typeof g.slug === 'string' && GAME_ID.test(g.slug))
      .map((g) => ({ slug: g.slug, title: String(g.short || g.title || g.slug).slice(0, 24), account: g.account && typeof g.account === 'object' ? g.account : null,
        name: String(g.title || g.slug).slice(0, 40), desc: String(g.desc || '').slice(0, 200), art: typeof g.art === 'string' && /^\/icons\/[a-z0-9-]+\.svg$/.test(g.art) ? g.art : '', start: g.start !== false }));
    if (list.length) gamesCache = { at: Date.now(), list };
  } catch (e) { /* 讀不到就沿用上一份；完全沒有就一律拒絕 */ }
  return gamesCache.list || [];
}
export function resetGameListCache() { gamesCache = { at: 0, list: null }; }   // 只有測試會用：換一份 games.json 時清掉記憶
const knownGame = async (env, url, slug) => typeof slug === 'string' && GAME_ID.test(slug) && (await gameList(env, url)).some((g) => g.slug === slug);

/* ---------- 登入狀態（cookie） ---------- */
function readCookie(request) {
  const m = (request.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([a-f0-9]{64})'));
  return m ? m[1] : null;
}
const setCookie = (token, maxAge) => COOKIE + '=' + token + '; Path=/; Max-Age=' + maxAge + '; HttpOnly; Secure; SameSite=Lax';

// 目前登入的人（一次查詢）；沒登入回傳 null
async function currentUser(request, env, now) {
  const token = readCookie(request);
  if (!token) return null;
  const tokenHash = await sha256(token);
  const user = await q(env, 'SELECT u.id, u.email, u.name, u.marketing, u.teen FROM sessions x JOIN users u ON u.id = x.user_id WHERE x.token_hash = ?1 AND x.expires_at > ?2', tokenHash, now).first();
  return user ? { user, tokenHash } : null;
}
const saveView = (row, withData) => {
  if (!row || row.rev == null) return null;
  const v = { rev: row.rev, h: row.h, playedAt: row.played_at, updatedAt: row.updated_at, hasPrev: row.prev_at != null };
  if (withData && row.data != null) v.data = JSON.parse(row.data);
  return v;
};

// /api/me 和登入共用的回覆：設定、名額、使用者、這個遊戲的存檔。一次查詢。
const ME_COLS = "u.id, u.email, u.name, u.marketing, u.teen, (SELECT v FROM meta WHERE k='users') AS used, s.rev, s.h, s.played_at, s.updated_at, s.prev_at, " +
  'CASE WHEN s.rev IS NOT ?3 THEN s.data END AS data, (SELECT 1 FROM rewards r WHERE r.user_id = u.id AND r.game = ?2) AS rewarded';
async function meReply(env, url, now, who, gameParam, have) {
  const cap = capOf(env);
  const game = (await knownGame(env, url, gameParam)) ? gameParam : '';
  const base = { ok: true, now, clientId: env.GOOGLE_CLIENT_ID || '', cap, marketingMode: modeOf(env), ageGate: gateOn(env) };
  if (gameParam && !game) base.gameUnknown = true;       // 這個 slug 不在 games.json 裡：不會同步
  let row = null;
  if (who && who.userId) {
    row = await q(env, 'SELECT ' + ME_COLS + ' FROM users u LEFT JOIN saves s ON s.user_id = u.id AND s.game = ?2 WHERE u.id = ?1 AND ?4 > 0', who.userId, game, have, now).first();
  } else if (who && who.tokenHash) {
    row = await q(env, 'SELECT ' + ME_COLS + ' FROM sessions x JOIN users u ON u.id = x.user_id LEFT JOIN saves s ON s.user_id = u.id AND s.game = ?2 WHERE x.token_hash = ?1 AND x.expires_at > ?4', who.tokenHash, game, have, now).first();
  }
  if (!row) {
    const used = (await q(env, "SELECT v FROM meta WHERE k='users'").first('v')) || 0;
    return { ...base, left: Math.max(0, cap - used), user: null, save: null };
  }
  const out = { ...base, left: Math.max(0, cap - row.used), save: null,
    user: { uid: (await sha256('uid:' + row.id)).slice(0, 16), name: row.name, email: row.email, marketing: row.marketing, teen: !!row.teen } };
  if (game) { out.save = saveView(row, true); out.rewarded = !!row.rewarded; }
  else {
    // 首頁：只給每個遊戲的摘要，不給存檔內容
    out.games = {};
    const rows = (await q(env, 'SELECT game, rev, updated_at FROM saves WHERE user_id = ?1', row.id).all()).results || [];
    for (const r of rows) out.games[r.game] = { rev: r.rev, updatedAt: r.updated_at };
  }
  return out;
}

/* ---------- 行銷狀態：只有使用者自己的動作會改，並且每次都留紀錄 ---------- */
// 先寫紀錄、再改狀態，兩句放在同一個 batch（同一筆交易）；狀態沒變就兩句都不會動。
function marketingStatements(env, userId, state, action, ver, source, now) {
  return [
    q(env, "INSERT INTO consent_log (user_id, email, action, wording_ver, source, at) SELECT id, email, ?3, ?4, ?5, ?6 FROM users WHERE id = ?1 AND marketing <> ?2 AND (?2 <> 'explicit' OR teen = 0)", userId, state, action, ver, source, now),
    q(env, "UPDATE users SET marketing = ?2, marketing_at = ?4, marketing_ver = ?3 WHERE id = ?1 AND marketing <> ?2 AND (?2 <> 'explicit' OR teen = 0)", userId, state, ver, now),
  ];
}

// 刪除一個帳號在伺服器上的所有資料（存檔、所有裝置的登入狀態、禮物紀錄、含信箱的同意紀錄）。
// 只留一筆不含姓名和信箱的稽核紀錄：帳號識別碼的雜湊、刪除時間、刪除當下的行銷狀態和文字版本（用來說明「這個人當時的狀態、何時刪除」）。
async function removeUser(env, userId, source, now) {
  const hashed = 'del:' + (await sha256('deleted:' + userId)).slice(0, 32);
  const res = await env.DB.batch([
    q(env, 'DELETE FROM saves WHERE user_id = ?1', userId),
    q(env, 'DELETE FROM sessions WHERE user_id = ?1', userId),
    q(env, 'DELETE FROM rewards WHERE user_id = ?1', userId),
    q(env, 'DELETE FROM consent_log WHERE user_id = ?1', userId),
    q(env, "INSERT INTO consent_log (user_id, email, action, wording_ver, source, at) SELECT ?4, '', 'account_deleted', marketing_ver, ?2 || ':' || marketing, ?3 FROM users WHERE id = ?1", userId, source, now, hashed),
    q(env, "UPDATE meta SET v = MAX(0, v - 1) WHERE k = 'users' AND EXISTS (SELECT 1 FROM users WHERE id = ?1)", userId),
    q(env, 'DELETE FROM users WHERE id = ?1', userId),
  ]);
  return res[6].meta.changes === 1;
}

/* ---------- 登入 ---------- */
// AGE_GATE=on 時，登入面板會先問出生年，只把「13–17 歲（teen）」或「18 歲以上（adult）」這個分類送來，出生年不送也不存。
// teen：帳號記上 teen=1，行銷狀態固定是 none，不能開通知、不能領勾選禮物、不進任何名單。未滿 13 歲在瀏覽器端就不會出現登入按鈕。
async function login(request, env, url, body, now) {
  if (!env.GOOGLE_CLIENT_ID) return fail(403, 'signin_disabled', '登入功能還沒開放。');   // 沒開登入：不驗證、不連 Google
  const gate = gateOn(env), band = gate ? body.ageBand : null;
  if (gate && band !== 'teen' && band !== 'adult') return fail(400, 'age_required', '請先選出生年。');
  const teen = band === 'teen' ? 1 : 0;
  const p = await verifyGoogle(body.credential, env);
  if (!p) return fail(401, 'bad_credential', 'Google 登入沒有成功，再試一次。');
  // 同一張憑證只能用一次：重播不會多開登入狀態，也幾乎不耗寫入額度
  const fresh = await q(env, 'INSERT INTO login_tokens (h, exp) VALUES (?1, ?2) ON CONFLICT(h) DO NOTHING', await sha256(body.credential), p.exp * 1000).run();
  if (!fresh.meta.changes) return fail(401, 'replayed', '這次登入已經用過了，請再按一次 Google 登入。');

  const cap = capOf(env);
  const name = String(p.given_name || p.name || '').slice(0, 40);
  const email = String(p.email).slice(0, 254);
  const tick = body.marketing === true && !teen;           // 有勾＝明確同意
  const start = teen ? 'none' : tick ? 'explicit' : modeOf(env) === 'notice' ? 'notice' : 'none';   // 新帳號一開始的行銷狀態
  const ver = String(body.ver || '').slice(0, 16);
  const cf = request.cf || {};
  const country = String(cf.country || '').slice(0, 8), city = String(cf.city || '').slice(0, 60);
  const unsub = randomHex(16);
  // 註冊：名額檢查和寫入是同一句 SQL，人數計數在同一筆交易裡 +1，不會超收
  const reg = await env.DB.batch([
    q(env, "INSERT INTO users (id, email, name, created_at, last_login, country, city, marketing, marketing_at, marketing_ver, unsub_token, teen) " +
      "SELECT ?1, ?2, ?3, ?4, ?4, ?5, ?6, ?7, ?4, ?8, ?9, ?11 WHERE (SELECT v FROM meta WHERE k='users') < ?10 ON CONFLICT(id) DO NOTHING",
      p.sub, email, name, now, country, city, start, ver, unsub, cap, teen),
    q(env, "UPDATE meta SET v = v + 1 WHERE k = 'users' AND EXISTS (SELECT 1 FROM users WHERE id = ?1 AND unsub_token = ?2)", p.sub, unsub),
    q(env, "INSERT INTO consent_log (user_id, email, action, wording_ver, source, at) SELECT id, email, ?3, ?4, 'login_sheet', ?5 FROM users WHERE id = ?1 AND unsub_token = ?2",
      p.sub, unsub, start === 'explicit' ? 'grant' : start, ver, now),
  ]);
  if (reg[0].meta.changes !== 1) {
    const exists = await q(env, 'SELECT id FROM users WHERE id = ?1', p.sub).first();
    if (!exists) return fail(403, 'full', '目前 ' + cap + ' 個名額都滿了。');
    // 已經註冊過：更新基本資料。沒勾不會動行銷狀態；有勾才會把「未拒絕／已拒絕」改成「明確同意」。
    await env.DB.batch([
      q(env, "UPDATE users SET email = ?2, name = CASE WHEN name = '' THEN ?3 ELSE name END, last_login = ?4, " +
        "country = CASE WHEN ?5 <> '' THEN ?5 ELSE country END, city = CASE WHEN ?5 <> '' THEN ?6 ELSE city END WHERE id = ?1", p.sub, email, name, now, country, city),
      ...(teen ? [q(env, 'UPDATE users SET teen = 1 WHERE id = ?1 AND teen = 0', p.sub), ...marketingStatements(env, p.sub, 'none', 'teen', ver, 'login_sheet', now)] : []),
      ...(tick ? marketingStatements(env, p.sub, 'explicit', 'grant', ver, 'login_sheet', now) : []),
    ]);
  }
  const token = randomHex(32);
  await env.DB.batch([
    q(env, 'INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?1, ?2, ?3, ?4)', await sha256(token), p.sub, now, now + SESSION_DAYS * 86400000),
    q(env, 'DELETE FROM sessions WHERE user_id = ?1 AND (expires_at <= ?2 OR token_hash NOT IN (SELECT token_hash FROM sessions WHERE user_id = ?1 ORDER BY created_at DESC, rowid DESC LIMIT ?3))', p.sub, now, MAX_SESSIONS),
    q(env, 'DELETE FROM login_tokens WHERE exp < ?1', now),
  ]);
  const me = await meReply(env, url, now, { userId: p.sub }, body.game, -1);
  return json(me, 200, { 'set-cookie': setCookie(token, SESSION_DAYS * 86400) });
}

/* ---------- 存檔 ---------- */
async function readSave(env, userId, game) {
  return q(env, 'SELECT rev, h, played_at, updated_at, prev_at, data, day, day_n FROM saves WHERE user_id = ?1 AND game = ?2', userId, game).first();
}
// 存檔內容的形狀：伺服器不懂每個遊戲的欄位（數值由遊戲自己讀檔時檢查），這裡只擋正常存檔不可能有的東西。
// 太多層、第一層欄位太多、無限大的數字（1e999）、__proto__；一行接法的快照 {ls:{…}} 每一項都要是字串。
const MAX_SAVE_DEPTH = 64, MAX_SAVE_FIELDS = 256;
function badShape(data) {
  const top = Object.keys(data);
  if (top.length > MAX_SAVE_FIELDS) return true;
  if (top.length === 1 && top[0] === 'ls') {
    const o = data.ls;
    if (!o || typeof o !== 'object' || Array.isArray(o)) return true;
    const ks = Object.keys(o);
    return ks.length > MAX_SAVE_FIELDS || ks.some((k) => k.length > 200 || k === '__proto__' || typeof o[k] !== 'string');
  }
  const todo = [[data, 1]];
  while (todo.length) {
    const [v, depth] = todo.pop();
    if (depth > MAX_SAVE_DEPTH) return true;
    for (const k of Object.keys(v)) {
      if (k === '__proto__') return true;
      const x = v[k];
      if (typeof x === 'number' && !Number.isFinite(x)) return true;
      if (x && typeof x === 'object') todo.push([x, depth + 1]);
    }
  }
  return false;
}
async function writeSave(env, user, game, body, now) {
  if (!body.data || typeof body.data !== 'object' || Array.isArray(body.data) || badShape(body.data)) return fail(400, 'bad_data', '存檔格式不對。');
  const text = JSON.stringify(body.data);
  if (new TextEncoder().encode(text).length > MAX_SAVE_BYTES) return fail(413, 'too_large', '存檔太大。');
  const h = typeof body.h === 'string' ? body.h.slice(0, 32) : '';
  const playedAt = Math.max(0, Math.min(now, typeof body.playedAt === 'number' ? Math.floor(body.playedAt) || 0 : 0));
  const score = typeof body.score === 'number' && body.score >= 0 && body.score <= SCORE_MAX ? body.score : null;   // 玩家自己報的，只給管理頁參考；不合理的當作沒有
  const base = Number.isInteger(body.base) ? body.base : -1;
  const force = body.force === true ? 1 : 0;                 // 玩家選了「用這台裝置的進度」
  const keep = force || body.keep === true ? 1 : 0;          // 把被換掉的那份留在 prev_data（重置時也會留）
  const day = Math.floor(now / 86400000);
  const gap = gapOf(env);

  // 一句完成「比對 rev＋間隔＋每日上限＋寫入」；不符合任何一項就一列都不會動
  const done = await q(env,
    'UPDATE saves SET prev_data = CASE WHEN ?10 THEN data ELSE prev_data END, prev_at = CASE WHEN ?10 THEN updated_at ELSE prev_at END, ' +
    'rev = rev + 1, h = ?3, played_at = ?4, updated_at = ?5, score = ?6, data = ?7, day_n = CASE WHEN day = ?8 THEN day_n + 1 ELSE 1 END, day = ?8 ' +
    'WHERE user_id = ?1 AND game = ?2 AND (?11 = 1 OR (rev = ?12 AND updated_at <= ?5 - ?13)) AND (day <> ?8 OR day_n < ?9) RETURNING rev',
    user.id, game, h, playedAt, now, score, text, day, MAX_SAVES_PER_DAY, keep, force, base, gap).first();
  if (done) return json({ ok: true, rev: done.rev, now });

  let row = await readSave(env, user.id, game);
  if (!row && (base === 0 || force)) {
    const ins = await q(env, 'INSERT INTO saves (user_id, game, rev, h, played_at, updated_at, score, data, day, day_n) VALUES (?1, ?2, 1, ?3, ?4, ?5, ?6, ?7, ?8, 1) ON CONFLICT(user_id, game) DO NOTHING',
      user.id, game, h, playedAt, now, score, text, day).run();
    if (ins.meta.changes === 1) return json({ ok: true, rev: 1, now });
    row = await readSave(env, user.id, game);                // 另一台裝置剛好搶先寫了第一份
  }
  if (!row || (!force && row.rev !== base)) return fail(409, 'conflict', '帳號裡的進度已經被別的裝置更新了。', { now, save: saveView(row, true) });
  if (row.day === day && row.day_n >= MAX_SAVES_PER_DAY) return fail(429, 'daily_limit', '今天存太多次了，明天再同步。', { now, retryAfter: 86400 - Math.floor((now % 86400000) / 1000) });
  return fail(429, 'too_soon', '剛剛才存過，等一下再試。', { now, retryAfter: Math.max(1, Math.ceil((gap - (now - row.updated_at)) / 1000)) });
}
// 把目前這份和「上一份」對調（上一份＝被強制覆蓋或重置換掉的那份）
async function restoreSave(env, user, game, now) {
  const row = await q(env, "UPDATE saves SET data = prev_data, prev_data = data, prev_at = updated_at, rev = rev + 1, h = '-', played_at = ?3, updated_at = ?3 " +
    'WHERE user_id = ?1 AND game = ?2 AND prev_data IS NOT NULL RETURNING rev, h, played_at, updated_at, prev_at, data', user.id, game, now).first();
  if (!row) return fail(404, 'no_previous', '沒有上一份進度可以還原。');
  return json({ ok: true, now, save: saveView(row, true) });
}

/* ---------- 取消訂閱連結（信件裡用；不用登入，憑連結裡的隨機字串） ---------- */
function page(title, inner) {
  const html = '<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">' +
    '<title>' + title + '</title><style>body{margin:0;background:#F8EFDF;color:#5A3A2E;font-family:"Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif;line-height:1.7}' +
    'main{max-width:520px;margin:0 auto;padding:40px 16px}section{background:#FFF9EE;border:2px dashed #5A3A2E;border-radius:18px;padding:18px}h1{font-size:22px;margin:0 0 8px}p{margin:0 0 12px}' +
    'button{font:inherit;font-weight:900;padding:10px 20px;border-radius:999px;border:2px dashed #5A3A2E;background:#F6CE6B;color:#5A3A2E;cursor:pointer}a{color:inherit}</style></head>' +
    '<body><main><section><h1>' + title + '</h1>' + inner + '<p><a href="/">回棉被怪遊樂場</a></p></section></main></body></html>';
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
    'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'" } });
}
async function unsubscribe(request, env, url, now) {
  const t = url.searchParams.get('t') || '';
  if (!/^[a-f0-9]{32}$/.test(t)) return page('連結不對', '<p>這個取消連結不完整。請從信件裡的連結再點一次，或登入後在帳號面板關閉。</p>');
  if (request.method === 'GET') {
    return page('不想再收到消息？', '<p>按下面的按鈕後，我們不會再寄遊戲與活動消息給你。帳號和遊戲進度不受影響。</p>' +
      '<form method="post" action="/api/unsub?t=' + t + '"><p><button type="submit">確定取消</button></p></form>');
  }
  const user = await q(env, 'SELECT id, marketing_ver FROM users WHERE unsub_token = ?1', t).first();
  if (user) await env.DB.batch(marketingStatements(env, user.id, 'off', 'unsubscribe_link', user.marketing_ver, 'email_link', now));
  return page('已經取消', '<p>好，不會再寄消息給你。之後想再收到，登入後在帳號面板打開就可以。</p>');
}

/* ---------- 管理（只認 Bearer ID token，不看 cookie） ---------- */
async function adminAuth(request, env) {
  const m = (request.headers.get('authorization') || '').match(/^Bearer\s+(\S+)$/i);
  if (!m) return { error: fail(401, 'not_signed_in', '管理功能需要在管理頁重新用 Google 登入。') };
  const p = await verifyGoogle(m[1], env);
  if (!p) return { error: fail(401, 'bad_credential', '登入已過期，請重新登入。') };
  const admins = String(env.ADMIN_EMAILS || '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean);
  if (!admins.includes(String(p.email).toLowerCase())) return { error: fail(403, 'not_admin', '這個帳號沒有管理權限。') };
  return { email: String(p.email) };
}
async function adminData(env, url) {
  const games = await gameList(env, url);
  const users = (await q(env, 'SELECT id, email, name, created_at, last_login, country, city, marketing, marketing_at, marketing_ver, unsub_token, teen FROM users ORDER BY created_at DESC').all()).results || [];
  const saves = (await q(env, 'SELECT user_id, game, score, updated_at FROM saves').all()).results || [];
  const byUser = new Map(users.map((u) => [u.id, u]));
  for (const u of users) { u.games = {}; u.updated = 0; }
  const slugs = new Set(games.map((g) => g.slug));
  for (const s of saves) {
    const u = byUser.get(s.user_id);
    if (!u) continue;
    u.games[s.game] = { score: s.score, at: s.updated_at };
    u.updated = Math.max(u.updated, s.updated_at);
    if (!slugs.has(s.game)) { slugs.add(s.game); games.push({ slug: s.game, title: s.game }); }   // 已下架的遊戲也列出來
  }
  const counter = (await q(env, "SELECT v FROM meta WHERE k='users'").first('v')) || 0;   // 只讀不寫；和實際人數不一樣時，管理頁會出現「重新計算名額」按鈕
  return { games, users, counter };
}
// CSV：以 = + - @ 開頭的文字前面加單引號，避免在試算表裡被當成公式執行
function csvCell(c) {
  if (typeof c === 'number') return String(c);
  c = c == null ? '' : String(c);
  if (/^[=+\-@\t\r]/.test(c)) c = "'" + c;
  return '"' + c.replace(/"/g, '""') + '"';
}
const taipei = (t) => (t ? new Date(t + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ') : '');
const MKT_LABEL = { explicit: '明確同意', notice: '未拒絕', none: '未同意', off: '已拒絕' };
// 可以聯絡誰：明確同意的人；notice 模式再加上「未拒絕」的人。13–17 歲（teen）和已拒絕、未同意的人不在任何名單裡。
const contactable = (env, u, list) => !u.teen && (u.marketing === 'explicit' || (list === 'contact' && modeOf(env) === 'notice' && u.marketing === 'notice'));
async function adminExport(env, url, admin, now) {
  const list = url.searchParams.get('list');
  if (!['explicit', 'contact', 'all'].includes(list)) return fail(400, 'bad_list', '沒有這份名單。');
  const { games, users } = await adminData(env, url);
  const link = (u) => url.origin + '/api/unsub?t=' + u.unsub_token;
  let rows, picked;
  if (list === 'all') {
    picked = users;
    rows = [['名字', '信箱', '地區', '行銷狀態', '狀態時間（台北）', '註冊時間（台北）', '上次登入（台北）', '上次存檔（台北）', ...games.map((g) => g.title)]];
    for (const u of picked) rows.push([u.name, u.email, [u.country, u.city].filter(Boolean).join(' '), (MKT_LABEL[u.marketing] || u.marketing) + (u.teen ? '（13–17 歲）' : ''), taipei(u.marketing_at),
      taipei(u.created_at), taipei(u.last_login), taipei(u.updated), ...games.map((g) => (u.games[g.slug] && u.games[g.slug].score != null ? u.games[g.slug].score : ''))]);
  } else {
    picked = users.filter((u) => contactable(env, u, list));
    rows = [['信箱', '名字', '行銷狀態', '狀態時間（台北）', '文字版本', '取消連結']];
    for (const u of picked) rows.push([u.email, u.name, MKT_LABEL[u.marketing], taipei(u.marketing_at), u.marketing_ver, link(u)]);
  }
  await q(env, "INSERT INTO consent_log (user_id, email, action, source, at) VALUES ('', ?1, 'export', ?2, ?3)", admin.email, list + ':' + picked.length, now).run();
  const name = { explicit: '明確同意名單', contact: '可聯絡名單', all: '全部名單' }[list] + '-' + taipei(now).slice(0, 10) + '.csv';
  return new Response('\ufeff' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n', { headers: {
    'content-type': 'text/csv; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
    'content-disposition': 'attachment; filename="' + list + '-' + taipei(now).slice(0, 10) + '.csv"; filename*=UTF-8\'\'' + encodeURIComponent(name) } });
}

/* ---------- 路由 ---------- */
// 邊讀邊數：沒有寫 content-length 的請求也只會讀到上限為止，不會整包放進記憶體。超過就回傳 null
async function readBody(request) {
  if (!request.body) return new Uint8Array(0);
  const rd = request.body.getReader(), parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    n += value.byteLength;
    if (n > MAX_BODY_BYTES) { await rd.cancel().catch(() => {}); return null; }
    parts.push(value);
  }
  const out = new Uint8Array(n);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.byteLength; }
  return out;
}
async function handleApi(request, env, url) {
  const path = url.pathname, now = Date.now(), method = request.method;
  if (!['GET', 'POST'].includes(method)) return fail(405, 'method', '不支援這個請求方式。');
  const ip = request.headers.get('cf-connecting-ip') || '';
  let wait = 0;
  if (path === '/api/unsub') { if ((wait = limited('unsub', ip, now))) return tooMany(wait); return unsubscribe(request, env, url, now); }
  if (path === '/api/me' || path === '/api/status') { if ((wait = limited('me', ip, now))) return tooMany(wait); }
  if (path === '/api/login') { if ((wait = limited('login', ip, now))) return tooMany(wait); }

  // 管理：GET 也要帶 Bearer。這裡完全不讀 cookie。
  const isAdminPath = path.startsWith('/api/admin/');
  let admin = null;
  if (isAdminPath) { admin = await adminAuth(request, env); if (admin.error) return admin.error; }

  if (method === 'GET') {
    if (path === '/api/admin/users') {
      const d = await adminData(env, url);
      return json({ ok: true, now, cap: capOf(env), admin: admin.email, marketingMode: modeOf(env), counter: d.counter, games: d.games.map((g) => ({ slug: g.slug, title: g.title })),
        users: d.users.map((u) => ({ id: u.id, name: u.name, email: u.email, marketing: u.marketing, teen: !!u.teen,
        marketingAt: u.marketing_at, created: u.created_at, lastLogin: u.last_login, updated: u.updated, country: u.country, city: u.city, games: u.games })) });
    }
    if (path === '/api/admin/export') return adminExport(env, url, admin, now);
    if (path === '/api/me') {
      const token = readCookie(request);
      if (token && (wait = limited('session', token.slice(0, 24), now))) return tooMany(wait);
      const have = /^-?\d+$/.test(url.searchParams.get('have') || '') ? Number(url.searchParams.get('have')) : -1;
      return json(await meReply(env, url, now, token ? { tokenHash: await sha256(token) } : null, url.searchParams.get('game') || '', have));
    }
    if (path === '/api/status') {   // 管理頁和舊版頁面用：只讀一列計數，不列出任何清單
      const cap = capOf(env), used = (await q(env, "SELECT v FROM meta WHERE k='users'").first('v')) || 0;
      return json({ ok: true, now, cap, used, left: Math.max(0, cap - used), clientId: env.GOOGLE_CLIENT_ID || '', marketingMode: modeOf(env), ageGate: gateOn(env) });
    }
    const cur = await currentUser(request, env, now);
    if (!cur) return fail(401, 'not_signed_in', '還沒登入。');
    const gm = path.match(/^\/api\/save\/([a-z0-9-]+)$/);
    if (gm) {
      if (!(await knownGame(env, url, gm[1]))) return fail(400, 'bad_game', '沒有這個遊戲。');
      const row = await readSave(env, cur.user.id, gm[1]);
      if (row && String(row.rev) === url.searchParams.get('have')) return json({ ok: true, now, same: true });
      return json({ ok: true, now, save: saveView(row, true) });
    }
    if (path === '/api/me/export') {   // 下載自己的資料
      const u = await q(env, 'SELECT email, name, created_at, last_login, country, city, marketing, marketing_at, marketing_ver FROM users WHERE id = ?1', cur.user.id).first();
      const saves = (await q(env, 'SELECT game, rev, played_at, updated_at, score, data FROM saves WHERE user_id = ?1', cur.user.id).all()).results || [];
      const log = (await q(env, 'SELECT action, wording_ver, source, at FROM consent_log WHERE user_id = ?1 ORDER BY id', cur.user.id).all()).results || [];
      const rewards = (await q(env, 'SELECT game, at FROM rewards WHERE user_id = ?1', cur.user.id).all()).results || [];
      return json({ exportedAt: now, account: u, saves: saves.map((s) => ({ ...s, data: JSON.parse(s.data) })), marketingLog: log, rewards }, 200,
        { 'content-disposition': 'attachment; filename="suising-play-my-data.json"' });
    }
    return fail(404, 'no_route', '沒有這個功能。');
  }

  // 以下都是 POST：只接受本站頁面送出的 JSON（擋跨站請求）
  const origin = request.headers.get('origin'), site = request.headers.get('sec-fetch-site');
  if (origin ? origin !== url.origin : site !== 'same-origin') return fail(403, 'origin', '來源不對。');
  if (site && site !== 'same-origin') return fail(403, 'origin', '來源不對。');
  if (!(request.headers.get('content-type') || '').toLowerCase().includes('application/json')) return fail(415, 'content_type', '資料格式不對。');
  if (Number(request.headers.get('content-length') || 0) > MAX_BODY_BYTES) return fail(413, 'too_large', '資料太大。');
  const buf = await readBody(request);
  if (!buf) return fail(413, 'too_large', '資料太大。');
  let body;
  try { body = buf.byteLength ? JSON.parse(new TextDecoder().decode(buf)) : {}; } catch (e) { return fail(400, 'bad_json', '資料格式不對。'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400, 'bad_json', '資料格式不對。');

  if (path === '/api/admin/remove') {   // 管理者移除一個帳號（例如被亂註冊佔掉的名額）
    if (typeof body.id !== 'string' || !body.id) return fail(400, 'bad_id', '沒有指定帳號。');
    return json({ ok: true, removed: await removeUser(env, body.id, 'admin', now) });
  }
  if (path === '/api/admin/recount') {  // 名額計數和實際人數對不上時，由管理者按按鈕校正（GET 不寫資料庫）
    await q(env, "UPDATE meta SET v = (SELECT COUNT(*) FROM users) WHERE k = 'users'").run();
    return json({ ok: true, users: (await q(env, "SELECT v FROM meta WHERE k='users'").first('v')) || 0 });
  }
  if (isAdminPath) return fail(404, 'no_route', '沒有這個功能。');
  if (path === '/api/login') return login(request, env, url, body, now);

  const cur = await currentUser(request, env, now);
  if (!cur) return fail(401, 'not_signed_in', '還沒登入。');
  const { user, tokenHash } = cur;

  if (path === '/api/logout') {
    await q(env, 'DELETE FROM sessions WHERE token_hash = ?1', tokenHash).run();
    return json({ ok: true }, 200, { 'set-cookie': setCookie('x', 0) });
  }
  if (path === '/api/marketing') {
    // 使用者只能把狀態設成「明確同意」或「已拒絕」；「未拒絕」只會出現在註冊當下
    const state = body.state;
    if (state !== 'explicit' && state !== 'off') return fail(400, 'bad_state', '資料格式不對。');
    if (user.teen) return fail(403, 'teen', '這個帳號不能開啟通知。');
    const source = body.source === 'login_sheet' ? 'login_sheet' : 'account_panel';
    await env.DB.batch(marketingStatements(env, user.id, state, state === 'off' ? 'withdraw' : 'grant', String(body.ver || '').slice(0, 16), source, now));
    const m = await q(env, 'SELECT marketing FROM users WHERE id = ?1', user.id).first('marketing');
    return json({ ok: true, marketing: m });
  }
  if (path === '/api/delete') {
    await removeUser(env, user.id, 'account_panel', now);
    return json({ ok: true }, 200, { 'set-cookie': setCookie('x', 0) });
  }
  const sm = path.match(/^\/api\/(save|reward)\/([a-z0-9-]+)(\/restore)?$/);
  if (sm) {
    const game = sm[2];
    if (!(await knownGame(env, url, game))) return fail(400, 'bad_game', '沒有這個遊戲。');
    if (sm[1] === 'save') return sm[3] ? restoreSave(env, user, game, now) : writeSave(env, user, game, body, now);
    if (sm[3]) return fail(404, 'no_route', '沒有這個功能。');
    // 禮物：目前是「明確同意」而且這個遊戲還沒領過才會成功。一個帳號一個遊戲一次，之後取消同意也不收回。
    const got = await q(env, "INSERT INTO rewards (user_id, game, at) SELECT ?1, ?2, ?3 WHERE (SELECT marketing FROM users WHERE id = ?1 AND teen = 0) = 'explicit' ON CONFLICT(user_id, game) DO NOTHING", user.id, game, now).run();
    if (got.meta.changes === 1) return json({ ok: true, reward: game });
    const m = await q(env, 'SELECT marketing FROM users WHERE id = ?1', user.id).first('marketing');
    return m === 'explicit' && !user.teen ? fail(409, 'already_claimed', '這個遊戲的禮物已經領過了。') : fail(403, 'no_consent', '要先勾選同意才有禮物。');
  }
  return fail(404, 'no_route', '沒有這個功能。');
}

/* ---------- 自動幫每個遊戲頁加上 account.js 和 start.js（遊戲作者什麼都不用做） ---------- */
// 網址剛好是 /<slug>（games.json 裡有的）而且回來的是 HTML，就在 <head> 開頭標籤的正後面插入：
//   <script src="/account.js" data-game="<slug>" data-auto="1"></script>      （頁面裡還沒有提到 /account.js 時）
//   <script src="/start.js" data-game="<slug>" data-title=… data-tagline=… data-icon=… data-auto="1"></script>
//                                                                              （頁面裡還沒有提到 /start.js，而且 games.json 沒有寫 "start": false 時）
// games.json 該遊戲的選填欄位 "account": { "keys", "score", "home", "chip", "reward", "mount" } 會變成 account.js 那一行的 data- 屬性。
// 首頁、/admin、/privacy、其他路徑一律不動（回傳 null，交給原本的程式）。
// 為了判斷「頁面是不是已經自己接了」，一定要先讀完整頁，所以這裡用字串處理而不是 HTMLRewriter；
// Workers 和本機測試跑的是同一段程式。遊戲頁最大約 125 KB，處理時間遠低於 1 毫秒。
// 插入點固定在 <head…> 的正後面，所以不會落在別的工具用註解標出來的區塊（例如 <!-- seo:start --> … <!-- seo:end -->）裡面。
const SECURITY_HEADERS = {
  // 和 public/_headers 的 /* 規則同一份（測試會比對兩邊是否一致）。只有在 ASSETS 的回應沒有帶 CSP 時才補上。
  'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/client https://cdn.jsdelivr.net/npm/three@0.160.0/ https://cdn.jsdelivr.net/npm/cannon-es@0.20.0/; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com/gsi/style; font-src 'self' https://fonts.gstatic.com; connect-src 'self' wss://play.suising.com https://accounts.google.com/gsi/; frame-src https://accounts.google.com/gsi/; img-src 'self' data: blob:; media-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
};
const attr = (v) => String(v).slice(0, 300).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function accountTag(game) {
  let tag = '<script src="/account.js" data-game="' + game.slug + '" data-auto="1"';
  const a = game.account || {};
  for (const k of ['keys', 'score', 'home', 'chip', 'reward', 'mount']) {
    const v = Array.isArray(a[k]) ? a[k].join(',') : a[k];
    if (typeof v === 'string' && v) tag += ' data-' + k + '="' + attr(v) + '"';
  }
  return tag + '></script>';
}
function startTag(game) {
  const first = (/^[^。！？!?]*[。！？!?]?/.exec(game.desc || '') || [''])[0];     // 介紹的第一句
  return '<script src="/start.js" data-game="' + game.slug + '" data-title="' + attr(game.name || game.slug) + '"' +
    (first ? ' data-tagline="' + attr(first) + '"' : '') + (game.art ? ' data-icon="' + attr(game.art) + '"' : '') + ' data-auto="1"></script>';
}
// 把一段標籤插在 <head…> 正後面；頁面裡已經出現 needle（例如 '/account.js'，靜態標籤或程式動態載入都算）就不插。
// 沒有 <head> 就放在 <html…> 或 <!doctype…> 後面，都沒有就放最前面。
export function injectHead(html, tag, needle) {
  if (needle && html.includes(needle)) return html;
  const m = /<head(\s[^>]*)?>/i.exec(html) || /<html(\s[^>]*)?>/i.exec(html) || /<!doctype[^>]*>/i.exec(html);
  const at = m ? m.index + m[0].length : 0;
  return html.slice(0, at) + '\n' + tag + html.slice(at);
}
export async function serveWithAccount(request, env) {
  if (request.method !== 'GET') return null;
  const url = new URL(request.url);
  const m = /^\/([a-z0-9][a-z0-9-]{1,23})\/?$/.exec(url.pathname);
  if (!m) return null;
  const game = (await gameList(env, url)).find((g) => g.slug === m[1]);
  if (!game) return null;
  // 不把瀏覽器的 If-None-Match 轉給靜態檔：內容被我們改過，要用自己的 ETag 判斷
  const res = await env.ASSETS.fetch(new Request(url.toString(), { headers: { accept: request.headers.get('accept') || '*/*' } }));
  if (res.status !== 200 || !/text\/html/i.test(res.headers.get('content-type') || '')) return res;   // 轉址、404 等照原樣回
  const tags = accountTag(game) + (game.start ? startTag(game) : '');
  let html = await res.text();
  if (game.start) html = injectHead(html, startTag(game), '/start.js');     // 後插的會排在前面，所以先插 start.js
  html = injectHead(html, accountTag(game), '/account.js');                 // 結果：<head> → account.js → start.js → 原本的內容
  const headers = new Headers(res.headers);                         // 原本的標頭（快取、_headers 的 CSP 等）全部保留
  headers.delete('content-length'); headers.delete('content-encoding');
  headers.set('content-type', 'text/html; charset=utf-8');          // 插入的標籤排在 <meta charset> 前面，所以編碼直接寫在標頭裡
  for (const k of Object.keys(SECURITY_HEADERS)) if (!headers.has(k)) headers.set(k, SECURITY_HEADERS[k]);
  if (!headers.has('cache-control')) headers.set('cache-control', 'public, max-age=0, must-revalidate');
  const etag = '"sa-' + (await sha256((res.headers.get('etag') || String(html.length)) + tags)).slice(0, 20) + '"';
  headers.set('etag', etag);
  if (request.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers });
  return new Response(html, { status: 200, headers });
}

// 給已經有自己 worker 的站用（例如還有 /ws/* 的多人遊戲）：在它的 fetch 最前面加這兩行。
// 兩個函式遇到不歸自己管的路徑都回傳 null，原本的路由照常執行。
//   import { handleAccount, serveWithAccount } from './account-api.js';
//   const r = (await handleAccount(request, env)) || (await serveWithAccount(request, env)); if (r) return r;
// wrangler 設定要讓遊戲頁的請求先進 worker：assets.run_worker_first 設成 true，
// 或用陣列（見 wrangler.jsonc）；只設 ["/api/*"] 的話遊戲頁不會經過這裡，就不會自動加上 account.js。
export async function handleAccount(request, env) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/')) return null;
  try {
    return await handleApi(request, env, url);
  } catch (e) {
    console.error('api error', url.pathname, e && e.message);   // 用 wrangler tail 看得到
    return fail(500, 'server', '伺服器睡著了，晚點再試。');
  }
}

export default {
  async fetch(request, env) {
    return (await handleAccount(request, env)) || (await serveWithAccount(request, env)) || env.ASSETS.fetch(request);
  },
};
