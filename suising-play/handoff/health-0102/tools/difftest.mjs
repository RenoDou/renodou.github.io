// trajectory equality: node difftest.mjs <fileA> <qsA> <fileB> <qsB> [frames]
import { open } from './lib.mjs';
const [fa, qa, fb, qb, fr] = process.argv.slice(2); const N = +fr || 1500; const res = [], evs = [];
for (const [f, qs] of [[fa, qa], [fb, qb]]) {
  const T = await open(f, { manual: true, hold: true, seed: process.env.SEED || 'game', qs, dsf: 1, port: 46113, ls: { 'blanket-pusher-mute': '1' } });
  await T.page.evaluate(e => { window.__every = e; }, +process.env.EVERY || 150); await T.page.waitForTimeout(2500); res.push(await T.page.evaluate(N => {
    const P = window.__pusher, out = []; P.S.pen.lv = 20; P.S.wins = 20;
    /* boot order differs between builds (title card first or scene first), and boot consumes seeded random numbers: start every run from the same point —
       reseed, then rebuild the queue and the table from that seed */
    window.__reseed(); P.S.q.length = 0; P.fillQueue(); P.newRound(true); const ev0 = { drops: P.S.drops, shakes: P.S.shakes || 0, pen: 0, penT: 0, combo: 0, chess: 0, blast: 0 }; let shk = 0, nukeSeen = 0; const big = { nukeBlast: 0, ufoT: 0, ufoTook: 0, holeT: 0, holeLost: 0 };
    const sig = () => { let h = 0, s = 0; for (const o of P.coins) { const p = o.body.position, q = o.body.quaternion; s += p.x * 1.1 + p.y * 2.3 + p.z * 3.7 + q.x + q.w; } for (const b of P.world.bodies) s += b.position.z * .01; return [P.coins.length, s, P.S.total, P.world.contacts.length]; };
    for (let i = 0; i < N; i++) {
      if (i % 20 === 0) P.drop(-2.2 + ((i / 20 * 7) % 10) * .48);
      if (i === 200) P.C.cStart('blast', 0, 1.6); if (i === 500) P.forcePenalty('nuke', 0); if (i === 420) P.XC.spawn('xjR', 2, 0); if (i === 900) P.shakeBed && P.shakeBed(); if (i > 1200 && i < 4200 && i % 350 === 0) { const k = (i / 350 | 0) % 8; try { if (k === 0) P.forcePenalty('ufo', 0); else if (k === 1) P.forcePenalty('hole', 0); else if (k === 2) P.C.cStart('blizzard', 0, 1.6); else if (k === 3) P.XC.spawn('xmR', 6, 0); else if (k === 4) P.forcePenalty('gum', 0); else if (k === 5) P.C.cStart('rift', 0, 1.6); else if (k === 6) P.forcePenalty('moth', 0); else P.shakeBed(); } catch (e) {} }
      /* three set pieces that must run to the end: nuke (kept on the bed until it blows), UFO (abducts, then shot down by taps), black hole */
      if (i === 4300) P.forcePenalty('nuke', 0); if (i === 5400) P.forcePenalty('ufo', 0); if (i === 6300) P.forcePenalty('hole', 0);
      for (const e of P.PEN.act) {
        if (e.id === 'nuke' && e.on && e.o && e.o.body.position.z > 3.1) { e.o.body.position.z = 1.2; e.o.body.velocity.set(0, 0, 0); }
        if (e.id === 'ufo') { big.ufoT = Math.max(big.ufoT, e.t); if (e.t > 5 && i % 12 === 0) { const xy = P.B.ufoXY; if (xy) P.penTap(xy[0], xy[1]); } }
        if (e.id === 'hole') { big.holeT = Math.max(big.holeT, e.t); big.holeLost = Math.max(big.holeLost, e.lost || 0); }
      }
      if (!big.nukeBlast && P.MSG.all.some(m => m.t === '轟！')) big.nukeBlast = 1; if (i > 5400 && i % 5 === 0) for (const c of P.coins) if (c.ub) { big.ufoTook = 1; break; }
      P.S.coins = 1e6; P.tick(1 / 60); if (i % 10 === 0) P.draw();
      for (const e of P.PEN.act) { if (e.t > ev0.penT) ev0.penT = e.t; if (e.id === 'nuke' && e.t > 1) nukeSeen = 1; }
      if (i % (window.__every || 150) === (window.__every || 150) - 1) out.push(sig().concat(i));
    }
    window.__events = { titleHidden: document.getElementById('title').hidden, drops: P.S.drops - ev0.drops, shakes: (P.S.shakes || 0) - ev0.shakes, penTicked: +ev0.penT.toFixed(1), nukeCountdownRan: nukeSeen, pensMet: Object.keys(P.S.pen.met || {}).length, combos: Object.keys(P.S.cdex || {}).length, chessActs: Object.keys((P.S.pc && P.S.pc.met) || {}).length, nukeBlast: big.nukeBlast, ufoSec: +big.ufoT.toFixed(1), ufoTook: big.ufoTook, ufoDown: (P.S.pen.beat && P.S.pen.beat.ufo) || 0, holeSec: +big.holeT.toFixed(1), holeLost: big.holeLost };
    return out;
  }, N));
  const EV = await T.page.evaluate(() => window.__events); console.error('  events', JSON.stringify(EV)); evs.push(EV);
  console.error(f.split('/').pop(), qs, 'errs', T.errs.length, T.errs[0] || ''); await T.close();
}
let same = 0; for (let i = 0; i < res[0].length; i++) { const eq = JSON.stringify(res[0][i]) === JSON.stringify(res[1][i]); if (eq) same++; else { console.log('first difference at checkpoint', i, res[0][i], res[1][i]); break; } }
console.log(same === res[0].length ? 'IDENTICAL over ' + N + ' frames, ' + res[0].length + ' checkpoints; last ' + JSON.stringify(res[0][res[0].length - 1]) : 'DIFFERENT after ' + same + ' identical checkpoints');

/* the session must really have played: refuse to call anything identical otherwise */
for (const e of evs) { const bad = []; if (!e.titleHidden) bad.push('title card still up'); if (!(e.drops >= N / 25)) bad.push('drops ' + e.drops); if (N >= 1000 && !(e.shakes >= 1)) bad.push('no bed shake'); if (N >= 700 && !(e.penTicked > 0.3 && e.pensMet >= 1)) bad.push('no nightmare ticked'); if (N >= 3000 && !(e.penTicked >= 2 && e.pensMet >= 3)) bad.push('nightmares barely ran'); if (N >= 300 && !(e.combos >= 1)) bad.push('no combo'); if (N >= 500 && !(e.chessActs >= 1)) bad.push('no chess actor'); if (N >= 7200) { if (!e.nukeBlast) bad.push('nuke did not detonate'); if (!(e.ufoSec > 5 && e.ufoTook)) bad.push('UFO did not abduct'); if (!e.ufoDown) bad.push('UFO not shot down'); if (!(e.holeSec > 3 && e.holeLost > 0)) bad.push('black hole ate nothing'); }
  if (bad.length) { console.log('INVALID RUN: ' + bad.join(', ')); process.exit(2); } }
console.log('events checked: title dismissed, ' + evs.map(e => e.drops + ' drops, ' + e.shakes + ' shakes, nightmares met ' + e.pensMet + ' (ticked ' + e.penTicked + ' s), combos ' + e.combos + ', chess kinds ' + e.chessActs + ', nuke blast ' + e.nukeBlast + ', UFO ' + e.ufoSec + ' s took coins ' + e.ufoTook + ' shot down ' + e.ufoDown + ', hole ' + e.holeSec + ' s ate ' + e.holeLost).join(' | '));
