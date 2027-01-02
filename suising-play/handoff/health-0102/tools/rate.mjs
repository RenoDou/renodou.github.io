import { open } from '../bench/lib.mjs';
const T = await open(process.argv[2], { manual: true, hold: true, seed: true, qs: 'debug&fix', dsf: 0.5, port: 46119, ls: { 'blanket-pusher-mute': '1' } });
await T.page.waitForTimeout(1500);
console.log(JSON.stringify(await T.page.evaluate(() => { const P = window.__pusher; P.S.pen.lv = 20; P.S.wins = 20; const out = [];
  const go = (n, f0) => { for (let i = 0; i < n; i++) { const k = f0 + i; if (k % 30 === 0) { P.S.coins = 1e6; P.drop(-2.2 + ((k / 30 * 7) % 10) * .48); } P.tick(1 / 60); if (k % 4 === 0) P.draw(); } };
  go(240, 0); P.J.win(130, 0); P.forcePenalty('tax', 0); go(60, 240); P.J.test(3);
  for (let s = 0; s < 60; s++) { const a = P.simT; go(60, 300 + s * 60); out.push(+(P.simT - a).toFixed(2)); }
  return { perSecond: out, slowTo: P.J.st.slowTo, realT: P.realT, tier: P.J.tier, sl: P.sleeper.state }; })));
await T.close();
