// Hitch detector: one long scripted session, stepped frame by frame on a virtual clock.
// usage: node hitch.mjs <abs html> [--rate 1] [--port 46115] [--out file.json] [--heap] [--only a,b] [--short] [--noprof] [--qs debug&fix] [--eco off]
import { open } from './lib.mjs'; import fs from 'fs'; import path from 'path';
const A = process.argv.slice(2), file = A[0]; const arg = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : (A[i + 1] === undefined || A[i + 1].startsWith('--') ? true : A[i + 1]); };
const RATE = +arg('rate', 1), PORT = +arg('port', 46115), OUT = arg('out', ''), HEAP = !!arg('heap', false), ONLY = arg('only', ''), SHORT = !!arg('short', false), NOPROF = !!arg('noprof', false) || HEAP, ECO = arg('eco', 'off'), EVERY = +arg('every', 3);
const HERE = path.dirname(new URL(import.meta.url).pathname);

/* ---------- the session ---------- each scene: [name, frames, pre(P), {frame: fn(P)}]; functions run in the page */
const S = []; const sc = (name, frames, pre, at) => S.push({ name, frames, pre: pre ? pre.toString() : '', at: Object.fromEntries(Object.entries(at || {}).map(([k, v]) => [k, v.toString()])) });
const click = id => `P => { const e = document.getElementById('${id}'); if (e) e.click(); else throw new Error('no #${id}'); }`;
sc('settle', 300);
sc('steady110', 600);
for (const id of ['fire', 'thief', 'turn', 'tax', 'fake', 'gum', 'nuke', 'alien', 'ufo', 'hole', 'moth', 'wakeup'])
  sc('pen:' + id, id === 'nuke' ? 1320 : id === 'ufo' ? 1080 : 780, `P => { P.forcePenalty('${id}', 0); }`, id === 'ufo' ? { 420: `P => { const xy = P.B.ufoXY; if (xy) { const st = document.getElementById('stage'); for (let i = 0; i < 6; i++) st.dispatchEvent(new PointerEvent('pointerdown', { clientX: xy[0], clientY: xy[1], bubbles: true, pointerId: 1 })); } }` } : id === 'fire' ? { 400: `P => { P.shakeBed(); }` } : {});
sc('pen:nuke-2nd', 1320, `P => { P.forcePenalty('nuke', 0); }`);
for (const id of ['steam', 'storm', 'blast', 'lava', 'sand', 'rift', 'dryzap', 'melt', 'shards', 'rink', 'blizzard', 'icechain']) sc('combo:' + id, 540, `P => { P.C.cStart('${id}', 0, 1.6); }`);
for (const [id, a, b] of [['leak', 'water', 'thunder'], ['firenado', 'fire', 'wind'], ['mudslide', 'water', 'earth']]) sc('combo:' + id, 720, `P => { P.EL.skipFollow = false; P.forceNext('${a}'); P.drop(-.4); }`, { 50: `P => { P.forceNext('${b}'); P.drop(.4); }` });
for (const n of ['ptr', 'ptrScreen', 'mhp', 'eat']) for (const bl of [false, true]) sc('chess:' + n + (bl ? ':black' : ''), 600, `P => { window.__note = P.XC.setup('${n}', ${bl}); }`);
for (const n of ['face', 'castle', 'race']) sc('chess:' + n, 600, `P => { window.__note = P.XC.setup('${n}'); }`);
sc('chess:all20', 20 * 300, null, Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i * 300, `P => { const id = P.XC.XIDS[${i}]; window.__note = id + ' slot ' + P.XC.spawn(id, ${1 + (i * 3) % 7}); }`])));
sc('chess:stack', 480, `P => { const k = Object.keys(P.TYPES).find(k => P.TYPES[k].xk) ; for (let i = 0; i < 3; i++) P.spawnCoin(k, 1.2, .4 + i * .5, 1.5, true); }`);
for (let i = 0; i < 6; i++) sc('celebrate:tier' + i, 420, `P => { if (P.J.C.tiers[${i}]) window.__note = 'fired ' + JSON.stringify(P.J.test(${i})); else window.__note = 'no such tier'; }`);
sc('celebrate:win130', 480, `P => { P.J.win(130, 0); }`);
sc('frenzy', 900, `P => { P.startFrenzy(); window.__fast = 6; }`, { 899: `P => { window.__fast = 0; }` });
sc('slot', 900, `P => { P.queueSpin(); }`, { 300: `P => { P.queueSpin(); }`, 600: `P => { P.queueSpin(); P.queueSpin(); }` });
sc('sleeper:pushoff', 900, `P => { const s = P.sleeper; if (s) { s.body.wakeUp(); s.body.position.z = 4.02; s.body.velocity.z = 2; } }`);
sc('sleeper:pushoff2', 900, `P => { const s = P.sleeper; if (s) { s.body.wakeUp(); s.body.position.z = 4.02; s.body.velocity.z = 2; } }`);
sc('newround', 600, `P => { P.newRound(); }`);
sc('prizes', 600, `P => { P.spawnPrize && P.spawnPrize(); }`, { 120: `P => { for (const o of P.prizes) { o.body.wakeUp(); o.body.position.z = 4.05; } }` });
for (const id of ['typhoon', 'plum', 'cold', 'muggy', 'sunny', 'fog', 'blackout', 'calm']) sc('weather:' + id, 420, `P => { window.__note = JSON.stringify(P.WX.set('${id}')); }`, { 200: click('wxChip'), 320: `P => { P.WX.shut && P.WX.shut(); }` });
sc('weather:extra', 300, `P => { const ids = Object.keys(P.WX.st.seen || {}); window.__note = ids.join(); }`);
sc('equip', 24 * 150 + 60, null, Object.fromEntries(Array.from({ length: 24 }, (_, i) => [i * 150, `P => { const id = P.EQ.EQ_IDS[${i}]; P.S.wins = Math.max(P.S.wins, 60); P.EQ.eqGrant(id); window.__note = id + ' wear ' + P.EQ.eqWear(id); }`])));
sc('sheet:up', 300, click('openUp'), { 200: click('closeSheet') });
sc('sheet:col', 300, click('openCol'), { 200: click('closeSheet') });
sc('sheet:ms', 300, click('openMs'), { 200: click('closeSheet') });
sc('sheet:equip', 300, click('eqChip'), { 200: click('closeSheet') });
sc('popover:queue', 300, `P => { const b = document.querySelector('#queue [data-qi]'); if (b) b.click(); else throw new Error('no queue chip'); }`, { 200: `P => { document.getElementById('stage').click(); }` });
sc('share:card', 600, `P => { window.__share.moment('sleeper', { n: '測試', k: 3, boss: 0 }); }`, { 300: `P => { window.__share.open(0); }`, 500: click('shrClose') });
sc('goal:chest', 480, `P => { P.S.goals.chests = 2; document.getElementById('openMs').click(); }`, { 120: `P => { const b = document.querySelector('[data-gchest="x2"]'); if (!b) throw new Error('no chest button'); b.click(); }`, 240: `P => { const b = document.querySelector('[data-gchest="rare"]'); b && b.click(); }`, 360: click('closeSheet') });
sc('backup', 360, click('openCol'), { 60: click('dlyBak'), 120: `P => { const o = document.getElementById('dlyOut'), i = document.getElementById('dlyIn'); i.value = o.value; i.dispatchEvent(new Event('input')); document.getElementById('dlyRes').click(); window.__note = document.getElementById('dlyMsg').textContent; }`, 300: click('closeSheet') });
sc('overlap:ribbon+msg+wx+queue', 480, `P => { P.J.win(60, 0); P.forcePenalty('tax', 0); document.getElementById('wxChip').click(); const b = document.querySelector('#queue [data-qi]'); b && b.click(); }`);
sc('shake', 480, `P => { P.shakeBed(); }`, { 60: `P => { P.shakeBed(); }`, 120: `P => { P.shakeBed(); }`, 180: `P => { P.shakeBed(); }` });
sc('steady110-end', 900);
const scenes = ONLY ? S.filter(s => ONLY.split(',').some(o => s.name.startsWith(o))) : S;
if (SHORT) for (const s of scenes) { /* throttled runs: same events, shorter tails */ const last = Math.max(0, ...Object.keys(s.at).map(Number)); s.frames = Math.max(last + 120, Math.round(s.frames * .45)); }
console.error('scenes', scenes.length, 'frames', scenes.reduce((a, s) => a + s.frames, 0), 'sim minutes', (scenes.reduce((a, s) => a + s.frames, 0) / 3600).toFixed(1));

const T = await open(file, { manual: true, hold: true, seed: 'game', qs: arg('qs', 'debug&fix'), dsf: +arg('dsf', 2), port: PORT, rate: RATE, init: path.join(HERE, 'hcinst.js'), ls: { 'blanket-pusher-eco': ECO } });
const { page, cdp } = T; await page.waitForTimeout(2500 * Math.max(1, RATE / 2));
await cdp.send('Performance.enable'); if (!NOPROF) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); } if (HEAP) await cdp.send('HeapProfiler.enable');
const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
await page.evaluate(() => {
  const P = window.__pusher, H = window.__hc; window.__fast = 0; window.__sync = []; window.__serr = []; H.rt = 0; { const rr = P.renderer.render.bind(P.renderer); P.renderer.render = function (a, b) { const t = H.pnow(); rr(a, b); H.rt += H.pnow() - t; }; }
  window.__hcSync = function __hcSync() { const a = H.pnow(); let x = 0; while (H.pnow() - a < 3) x += Math.sqrt(x + 1); window.__sync = [a, H.pnow()]; return x; };
  window.__hcStep = (n, scene, f0, at, k0, every) => {
    H.scene = scene; H.on = true; const t = [], d = [], c = [], st = [], g = []; let fi = 0; window.__hcSync();
    for (let i = 0; i < n; i++) {
      const k = k0 + i; H.frame = f0 + i;
      try { if (at[k]) (0, eval)('(' + at[k] + ')')(P); } catch (e) { window.__serr.push(scene + '@' + k + ': ' + e.message); }
      const per = window.__fast ? window.__fast : 30; if ((f0 + i) % per === 0) { P.S.coins = 1e6; P.drop(-2.2 + (((f0 + i) / per * 7) % 10) * .48); }
      const a = H.pnow(); let e1 = 0; try { P.tick(1 / 60); } catch (e) { e1 = 1; window.__serr.push(scene + '@' + k + ' tick: ' + e.message + ' ' + String(e.stack).split('\n').slice(1, 3).join(' ')); }
      const b = H.pnow(); H.rt = 0; const dr = (f0 + i) % every === 0 || !!at[k]; try { dr && P.draw(); } catch (e) { e1 = 1; window.__serr.push(scene + '@' + k + ' draw: ' + e.message + ' ' + String(e.stack).split('\n').slice(1, 3).join(' ')); } const e = H.pnow();
      t.push(+(b - a).toFixed(2)); d.push(dr ? +(e - b - H.rt).toFixed(2) : -1); g.push(+H.rt.toFixed(2)); c.push(H.next()); st.push(a);
    }
    H.on = false; return { t, d, g, c, st, sync: window.__sync, coins: P.coins.length, awake: P.awake };
  };
  window.__topup = n => { const P = window.__pusher; let g = 0; while (P.coins.length < n && g++ < 200) P.spawnCoin('normal', -2.6 + Math.random() * 5.2, 1.2 + Math.random() * 2.2, -1.2 + Math.random() * 4.2); };
  P.S.pen.lv = 20; P.S.wins = 20;
});
const R = { file: path.basename(file), bytes: fs.statSync(file).size, rate: RATE, heap: HEAP, when: new Date().toISOString(), K: await page.evaluate(() => window.__hc.K), scenes: [], hitches: [], ev: [] };
let f0 = 0; const t00 = Date.now();
const profTop = (prof, lo, hi) => { /* self time per function between two profile timestamps (µs) */
  const byId = new Map(prof.nodes.map(n => [n.id, n])); const par = new Map(); for (const n of prof.nodes) for (const ch of n.children || []) par.set(ch, n.id);
  let ts = prof.startTime; const self = {}, blk = {}; let gc = 0, tot = 0;
  for (let i = 0; i < prof.samples.length; i++) { ts += prof.timeDeltas[i]; if (ts < lo || ts > hi) continue; const dtu = prof.timeDeltas[i + 1] || 250; const n = byId.get(prof.samples[i]); const nm = n.callFrame.functionName || '(anon:' + n.callFrame.lineNumber + ')'; tot += dtu;
    if (nm === '(garbage collector)') gc += dtu; const key = nm + (/localhost/.test(n.callFrame.url) ? ':' + (n.callFrame.lineNumber + 1) : /three/.test(n.callFrame.url) ? ' [three]' : /cannon/.test(n.callFrame.url) ? ' [cannon]' : ''); self[key] = (self[key] || 0) + dtu;
    /* nearest ancestor that is a block entry (called from tick or draw) */ let id = n.id, prev = null, chain = []; while (id !== undefined) { const m = byId.get(id); chain.push(m.callFrame.functionName); id = par.get(id); } const ti = chain.findIndex(x => x === 'tick' || x === 'draw'); const b = ti > 0 ? chain[ti] + '>' + chain[ti - 1] : ti === 0 ? chain[0] : chain[chain.length - 2] || nm; blk[b] = (blk[b] || 0) + dtu; }
  const top = o => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => k + ' ' + (v / 1000).toFixed(1));
  return { gcMs: +(gc / 1000).toFixed(2), totMs: +(tot / 1000).toFixed(1), self: top(self), blk: top(blk) };
};
const findSync = prof => { const byId = new Map(prof.nodes.map(n => [n.id, n])); let ts = prof.startTime, a = 0, b = 0; for (let i = 0; i < prof.samples.length; i++) { ts += prof.timeDeltas[i]; if (byId.get(prof.samples[i]).callFrame.functionName === '__hcSync') { if (!a) a = ts; b = ts; } } return [a, b]; };
for (const s of scenes) {
  await page.evaluate(() => window.__topup(108)); await page.evaluate(() => { window.__note = ''; });
  const rec = { name: s.name, frames: s.frames, t: [], d: [], g: [], c: [], gc: [] }; const m0 = await metrics();
  if (HEAP) await cdp.send('HeapProfiler.startSampling', { samplingInterval: 8192, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
  if (s.pre) { const er = await page.evaluate(src => { try { (0, eval)('(' + src + ')')(window.__pusher); } catch (e) { return e.message; } }, s.pre); if (er) console.error('  pre error', s.name, er); }
  for (let k0 = 0; k0 < s.frames; k0 += 240) {
    const n = Math.min(240, s.frames - k0); const at = {}; for (const k in s.at) if (+k >= k0 && +k < k0 + n) at[k] = s.at[k];
    if (!NOPROF) await cdp.send('Profiler.start');
    const r = await page.evaluate(([n, name, f0, at, k0, every]) => window.__hcStep(n, name, f0, at, k0, every), [n, s.name, f0 + k0, at, k0, EVERY]);
    let prof = null; if (!NOPROF) prof = (await cdp.send('Profiler.stop')).profile;
    let off = 0; if (prof) { const sy = findSync(prof); off = sy[0] ? sy[0] - r.sync[0] * 1000 : 0; }
    for (let i = 0; i < n; i++) {
      rec.t.push(r.t[i]); rec.d.push(r.d[i]); rec.g.push(r.g[i]); rec.c.push(r.c[i]);
      const js = r.t[i] + Math.max(0, r.d[i]);
      if (js > 16 * Math.max(1, RATE * .75) || r.c[i][R.K.indexOf('comp')] || r.c[i][R.K.indexOf('texPx')] >= 128 * 128 || r.c[i][R.K.indexOf('cvSize')]) {
        const h = { scene: s.name, k: k0 + i, frame: f0 + k0 + i, tick: r.t[i], draw: r.d[i], gl: r.g[i], c: Object.fromEntries(R.K.map((k, j) => [k, r.c[i][j]]).filter(x => x[1])) };
        if (prof && off && js > 8) { const lo = r.st[i] * 1000 + off, hi = lo + js * 1000; Object.assign(h, profTop(prof, lo, hi)); }
        R.hitches.push(h);
      }
    }
    if (prof && off) { /* GC time per chunk */ const lo = r.st[0] * 1000 + off, hi = (r.st[n - 1] + r.t[n - 1]) * 1000 + off; rec.gc.push(profTop(prof, lo, hi).gcMs); }
    rec.coins = r.coins; rec.awake = r.awake;
    await page.waitForTimeout(30);   /* let idle callbacks, image decodes and the compositor run between chunks */
  }
  const m1 = await metrics(); rec.layouts = m1.LayoutCount - m0.LayoutCount; rec.recalcs = m1.RecalcStyleCount - m0.RecalcStyleCount; rec.layoutMs = +((m1.LayoutDuration - m0.LayoutDuration) * 1000).toFixed(1); rec.recalcMs = +((m1.RecalcStyleDuration - m0.RecalcStyleDuration) * 1000).toFixed(1); rec.heapMB = +(m1.JSHeapUsedSize / 1048576).toFixed(1); rec.nodes = m1.Nodes;
  if (HEAP) { const hp = (await cdp.send('HeapProfiler.stopSampling')).profile; const by = {}; let tot = 0; const walk = n => { const k = (n.callFrame.functionName || '(anon)') + (/localhost/.test(n.callFrame.url) ? ':' + (n.callFrame.lineNumber + 1) : /three/.test(n.callFrame.url) ? ' [three]' : /cannon/.test(n.callFrame.url) ? ' [cannon]' : ''); by[k] = (by[k] || 0) + n.selfSize; tot += n.selfSize; (n.children || []).forEach(walk); }; walk(hp.head); rec.garbKB = +(tot / 1024 / s.frames).toFixed(1); rec.garbTop = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => k + ' ' + (v / 1024 / s.frames).toFixed(1)); }
  Object.assign(rec, await page.evaluate(() => { const P = window.__pusher; return { note: window.__note, programs: P.renderer.info.programs.length, tex: P.mem.textures, geo: P.mem.geometries, dom: document.getElementsByTagName('*').length, bodies: P.world.bodies.length, children: P.scene.children.length, level: P.PF.level }; }));
  R.scenes.push(rec); f0 += s.frames;
  const js = rec.t.map((x, i) => x + Math.max(0, rec.d[i])).sort((a, b) => a - b); console.error(s.name.padEnd(28), 'f', String(s.frames).padStart(5), 'p50', js[js.length >> 1].toFixed(1), 'max', js[js.length - 1].toFixed(1), 'coins', rec.coins, 'prog', rec.programs, 'tex', rec.tex, 'lay', rec.layouts, HEAP ? 'garbKB ' + rec.garbKB : '', rec.note ? '| ' + String(rec.note).slice(0, 60) : '', '|', ((Date.now() - t00) / 1000 | 0) + 's');
}
Object.assign(R, await page.evaluate(() => { const P = window.__pusher, H = window.__hc; return { ev: H.ev, callers: H.callers, serr: window.__serr, lt: window.__lt, cdex: Object.assign({}, P.S.cdex), penMet: Object.assign({}, P.S.pen.met), pc: Object.assign({}, P.S.pc), styleProps: H.styleProps }; }));
R.errs = T.errs; R.wallSec = (Date.now() - t00) / 1000;
if (OUT) fs.writeFileSync(OUT, JSON.stringify(R));
console.log(JSON.stringify({ scenes: R.scenes.length, frames: f0, hitches: R.hitches.length, ev: R.ev.length, errs: R.errs.slice(0, 5), serr: R.serr.slice(0, 12), wallSec: R.wallSec }));
await T.close();
