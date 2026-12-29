// tap test with the site's real injected scripts: node taptest.mjs <abs html> [rate]
import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
const file = process.argv[2], RATE = +process.argv[3] || 6, PORT = 46056, PUB = '/home/user/renodou.github.io/suising-play/public';
const CACHE = path.join(path.dirname(new URL(import.meta.url).pathname), 'cache');
const G = JSON.parse(fs.readFileSync(PUB + '/games.json', 'utf8')); const game = (Array.isArray(G) ? G : G.games).find(g => g.slug === 'duvet-coin');
const attr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const list = (a, n) => (Array.isArray(a) ? a : []).filter(t => typeof t === 'string' && t.trim()).slice(0, n);
const info = { t: list(game.tags, 5), d: String(game.desc || '').slice(0, 200), r: list(game.rankAll, 12), n: '', h: 0, i: game.art || '' };
const INJECT = '\n<script src="/nav.js" data-game="duvet-coin" data-title="' + attr(game.short) + '"></script>\n<script src="/sound.js" data-game="duvet-coin" data-music="auto"></script>\n<script src="/account.js" data-game="duvet-coin"></script>\n' +
  '<script src="/start.js" data-game="duvet-coin" data-title="' + attr(game.title) + '" data-tagline="' + attr('投幣、推幣、把東西推下去。') + '" data-icon="' + attr(game.art) + '" data-auto="1"></script>\n<script src="/intro.js" data-game="duvet-coin" data-info="' + attr(JSON.stringify(info)) + '"></script>';
const WITH = process.argv[4] !== 'alone';
const srv = http.createServer((q, r) => { const p = q.url.split('?')[0];
  if (p === '/' ) { let s = fs.readFileSync(file, 'utf8'); if (WITH) s = s.replace(/<head>/, '<head>' + INJECT); r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(s); return; }
  const f = path.join(PUB, p); if (WITH && /^\/[\w./-]+$/.test(p) && fs.existsSync(f) && fs.statSync(f).isFile()) { r.writeHead(200, { 'content-type': p.endsWith('.json') ? 'application/json' : p.endsWith('.svg') ? 'image/svg+xml' : 'text/javascript' }); r.end(fs.readFileSync(f)); return; }
  r.writeHead(404); r.end('no'); }).listen(PORT);
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const rows = []; const X = 195, Y = +process.argv[5] || 590, VW = 390, VH = 844;
const times = []; for (let t = 500; t <= 7400; t += 300) times.push(t);
for (const who of ['new', 'returning']) for (const at of times) {
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await ctx.route(u => !/^http:\/\/localhost/.test(u.href), async route => { const u = route.request().url(), k = path.join(CACHE, crypto.createHash('sha1').update(u).digest('hex')); try { if (fs.existsSync(k + '.json')) { const m = JSON.parse(fs.readFileSync(k + '.json', 'utf8')); return route.fulfill({ status: m.status, headers: m.headers, body: fs.readFileSync(k + '.bin') }); } const resp = await route.fetch(); const body = await resp.body(); const headers = resp.headers(); delete headers['content-encoding']; delete headers['content-length']; return route.fulfill({ status: resp.status(), headers, body }); } catch (e) { return route.abort(); } });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(who => {
    if (who === 'returning') { localStorage.setItem('blanket-pusher-tut', '1'); localStorage.setItem('blanket-pusher-save-v1', JSON.stringify({ coins: 40, total: 300, drops: 200, wins: 2 })); }
    window.__clicks = [];
    document.addEventListener('click', e => { if (!e.isTrusted) return; const b = e.target.closest && e.target.closest('button'); const P = window.__pusher, S = P && P.PSET, now = performance.now(); const pre = document.documentElement.classList.contains('pf-pre');
      const rec = { t: Math.round(now), ts: Math.round(e.timeStamp), liveAt: S ? Math.round(S.liveAt) : null, id: b ? b.id : (e.target.id || String(e.target.className).slice(0, 20)), pre, live: S ? S.live : (window.__pusher ? 'noPSET' : null), quiet: S ? Math.round(now - S.lastAt) : null, box: !!document.querySelector('#si-box'), tutByClick: null, playByClick: null };
      window.__clicks.push(rec); setTimeout(() => { const p = window.__pusher; rec.tutByClick = !!(p && p.tutor.on); rec.playByClick = !!p && document.getElementById('title').hidden && !p.tutor.on; }, 0); }, true);
  }, who);
  const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
  const t0 = Date.now(); const nav = page.goto('http://localhost:' + PORT + '/?debug', { waitUntil: 'commit' }).catch(() => {});
  await new Promise(r => setTimeout(r, at));
  /* raw input, not awaited against the page: it is queued and delivered whenever the main thread gets to it, like a finger */
  cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: X, y: Y }] }).catch(() => {}); await new Promise(r => setTimeout(r, 40)); cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }).catch(() => {});
  await nav; await page.waitForFunction(() => window.__pusher && (window.__pusher.PSET ? window.__pusher.PSET.live : !document.documentElement.classList.contains('pf-pre')), null, { timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(1200);
  const end = await page.evaluate(() => ({ clicks: window.__clicks, tutor: window.__pusher.tutor.on, title: !document.getElementById('title').hidden, why: window.__pusher.PSET ? window.__pusher.PSET.why : 'p3', liveAt: window.__pusher.PSET ? Math.round(window.__pusher.PSET.readyAt) : null }));
  const c = end.clicks[0] || null;
  const bad = !!(c && c.tutByClick && !(c.id === 'goTut' && c.live === true && c.quiet >= 300 && c.ts >= c.liveAt)) || !!(c && (c.tutByClick || c.playByClick) && (c.pre || c.live === false));
  rows.push({ who, tapAt: at, ts: c ? c.ts : null, liveAt: c ? c.liveAt : null, delivered: c ? c.t : null, hit: c ? c.id : 'no click', pre: c ? c.pre : null, live: c ? c.live : null, quiet: c ? c.quiet : null, intro: c ? c.box : null, result: !c ? 'nothing' : c.tutByClick ? 'TUTORIAL' : c.playByClick ? 'play' : 'ignored', why: end.why, errs: errs.length, bad });
  console.error(JSON.stringify(rows[rows.length - 1]));
  await ctx.close();
}
await browser.close(); srv.close();
console.log('BAD rows:', rows.filter(r => r.bad).length, 'of', rows.length, '| page errors:', rows.reduce((a, r) => a + r.errs, 0));
fs.writeFileSync('../out/taptest-' + path.basename(file) + (WITH ? '' : '-alone') + '.json', JSON.stringify(rows, null, 1));
