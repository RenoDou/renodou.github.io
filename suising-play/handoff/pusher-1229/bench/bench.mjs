// Benchmark driver for the coin pusher.
// usage: node bench.mjs <abs html> [--port 46052] [--rate 1] [--phases load,s60,...] [--out file.json] [--ls key=val,...] [--dsf 2] [--secs 8] [--loads 3]
import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
const A = process.argv.slice(2), file = A[0];
const arg = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; };
const PORT = +arg('port', 46052), RATE = +arg('rate', 1), OUT = arg('out', ''), DSF = +arg('dsf', 1), SECS = +arg('secs', 8), LOADS = +arg('loads', 3);
const PH = arg('phases', 'load,s60,s110,s150,nuke,ufo,combo,chess,celebrate,frenzy').split(',');
const LS = Object.fromEntries(arg('ls', '').split(',').filter(Boolean).map(s => s.split('=')));
const QSX = arg('qs', 'debug&fix'), PROF = arg('prof', ''), PROFOUT = arg('profout', 'prof'), VW = +arg('vw', 390), VH = +arg('vh', 844);
const CACHE = path.join(path.dirname(new URL(import.meta.url).pathname), 'cache'); fs.mkdirSync(CACHE, { recursive: true });

/* serve-time patches: only expose things / add marks, identical for every file under test */
function patched() {
  let s = fs.readFileSync(file, 'utf8'); const miss = [];
  const rep = (a, b) => { if (s.includes(a)) s = s.replace(a, b); else miss.push(a.slice(0, 40)); };
  rep('get mem() {', 'get renderer() { return renderer; }, get scene() { return scene; }, get mem() {');
  rep("/* ================= 顏色 ================= */", "performance.mark('m0');");
  rep('try { initScene(); } catch', "performance.mark('i0'); try { initScene(); performance.mark('i1'); } catch");
  rep('try { renderer.compile(scene, camera); } catch (e) {}', "performance.mark('c0'); try { renderer.compile(scene, camera); } catch (e) {} performance.mark('c1');");
  rep('requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); });', "performance.mark('s1'); requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); });");
  rep('const t2 = performance.now(); if (realT >= 5', "const t2 = performance.now(); if (!window.__f1e) { window.__f1e = t2; performance.mark('f1'); } if (realT >= 5");
  if (miss.length) console.error('patch anchors missing:', miss);
  return s;
}
const srv = http.createServer((q, r) => { if (!/^\/(\?|$)/.test(q.url)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(patched()); }).listen(PORT);
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--autoplay-policy=no-user-gesture-required'] });

async function newPage() {
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: DSF, hasTouch: true });
  await ctx.route(u => !/^http:\/\/localhost/.test(u.href), async route => {
    const u = route.request().url(), k = path.join(CACHE, crypto.createHash('sha1').update(u).digest('hex'));
    try {
      if (fs.existsSync(k + '.json')) { const m = JSON.parse(fs.readFileSync(k + '.json', 'utf8')); return route.fulfill({ status: m.status, headers: m.headers, body: fs.readFileSync(k + '.bin') }); }
      const resp = await route.fetch(); const body = await resp.body(); const headers = resp.headers(); delete headers['content-encoding']; delete headers['content-length'];
      if (resp.status() === 200) { fs.writeFileSync(k + '.bin', body); fs.writeFileSync(k + '.json', JSON.stringify({ status: 200, headers, u })); }
      return route.fulfill({ status: resp.status(), headers, body });
    } catch (e) { return route.abort(); }
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(ls => {
    localStorage.setItem('blanket-pusher-tut', '1'); for (const k in ls) localStorage.setItem(k, ls[k]);
    /* seeded random: same table every run */
    let a = 0x9e3779b9; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    window.__an = 0;
    const AP = (window.BaseAudioContext || window.AudioContext || {}).prototype;
    if (AP) for (const k of Object.getOwnPropertyNames(AP)) if (/^create/.test(k)) { const f = AP[k]; AP[k] = function () { window.__an++; return f.apply(this, arguments); }; }
    window.__lt = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] }); } catch (e) {}
    window.__tex = 0; window.__shc = 0; const tw = () => { const t = document.getElementById('title'); if (t && !t.hidden) window.__titleAt = performance.now(); else requestAnimationFrame(tw); }; requestAnimationFrame(tw);
    const hook = P => { if (!P) return; const cs = P.compileShader; P.compileShader = function () { window.__shc++; return cs.apply(this, arguments); }; };
    hook(window.WebGL2RenderingContext && WebGL2RenderingContext.prototype); hook(window.WebGLRenderingContext && WebGLRenderingContext.prototype);
  }, LS);
  const cdp = await ctx.newCDPSession(page);
  if (RATE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
  return { ctx, page, errs, cdp };
}
const URL0 = 'http://localhost:' + PORT + '/?' + QSX;
const med = a => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[b.length >> 1] : 0; };
const R = { file: path.basename(file), bytes: fs.statSync(file).size, rate: RATE, dsf: DSF, when: new Date().toISOString(), phases: {} };

/* ---------- cold load ---------- */
if (PH.includes('load')) {
  const runs = [];
  for (let i = 0; i < LOADS; i++) {
    const { ctx, page, errs } = await newPage();
    await page.goto(URL0, { waitUntil: 'load', timeout: 180000 }); await page.waitForFunction(() => window.__f1e, null, { timeout: 180000 });
    await page.waitForTimeout(Math.max(2500, 1200 * RATE));
    runs.push(await page.evaluate(() => {
      const m = n => { const e = performance.getEntriesByName(n)[0]; return e ? e.startTime : NaN; };
      const nav = performance.getEntriesByType('navigation')[0];
      const P = window.__pusher, lt = window.__lt.filter(x => x[0] < m('f1') + 3000);
      const late = window.__lt.filter(x => x[0] > m('f1'));
      return { htmlEnd: nav.responseEnd, moduleStart: m('m0'), toInit: m('i0') - m('m0'), initScene: m('i1') - m('i0'), compile: m('c1') - m('c0'), startRest: m('s1') - m('c1') + (m('c0') - m('i1')), firstFrameEnd: m('f1'), firstFrameCost: m('f1') - m('s1'),
        titleShown: !document.getElementById('title').hidden, titleAt: window.__titleAt || -1, longTasks: lt.length, longSum: lt.reduce((a, x) => a + x[1], 0), lateLong: late.reduce((a, x) => a + x[1], 0), lateMax: late.reduce((a, x) => Math.max(a, x[1]), 0),
        programs: P.renderer.info.programs.length, textures: P.mem.textures, geometries: P.mem.geometries, shc: window.__shc, heapMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), dom: document.getElementsByTagName('*').length, bodies: P.world.bodies.length, errs: 0 };
    }));
    runs[runs.length - 1].errs = errs.length; if (errs.length) console.error('load errs', errs.slice(0, 3));
    await ctx.close();
  }
  const o = {}; for (const k in runs[0]) o[k] = typeof runs[0][k] === 'number' ? +med(runs.map(r => r[k])).toFixed(1) : runs[0][k];
  o.firstFrameAll = runs.map(r => Math.round(r.firstFrameEnd)); R.phases.load = o;
  console.error('load', JSON.stringify(o));
}

/* ---------- play phases ---------- */
const play = PH.filter(p => p !== 'load');
if (play.length) {
  const { ctx, page, errs, cdp } = await newPage();
  await page.goto(URL0, { waitUntil: 'load', timeout: 180000 }); await page.waitForFunction(() => window.__pusher && window.__f1e, null, { timeout: 180000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const P = window.__pusher; document.getElementById('goPlay').click();
    P.PEN.off = true; P.XC.XCFG.on = false; P.S.coins = 1e6; P.S.pen.lv = 20; P.S.wins = Math.max(P.S.wins, 20);
    const M = window.__M = { on: false, fr: [], acc: { step: 0, render: 0 }, last: 0, lastHeap: 0 };
    const W = P.world, st = W.step.bind(W); W.step = function () { const t = performance.now(); st.apply(null, arguments); M.acc.step += performance.now() - t; };
    const Rr = P.renderer, rr = Rr.render.bind(Rr), gl = Rr.getContext(); Rr.render = function () { const t = performance.now(); rr.apply(null, arguments); M.acc.render += performance.now() - t; };
    /* manual mode: the page's own rAF loop is paused; we call tick(1/60) + draw() ourselves so every run simulates the same frames */
    window.__manual = true; P.paused = true; M.sat = 0;
    try { const CP = W.bodies[0].shapes[0].convexPolyhedronRepresentation.constructor.prototype, fsa = CP.findSeparatingAxis; CP.findSeparatingAxis = function () { M.sat++; return fsa.apply(this, arguments); }; } catch (e) {}
    window.__run = (n, finish) => {
      const mem = performance.memory;
      for (let i = 0; i < n; i++) {
        M.acc.step = 0; M.acc.render = 0; M.sat = 0; const sn = W.stepnumber, h0 = mem.usedJSHeapSize, t0 = performance.now();
        P.tick(1 / 60); const t1 = performance.now(); if (!window.__thin || i % 3 === 0) P.draw(); const t2 = performance.now(); let g = 0;
        if (finish) { gl.finish(); g = performance.now() - t2; }
        const h1 = mem.usedJSHeapSize;
        if (M.on) M.fr.push([g, t1 - t0, t2 - t1, M.acc.step, M.acc.render, Rr.info.render.calls, Rr.info.render.triangles, h1 - h0, W.bodies.length, W.contacts.length, P.awake, P.FX.live, P.coins.length, W.stepnumber - sn, P.simT, M.sat]);
      }
    };
    window.__setCount = n => {
      const C = P.coins; P.limit = Math.max(90, n + 12);
      for (let i = C.length - 1; i >= 0 && C.length > n; i--) { const o = C[i]; if (o.type !== 'normal' || o.held) continue; W.removeBody(o.body); C.splice(i, 1); }
      let g = 0; while (C.length < n && g++ < 400) P.spawnCoin('normal', -2.4 + Math.random() * 4.8, .5 + Math.random() * 1.5, .2 + Math.random() * 3.2);
    };
    window.__trim = n => { const C = P.coins; for (let i = 0; i < C.length && C.length > n; i++) { const o = C[i]; if (o.type !== 'normal' || o.held || o.body.position.y > .4) continue; W.removeBody(o.body); C.splice(i, 1); i--; } };
    window.__begin = () => { M.fr.length = 0; M.an0 = window.__an; M.dom0 = document.getElementsByTagName('*').length; M.t0 = performance.now(); M.lt0 = window.__lt.length; M.on = true; };
    window.__end = () => {
      M.on = false; const f = M.fr, n = f.length || 1, secs = (performance.now() - M.t0) / 1000;
      const col = i => f.map(r => r[i]).sort((a, b) => a - b), q = (a, p) => a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : 0, r1 = x => +x.toFixed(2);
      const iv = col(0), tk = col(1), dr = col(2), sp = col(3), rn = col(4), logic = f.map(r => r[1] - r[3]).sort((a, b) => a - b), prep = f.map(r => r[2] - r[4]).sort((a, b) => a - b), cpu = f.map(r => r[1] + r[2]).sort((a, b) => a - b);
      let alloc = 0, gcs = 0; for (const r of f) { if (r[7] > 0) alloc += r[7]; else if (r[7] < -200000) gcs++; }
      const lt = window.__lt.slice(M.lt0); const subs = f.reduce((a, r) => a + r[13], 0) || 1, stepSum = f.reduce((a, r) => a + r[3], 0), simSecs = f.length ? f[f.length - 1][14] - f[0][14] : 0;
      return { frames: f.length, secs: r1(secs), simSecs: r1(simSecs), subPerF: r1(subs / n), msPerSub: r1(stepSum / subs),  gpuP50: r1(q(iv, .5)), gpuP95: r1(q(iv, .95)), cpuP50: r1(q(cpu, .5)), cpuP95: r1(q(cpu, .95)), cpuMax: r1(q(cpu, 1)),
        step: r1(q(sp, .5)), logic: r1(q(logic, .5)), prep: r1(q(prep, .5)), render: r1(q(rn, .5)), stepP95: r1(q(sp, .95)), logicP95: r1(q(logic, .95)), prepP95: r1(q(prep, .95)), renderP95: r1(q(rn, .95)),
        calls: q(col(5), .5), callsMax: q(col(5), 1), tris: q(col(6), .5), trisMax: q(col(6), 1), bodies: q(col(8), .5), contacts: q(col(9), .5), contactsMax: q(col(9), 1), awake: q(col(10), .5), fxMax: q(col(11), 1), sat: q(col(15), .5), satMax: q(col(15), 1), coins: q(col(12), .5),
        allocKBs: Math.round(alloc / 1024 / secs), allocKBf: r1(alloc / 1024 / n), gcs, heapMB: r1(performance.memory.usedJSHeapSize / 1048576), audioPerS: r1((window.__an - M.an0) / secs), dom: document.getElementsByTagName('*').length, domD: document.getElementsByTagName('*').length - M.dom0,
        longN: lt.length, longMax: lt.reduce((a, x) => Math.max(a, x[1]), 0), programs: Rr.info.programs.length, textures: Rr.info.memory.textures, geometries: Rr.info.memory.geometries, shc: window.__shc,
        limit: P.limit, pf: window.__pusher.PF ? window.__pusher.PF.level : -1 };
    };
  });
  const FIN = arg('finish', '0') === '1';
  const run = async (frames, each) => { for (let done = 0, i = 0; done < frames; done += 30, i++) { if (each) await each(i); await page.evaluate(([n, f]) => window.__run(n, f), [Math.min(30, frames - done), FIN]); } };
  const settle = async n => { await page.evaluate(n => { window.__setCount(n); }, n); await run(240); };
  const measure = async (name, secs, during) => {
    const prof = PROF === name || (PROF === 'combo' && /^combo_/.test(name));
    if (prof) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 400 }); await cdp.send('Profiler.start'); }
    await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.startSampling', { samplingInterval: prof ? 4096 : 65536, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    await page.evaluate(() => window.__begin());
    await run(Math.round(secs * 60), during);
    const r = await page.evaluate(() => window.__end());
    const hp = (await cdp.send('HeapProfiler.stopSampling')).profile; let tot = 0; const walk = n => { tot += n.selfSize; (n.children || []).forEach(walk); }; walk(hp.head);
    r.allocKBf = +(tot / 1024 / Math.max(1, r.frames)).toFixed(1); r.allocKBs = Math.round(r.allocKBf * 60);
    if (prof) { const cp = (await cdp.send('Profiler.stop')).profile; fs.writeFileSync(PROFOUT + '.' + name + '.cpu.json', JSON.stringify(cp)); fs.writeFileSync(PROFOUT + '.' + name + '.heap.json', JSON.stringify(hp)); }
    r.errs = errs.length; R.phases[name] = r; console.error(name, JSON.stringify(r)); return r;
  };
  const dropper = (n, every) => async i => { if (i % every) return; await page.evaluate(([i, n]) => { const P = window.__pusher; P.drop(-2 + ((i * 7) % 9) * .5); window.__trim(n); P.S.coins = 1e6; }, [i, n]); };
  for (const ph of play) {
    try {
      if (/^s\d+$/.test(ph)) { const n = +ph.slice(1); await settle(n); await measure(ph, SECS, dropper(n, 1)); }
      else if (ph === 'idle') { await settle(110); await run(300); await measure(ph, SECS); }
      else if (ph === 'nuke') { await settle(110); await page.evaluate(() => { const P = window.__pusher; P.S.pen.met.nuke = 3; P.forcePenalty('nuke', 0); }); await measure(ph, 17); await page.evaluate(() => { try { window.__pusher.PEN.act.slice().forEach(e => e); } catch (e) {} }); }
      else if (ph === 'ufo') { await settle(110); await page.evaluate(() => { const P = window.__pusher; P.S.pen.met.ufo = 3; P.forcePenalty('ufo', 0); }); await measure(ph, 13); }
      else if (ph === 'combo') {
        const ids = arg('combo', '') ? [arg('combo', '')] : await page.evaluate(() => Object.keys(window.__pusher.C.CDEF)); let best = null; const all = {};
        for (const id of ids) { await settle(110); await page.evaluate(id => { const P = window.__pusher; P.C.cStart(id, 0, 1.6); }, id); const r = await measure('combo_' + id, 4.5); all[id] = [r.cpuP50, r.cpuP95, r.fxMax, r.callsMax]; delete R.phases['combo_' + id]; if (!best || r.cpuP95 > best.cpuP95) { best = r; best.id = id; } }
        R.phases.combo = best; R.combos = all;
      }
      else if (ph === 'chess') { await settle(110); const ok = await page.evaluate(() => { const P = window.__pusher; return [P.XC.spawn('ju', 2, 0), P.XC.spawn('ma', 6, 0)]; }); const r = await measure(ph, 8); r.spawned = ok; }
      else if (ph === 'celebrate') { await settle(110); await page.evaluate(() => { const P = window.__pusher; P.J.win(130, 0); }); await measure(ph, 5); }
      else if (ph === 'frenzy') { await settle(110); await page.evaluate(() => { window.__pusher.startFrenzy(); }); await measure(ph, 8, dropper(125, 1)); }
      else if (ph === 'gpu') {
        await settle(110); const g = {};
        g.native = await page.evaluate(() => { const P = window.__pusher, gl = P.renderer.getContext(), a = []; for (let i = 0; i < 40; i++) { P.tick(1 / 60); P.draw(); const t = performance.now(); gl.finish(); a.push(performance.now() - t); } a.sort((x, y) => x - y); return { px: gl.drawingBufferWidth * gl.drawingBufferHeight, ms: +a[20].toFixed(1) }; });
        R.phases.gpu = g; console.error('gpu', JSON.stringify(g));
      }
      else if (ph === 'soak') {
        await settle(110); const snaps = []; const mins = +arg('soakmin', 10); await page.evaluate(() => { window.__thin = true; });
        await page.evaluate(() => { const P = window.__pusher; P.PEN.off = false; P.XC.XCFG.on = true; });
        for (let m = 0; m < mins * 2; m++) {
          const r = await measure('soak_' + m, 30, async i => { await page.evaluate(i => { const P = window.__pusher; P.drop(-2 + ((i * 7) % 9) * .5); P.S.coins = 1e6; if (i % 40 === 13) { try { P.forcePenalty(['nuke', 'ufo', 'moth', 'hole', 'fire', 'gum'][(i / 40 | 0) % 6], 0); } catch (e) {} } if (i % 40 === 27) { const ids = Object.keys(P.C.CDEF); P.C.cStart(ids[(i / 40 | 0) % ids.length], 0, 1.6); } if (i % 55 === 30) P.J.win(60, 0); }, i); });
          delete R.phases['soak_' + m];
          await page.evaluate(() => { try { window.gc && window.gc(); } catch (e) {} }); await page.waitForTimeout(300);
          const h = await page.evaluate(() => ({ heapMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), dom: document.getElementsByTagName('*').length, bodies: window.__pusher.world.bodies.length, tex: window.__pusher.mem.textures, geo: window.__pusher.mem.geometries, prog: window.__pusher.renderer.info.programs.length, an: window.__an, coins: window.__pusher.coins.length, sceneKids: window.__pusher.scene.children.length }));
          snaps.push(Object.assign({ min: (m + 1) / 2, cpuP50: r.cpuP50, cpuP95: r.cpuP95, alloc: r.allocKBs, longMax: r.longMax, errs: errs.length }, h)); console.error('soak', JSON.stringify(snaps[snaps.length - 1]));
        }
        R.soak = snaps;
      }
    } catch (e) { console.error('phase failed', ph, e.message); R.phases[ph] = { error: e.message }; }
  }
  R.errs = errs.slice(0, 10);
  await ctx.close();
}
await browser.close(); srv.close();
if (OUT) fs.writeFileSync(OUT, JSON.stringify(R, null, 1));
console.log(JSON.stringify(R));
