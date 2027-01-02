// where does the seeded random stream first diverge between two files? node rng.mjs <a> <b>
import { open } from '../bench/lib.mjs'; import fs from 'fs'; const res = [];
fs.writeFileSync('/tmp/claude-0/s/265808703128/scratchpad/hc-smooth/w/rnginit.js', `Error.stackTraceLimit = 30; window.__rc = []; window.__rf = -1; { const o = Math.random; let n = 0; Math.random = function () { const s = (new Error().stack || '').split('\\n').slice(2, 7).map(l => (/at (\\S+)/.exec(l) || [])[1] || '?').join('<'); window.__rc.push([window.__rf, s]); return o(); }; }`);
for (const f of process.argv.slice(2, 4)) {
  const T = await open(f, { manual: true, hold: true, seed: true, qs: 'debug&fix', dsf: 1, port: 46119, init: '/tmp/claude-0/s/265808703128/scratchpad/hc-smooth/w/rnginit.js', ls: { 'blanket-pusher-mute': '1' } });
  await T.page.waitForTimeout(2500);
  res.push(await T.page.evaluate(() => { const P = window.__pusher; P.S.pen.lv = 20; P.S.wins = 20; for (let i = 0; i < 150; i++) { window.__rf = i; if (i % 20 === 0) P.drop(-2.2 + ((i / 20 * 7) % 10) * .48); P.S.coins = 1e6; P.tick(1 / 60); if (i % 10 === 0) P.draw(); } return window.__rc; })); await T.close();
}
const [A, B] = res; console.log('calls', A.length, B.length); let i = 0; while (i < A.length && i < B.length && A[i][1] === B[i][1]) i++;
console.log('first differing call index', i); for (const [n, X] of [['A', A], ['B', B]]) console.log(n, X.slice(Math.max(0, i - 2), i + 6).map(x => 'f' + x[0] + ' ' + x[1]).join('\n  '));
