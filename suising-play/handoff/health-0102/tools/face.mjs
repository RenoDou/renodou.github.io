import { open } from '../bench/lib.mjs';
const T = await open(process.argv[2], { manual: true, hold: true, seed: true, qs: 'debug&fix', dsf: 0.5, port: 46119, ls: { 'blanket-pusher-mute': '1', 'blanket-pusher-eco': 'off' } });
await T.page.waitForTimeout(1500);
console.log(JSON.stringify(await T.page.evaluate(() => { const P = window.__pusher, F = P.PFACE, log = []; let last = '';
  const cur = () => { for (const [k, e] of F.m) if (e.t === P.scene.getObjectByProperty('isMesh', true) ) return k; return ''; };
  for (let i = 0; i < 3600; i++) { if (i % 30 === 0) { P.S.coins = 1e6; P.drop(-2.2 + ((i / 30 * 7) % 10) * .48); } if (i === 1200) P.startFrenzy(); if (i === 2000) P.forcePenalty('tax', 0); if (i === 2600) P.C.cStart('blast', 0, 1.6); P.tick(1 / 60); if (i % 3 === 0) P.draw();
    const k = [...F.m.keys()].join(','); if (k !== last) { last = k; log.push(i + ':' + k + ' d' + F.draws); } }
  return { draws: F.draws, swaps: F.swaps, ep: F.ep, max: F.max, log: log.slice(0, 60) }; })));
await T.close();
