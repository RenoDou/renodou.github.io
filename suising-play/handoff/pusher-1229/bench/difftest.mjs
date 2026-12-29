// trajectory equality: node difftest.mjs <fileA> <qsA> <fileB> <qsB> [frames]
import { open } from './lib.mjs';
const [fa, qa, fb, qb, fr] = process.argv.slice(2); const N = +fr || 1500; const res = [];
for (const [f, qs] of [[fa, qa], [fb, qb]]) {
  const T = await open(f, { manual: true, hold: true, qs, dsf: 1, port: 46054, ls: { 'blanket-pusher-mute': '1' } });
  await T.page.evaluate(e => { window.__every = e; }, +process.env.EVERY || 150); await T.page.waitForTimeout(2500); res.push(await T.page.evaluate(N => {
    const P = window.__pusher, out = []; P.S.pen.lv = 20; P.S.wins = 20;
    const sig = () => { let h = 0, s = 0; for (const o of P.coins) { const p = o.body.position, q = o.body.quaternion; s += p.x * 1.1 + p.y * 2.3 + p.z * 3.7 + q.x + q.w; } for (const b of P.world.bodies) s += b.position.z * .01; return [P.coins.length, s, P.S.total, P.world.contacts.length]; };
    for (let i = 0; i < N; i++) {
      if (i % 20 === 0) P.drop(-2.2 + ((i / 20 * 7) % 10) * .48);
      if (i === 200) P.C.cStart('blast', 0, 1.6); if (i === 500) P.forcePenalty('nuke', 0); if (i === 420) P.XC.spawn('ju', 2, 0); if (i === 900) P.shakeBed && P.shakeBed(); if (i > 1200 && i % 350 === 0) { const k = (i / 350 | 0) % 8; try { if (k === 0) P.forcePenalty('ufo', 0); else if (k === 1) P.forcePenalty('hole', 0); else if (k === 2) P.C.cStart('blizzard', 0, 1.6); else if (k === 3) P.XC.spawn('ma', 6, 0); else if (k === 4) P.forcePenalty('gum', 0); else if (k === 5) P.C.cStart('rift', 0, 1.6); else if (k === 6) P.forcePenalty('moth', 0); else P.shakeBed(); } catch (e) {} }
      P.S.coins = 1e6; P.tick(1 / 60); if (i % 10 === 0) P.draw();
      if (i % (window.__every || 150) === (window.__every || 150) - 1) out.push(sig().concat(i));
    }
    return out;
  }, N));
  console.error(f.split('/').pop(), qs, 'errs', T.errs.length, T.errs[0] || ''); await T.close();
}
let same = 0; for (let i = 0; i < res[0].length; i++) { const eq = JSON.stringify(res[0][i]) === JSON.stringify(res[1][i]); if (eq) same++; else { console.log('first difference at checkpoint', i, res[0][i], res[1][i]); break; } }
console.log(same === res[0].length ? 'IDENTICAL over ' + N + ' frames, ' + res[0].length + ' checkpoints; last ' + JSON.stringify(res[0][res[0].length - 1]) : 'DIFFERENT after ' + same + ' identical checkpoints');
