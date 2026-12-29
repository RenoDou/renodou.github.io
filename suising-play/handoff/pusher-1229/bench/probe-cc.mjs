import { open } from './lib.mjs';
const T = await open(process.argv[2], { manual: true });
const r = await T.page.evaluate(() => {
  const P = window.__pusher, W = P.world, NP = W.narrowphase, cc = NP.convexConvex, cat = {}; let on = false;
  const kind = (s, b) => s.coinR ? 'coin' : b.type === 2 ? 'static' + W.bodies.indexOf(b) : b.type === 4 ? 'kin' : 'dyn';
  NP.convexConvex = function (si, sj, xi, xj, qi, qj, bi, bj) { if (on) { const a = kind(si, bi), b = kind(sj, bj), k = a < b ? a + '|' + b : b + '|' + a; let tilt = ''; if (a === 'coin' && b === 'coin') { tilt = 'x'; } cat[k + tilt] = (cat[k + tilt] || 0) + 1; } return cc.apply(this, arguments); };
  const run = (n, d) => { for (let i = 0; i < n; i++) { if (d && i % 30 === 0) P.drop(-2 + ((i / 30 * 7) % 9) * .5); P.tick(1 / 60); P.draw(); } };
  run(300); on = true; run(600, true);
  const stat = W.bodies.filter(b => b.type !== 1).map(b => ({ i: W.bodies.indexOf(b), type: b.type, he: b.shapes[0].halfExtents ? b.shapes[0].halfExtents.toArray().map(x => +x.toFixed(2)) : b.shapes[0].type, p: b.position.toArray().map(x => +x.toFixed(2)), q: b.quaternion.toArray().map(x => +x.toFixed(3)) }));
  for (const k in cat) cat[k] = +(cat[k] / 600).toFixed(1);
  return { cat, stat, coins: P.coins.length, awake: P.awake };
});
console.log(JSON.stringify(r, null, 0)); await T.close();
