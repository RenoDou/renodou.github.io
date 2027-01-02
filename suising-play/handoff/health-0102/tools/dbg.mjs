import { open } from '../bench/lib.mjs';
const T = await open(process.argv[2], { manual: true, hold: true, seed: true, qs: 'debug&fix', dsf: 0.5, port: 46119, ls: { 'blanket-pusher-mute': '1' } });
await T.page.waitForTimeout(1500);
console.log(JSON.stringify(await T.page.evaluate(() => { const P = window.__pusher, log = []; P.S.pen.lv = 20; P.S.wins = 20;
  for (let i = 0; i < 1500; i++) { if (i % 20 === 0) P.drop(-2.2 + ((i / 20 * 7) % 10) * .48);
    if (i === 420) log.push('spawn ju -> ' + P.XC.spawn('ju', 2, 0) + ' active ' + JSON.stringify(P.XC.active) + ' types ' + P.XC.XIDS.slice(0, 4)); if (i === 500) log.push('nuke -> ' + !!P.forcePenalty('nuke', 0));
    P.S.coins = 1e6; P.tick(1 / 60); if (i % 10 === 0) P.draw();
    if (i >= 500 && i < 640 && i % 6 === 0) { const c = P.coins.find(c => c.type === 'nuke'); log.push(i + ' nuke ' + (c ? [c.body.position.x, c.body.position.y, c.body.position.z].map(v => v.toFixed(2)) + ' landed ' + c.landed + ' done ' + c.done : 'none') + ' act ' + P.PEN.act.map(e => e.id + ':' + e.t.toFixed(2)) + ' frenzy ' + (P.E.frenzy > P.simT) + ' log ' + JSON.stringify(P.PEN.log.slice(-2)) + ' msg ' + (P.MSG.all.slice(-1)[0] || {}).t); }
    if (i % 100 === 0 && i > 2000) log.push(i + ' pen ' + P.PEN.act.map(e => e.id + ':' + e.t.toFixed(1) + ':' + e.on).join(',') + ' stop ' + P.PEN.stop + ' xc ' + P.XC.active.length + ' q0 ' + P.queue[0] + ' nuke coins ' + P.coins.filter(c => c.type === 'nuke').length); }
  return log; })).replace(/","/g, '"\n"')); await T.close();
