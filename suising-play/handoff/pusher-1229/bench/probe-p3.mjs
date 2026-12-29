import { open } from './lib.mjs';
const f = process.argv[2], out = {};
{ // auto-start for a returning player, then hidden-tab behaviour
  const T = await open(f, { qs: 'debug', dsf: 1, seed: false, play: false, port: 46058 }); const P = T.page;
  out.t0 = await P.evaluate(() => ({ title: !document.getElementById('title').hidden, pre: document.documentElement.classList.contains('pf-pre'), btn: document.getElementById('goPlayT').textContent }));
  await P.waitForTimeout(9000);
  out.auto = await P.evaluate(() => ({ title: !document.getElementById('title').hidden, simT: +window.__pusher.simT.toFixed(1) }));
  await P.evaluate(() => { for (let i = 0; i < 6; i++) window.__pusher.drop(-1 + i * .4); }); await P.waitForTimeout(1500);
  out.hidden = await P.evaluate(async () => {
    const p = window.__pusher, ac = p.AUD.AC, a = { ac0: ac && ac.state, s0: p.simT, r0: p.realT };
    Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange'));
    await new Promise(r => setTimeout(r, 3000)); a.acHidden = p.AUD.AC && p.AUD.AC.state; a.simMoved = +(p.simT - a.s0).toFixed(3);
    Object.defineProperty(document, 'hidden', { get: () => false, configurable: true }); Object.defineProperty(document, 'visibilityState', { get: () => 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange'));
    const s1 = p.simT; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); a.jump = +(p.simT - s1).toFixed(3); await new Promise(r => setTimeout(r, 500)); a.acBack = p.AUD.AC && p.AUD.AC.state; delete a.s0; delete a.r0; return a; });
  out.errs1 = T.errs.slice(0, 3); await T.close();
}
{ // first-ever visit: tutorial auto-start
  const T = await open(f, { qs: 'debug', dsf: 1, seed: false, play: false, port: 46058, ls: { __notut: 1 } }); const P = T.page;
  out.first0 = await P.evaluate(() => ({ title: !document.getElementById('title').hidden, chip: !document.getElementById('tutChip').hidden }));
  await P.waitForTimeout(9000);
  out.first = await P.evaluate(() => ({ title: !document.getElementById('title').hidden, tutor: window.__pusher.tutor.on, coach: !document.getElementById('coach').hidden, coins: window.__pusher.S.coins }));
  out.errs2 = T.errs.slice(0, 3); await T.close();
}
console.log(JSON.stringify(out));
