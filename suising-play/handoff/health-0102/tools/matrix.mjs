// concurrency matrix: overlap pairs of big events, then look for exceptions, stuck state and leaks. node matrix.mjs <abs html> [only]
import { open } from '../bench/lib.mjs'; import fs from 'fs';
const file = process.argv[2], only = process.argv[3] || '';
const nuke = `P.forcePenalty('nuke', 0)`, ufo = `P.forcePenalty('ufo', 0)`, hole = `P.forcePenalty('hole', 0)`, push = `{ const s = P.sleeper; if (s && s.state === 'sleep') { s.body.wakeUp(); s.body.position.z = 4.02; s.body.velocity.z = 2; } }`;
const stack = `{ for (let i = 0; i < 3; i++) P.spawnCoin('xbR', 1.2, .4 + i * .5, 1.5, true); }`, restart = `P.newRound()`;
const C = [
  ['nuke countdown + UFO', [[0, nuke], [150, ufo]]],
  ['nuke blast + UFO beam', [[0, nuke], [520, ufo]]],
  ['chess actor mid-move + new round', [[0, `P.XC.spawn('xjR', 2, 0)`], [110, restart]]],
  ['two chess actors + new round', [[0, `P.XC.spawn('xjR', 2, 0); P.XC.spawn('xmR', 6, 0)`], [90, restart]]],
  ['tower debris + bed collapse', [[0, `window.__n = P.XC.setup('ptr')`], [170, `P.breakBed()`]]],
  ['tower debris + second tower hit', [[0, `window.__n = P.XC.setup('ptr')`], [200, `window.__n += ' | ' + P.XC.setup('ptr', true)`]]],
  ['element combo + nuke', [[0, `P.C.cStart('blast', 0, 1.6)`], [30, nuke]]],
  ['three combos at once + nuke', [[0, `P.C.cStart('blizzard', 0, 1.6); P.C.cStart('lava', -1, 2); P.C.cStart('rift', 1, 2)`], [60, nuke]]],
  ['ribbon + nightmare message + weather popover + queue popover', [[0, `P.J.win(130, 0); P.forcePenalty('tax', 0); document.getElementById('wxChip').click(); { const b = document.querySelector('#queue [data-qi]'); b && b.click(); }`], [60, `P.J.test(3)`]]],
  ['sleeper falling + king face-off', [[0, push], [20, `window.__n = P.XC.setup('face')`]]],
  ['sleeper falling + nuke', [[0, nuke], [300, push]]],
  ['sleeper falling + new round', [[0, push], [40, restart]]],
  ['black hole + coin-stack scatter', [[0, stack], [60, hole]]],
  ['black hole + UFO', [[0, hole], [120, ufo]]],
  ['black hole + new round', [[0, hole], [200, restart]]],
  ['UFO + new round', [[0, ufo], [300, restart]]],
  ['nuke + new round before blast', [[0, nuke], [240, restart]]],
  ['nuke + new round just after blast', [[0, nuke], [760, restart]]],
  ['thief + gum + fire + shake', [[0, `P.forcePenalty('thief', 0)`], [60, `P.forcePenalty('gum', .5)`], [120, `P.forcePenalty('fire', -.5)`], [260, `P.shakeBed()`], [330, `P.shakeBed()`]]],
  ['moth + wakeup + turn', [[0, `P.forcePenalty('moth', 0)`], [90, `P.forcePenalty('wakeup', 0)`], [180, `P.forcePenalty('turn', 0)`]]],
  ['frenzy + slot + top celebration', [[0, `P.startFrenzy(); P.queueSpin(); P.queueSpin()`], [60, `P.J.win(130, 0)`]]],
  ['all 12 combos within 2 s (pool pressure)', [[0, `for (const [i, id] of ['steam', 'storm', 'blast', 'lava'].entries()) P.C.cStart(id, -1.5 + i, 1.6)`], [40, `for (const [i, id] of ['sand', 'rift', 'dryzap', 'melt'].entries()) P.C.cStart(id, -1.5 + i, 2)`], [80, `for (const [i, id] of ['shards', 'rink', 'blizzard', 'icechain'].entries()) P.C.cStart(id, -1.5 + i, 1.2)`], [100, `P.J.win(130, 0); P.J.test(3)`]]],
  ['particle flood: 6 celebrations + nuke blast', [[0, nuke], [700, `for (let i = 0; i < 4; i++) P.J.test(i); P.J.win(130, 0); P.J.win(130, 1)`]]],
  ['five chess actors (slots full) + stack', [[0, `window.__n = ['xjR', 'xmR', 'xpR', 'xbR', 'xkR'].map((id, i) => P.XC.spawn(id, 1 + i * 1.5 | 0, 0)).join()`], [30, stack]]],
  ['sheet opened during nuke + UFO, then closed', [[0, nuke], [100, ufo], [160, `document.getElementById('openCol').click()`], [460, `document.getElementById('closeSheet').click()`]]],
  ['restart storm: new round every 0.5 s during everything', [[0, nuke], [20, `P.C.cStart('blizzard', 0, 1.6); P.XC.spawn('xjR', 2, 0)`], [60, restart], [90, ufo], [120, restart], [150, hole], [180, restart], [200, stack], [210, restart]]],
].filter(c => !only || c[0].includes(only));
const T = await open(file, { manual: true, hold: true, seed: true, qs: 'debug&fix', dsf: 0.5, port: +process.env.PORT || 46117, ls: { 'blanket-pusher-mute': '1', 'blanket-pusher-eco': 'off' } }); const p = T.page;
await p.waitForTimeout(1500);
await p.evaluate(() => { const P = window.__pusher; P.S.pen.lv = 20; P.S.wins = 20; window.__serr = [];
  window.__state = () => { const P = window.__pusher; let vis = 0; P.scene.traverseVisible(() => vis++); const fl = { held: 0, gum: 0, burn: 0, hot: 0, ice: 0, ub: 0 }; for (const c of P.coins) { if (c.held) fl.held++; if (c.gum) fl.gum++; if (c.burn > P.simT) fl.burn++; if (c.hot) fl.hot++; if (c.iceU > P.simT) fl.ice++; if (c.ub) fl.ub++; }
    return { coins: P.coins.length, bodies: P.world.bodies.length, extraBodies: P.world.bodies.length - P.coins.length - P.prizes.length, children: P.scene.children.length, vis, dom: document.getElementsByTagName('*').length, timers: window.__tq(), pen: P.PEN.act.map(e => e.id + ':' + e.t.toFixed(0)).join(','), xc: P.XC.active.length, state: P.state, fl: JSON.stringify(fl), sl: P.sleeper ? P.sleeper.state : 'none', hc: P.HC ? P.HC.n : -1, geo: P.mem.geometries, tex: P.mem.textures, stop: P.PEN.stop, gy: P.gravity.y, sheet: !document.getElementById('sheet').hidden, talk: !document.getElementById('talk').hidden, qpop: !document.getElementById('qpop').hidden, wx: document.getElementById('wxPop') ? !document.getElementById('wxPop').hidden : false }; };
  window.__go = (n, at, f0) => { const P = window.__pusher; for (let i = 0; i < n; i++) { const k = f0 + i; try { if (at[k]) (0, eval)('(P => { ' + at[k] + ' })')(P); } catch (e) { window.__serr.push('script@' + k + ': ' + e.message); }
      if (k % 30 === 0) { P.S.coins = 1e6; P.drop(-2.2 + ((k / 30 * 7) % 10) * .48); }
      try { P.tick(1 / 60); } catch (e) { window.__serr.push('tick@' + k + ': ' + e.message + ' | ' + String(e.stack).split('\n').slice(1, 3).join(' ')); }
      if (k % 4 === 0) try { P.draw(); } catch (e) { window.__serr.push('draw@' + k + ': ' + e.message + ' | ' + String(e.stack).split('\n').slice(1, 3).join(' ')); } } };
});
const rows = [];
for (const [name, ev] of C) {
  await p.evaluate(() => { const P = window.__pusher; window.__n = ''; P.WX.shut && P.WX.shut(); P.newRound(true); for (let g = 0; g < 60 && P.coins.length < 100; g++) P.spawnCoin('normal', -2.6 + Math.random() * 5.2, 1 + Math.random() * 2, -1 + Math.random() * 4); window.__go(240, {}, 100000); window.__serr.length = 0; });
  const s0 = await p.evaluate(() => window.__state()); const at = Object.fromEntries(ev);
  for (let f = 0; f < 1500; f += 300) await p.evaluate(([at, f]) => window.__go(300, at, f), [at, f]);
  const s1 = await p.evaluate(() => window.__state());
  for (let f = 1500; f < 3300; f += 300) await p.evaluate(([f]) => window.__go(300, {}, f), [f]);      /* 30 more seconds of plain play: everything must have ended */
  const s2 = await p.evaluate(() => { const P = window.__pusher, a = P.simT; const d0 = P.S.drops; const ok = P.drop(0); window.__go(60, {}, 999000); return Object.assign(window.__state(), { dropOK: !!ok, simRate: +(P.simT - a).toFixed(2), serr: window.__serr.slice(0, 6), nerr: window.__serr.length, note: window.__n }); });
  const bad = [];
  if (s2.nerr) bad.push('EXCEPTIONS ' + s2.nerr); if (s2.hc > s0.hc) bad.push('caught by HC ' + (s2.hc - s0.hc));
  if (s2.pen) bad.push('nightmare still active: ' + s2.pen); if (s2.xc) bad.push('chess actors left ' + s2.xc); if (s2.state !== 'play') bad.push('round state ' + s2.state);
  if (!s2.dropOK) bad.push('drop refused'); if (Math.abs(s2.simRate - 1) > .08) bad.push('sim rate ' + s2.simRate); if (s2.fl !== s0.fl && /"(held|gum|ub)":[1-9]/.test(s2.fl)) bad.push('coin flags ' + s2.fl);
  if (s2.extraBodies !== s0.extraBodies) bad.push('extra bodies ' + s0.extraBodies + '→' + s2.extraBodies); if (s2.children - s0.children > 6) bad.push('scene children ' + s0.children + '→' + s2.children);
  if (s2.dom - s0.dom > 25) bad.push('DOM ' + s0.dom + '→' + s2.dom); if (s2.timers - s0.timers > 6) bad.push('timers ' + s0.timers + '→' + s2.timers); if (s2.gy !== -22) bad.push('gravity ' + s2.gy); if (s2.stop) bad.push('PEN.stop stuck'); if (s2.qpop || s2.wx) bad.push('popover left open');
  rows.push({ name, bad, s0, s1, s2 });
  console.log((bad.length ? 'FAIL ' : 'ok   ') + name.padEnd(62), bad.join('; '), '| mid: pen[' + s1.pen + '] xc ' + s1.xc + ' | end: coins ' + s2.coins + ' vis ' + s0.vis + '→' + s2.vis + ' children ' + s0.children + '→' + s2.children + ' dom ' + s0.dom + '→' + s2.dom + ' timers ' + s0.timers + '→' + s2.timers + ' geo ' + s0.geo + '→' + s2.geo + (s2.note ? ' | ' + String(s2.note).slice(0, 70) : ''));
  if (s2.nerr) console.log('     ', s2.serr.join('\n      ').slice(0, 900));
}
fs.writeFileSync((process.env.OUT || 'matrix') + '.json', JSON.stringify(rows)); console.log('page errors', T.errs.length, T.errs.slice(0, 3)); await T.close();
