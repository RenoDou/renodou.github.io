// 棉被怪遊樂場：Google 登入與雲端存檔（第二版，資料放 D1）。
// 靜態檔由 ASSETS 提供；/api/* 由這支程式處理。資料表見 migrations/0001_init.sql。
// 設定（wrangler.jsonc）：
//   DB                 D1 資料庫綁定
//   GOOGLE_CLIENT_ID   Google OAuth 用戶端 ID；留空＝登入功能關閉
//   ADMIN_EMAILS       可以用管理頁的 Google 信箱，多個用逗號分隔
//   USER_CAP           開放的註冊名額（預設 100）
//   SAVE_GAP_MS        （選填，測試用）同一遊戲兩次寫入的最短間隔，預設 5000
//
// 重點規則：
//   - 存檔一個人一個遊戲一列，寫入時伺服器比對 rev，舊分頁蓋不掉新進度（回 409 並附上目前那份）。
//   - 行銷狀態只會被「使用者自己的動作」改動，存檔和一般登入都碰不到那個欄位。
//   - 管理功能（/api/admin/*）只認 Authorization: Bearer <Google ID token>，完全不看 cookie。

const GAME_ID = /^[a-z0-9][a-z0-9-]{1,23}$/;
const MAX_SAVE_BYTES = 32 * 1024;          // 單一遊戲存檔上限（UTF-8 位元組）
const MAX_BODY_BYTES = MAX_SAVE_BYTES + 4096;
const SAVE_GAP_MS = 5000;                  // 同一帳號同一遊戲兩次寫入的最短間隔
const MAX_SAVES_PER_DAY = 1000;            // 同一帳號同一遊戲每天最多寫入幾次（正常遊玩約每小時 35 次）
const SESSION_DAYS = 180;
const MAX_SESSIONS = 10;                   // 一個帳號最多同時登入幾台裝置，超過就把最舊的登出
const COOKIE = '__Host-sp_session';        // __Host- 前綴：其他 *.suising.com 的站塞不進這個 cookie
const GOOGLE_CERTS = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_ISS = ['accounts.google.com', 'https://accounts.google.com'];
// 行銷狀態 users.marketing：explicit 明確同意｜notice 未拒絕（依登入說明）｜off 已拒絕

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
  let jwk = (await googleKeys(false)).find((k) => k.kid === header.kid);
  if (!jwk) jwk = (await googleKeys(true)).find((k) => k.kid === header.kid);
  if (!jwk) return null;
  let ok = false;
  try {
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlBytes(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
  } catch (e) { return null; }
  if (!ok) return null;
  const now = Math.floor(Date.now() / 1000);
  if (!env.GOOGLE_CLIENT_ID || payload.aud !== env.GOOGLE_CLIENT_ID) return null;
  if (!GOOGLE_ISS.includes(payload.iss)) return null;
  if (!payload.exp || payload.exp < now) return null;
  if (!payload.sub || !payload.email || payload.email_verified !== true) return null;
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
      .map((g) => ({ slug: g.slug, title: String(g.short || g.title || g.slug).slice(0, 24) }));
    if (list.length) gamesCache = { at: Date.now(), list };
  } catch (e) { /* 讀不到就沿用上一份；完全沒有就一律拒絕 */ }
  return gamesCache.list || [];
}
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
  const user = await q(env, 'SELECT u.id, u.email, u.name, u.marketing FROM sessions x JOIN users u ON u.id = x.user_id WHERE x.token_hash = ?1 AND x.expires_at > ?2', tokenHash, now).first();
  return user ? { user, tokenHash } : null;
}
const saveView = (row, withData) => {
  if (!row || row.rev == null) return null;
  const v = { rev: row.rev, h: row.h, playedAt: row.played_at, updatedAt: row.updated_at, hasPrev: row.prev_at != null };
  if (withData && row.data != null) v.data = JSON.parse(row.data);
  return v;
};

// /api/me 和登入共用的回覆：設定、名額、使用者、這個遊戲的存檔。一次查詢。
const ME_COLS = "u.id, u.email, u.name, u.marketing, (SELECT v FROM meta WHERE k='users') AS used, s.rev, s.h, s.played_at, s.updated_at, s.prev_at, " +
  'CASE WHEN s.rev IS NOT ?3 THEN s.data END AS data, (SELECT 1 FROM rewards r WHERE r.user_id = u.id AND r.game = ?2) AS rewarded';
async function meReply(env, url, now, who, gameParam, have) {
  const cap = capOf(env);
  const game = (await knownGame(env, url, gameParam)) ? gameParam : '';
  const base = { ok: true, now, clientId: env.GOOGLE_CLIENT_ID || '', cap };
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
    user: { uid: (await sha256('uid:' + row.id)).slice(0, 16), name: row.name, email: row.email, marketing: row.marketing } };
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
    q(env, 'INSERT INTO consent_log (user_id, email, action, wording_ver, source, at) SELECT id, email, ?3, ?4, ?5, ?6 FROM users WHERE id = ?1 AND marketing <> ?2', userId, state, action, ver, source, now),
    q(env, 'UPDATE users SET marketing = ?2, marketing_at = ?4, marketing_ver = ?3 WHERE id = ?1 AND marketing <> ?2', userId, state, ver, now),
  ];
}

// 刪除一個帳號在伺服器上的所有資料（存檔、所有裝置的登入狀態、禮物紀錄、同意紀錄），只留一筆不含個資的「已刪除」。
async function removeUser(env, userId, source, now) {
  const res = await env.DB.batch([
    q(env, 'DELETE FROM saves WHERE user_id = ?1', userId),
    q(env, 'DELETE FROM sessions WHERE user_id = ?1', userId),
    q(env, 'DELETE FROM rewards WHERE user_id = ?1', userId),
    q(env, 'DELETE FROM consent_log WHERE user_id = ?1', userId),
    q(env, "INSERT INTO consent_log (user_id, email, action, source, at) SELECT '', '', 'account_deleted', ?2, ?3 WHERE EXISTS (SELECT 1 FROM users WHERE id = ?1)", userId, source, now),
    q(env, "UPDATE meta SET v = MAX(0, v - 1) WHERE k = 'users' AND EXISTS (SELECT 1 FROM users WHERE id = ?1)", userId),
    q(env, 'DELETE FROM users WHERE id = ?1', userId),
  ]);
  return res[6].meta.changes === 1;
}

/* ---------- 登入 ---------- */
async function login(request, env, url, body, now) {
  const p = await verifyGoogle(body.credential, env);
  if (!p) return fail(401, 'bad_credential', 'Google 登入沒有成功，再試一次。');
  // 同一張憑證只能用一次：重播不會多開登入狀態，也幾乎不耗寫入額度
  const fresh = await q(env, 'INSERT INTO login_tokens (h, exp) VALUES (?1, ?2) ON CONFLICT(h) DO NOTHING', await sha256(body.credential), p.exp * 1000).run();
  if (!fresh.meta.changes) return fail(401, 'replayed', '這次登入已經用過了，請再按一次 Google 登入。');

  const cap = capOf(env);
  const name = String(p.given_name || p.name || '').slice(0, 40);
  const email = String(p.email).slice(0, 254);
  const tick = body.marketing === true;                    // 有勾＝明確同意；沒勾＝依登入說明（notice）
  const ver = String(body.ver || '').slice(0, 16);
  const cf = request.cf || {};
  const country = String(cf.country || '').slice(0, 8), city = String(cf.city || '').slice(0, 60);
  const unsub = randomHex(16);
  // 註冊：名額檢查和寫入是同一句 SQL，人數計數在同一筆交易裡 +1，不會超收
  const reg = await env.DB.batch([
    q(env, "INSERT INTO users (id, email, name, created_at, last_login, country, city, marketing, marketing_at, marketing_ver, unsub_token) " +
      "SELECT ?1, ?2, ?3, ?4, ?4, ?5, ?6, ?7, ?4, ?8, ?9 WHERE (SELECT v FROM meta WHERE k='users') < ?10 ON CONFLICT(id) DO NOTHING",
      p.sub, email, name, now, country, city, tick ? 'explicit' : 'notice', ver, unsub, cap),
    q(env, "UPDATE meta SET v = v + 1 WHERE k = 'users' AND EXISTS (SELECT 1 FROM users WHERE id = ?1 AND unsub_token = ?2)", p.sub, unsub),
    q(env, "INSERT INTO consent_log (user_id, email, action, wording_ver, source, at) SELECT id, email, ?3, ?4, 'login_sheet', ?5 FROM users WHERE id = ?1 AND unsub_token = ?2",
      p.sub, unsub, tick ? 'grant' : 'notice', ver, now),
  ]);
  if (reg[0].meta.changes !== 1) {
    const exists = await q(env, 'SELECT id FROM users WHERE id = ?1', p.sub).first();
    if (!exists) return fail(403, 'full', '目前 ' + cap + ' 個名額都滿了。');
    // 已經註冊過：更新基本資料。沒勾不會動行銷狀態；有勾才會把「未拒絕／已拒絕」改成「明確同意」。
    await env.DB.batch([
      q(env, "UPDATE users SET email = ?2, name = CASE WHEN name = '' THEN ?3 ELSE name END, last_login = ?4, " +
        "country = CASE WHEN ?5 <> '' THEN ?5 ELSE country END, city = CASE WHEN ?5 <> '' THEN ?6 ELSE city END WHERE id = ?1", p.sub, email, name, now, country, city),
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
async function writeSave(env, user, game, body, now) {
  if (!body.data || typeof body.data !== 'object' || Array.isArray(body.data)) return fail(400, 'bad_data', '存檔格式不對。');
  const text = JSON.stringify(body.data);
  if (new TextEncoder().encode(text).length > MAX_SAVE_BYTES) return fail(413, 'too_large', '存檔太大。');
  const h = typeof body.h === 'string' ? body.h.slice(0, 32) : '';
  const playedAt = Math.max(0, Math.min(now, Math.floor(Number(body.playedAt)) || 0));
  const score = typeof body.score === 'number' && Number.isFinite(body.score) ? body.score : null;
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
    return page('不想再收到消息？', '<p>按下面的按鈕後，我們不會再寄遊戲與活動消息給你，你的信箱之後也不會再用於廣告投放。帳號和遊戲進度不受影響。</p>' +
      '<form method="post" action="/api/unsub?t=' + t + '"><p><button type="submit">確定取消</button></p></form>');
  }
  const user = await q(env, 'SELECT id, marketing_ver FROM users WHERE unsub_token = ?1', t).first();
  if (user) await env.DB.batch(marketingStatements(env, user.id, 'off', 'unsubscribe_link', user.marketing_ver, 'email_link', now));
  return page('已經取消', '<p>好，不會再寄消息給你，信箱之後也不會再用於廣告投放；已經上傳到廣告平台的名單會在下次更新時移除。之後想再收到，登入後在帳號面板打開就可以。</p>');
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
  const users = (await q(env, 'SELECT id, email, name, created_at, last_login, country, city, marketing, marketing_at, marketing_ver, unsub_token FROM users ORDER BY created_at DESC').all()).results || [];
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
  await q(env, "UPDATE meta SET v = ?1 WHERE k = 'users' AND v <> ?1", users.length).run();       // 順手校正人數計數
  return { games, users };
}
// CSV：以 = + - @ 開頭的文字前面加單引號，避免在試算表裡被當成公式執行
function csvCell(c) {
  if (typeof c === 'number') return String(c);
  c = c == null ? '' : String(c);
  if (/^[=+\-@\t\r]/.test(c)) c = "'" + c;
  return '"' + c.replace(/"/g, '""') + '"';
}
const taipei = (t) => (t ? new Date(t + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ') : '');
const MKT_LABEL = { explicit: '明確同意', notice: '未拒絕', off: '已拒絕' };
async function adminExport(env, url, admin, now) {
  const list = url.searchParams.get('list');
  if (!['explicit', 'contact', 'all'].includes(list)) return fail(400, 'bad_list', '沒有這份名單。');
  const { games, users } = await adminData(env, url);
  const link = (u) => url.origin + '/api/unsub?t=' + u.unsub_token;
  let rows, picked;
  if (list === 'all') {
    picked = users;
    rows = [['名字', '信箱', '地區', '行銷狀態', '狀態時間（台北）', '註冊時間（台北）', '上次登入（台北）', '上次存檔（台北）', ...games.map((g) => g.title)]];
    for (const u of picked) rows.push([u.name, u.email, [u.country, u.city].filter(Boolean).join(' '), MKT_LABEL[u.marketing] || u.marketing, taipei(u.marketing_at),
      taipei(u.created_at), taipei(u.last_login), taipei(u.updated), ...games.map((g) => (u.games[g.slug] && u.games[g.slug].score != null ? u.games[g.slug].score : ''))]);
  } else {
    picked = users.filter((u) => u.marketing === 'explicit' || (list === 'contact' && u.marketing === 'notice'));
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
async function handleApi(request, env, url) {
  const path = url.pathname, now = Date.now(), method = request.method;
  if (!['GET', 'POST'].includes(method)) return fail(405, 'method', '不支援這個請求方式。');
  if (path === '/api/unsub') return unsubscribe(request, env, url, now);

  // 管理：GET 也要帶 Bearer。這裡完全不讀 cookie。
  const isAdminPath = path.startsWith('/api/admin/');
  let admin = null;
  if (isAdminPath) { admin = await adminAuth(request, env); if (admin.error) return admin.error; }

  if (method === 'GET') {
    if (path === '/api/admin/users') {
      const d = await adminData(env, url);
      return json({ ok: true, now, cap: capOf(env), admin: admin.email, games: d.games, users: d.users.map((u) => ({ id: u.id, name: u.name, email: u.email, marketing: u.marketing,
        marketingAt: u.marketing_at, created: u.created_at, lastLogin: u.last_login, updated: u.updated, country: u.country, city: u.city, games: u.games })) });
    }
    if (path === '/api/admin/export') return adminExport(env, url, admin, now);
    if (path === '/api/me') {
      const token = readCookie(request);
      const have = /^-?\d+$/.test(url.searchParams.get('have') || '') ? Number(url.searchParams.get('have')) : -1;
      return json(await meReply(env, url, now, token ? { tokenHash: await sha256(token) } : null, url.searchParams.get('game') || '', have));
    }
    if (path === '/api/status') {   // 管理頁和舊版頁面用：只讀一列計數，不列出任何清單
      const cap = capOf(env), used = (await q(env, "SELECT v FROM meta WHERE k='users'").first('v')) || 0;
      return json({ ok: true, now, cap, used, left: Math.max(0, cap - used), clientId: env.GOOGLE_CLIENT_ID || '' });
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
  const buf = await request.arrayBuffer();
  if (buf.byteLength > MAX_BODY_BYTES) return fail(413, 'too_large', '資料太大。');
  let body;
  try { body = buf.byteLength ? JSON.parse(new TextDecoder().decode(buf)) : {}; } catch (e) { return fail(400, 'bad_json', '資料格式不對。'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400, 'bad_json', '資料格式不對。');

  if (path === '/api/admin/remove') {   // 管理者移除一個帳號（例如被亂註冊佔掉的名額）
    if (typeof body.id !== 'string' || !body.id) return fail(400, 'bad_id', '沒有指定帳號。');
    return json({ ok: true, removed: await removeUser(env, body.id, 'admin', now) });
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
    const got = await q(env, "INSERT INTO rewards (user_id, game, at) SELECT ?1, ?2, ?3 WHERE (SELECT marketing FROM users WHERE id = ?1) = 'explicit' ON CONFLICT(user_id, game) DO NOTHING", user.id, game, now).run();
    if (got.meta.changes === 1) return json({ ok: true, reward: game });
    const m = await q(env, 'SELECT marketing FROM users WHERE id = ?1', user.id).first('marketing');
    return m === 'explicit' ? fail(409, 'already_claimed', '這個遊戲的禮物已經領過了。') : fail(403, 'no_consent', '要先勾選同意才有禮物。');
  }
  return fail(404, 'no_route', '沒有這個功能。');
}

// 給已經有自己 worker 的站用：把 /api/* 交給這個函式，其他路徑它回傳 null，由原本的程式處理。
//   import { handleAccount } from './account-api.js';
//   const r = await handleAccount(request, env); if (r) return r;
export async function handleAccount(request, env) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/')) return null;
  try {
    return await handleApi(request, env, url);
  } catch (e) {
    console.error('api error', url.pathname, e && e.message);
    return fail(500, 'server', '伺服器睡著了，晚點再試。');
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApi(request, env, url);
      } catch (e) {
        console.error('api error', url.pathname, e && e.message);   // 用 wrangler tail 看得到
        return fail(500, 'server', '伺服器睡著了，晚點再試。');
      }
    }
    return env.ASSETS.fetch(request);
  },
};
