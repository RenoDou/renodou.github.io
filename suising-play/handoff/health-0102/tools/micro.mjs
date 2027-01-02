// cost of each known hitch source, measured in isolation: minimum over repetitions (robust against a loaded machine). node micro.mjs <abs html> <rate> [port]
import { open } from '../bench/lib.mjs';
const file = process.argv[2], rate = +process.argv[3] || 1;
const T = await open(file, { manual: true, hold: true, seed: process.env.MOMENTS ? false : 'game', qs: 'debug&fix', dsf: 1, rate, port: +process.argv[4] || 46118, ls: { 'blanket-pusher-mute': '1' } });
await T.page.waitForTimeout(2500 * Math.max(1, rate / 2)); const cdp = T.cdp; await cdp.send('Performance.enable');
const met = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
const R = { file: file.split('/').pop(), rate };
await T.page.evaluate(() => { const P = window.__pusher; P.S.pen.lv = 20; P.S.wins = 20; window.now = Performance.prototype.now.bind(performance); window.__run(120);
  window.minOf = (n, fn, prep) => { let m = 1e9, all = []; for (let i = 0; i < n; i++) { prep && prep(i); const a = now(); fn(i); const d = now() - a; all.push(d); if (d < m) m = d; } all.sort((a, b) => a - b); return [+m.toFixed(2), +all[all.length >> 1].toFixed(2)]; };
  /* tick + draw-prep time of one frame, GL submission excluded */
  window.__rt = 0; { const rr = P.renderer.render.bind(P.renderer); P.renderer.render = function (a, b) { const t = now(); rr(a, b); window.__rt += now() - t; }; }
  window.oneFrame = () => { const a = now(); P.tick(1 / 60); const b = now(); window.__rt = 0; P.draw(); const c = now(); return [b - a, c - b - window.__rt, window.__rt]; };
  window.topUp = n => { let g = 0; while (P.coins.length < n && g++ < 300) P.spawnCoin('normal', -2.6 + Math.random() * 5.2, 1.2 + Math.random() * 2.2, -1.2 + Math.random() * 4.2); };
});
import fs from 'fs'; const OUT = process.argv[5] || ''; const ev = async (fn, arg) => { if (OUT) fs.writeFileSync(OUT, JSON.stringify(R)); return T.page.evaluate(fn, arg); };
if (!process.env.MOMENTS) {
/* 1. plain frame at ~110 coins (reference) */
R.frame110 = await ev(() => { topUp(110); __run(240); topUp(110); __run(120); const t = [], d = []; for (let i = 0; i < 240; i++) { const f = oneFrame(); t.push(f[0]); d.push(f[1]); } t.sort((a, b) => a - b); d.sort((a, b) => a - b); return { tickMin: +t[0].toFixed(2), tickP50: +t[120].toFixed(2), prepMin: +d[0].toFixed(2), prepP50: +d[120].toFixed(2), coins: __pusher.coins.length }; });
/* 2. a face-cache miss: the 1024x512 canvas is redrawn in tick (the upload follows in the next draw) */
R.faceRedraw = await ev(() => { const P = window.__pusher, F = P.PFACE; /* direct: redraw the current face texture n times (what every cache miss does), then the frame that uploads it */
  const e = [...F.m.values()][0], c = e.t.image, g = c.getContext('2d'); const r = minOf(12, () => { F.ep++; P.tick(1 / 60); }, () => { __run(3); }); const plain = minOf(12, () => { P.tick(1 / 60); }, () => { __run(3); });
  return { tickWithRedrawMinMed: r, plainTickMinMed: plain, redrawMs: +(r[0] - plain[0]).toFixed(2), redrawMsMed: +(r[1] - plain[1]).toFixed(2), size: c.width + 'x' + c.height }; });
/* 3. first appearance of a coin type in the queue (icon canvas + PNG encode) vs a type already seen */
R.queueIcon = await ev(() => { const P = window.__pusher, ids = Object.keys(P.TYPES); const fresh = ids.slice(8, 28), seen = ids.slice(0, 1);
  const a = minOf(fresh.length, i => P.forceNext(fresh[i])); const b = minOf(20, () => P.forceNext(seen[0]), () => P.forceNext(ids[30])); const c = minOf(fresh.length, i => P.forceNext(fresh[i]), () => P.forceNext(ids[30]));
  return { firstSightMinMed: a, againMinMed: c, note: 'forceNext() = queue rebuild; first sight includes the icon' }; });
/* 4. one drop (spawn + queue rebuild + HUD) */
R.drop = await ev(() => { const P = window.__pusher; topUp(100); __run(60); const r = minOf(40, i => { P.S.coins = 1e6; P.drop(-2 + (i % 9) * .5); }, () => { __run(8); }); return { dropCallMinMed: r }; });
{ const m0 = await met(); await ev(() => { const P = window.__pusher; for (let i = 0; i < 60; i++) { P.S.coins = 1e6; P.drop(-2 + (i % 9) * .5); __run(6); } }); const m1 = await met(); R.drop.layoutsPerDrop = +((m1.LayoutCount - m0.LayoutCount) / 60).toFixed(2); R.drop.layoutMsPerDrop = +((m1.LayoutDuration - m0.LayoutDuration) * 1000 / 60).toFixed(3); R.drop.recalcMsPerDrop = +((m1.RecalcStyleDuration - m0.RecalcStyleDuration) * 1000 / 60).toFixed(3); }
/* 5. talk bubble up: layouts per frame */
{ await ev(() => { const P = window.__pusher; P.newRound(true); __run(60); }); const m0 = await met(); await ev(() => { const P = window.__pusher; const t = document.getElementById('talk'); for (let k = 0; k < 6; k++) { P.sleeper && (0, eval)('0'); __run(1); /* make the sleeper talk: its own timer is 10-16 s, so poke the debug hook */ } __run(1500); }); const m1 = await met();
  R.idle25s = { layouts: m1.LayoutCount - m0.LayoutCount, layoutMs: +((m1.LayoutDuration - m0.LayoutDuration) * 1000).toFixed(1), recalcMs: +((m1.RecalcStyleDuration - m0.RecalcStyleDuration) * 1000).toFixed(1), frames: 1501, note: '25 s without drops: sleeper talks, idle hint, breathing' }; }
/* 6. prize spawn, per kind (first of each kind builds its face texture) */
R.prize = await ev(() => { const P = window.__pusher, out = {}; for (const id of ['warmer', 'remote', 'clock', 'pillow', 'cat', 'dog', 'mini']) { const a = now(); P.spawnPrize(-2 + Math.random() * 4, 3.4, 1, id); const first = now() - a; __run(2); const r = minOf(4, () => P.spawnPrize(-2 + Math.random() * 4, 3.4, 1, id), () => { while (P.prizes.length > 2) { const o = P.prizes[0]; o.body.position.y = -9; __run(2); } }); out[id] = [+first.toFixed(2), r[0]]; while (P.prizes.length) { P.prizes[0].body.position.y = -9; __run(2); } }
  return { firstAndRepeatMs: out, programs: P.renderer.info.programs.length }; });
/* 7. sleeper change: the tick in which a new sleeper object appears */
R.sleeper = await ev(() => { const P = window.__pusher, ms = []; for (let r = 0; r < 4; r++) { P.newRound(true); __run(90); const s0 = P.sleeper; s0.body.wakeUp(); s0.body.position.z = 4.02; s0.body.velocity.z = 2; let found = 0; for (let i = 0; i < 900 && !found; i++) { const a = now(); P.tick(1 / 60); const d = now() - a; if (P.sleeper !== s0) { ms.push(+d.toFixed(2)); found = 1; } if (i % 4 === 0) P.draw(); } } ms.sort((a, b) => a - b); return { newSleeperTickMs: ms, min: ms[0] }; });
/* 8. new round (clear + new sleeper + refill) */
R.newRound = await ev(() => { const P = window.__pusher; return { minMed: minOf(5, () => P.newRound(true), () => { __run(30); }) }; });
/* 9. share screenshot (reads the GL canvas into a 2D canvas) on the frame after arm() */
R.shareGrab = await ev(() => { const P = window.__pusher, S = window.__share; const a = minOf(8, () => { oneFrame(); }, () => { __run(20); }); const b = []; for (let i = 0; i < 8; i++) { __run(20); S.arm('sleeper'); window.__vt += 400; const t0 = now(); window.__rt = 0; P.draw(); b.push(now() - t0 - window.__rt); } b.sort((x, y) => x - y); return { plainFrameMin: a[0], drawPrepWithGrabMin: +b[0].toFixed(2), drawPrepWithGrabMed: +b[4].toFixed(2) }; });
/* 10. redraw of every canvas texture in the scene in one go (what a late font load does) */
R.redrawAll = await ev(() => { const P = window.__pusher, set = new Set(); P.scene.traverse(o => { const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const m of ms) { if (m.map && m.map.userData && m.map.userData.redraw) set.add(m.map); if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k].value; if (v && v.isTexture && v.userData && v.userData.redraw) set.add(v); } } });
  const list = [...set]; let px = 0; for (const t of list) px += t.image.width * t.image.height; const one = []; const a = now(); for (const t of list) { const b = now(); t.userData.redraw(); one.push([+(now() - b).toFixed(2), t.image.width + 'x' + t.image.height]); } const tot = now() - a; one.sort((x, y) => y[0] - x[0]);
  const t1 = now(); window.__rt = 0; P.draw(); const up = window.__rt;
  return { textures: list.length, megapixels: +(px / 1e6).toFixed(1), redrawAllMs: +tot.toFixed(1), slowest: one.slice(0, 4), uploadFrameGLms: +up.toFixed(1) }; });
}
/* 11. big moments: worst tick / draw-prep frame inside the event (min over 2 repeats of the worst frame) */
R.moments = await ev(() => { const P = window.__pusher, out = {}; const run = (name, fire, n) => { let best = 1e9, bestD = 1e9; for (let r = 0; r < 1; r++) { P.newRound(true); topUp(105); __run(120); fire(); let w = 0, wd = 0; for (let i = 0; i < n; i++) { const f = oneFrame(); if (f[0] > w) w = f[0]; if (f[1] > wd) wd = f[1]; } best = Math.min(best, w); bestD = Math.min(bestD, wd); } out[name] = [+best.toFixed(1), +bestD.toFixed(1)]; };
  window.__share && (window.__share.arm = () => {}); run('plain', () => {}, 200); run('nuke', () => P.forcePenalty('nuke', 0), 800); run('ufo', () => P.forcePenalty('ufo', 0), 400); run('blizzard', () => { P.S.cdex.blizzard = 5; P.C.cStart('blizzard', 0, 1.6); }, 300); run('celebrate130', () => P.J.win(130, 0), 200); run('frenzy', () => P.startFrenzy(), 200); run('newRound', () => P.newRound(true), 60);
  return { worstTickAndPrepMs: out }; });
if (OUT) fs.writeFileSync(OUT, JSON.stringify(R)); console.log(JSON.stringify(R)); console.error('errs', T.errs.length, T.errs[0] || ''); await T.close();
