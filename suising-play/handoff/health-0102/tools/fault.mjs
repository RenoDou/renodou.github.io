// fault injection: make each block's per-frame call throw for a while, check the game keeps ticking and drawing. usage: node fault.mjs <abs html>
import { open } from '../bench/lib.mjs';
const T = await open(process.argv[2], { qs: 'debug&fix', dsf: 0.5, seed: false, port: 46116, ls: { 'blanket-pusher-mute': '1', 'blanket-pusher-eco': 'off' } }); const p = T.page;
await p.waitForTimeout(3000);
const faults = {
  PEN: `P.PEN.act.push({ on: true, t: 0, id: 'x', D: null })`,
  STAGEB: `Object.defineProperty(P.B.NK, 'reliefAt', { get() { throw new Error('inj STAGEB'); }, set(v) {}, configurable: true })`,
  STAGEC: `P.C.CEV.push({ on: true, id: 'zz', t: 0, list: [] })`,
  CHESS: `Object.defineProperty(P.XC.XC, 'wait', { get() { throw new Error('inj CHESS'); }, set(v) {}, configurable: true })`,
  EQUIP: `Object.defineProperty(P.EQ.EQ, 's', { get() { throw new Error('inj EQUIP'); }, set(v) {}, configurable: true })`,
  WEATHER: `for (const k of Object.keys(P.WX.st)) { const v = P.WX.st[k]; Object.defineProperty(P.WX.st, k, { get() { throw new Error('inj WEATHER'); }, set(x) {}, configurable: true }); window.__wxv = window.__wxv || {}; window.__wxv[k] = v; }`,
  JUICE: `for (const k of Object.keys(P.J.st)) { const v = P.J.st[k]; Object.defineProperty(P.J.st, k, { get() { throw new Error('inj JUICE'); }, set(x) {}, configurable: true }); window.__jv = window.__jv || {}; window.__jv[k] = v; }`,
  COIN: `P.TYPES.lamp.tick = () => { throw new Error('inj COIN'); }; P.spawnCoin('lamp', 0, 1, 1.5, true)`,
  MSG: `P.MSG.q.push(null)`
};
const undo = {
  STAGEB: `delete P.B.NK.reliefAt; P.B.NK.reliefAt = 0`, CHESS: `delete P.XC.XC.wait; P.XC.XC.wait = 0`, EQUIP: `delete P.EQ.EQ.s; P.EQ.EQ.s = null`,
  WEATHER: `for (const k in window.__wxv) { delete P.WX.st[k]; P.WX.st[k] = window.__wxv[k]; }`, JUICE: `for (const k in window.__jv) { delete P.J.st[k]; P.J.st[k] = window.__jv[k]; }`, COIN: `P.TYPES.lamp.tick = null`
};
const snap = () => p.evaluate(() => { const P = window.__pusher; return { simT: +P.simT.toFixed(2), frames: P.renderer.info.render.frame, coins: P.coins.length, pz: +P.pusher.position.z.toFixed(3), hc: P.HC ? P.HC.n : -1 }; });
const out = {};
for (const k of (process.argv[3] ? process.argv[3].split(",") : Object.keys(faults))) {
  const a = await snap(); const er = await p.evaluate(src => { const P = window.__pusher; try { (0, eval)('(P => { ' + src + ' })')(P); } catch (e) { return e.message; } }, faults[k]);
  await p.waitForTimeout(2500); const b = await snap();
  if (undo[k]) await p.evaluate(src => { const P = window.__pusher; try { (0, eval)('(P => { ' + src + ' })')(P); } catch (e) { return e.message; } }, undo[k]);
  await p.waitForTimeout(1500); const c = await snap();
  out[k] = { injectErr: er || '', during: { dSim: +(b.simT - a.simT).toFixed(2), dFrames: b.frames - a.frames, caught: b.hc - a.hc }, after: { dSim: +(c.simT - b.simT).toFixed(2), dFrames: c.frames - b.frames, caught: c.hc - b.hc } };
}
const log = await p.evaluate(() => window.__pusher.HC ? window.__pusher.HC.log.map(l => l.slice(0, 3).join(' ')) : null);
console.log(JSON.stringify({ out, log, pageErrors: T.errs.length, firstErrs: [...new Set(T.errs)].slice(0, 6) }, null, 1)); await T.close();
