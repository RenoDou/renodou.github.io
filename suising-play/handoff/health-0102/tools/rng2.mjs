// first diverging game-level Math.random call between two (file, qs) pairs, on difftest's script. node rng2.mjs <a> <qsa> <b> <qsb> [frames]
import { open } from '../bench/lib.mjs'; import fs from 'fs'; const res = []; const [fa, qa, fb, qb, fr] = process.argv.slice(2); const N = +fr || 2100;
fs.writeFileSync('/tmp/claude-0/s/265808703128/scratchpad/hc-smooth/w/rnginit2.js', `Error.stackTraceLimit = 30; window.__rc = []; window.__rf = -1; { const o = Math.random; Math.random = function () { const st = (new Error().stack || '').split('\\n'); if (!/three\\.module|cannon-es/.test(st[2] || '')) window.__rc.push(window.__rf + ' ' + st.slice(2, 8).map(l => (/at (?:new )?([\\w$.\\[\\] ]+?) \\(/.exec(l) || [])[1] || '?').join('<')); return o(); }; }`);
for (const [f, qs] of [[fa, qa], [fb, qb]]) {
  const T = await open(f, { manual: true, hold: true, seed: 'game', qs, dsf: 1, port: 46119, init: '/tmp/claude-0/s/265808703128/scratchpad/hc-smooth/w/rnginit2.js', ls: { 'blanket-pusher-mute': '1' } });
  await T.page.waitForTimeout(2500);
  res.push(await T.page.evaluate(N => { const P = window.__pusher; P.S.pen.lv = 20; P.S.wins = 20; const pre = window.__rc.length;
    for (let i = 0; i < N; i++) { window.__rf = i;
      if (i % 20 === 0) P.drop(-2.2 + ((i / 20 * 7) % 10) * .48);
      if (i === 200) P.C.cStart('blast', 0, 1.6); if (i === 500) P.forcePenalty('nuke', 0); if (i === 420) P.XC.spawn('xjR', 2, 0); if (i === 900) P.shakeBed && P.shakeBed(); if (i > 1200 && i < 4200 && i % 350 === 0) { const k = (i / 350 | 0) % 8; try { if (k === 0) P.forcePenalty('ufo', 0); else if (k === 1) P.forcePenalty('hole', 0); else if (k === 2) P.C.cStart('blizzard', 0, 1.6); else if (k === 3) P.XC.spawn('xmR', 6, 0); else if (k === 4) P.forcePenalty('gum', 0); else if (k === 5) P.C.cStart('rift', 0, 1.6); else if (k === 6) P.forcePenalty('moth', 0); else P.shakeBed(); } catch (e) {} }
      P.S.coins = 1e6; P.tick(1 / 60); if (i % 10 === 0) P.draw(); }
    return { pre, rc: window.__rc }; }, N)); await T.close();
}
const A = res[0].rc.slice(res[0].pre), B = res[1].rc.slice(res[1].pre); console.log('before frame 0:', res[0].pre, res[1].pre, '| in game:', A.length, B.length); let i = 0; while (i < A.length && i < B.length && A[i] === B[i]) i++;
console.log('first differing game-level call', i); for (const [n, X] of [['A', A], ['B', B]]) console.log(n + '\n  ' + X.slice(Math.max(0, i - 3), i + 5).join('\n  '));
