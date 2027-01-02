// 本機測試用：用 Node 內建的 SQLite 模擬 D1、假的 Google 公鑰，跑同一支 worker。不會部署，也不需要網路。
// 用法：node devserver.mjs [靜態檔資料夾] [port]；測試程式則 import { startServer } 來用。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import worker from './src/worker.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const tick = () => new Promise((r) => setImmediate(r));   // 每句 SQL 前讓出一次，讓同時進來的請求像真的 D1 一樣交錯

/* ---------- 模擬 D1：只做 worker 用到的 prepare / bind / first / run / all / batch ---------- */
class Stmt {
  constructor(db, sql, args) { this.db = db; this.sql = sql; this.args = args || []; }
  bind(...args) {
    for (const a of args) if (a === undefined) throw new Error('D1_TYPE_ERROR: undefined bind');   // 真的 D1 也會拒絕 undefined
    return new Stmt(this.db, this.sql, args.map((a) => (typeof a === 'boolean' ? Number(a) : a)));
  }
  exec() {
    const st = this.db.prepare(this.sql);
    const reads = /^\s*SELECT/i.test(this.sql) || /\bRETURNING\b/i.test(this.sql);
    if (reads) { const results = st.all(...this.args).map((r) => ({ ...r })); return { success: true, results, meta: { changes: 0 } }; }
    const r = st.run(...this.args);
    return { success: true, results: [], meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  }
  async run() { await tick(); return this.exec(); }
  async all() { await tick(); return this.exec(); }
  async first(col) { await tick(); const row = this.exec().results[0]; return row === undefined ? null : col ? row[col] : row; }
}
export function makeD1() {
  const db = new DatabaseSync(':memory:');
  const dir = path.join(HERE, 'migrations');                // 和線上一樣：照檔名順序把每個 migration 都套用
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  return {
    raw: db,                                                 // 測試直接查資料用
    prepare: (sql) => new Stmt(db, sql),
    async batch(stmts) {                                     // 和 D1 一樣：整批是一筆交易
      await tick();
      db.exec('BEGIN');
      try { const out = stmts.map((s) => s.exec()); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
  };
}

/* ---------- 假的 Google：自己產生金鑰，攔截公鑰網址 ---------- */
const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), kid: 'test', alg: 'RS256', use: 'sig' };
export const google = { keys: [jwk], fetches: 0 };           // 測試可以換掉 keys 來模擬 Google 換金鑰
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, o) => {
  if (String(u).includes('googleapis.com/oauth2/v3/certs')) { google.fetches++; return new Response(JSON.stringify({ keys: google.keys })); }
  return realFetch(u, o);
};
const b64 = (x) => Buffer.from(x).toString('base64url');
let jti = 0;
export async function fakeCredential(claims = {}, headerExtra = {}) {
  const h = b64(JSON.stringify({ alg: 'RS256', kid: 'test', ...headerExtra }));
  const p = b64(JSON.stringify({ iss: 'https://accounts.google.com', aud: 'test-client', exp: Math.floor(Date.now() / 1000) + 600, email_verified: true, jti: 'j' + (++jti), ...claims }));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', kp.privateKey, new TextEncoder().encode(h + '.' + p));
  return h + '.' + p + '.' + b64(new Uint8Array(sig));
}

/* ---------- 靜態檔（含 _headers 的簡化版規則：/* 和 /路徑、/路徑/*） ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8', '.png': 'image/png' };
function headerRules(root) {
  const file = path.join(root, '_headers');
  if (!fs.existsSync(file)) return [];
  const rules = []; let cur = null;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) { cur = { pattern: line.trim(), set: [] }; rules.push(cur); continue; }
    const t = line.trim();
    if (t.startsWith('! ')) cur.set.push([t.slice(2).trim().toLowerCase(), null]);
    else { const i = t.indexOf(':'); cur.set.push([t.slice(0, i).trim().toLowerCase(), t.slice(i + 1).trim()]); }
  }
  return rules;
}
function headersFor(rules, pathname) {
  const out = {};
  for (const r of rules) {
    const hit = r.pattern.endsWith('*') ? pathname.startsWith(r.pattern.slice(0, -1)) : pathname === r.pattern;
    if (!hit) continue;
    for (const [k, v] of r.set) { if (v === null) delete out[k]; else out[k] = out[k] ? out[k] + ', ' + v : v; }
  }
  return out;
}

export function makeEnv(root, vars = {}) {
  const rules = headerRules(root);
  return {
    DB: makeD1(), GOOGLE_CLIENT_ID: 'test-client', ADMIN_EMAILS: 'boss@example.com', USER_CAP: '100', ...vars,
    ASSETS: { async fetch(req) {
      const p = decodeURIComponent(new URL(req.url).pathname);
      let f = path.join(root, p);
      if (!f.startsWith(path.resolve(root))) return new Response('404', { status: 404 });
      if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); else if (!fs.existsSync(f) && fs.existsSync(f + '.html')) f += '.html';
      if (!fs.existsSync(f) || path.basename(f) === '_headers') return new Response('404', { status: 404 });
      return new Response(fs.readFileSync(f), { headers: { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache', ...headersFor(rules, p) } });
    } },
  };
}

// 啟動一個 HTTP 伺服器。回傳 { server, env, url, close }。
export async function startServer({ root = path.join(HERE, 'public'), port = 8788, vars = {} } = {}) {
  root = path.resolve(root);
  const env = makeEnv(root, vars);
  const server = http.createServer(async (q, s) => {
    const chunks = []; for await (const c of q) chunks.push(c);
    if (q.url.startsWith('/__cred')) { s.end(await fakeCredential(JSON.parse(decodeURIComponent(q.url.split('?')[1] || '%7B%7D')))); return; }
    // 主機名稱照請求的 Host 標頭（管理頁在另一個主機上：http://admin.localhost:<port>，瀏覽器會把 *.localhost 連到本機）
    const host = /^[a-z0-9.-]+(:\d+)?$/i.test(q.headers.host || '') ? q.headers.host : 'localhost:' + port;
    const rq = new Request('http://' + host + q.url, { method: q.method, headers: q.headers, body: ['GET', 'HEAD'].includes(q.method) ? undefined : Buffer.concat(chunks) });
    Object.defineProperty(rq, 'cf', { value: { country: 'TW', city: 'Taipei' } });
    const res = await worker.fetch(rq, env);
    const headers = {}; res.headers.forEach((v, k) => { headers[k] = v; });
    s.writeHead(res.status, headers); s.end(Buffer.from(await res.arrayBuffer()));
  });
  await new Promise((r) => server.listen(port, r));
  return { server, env, url: 'http://localhost:' + port, close: () => new Promise((r) => server.close(r)) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = await startServer({ root: process.argv[2] || path.join(HERE, 'public'), port: +(process.argv[3] || 8788), vars: { SAVE_GAP_MS: '0' } });
  console.log('dev server on', s.url, '（假憑證：GET /__cred?{"sub":"1","email":"a@example.com"}）');
}
