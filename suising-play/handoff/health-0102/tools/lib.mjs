import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
const CACHE = path.join(path.dirname(new URL(import.meta.url).pathname), 'cache');
export async function open(file, o = {}) {
  const port = o.port || 46112;
  const patched = () => { let s = fs.readFileSync(file, 'utf8'); s = s.replace('get mem() {', 'get renderer() { return renderer; }, get scene() { return scene; }, get mem() {'); if (o.hold) s = s.replace('function frame(now) {\n  requestAnimationFrame(frame);', 'function frame(now) {\n  requestAnimationFrame(frame); if (window.__hold) return;'); if (o.patch) s = o.patch(s); return s; };
  const srv = http.createServer((q, r) => { if (!/^\/(\?|$)/.test(q.url)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(patched()); }).listen(port);
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--autoplay-policy=no-user-gesture-required'].concat(o.args || []) });
  const ctx = await browser.newContext({ viewport: { width: o.vw || 390, height: o.vh || 844 }, deviceScaleFactor: o.dsf || 2, hasTouch: true });
  await ctx.route(u => !/^http:\/\/localhost/.test(u.href), async route => {
    const u = route.request().url(), k = path.join(CACHE, crypto.createHash('sha1').update(u).digest('hex'));
    try {
      if (fs.existsSync(k + '.json')) { const m = JSON.parse(fs.readFileSync(k + '.json', 'utf8')); return route.fulfill({ status: m.status, headers: m.headers, body: fs.readFileSync(k + '.bin') }); }
      const resp = await route.fetch(); const body = await resp.body(); const headers = resp.headers(); delete headers['content-encoding']; delete headers['content-length'];
      if (resp.status() === 200) { fs.writeFileSync(k + '.bin', body); fs.writeFileSync(k + '.json', JSON.stringify({ status: 200, headers, u })); }
      return route.fulfill({ status: resp.status(), headers, body });
    } catch (e) { return route.abort(); }
  });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); if (o.console) page.on('console', m => console.error('[page]', m.text()));
  await page.addInitScript(([ls, seed, hold]) => {
    if (!ls.__notut) localStorage.setItem('blanket-pusher-tut', '1'); for (const k in ls) if (k[0] !== '_') localStorage.setItem(k, ls[k]);
    if (seed) { let a = 0x9e3779b9; window.__reseed = () => { a = 0x9e3779b9; }; const nat = Math.random; Math.random = () => { if (seed === 'game' && /three\.module|cannon-es/.test(new Error().stack.split('\n')[2] || '')) return nat(); a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
    window.__lt = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] }); } catch (e) {}
    if (hold) {
      window.__hold = true; window.__vt = 1000; performance.now = () => window.__vt; const D0 = 1798500000000; Date.now = () => D0 + window.__vt;
      /* virtual timers: game timeouts fire on simulated time, in order */
      const TQ = []; window.__tq = () => TQ.length; let id = 1e6; const nsi = window.setInterval.bind(window), nci = window.clearInterval.bind(window); const pump = nsi(() => { if (window.__pusher) nci(pump); else window.__timers && window.__timers(); }, 20);
      window.setTimeout = (fn, ms, ...a) => { TQ.push({ id: ++id, at: window.__vt + (+ms || 0), fn, a, iv: 0 }); return id; };
      window.setInterval = (fn, ms, ...a) => { TQ.push({ id: ++id, at: window.__vt + (+ms || 0), fn, a, iv: Math.max(1, +ms || 0) }); return id; };
      window.clearTimeout = window.clearInterval = i => { const k = TQ.findIndex(t => t.id === i); if (k >= 0) TQ.splice(k, 1); };
      window.__timers = () => { for (let g = 0; g < 200; g++) { let k = -1; for (let i = 0; i < TQ.length; i++) if (TQ[i].at <= window.__vt && (k < 0 || TQ[i].at < TQ[k].at)) k = i; if (k < 0) break; const t = TQ[k]; if (t.iv) t.at += t.iv; else TQ.splice(k, 1); try { typeof t.fn === 'function' && t.fn(...t.a); } catch (e) { console.error(e); } } };
    }
  }, [o.ls || {}, o.seed === undefined ? true : o.seed, !!o.hold]);
  if (o.init) await page.addInitScript({ path: o.init });
  const cdp = await ctx.newCDPSession(page); if (o.rate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: o.rate });
  await page.goto('http://localhost:' + port + '/?' + (o.qs || 'debug&fix'), { waitUntil: 'load', timeout: 180000 }); await page.waitForFunction(() => window.__pusher, null, { timeout: 180000 });
  if (o.play !== false) {
    /* The title buttons have a tap gate (inert until the card has settled). On the virtual clock nothing settles by itself,
       so: advance the virtual clock and run its timers until the buttons are live, click, and REFUSE to go on if the card is still up
       (with the card up shakeBed() returns at once and no nightmare ticks: a test that runs like that proves very little). */
    if (!o.hold) await page.waitForTimeout(800);
    let gone = false;
    for (let i = 0; i < 80 && !gone; i++) {
      gone = await page.evaluate(([hold, i]) => { const P = window.__pusher, t = document.getElementById('title'); if (t.hidden) return true;
        if (hold) { window.__vt += 250; window.__timers(); }
        if (!P.PSET || P.PSET.live || i > 30) document.getElementById('goPlay').click(); return t.hidden; }, [!!o.hold, i]);
      if (!gone && !o.hold) await page.waitForTimeout(250);
    }
    if (!gone) { await browser.close(); srv.close(); throw new Error('lib.open: the title card was not dismissed (tap gate still closed)'); }
    await page.evaluate(() => { window.__pusher.S.coins = 1e6; });
  }
  if (o.manual) await page.evaluate(() => { const P = window.__pusher; P.paused = true; P.PEN.off = true; P.XC.XCFG.on = false; window.__run = n => { for (let i = 0; i < n; i++) { P.tick(1 / 60); P.draw(); } }; if (window.__vt) { const tk = P.tick; P.tick = dt => { window.__vt += dt * 1000; window.__timers(); tk(dt); }; } });
  return { page, cdp, errs, ctx, browser, close: async () => { await browser.close(); srv.close(); } };
}
