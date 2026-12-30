'use strict';
const assert = require('node:assert');
// 同步引擎的模擬測試：直接載入上線用的 public/account.js 裡的引擎（不是另一份複本）。
// 來源：sync-research/proto/sim.js 的 17 個情境，加上第二版新增的情境（16 之後）。跑法：node tests/engine.test.cjs
const { createSync, cleanScore, cmpScore } = require('../public/account.js');
let clock = 1e12; const tick = (ms) => { clock += ms; };
class Store { constructor() { this.m = new Map(); this.frozen = null; }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { if (this.frozen && this.frozen.has(k)) return; this.m.set(k, String(v)); }
  removeItem(k) { if (this.frozen && this.frozen.has(k)) return; this.m.delete(k); }
  raw(k, v) { this.m.set(k, String(v)); } }
// server with the same rules as the proposed worker
class Server { constructor() { this.rows = new Map(); this.writes = 0; this.dropReply = false; this.down = false; }
  key(u, g) { return u + '/' + g; }
  pull(u, g, have) { if (this.down) return null; const r = this.rows.get(this.key(u, g)); if (!r) return { ok: true, save: null }; if (r.rev === have) return { ok: true, same: true }; return { ok: true, save: { ...r } }; }
  push(u, g, b) { if (this.down) return null; const k = this.key(u, g), r = this.rows.get(k), rev = r ? r.rev : 0;
    if (!b.force && b.base !== rev) return { ok: false, error: 'conflict', save: r ? { ...r } : null };
    this.rows.set(k, { rev: rev + 1, h: b.h, playedAt: Math.min(b.playedAt, clock), data: JSON.parse(JSON.stringify(b.data)), prev: (b.force || b.keep) && r ? r.data : (r && r.prev) }); this.writes++;
    if (this.dropReply) return null; return { ok: true, rev: rev + 1 }; } }
const KEY = 'blanket-save-v1';
// one browser profile (device); open() = a page load
class Device { constructor(server, name) { this.server = server; this.name = name; this.ls = new Store(); this.ss = new Store(); this.user = null; this.reloads = 0; this.answers = []; this.asked = 0; this.page = null; this.bypassFreeze = false; this.mode = 'mirror'; this.offers = []; }
  open() {
    const dev = this, old = this.page;
    if (old) { old.game.save(); }                       // old page's pagehide handler: saves stale memory (the clobber hazard)
    this.ls.frozen = null;
    const page = { dead: false, wantReload: false };
    const env = { ls: this.ls, ss: this.ss, now: () => clock, uid: () => dev.user,
      net: { pull: async (g, have) => dev.server.pull(dev.user, g, have), push: async (g, b) => dev.server.push(dev.user, g, b) },
      reload: () => { if (!dev.bypassFreeze) dev.ls.frozen = new Set([KEY]); page.wantReload = true; },
      ask: async () => { dev.asked++; return dev.answers.shift() || 'later'; },
      playing: () => !!dev.playingNow, offer: (fn) => { dev.offers.push(fn); } };
    const game = { S: null, load() { try { this.S = JSON.parse(dev.ls.getItem(KEY)); } catch (e) {} if (!this.S) this.S = { total: 0, ts: 0 }; },
      save() { this.S.ts = clock; if (dev.bypassFreeze) dev.ls.raw(KEY, JSON.stringify(this.S)); else dev.ls.setItem(KEY, JSON.stringify(this.S)); },
      play(n) { this.S.total += n; this.save(); } };
    const mirror = { game: 'g', live: false, empty: dev.emptyOk ? {} : undefined, isEmpty: (s) => !s || !Object.keys(s).length, read: () => { const v = dev.ls.getItem(KEY); return v == null ? null : { [KEY]: v }; },
      apply: (snap) => { const f = dev.ls.frozen; dev.ls.frozen = null; if (snap && snap[KEY] != null) dev.ls.setItem(KEY, snap[KEY]); else dev.ls.removeItem(KEY); dev.ls.frozen = f; return 'reload'; } };
    const api = { game: 'g', live: true, read: () => (dev.apiAlways ? game.S || { total: 0, ts: 0 } : game.S && game.S.total > 0 ? game.S : null), apply: (d) => { game.S = Object.assign({ total: 0, ts: 0 }, d); game.save(); return 'live'; }, score: (d) => [(d && d.total) || 0] };
    if (this.scoreFn) mirror.score = (snap) => (snap && snap[KEY] != null ? [this.scoreFn(snap)] : null);
    const sync = createSync(env, this.mode === 'api' ? api : mirror);
    sync.boot();            // <script src=/account.js> in <head>
    game.load();            // game script
    if (this.writesOnLoad) game.save();
    page.game = game; page.sync = sync; this.page = page; return page;
  }
  async load() { let p = this.open(), n = 0; await p.sync.sync(); while (p.wantReload) { this.reloads++; assert(++n < 4, 'reload loop on ' + this.name); p = this.open(); await p.sync.sync(); } return p; }
  async play(n, mins = 1) { const p = this.page; for (let i = 0; i < mins * 4; i++) { tick(15000); p.sync.input(); p.game.play(n); p.sync.observe(); } }
  async idle(n, mins) { const p = this.page; for (let i = 0; i < mins * 4; i++) { tick(15000); p.game.play(n); p.sync.observe(); } }
  async hide() { this.page.game.save(); await this.page.sync.sync('local-only'); }
  total() { try { return JSON.parse(this.ls.getItem(KEY)).total; } catch (e) { return null; } }
}
const cloudTotal = (s, u = 'u1') => { const r = s.rows.get(u + '/g'); if (!r) return null; return r.data[KEY] ? JSON.parse(r.data[KEY]).total : r.data.total; };
const tests = [];
const T = (name, f) => tests.push([name, f]);

T('1 first sign-in, only local progress -> uploaded, no reload', async () => { const s = new Server(), a = new Device(s, 'A');
  await a.load(); await a.play(5); a.user = 'u1'; await a.page.sync.sync(); assert.equal(cloudTotal(s), 20); assert.equal(a.reloads, 0); });
T('2 new device, only cloud -> adopted with exactly one reload, second load is quiet', async () => { const s = new Server(), a = new Device(s, 'A'), b = new Device(s, 'B');
  a.user = 'u1'; await a.load(); await a.play(5); await a.hide(); b.user = 'u1'; await b.load(); assert.equal(b.total(), 20); assert.equal(b.reloads, 1); const w = s.writes; await b.load(); assert.equal(b.reloads, 1); assert.equal(s.writes, w); });
T('3 old page saves stale memory while unloading (freeze bypassed) -> cloud copy still wins', async () => { const s = new Server(), a = new Device(s, 'A'), b = new Device(s, 'B');
  a.user = 'u1'; await a.load(); await a.play(5); await a.hide(); b.bypassFreeze = true; await b.load(); await b.play(1, 0.25); /* b local = 1 */ b.user = 'u1'; b.answers = ['cloud']; await b.page.sync.sync(); let p = b.page; while (p.wantReload) { b.reloads++; p = b.open(); await p.sync.sync(); }
  assert.equal(b.total(), 20); assert.equal(cloudTotal(s), 20); assert.ok(b.reloads <= 2); assert.ok(b.ls.getItem(p.sync.K.bak), 'local copy kept as backup'); });
T('4 first sign-in with progress on both sides, no score -> player asked; "local" overwrites cloud and server keeps previous', async () => { const s = new Server(), a = new Device(s, 'A'), b = new Device(s, 'B');
  a.user = 'u1'; await a.load(); await a.play(5); await a.hide(); await b.load(); await b.play(1); b.user = 'u1'; b.answers = ['local']; await b.page.sync.sync(); assert.equal(b.asked, 1); assert.equal(cloudTotal(s), 4); assert.ok(s.rows.get('u1/g').prev); assert.equal(b.reloads, 0); });
T('5 "decide later" changes nothing on either side and stops syncing for this page', async () => { const s = new Server(), a = new Device(s, 'A'), b = new Device(s, 'B');
  a.user = 'u1'; await a.load(); await a.play(5); await a.hide(); await b.load(); await b.play(1); b.user = 'u1'; await b.page.sync.sync(); await b.play(1); await b.hide(); assert.equal(cloudTotal(s), 20); assert.equal(b.total(), 8); assert.equal(b.asked, 1); });
T('6 ping-pong between two devices, game rewrites its save on every load -> never asks, never loses', async () => { const s = new Server(), a = new Device(s, 'A'), b = new Device(s, 'B'); a.writesOnLoad = b.writesOnLoad = true; a.user = b.user = 'u1';
  await a.load(); await a.play(5); await a.hide(); let exp = 20;
  for (let i = 0; i < 6; i++) { const d = i % 2 ? a : b; tick(3600e3); await d.load(); assert.equal(d.total(), exp); await d.play(3); exp += 12; await d.hide(); assert.equal(cloudTotal(s), exp); }
  assert.equal(a.asked + b.asked, 0); assert.ok(a.reloads <= 3 && b.reloads <= 3); });
T('6b brand-new device where the game writes a starting save before sign-in -> adopts cloud, not asked; but real anonymous play is asked', async () => { const s = new Server(), a = new Device(s, 'A'), b = new Device(s, 'B'), c = new Device(s, 'C'); b.writesOnLoad = c.writesOnLoad = true;
  a.user = 'u1'; await a.load(); await a.play(5); await a.hide(); await b.load(); await b.idle(0, 1); b.user = 'u1'; await b.page.sync.sync(); let p = b.page; while (p.wantReload) { b.reloads++; p = b.open(); await p.sync.sync(); } assert.equal(b.asked, 0); assert.equal(b.total(), 20);
  c.ls.raw(KEY, JSON.stringify({ total: 7, ts: 1 })); /* progress from before account.js tracked anything */ await c.load(); c.user = 'u1'; await c.page.sync.sync(); assert.equal(c.asked, 1); });
T('7 reply to the hide-upload is lost, tab keeps ticking in background -> next load fast-forwards, no reload, tail uploaded', async () => { const s = new Server(), a = new Device(s, 'A'); a.user = 'u1';
  await a.load(); await a.play(5); await a.hide(); await a.play(5); s.dropReply = true; await a.hide(); s.dropReply = false; await a.idle(1, 1); tick(3600e3);
  await a.load(); assert.equal(a.reloads, 0); assert.equal(a.asked, 0); assert.equal(cloudTotal(s), 44); assert.equal(a.total(), 44); });
T('8 signed-out play on a known device, cloud untouched meanwhile -> uploaded on sign-in, no prompt', async () => { const s = new Server(), a = new Device(s, 'A'); a.user = 'u1';
  await a.load(); await a.play(5); await a.hide(); a.user = null; await a.load(); await a.play(5, 10); a.user = 'u1'; await a.page.sync.sync(); assert.equal(cloudTotal(s), 220); assert.equal(a.asked, 0); assert.equal(a.reloads, 0); });
T('9 real fork: 30 min offline on phone AFTER the PC session -> asked (no score)', async () => { const s = new Server(), a = new Device(s, 'A'), b = new Device(s, 'B'); a.user = b.user = 'u1';
  await a.load(); await a.play(1); await a.hide(); await b.load(); await b.play(1); await b.hide(); /* both synced at 8 */
  await b.play(10, 5); await b.hide(); s.down = true; await a.load(); await a.play(1, 30); s.down = false; a.answers = ['local']; await a.page.sync.sync(); assert.equal(a.asked, 1); assert.equal(cloudTotal(s), a.total()); assert.ok(s.rows.get('u1/g').prev); });
T('10 real fork but other device played later and offline stretch was long -> asked; short tail (<5 min) -> silent adopt with local backup', async () => { const s = new Server(), a = new Device(s, 'A'), b = new Device(s, 'B'); a.user = b.user = 'u1';
  await a.load(); await a.play(1); await a.hide(); await b.load(); await b.hide();
  s.down = true; await a.play(1, 2); await a.hide(); s.down = false; tick(60e3); await b.play(10, 5); await b.hide(); tick(60e3);
  await a.load(); assert.equal(a.asked, 0); assert.equal(a.total(), cloudTotal(s)); assert.ok(a.ls.getItem(a.page.sync.K.bak));
  s.down = true; await a.play(1, 30); await a.hide(); s.down = false; tick(60e3); await b.load(); await b.play(10, 5); await b.hide(); tick(60e3); a.answers = ['cloud'];
  await a.load(); assert.equal(a.asked, 1); assert.equal(a.total(), cloudTotal(s)); });
T('11 idle PC tab left open while phone is played -> PC yields silently, phone never asked', async () => { const s = new Server(), pc = new Device(s, 'PC'), ph = new Device(s, 'PH'); pc.user = ph.user = 'u1';
  await pc.load(); await pc.play(1); await pc.hide(); await ph.load();
  for (let i = 0; i < 4; i++) { await pc.idle(1, 5); await ph.play(10, 5); await ph.hide(); await pc.page.sync.sync('local-only'); let p = pc.page; while (p.wantReload) { pc.reloads++; p = pc.open(); await p.sync.sync(); } assert.equal(pc.total(), ph.total()); }
  assert.equal(pc.asked + ph.asked, 0); assert.equal(cloudTotal(s), ph.total()); });
T('12 score declared: forks resolve to the higher score without asking; loser kept', async () => { const s = new Server(), a = new Device(s, 'A'), b = new Device(s, 'B'); const sc = (snap) => JSON.parse(snap[KEY]).total; a.scoreFn = b.scoreFn = sc;
  a.user = 'u1'; await a.load(); await a.play(5); await a.hide(); await b.load(); await b.play(1); b.user = 'u1'; await b.page.sync.sync(); let p = b.page; while (p.wantReload) { b.reloads++; p = b.open(); await p.sync.sync(); }
  assert.equal(b.asked, 0); assert.equal(b.total(), 20); assert.ok(b.ls.getItem(p.sync.K.bak)); });
T('13 explicit API adapter (get/set/score): adopts live with no reload; live-mutating state does not cause prompts', async () => { const s = new Server(), a = new Device(s, 'A'), b = new Device(s, 'B'); a.mode = b.mode = 'api'; a.user = b.user = 'u1';
  await a.load(); await a.play(5); await a.hide(); await b.load(); assert.equal(b.page.game.S.total, 20); assert.equal(b.reloads, 0); await b.play(5); await b.hide(); tick(1e6);
  a.open(); await a.idle(1, 0.25); await a.page.sync.sync(); assert.equal(a.page.game.S.total, 40); assert.equal(a.asked + b.asked, 0); });
T('13b upgrade day for an existing get/set/score game (old KV save has no hash; get() always returns an object): higher score wins both ways, nobody asked', async () => { const s = new Server(), a = new Device(s, 'A'), b = new Device(s, 'B'), c = new Device(s, 'C'); for (const d of [a, b, c]) { d.mode = 'api'; d.apiAlways = true; d.user = 'u1'; }
  s.rows.set('u1/g', { rev: 1, h: '', playedAt: 0, data: { total: 50, ts: 5 } });                      // migrated row
  a.ls.raw(KEY, JSON.stringify({ total: 80, ts: 9 })); await a.load(); assert.equal(cloudTotal(s), 80);  // device ahead of cloud -> uploads
  b.ls.raw(KEY, JSON.stringify({ total: 10, ts: 9 })); await b.load(); assert.equal(b.page.game.S.total, 80); // device behind -> takes cloud
  await c.load(); assert.equal(c.page.game.S.total, 80);                                                 // empty device
  assert.equal(a.asked + b.asked + c.asked, 0); assert.equal(a.reloads + b.reloads + c.reloads, 0); });
T('14 storage that refuses writes -> gives up, no reload loop', async () => { const s = new Server(), a = new Device(s, 'A'), b = new Device(s, 'B'); a.user = b.user = 'u1';
  await a.load(); await a.play(5); await a.hide(); const real = b.ls.setItem.bind(b.ls); b.ls.setItem = (k, v) => { if (k === KEY) return; real(k, v); };
  await b.load(); assert.ok(b.reloads <= 2); assert.equal(b.page.sync.state, 'broken'); });
T('15 fuzz: 300 rounds, 3 devices, random play/hide/outage/lost replies/reloads; invariants: no reload loop, all devices converge to the cloud copy', async () => {
  let seed = 7; const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  for (let round = 0; round < 300; round++) { const s = new Server(), ds = [0, 1, 2].map((i) => new Device(s, 'D' + i)); ds.forEach((d) => { d.user = 'u1'; d.writesOnLoad = !!rnd(2); d.answers = Array(50).fill(rnd(2) ? 'local' : 'cloud'); });
    for (const d of ds) await d.load();
    for (let step = 0; step < 40; step++) { const d = ds[rnd(3)], op = rnd(6); tick(1000 * (1 + rnd(600)));
      if (op === 0) await d.load(); else if (op === 1) { await d.play(1 + rnd(5), 1 + rnd(8)); } else if (op === 2) await d.hide(); else if (op === 3) { s.down = !s.down; } else if (op === 4) { await d.idle(1, 1 + rnd(3)); } else { s.dropReply = !rnd(3); await d.hide(); s.dropReply = false; }
      let p = d.page, n = 0; while (p.wantReload) { assert(++n < 4, 'loop'); p = d.open(); await p.sync.sync(); } }
    s.down = false; for (let k = 0; k < 2; k++) for (const d of ds) { await d.load(); await d.hide(); }
    for (const d of ds) { await d.load(); assert.equal(d.total(), cloudTotal(s), 'converged round ' + round); } } });

// ---- 第二版新增 ----
const settle = async (d) => { let p = d.page, n = 0; while (p.wantReload) { d.reloads++; assert(++n < 4, 'reload loop'); p = d.open(); await p.sync.sync(); } return p; };
T('16 reset on a synced device (key removed) is uploaded as an empty save, the old copy is kept server-side, and the other device follows without asking', async () => { const s = new Server(), a = new Device(s, 'A'), b = new Device(s, 'B'); a.emptyOk = b.emptyOk = true; a.user = b.user = 'u1';
  await a.load(); await a.play(5); await a.hide(); await b.load(); assert.equal(b.total(), 20); tick(60e3);
  a.page.sync.input(); a.ls.removeItem(KEY); a.page.game.S = { total: 0, ts: 0 }; await a.page.sync.sync('local-only');           // reset button: removeItem, nothing rewritten yet
  assert.deepEqual(s.rows.get('u1/g').data, {}); assert.ok(s.rows.get('u1/g').prev, 'previous copy kept'); assert.equal(a.reloads, 0);
  await a.load(); assert.ok(!a.total(), 'reset is not undone on the device that reset');   // 0 或 null：模擬的遊戲關頁時會把歸零後的狀態寫回去 assert.equal(a.reloads, 0);
  tick(60e3); await b.load(); assert.ok(!b.total(), 'other device follows the reset'); assert.equal(a.asked + b.asked, 0);
  await a.play(2); await a.hide(); assert.equal(cloudTotal(s), a.total()); assert.ok(a.total() > 0 && a.total() < 20); });
T('17 reset where the game rewrites a fresh save (idle game): pushed as normal progress, next load keeps the reset', async () => { const s = new Server(), a = new Device(s, 'A'); a.scoreFn = (snap) => JSON.parse(snap[KEY]).total; a.user = 'u1';
  await a.load(); await a.play(5); await a.hide(); tick(60e3); a.page.sync.input(); a.ls.removeItem(KEY); a.page.game.S = { total: 0, ts: 0 }; tick(5000); a.page.game.save(); await a.hide();
  assert.equal(cloudTotal(s), 0); assert.ok(s.rows.get('u1/g').prev, 'score dropped -> previous copy kept'); await a.load(); assert.equal(a.total(), 0); assert.equal(a.reloads, 0); });
T('18 a brand-new device never uploads "nothing" over a cloud save, and an unsynced device never pushes an empty save', async () => { const s = new Server(), a = new Device(s, 'A'), b = new Device(s, 'B'); a.emptyOk = b.emptyOk = true; a.user = 'u1';
  await a.load(); await a.play(5); await a.hide(); await b.load(); b.user = 'u1'; await b.page.sync.sync('local-only'); assert.equal(cloudTotal(s), 20); await b.page.sync.sync(); await settle(b); assert.equal(b.total(), 20); });
T('19 stale tab with a newer cloud copy while the player is tapping: no reload, an offer is shown; accepting it loads the cloud copy and keeps a backup', async () => { const s = new Server(), a = new Device(s, 'A'), b = new Device(s, 'B'); a.user = b.user = 'u1';
  await a.load(); await a.play(1); await a.hide(); await b.load(); await b.play(10, 5); await b.hide();
  a.playingNow = true; await a.idle(1, 0.25); await a.page.sync.sync('local-only'); assert.equal(a.page.wantReload, false); assert.equal(a.offers.length, 1); assert.equal(a.page.sync.state, 'offer'); assert.equal(cloudTotal(s), b.total());
  a.offers[0](); await settle(a); assert.equal(a.total(), b.total()); assert.ok(a.ls.getItem(a.page.sync.K.bak)); });
T('20 restore the local backup after choosing the cloud copy: one reload, old local progress is back and gets uploaded, the replaced copy becomes the new backup', async () => { const s = new Server(), a = new Device(s, 'A'), b = new Device(s, 'B');
  a.user = 'u1'; await a.load(); await a.play(5); await a.hide(); await b.load(); await b.play(1); b.user = 'u1'; b.answers = ['cloud']; await b.page.sync.sync(); await settle(b); assert.equal(b.total(), 20);
  const r0 = b.reloads; assert.equal(b.page.sync.restoreLocal(), true); await settle(b); assert.equal(b.reloads, r0 + 1); assert.equal(b.total(), 4); await b.hide(); assert.equal(cloudTotal(s), 4);
  assert.equal(JSON.parse(JSON.parse(b.ls.getItem(b.page.sync.K.bak)).snap[KEY]).total, 20); });
T('21 server omitted the data (have == rev) but this device is signed in to a different account with the same rev -> real pull, no false "in sync"', async () => { const s = new Server(), a = new Device(s, 'A');
  a.user = 'u1'; await a.load(); await a.play(5); await a.hide(); s.rows.set('u2/g', { rev: 1, h: 'zz', playedAt: 5, data: { [KEY]: JSON.stringify({ total: 99, ts: 1 }) } });
  a.user = 'u2'; a.scoreFn = (snap) => JSON.parse(snap[KEY]).total; const p = a.open(); await p.sync.sync('load', { ok: true, save: { rev: 1, h: 'zz', playedAt: 5 } }); await settle(a); assert.equal(a.total(), 99); });
T('22 an idle second device re-stamps the save (game rewrites it on load) while the first device keeps playing -> first device wins without a prompt, no score needed', async () => { const s = new Server(), a = new Device(s, 'A'), b = new Device(s, 'B'); a.user = b.user = 'u1'; b.writesOnLoad = true;
  await a.load(); await a.play(5); await a.hide(); tick(60e3); await b.load(); await b.hide(); /* B adopted, then its game rewrote the save: uploaded as a new rev with no human play */ assert.ok(s.rows.get('u1/g').rev >= 2);
  tick(60e3); await a.play(3); await a.hide(); assert.equal(a.asked + b.asked, 0); assert.equal(cloudTotal(s), 32); assert.equal(a.reloads, 0);
  tick(60e3); await b.load(); assert.equal(b.total(), 32); assert.equal(a.asked + b.asked, 0); });
T('23 score values from a save: Infinity, NaN, 1e308, negative and non-numbers count as 0 and never win a comparison', async () => {
  for (const v of [Infinity, -Infinity, NaN, 1e308, -1, '9', null, undefined, {}, [5], true]) { assert.equal(cleanScore(v), 0); assert.equal(cmpScore([v], [1]), -1); assert.equal(cmpScore([1], [v]), 1); }
  assert.equal(cleanScore(3e24), 3e24); assert.equal(cleanScore(1.5), 1.5); assert.equal(cmpScore('99', [1]), -1); assert.equal(cmpScore([2, 1], [2, 3]), -1); });

(async () => { let bad = 0; for (const [n, f] of tests) { try { await f(); console.log('ok   ' + n); } catch (e) { bad++; console.log('FAIL ' + n + '\n     ' + (e.stack || e).toString().split('\n').slice(0, 4).join('\n     ')); } } console.log(bad ? bad + ' failed' : 'all ' + tests.length + ' passed'); process.exit(bad ? 1 : 0); })();
