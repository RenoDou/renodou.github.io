import { open } from './lib.mjs'; import fs from 'fs';
for (const eco of ['off', 'on']) {
  const T = await open(process.argv[2], { manual: true, hold: true, seed: 'game', qs: 'debug&fix', dsf: 2, port: 46057, ls: { 'blanket-pusher-mute': '1', 'blanket-pusher-eco': eco } });
  await T.page.waitForTimeout(2500);
  const r = await T.page.evaluate(() => { const P = window.__pusher, out = {}; P.S.pen.lv = 20; P.S.wins = 20; P.S.pen.met.nuke = 3; const cv = P.renderer.domElement; let peak = 0;
    for (let i = 0; i < 760; i++) { if (i % 20 === 0) P.drop(-2.2 + ((i / 20 * 7) % 10) * .48); if (i === 100) P.forcePenalty('nuke', 0); P.S.coins = 1e6; P.tick(1 / 60); if (i % 3 === 0) P.draw(); peak = Math.max(peak, P.FX.live);
      if (i === 640 || i === 700) { P.draw(); out[i] = cv.toDataURL('image/png'); } }
    out.info = [P.PF.level, cv.width, cv.height, P.tris, peak]; return out; });
  console.log(eco, JSON.stringify(r.info), 'errs', T.errs.length);
  for (const k of [640, 700]) fs.writeFileSync('../out/nuke-' + eco + '-' + k + '.png', Buffer.from(r[k].split(',')[1], 'base64'));
  await T.close();
}
