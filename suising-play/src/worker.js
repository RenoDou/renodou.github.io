// 棉被怪遊樂場：Google 登入與雲端存檔。
// 靜態檔由 ASSETS 提供；/api/* 由這支程式處理，資料放在 KV（綁定名稱 SAVES）。
//   u:<Google sub>      -> { sub, email, name, marketing, marketingAt, created, updated, saves: { <game>: { data, at } } }
//   s:<sha256(session)> -> { sub }   （180 天後自動過期）
// 設定：vars.GOOGLE_CLIENT_ID = Google OAuth 用戶端 ID
//       vars.ADMIN_EMAILS   = 可以看 /admin 的 Google 信箱，多個用逗號分隔

const CAP = 100;                    // 暫時開放的名額
const GAME_ID = /^[a-z0-9][a-z0-9-]{1,23}$/; // 遊戲代號＝網址路徑，例如 duvet、duvet-coin
const MAX_GAMES_PER_USER = 12;
const MAX_SAVE_BYTES = 8 * 1024;    // 單一遊戲存檔上限
const MIN_WRITE_GAP_MS = 60 * 1000; // 同一帳號同一遊戲兩次寫入的最短間隔
const SESSION_DAYS = 180;
const COOKIE = 'sp_session';
const GOOGLE_CERTS = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_ISS = ['accounts.google.com', 'https://accounts.google.com'];

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
const fail = (status, error, message) => json({ ok: false, error, message }, status);

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function sha256(text) {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}
function b64urlBytes(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
const b64urlJson = (s) => JSON.parse(new TextDecoder().decode(b64urlBytes(s)));

// Google 公鑰快取一小時
let certCache = { at: 0, keys: [] };
async function googleKeys() {
  if (Date.now() - certCache.at < 3600 * 1000 && certCache.keys.length) return certCache.keys;
  const res = await fetch(GOOGLE_CERTS);
  if (!res.ok) throw new Error('certs');
  certCache = { at: Date.now(), keys: (await res.json()).keys || [] };
  return certCache.keys;
}

// 驗證 Google 登入憑證（ID token）。成功回傳 payload，失敗回傳 null。
async function verifyGoogle(credential, env) {
  if (typeof credential !== 'string' || credential.length > 4096) return null;
  const parts = credential.split('.');
  if (parts.length !== 3) return null;
  let header, payload;
  try { header = b64urlJson(parts[0]); payload = b64urlJson(parts[1]); } catch (e) { return null; }
  if (header.alg !== 'RS256') return null;
  const jwk = (await googleKeys()).find((k) => k.kid === header.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlBytes(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
  if (!ok) return null;
  const now = Math.floor(Date.now() / 1000);
  if (!env.GOOGLE_CLIENT_ID || payload.aud !== env.GOOGLE_CLIENT_ID) return null;
  if (!GOOGLE_ISS.includes(payload.iss)) return null;
  if (!payload.exp || payload.exp < now) return null;
  if (!payload.sub || !payload.email || payload.email_verified !== true) return null;
  return payload;
}

// 註冊人數另外記在 meta:count，避免每次開頁面都去列出所有帳號（list 有每日額度）。
// 第一次沒有這個值時才實際數一次。
async function countUsers(env) {
  const cached = await env.SAVES.get('meta:count');
  if (cached !== null && /^\d+$/.test(cached)) return Number(cached);
  let n = 0, cursor;
  do {
    const page = await env.SAVES.list({ prefix: 'u:', cursor });
    n += page.keys.length;
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  await env.SAVES.put('meta:count', String(n));
  return n;
}
async function bumpCount(env, delta) {
  const n = Math.max(0, (await countUsers(env)) + delta);
  await env.SAVES.put('meta:count', String(n));
}

function readCookie(request) {
  const m = (request.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([a-f0-9]{64})'));
  return m ? m[1] : null;
}
const setCookie = (token, maxAge) => COOKIE + '=' + token + '; Path=/; Max-Age=' + maxAge + '; HttpOnly; Secure; SameSite=Lax';

// 目前登入的人；沒登入回傳 null
async function currentUser(request, env) {
  const token = readCookie(request);
  if (!token) return null;
  const session = await env.SAVES.get('s:' + (await sha256(token)), 'json');
  if (!session) return null;
  const user = await env.SAVES.get('u:' + session.sub, 'json');
  return user ? { user, token } : null;
}
const publicUser = (u) => ({ name: u.name, email: u.email, marketing: !!u.marketing });
const isAdmin = (env, u) =>
  !!u && String(env.ADMIN_EMAILS || '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean).includes(String(u.email).toLowerCase());

// 管理頁用：所有帳號的摘要（不含完整存檔）
async function listUsers(env) {
  const out = [];
  let cursor;
  do {
    const page = await env.SAVES.list({ prefix: 'u:', cursor });
    const users = await Promise.all(page.keys.map((k) => env.SAVES.get(k.name, 'json')));
    for (const u of users) {
      if (!u) continue;
      const games = {};
      for (const g of Object.keys(u.saves || {})) {
        const sv = u.saves[g];
        if (sv) games[g] = { at: sv.at, total: Math.floor(Number(sv.data && sv.data.total) || 0), wins: Number(sv.data && sv.data.wins) || 0 };
      }
      out.push({ name: u.name, email: u.email, marketing: !!u.marketing, marketingAt: u.marketingAt || 0, created: u.created || 0,
        lastLogin: u.lastLogin || 0, updated: u.updated || 0, country: u.country || '', city: u.city || '', games });
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return out.sort((a, b) => b.created - a.created);
}

async function handleApi(request, env, url) {
  const path = url.pathname;

  if (request.method === 'GET') {
    if (path === '/api/status') {
      const used = await countUsers(env);
      return json({ ok: true, cap: CAP, used, left: Math.max(0, CAP - used), clientId: env.GOOGLE_CLIENT_ID || '' }, 200, { 'cache-control': 'public, max-age=60' });
    }
    if (path === '/api/me') {
      const cur = await currentUser(request, env);
      if (!cur) return json({ ok: true, user: null });
      return json({ ok: true, user: publicUser(cur.user), admin: isAdmin(env, cur.user), saves: cur.user.saves || {} });
    }
    if (path === '/api/admin/users') {
      const cur = await currentUser(request, env);
      if (!cur) return fail(401, 'not_signed_in', '還沒登入。');
      if (!isAdmin(env, cur.user)) return fail(403, 'not_admin', '這個帳號沒有管理權限。');
      return json({ ok: true, cap: CAP, users: await listUsers(env) });
    }
    return fail(404, 'no_route', '沒有這個功能。');
  }
  if (request.method !== 'POST') return fail(405, 'method', '不支援這個請求方式。');

  // 只接受從本站頁面送出的請求
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin) return fail(403, 'origin', '來源不對。');

  const text = await request.text();
  if (text.length > MAX_SAVE_BYTES + 6000) return fail(413, 'too_large', '資料太大。');
  let body;
  try { body = text ? JSON.parse(text) : {}; } catch (e) { return fail(400, 'bad_json', '資料格式不對。'); }
  if (!body || typeof body !== 'object') return fail(400, 'bad_json', '資料格式不對。');

  if (path === '/api/login') {
    const p = await verifyGoogle(body.credential, env);
    if (!p) return fail(401, 'bad_credential', 'Google 登入沒有成功，再試一次。');
    const key = 'u:' + p.sub;
    const now = Date.now();
    let user = await env.SAVES.get(key, 'json');
    const isNew = !user;
    if (!user) {
      const used = await countUsers(env);
      if (used >= CAP) return fail(403, 'full', '目前 ' + CAP + ' 個名額都滿了。');
      user = { sub: p.sub, email: p.email, name: p.given_name || p.name || '', marketing: false, marketingAt: 0, created: now, updated: 0, saves: {} };
    } else {
      user.email = p.email;
      if (!user.name) user.name = p.given_name || p.name || '';
    }
    // 大概的所在地由 Cloudflare 從連線推得；不保存 IP
    const cf = request.cf || {};
    user.lastLogin = now;
    if (cf.country) { user.country = String(cf.country); user.city = String(cf.city || ''); }
    // 行銷同意只會由使用者主動勾選時開啟；登入時沒勾不會關掉既有的同意
    if (body.marketing === true && !user.marketing) { user.marketing = true; user.marketingAt = now; }
    await env.SAVES.put(key, JSON.stringify(user));
    if (isNew) await bumpCount(env, 1);
    const token = hex(crypto.getRandomValues(new Uint8Array(32)));
    await env.SAVES.put('s:' + (await sha256(token)), JSON.stringify({ sub: p.sub }), { expirationTtl: SESSION_DAYS * 86400 });
    return json({ ok: true, user: publicUser(user), saves: user.saves || {} }, 200, { 'set-cookie': setCookie(token, SESSION_DAYS * 86400) });
  }

  const cur = await currentUser(request, env);
  if (!cur) return fail(401, 'not_signed_in', '還沒登入。');
  const { user, token } = cur;
  const key = 'u:' + user.sub;

  if (path === '/api/logout') {
    await env.SAVES.delete('s:' + (await sha256(token)));
    return json({ ok: true }, 200, { 'set-cookie': setCookie('x', 0) });
  }
  if (path === '/api/marketing') {
    user.marketing = body.marketing === true;
    user.marketingAt = Date.now();
    await env.SAVES.put(key, JSON.stringify(user));
    return json({ ok: true, user: publicUser(user) });
  }
  if (path === '/api/delete') {
    await env.SAVES.delete(key);
    await bumpCount(env, -1);
    await env.SAVES.delete('s:' + (await sha256(token)));
    return json({ ok: true }, 200, { 'set-cookie': setCookie('x', 0) });
  }
  if (path === '/api/save') {
    if (typeof body.game !== 'string' || !GAME_ID.test(body.game)) return fail(400, 'bad_game', '沒有這個遊戲。');
    if (!body.data || typeof body.data !== 'object' || Array.isArray(body.data)) return fail(400, 'bad_data', '存檔格式不對。');
    if (JSON.stringify(body.data).length > MAX_SAVE_BYTES) return fail(413, 'too_large', '存檔太大。');
    const now = Date.now();
    const prev = (user.saves || {})[body.game];
    if (prev && now - prev.at < MIN_WRITE_GAP_MS) return json({ ok: true, skipped: true, at: prev.at });
    user.saves = user.saves || {};
    if (!prev && Object.keys(user.saves).length >= MAX_GAMES_PER_USER) return fail(400, 'too_many_games', '存檔的遊戲數量到上限了。');
    user.saves[body.game] = { data: body.data, at: now };
    user.updated = now;
    await env.SAVES.put(key, JSON.stringify(user));
    return json({ ok: true, at: now });
  }
  return fail(404, 'no_route', '沒有這個功能。');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApi(request, env, url);
      } catch (e) {
        return fail(500, 'server', '伺服器睡著了，晚點再試。');
      }
    }
    return env.ASSETS.fetch(request);
  },
};
