// same seeded game, frames stepped by hand: compare the 3D canvas pixel by pixel between two files / query strings
import { open } from './lib.mjs'; import fs from 'fs';
const [fa, qa, fb, qb] = process.argv.slice(2); const shots = [];
for (const [f, qs] of [[fa, qa], [fb, qb]]) {
  const T = await open(f, { manual: true, hold: true, seed: 'game', qs, dsf: 2, port: 46057, ls: { 'blanket-pusher-mute': '1', 'blanket-pusher-eco': 'off' } });
  await T.page.waitForTimeout(2500);
  shots.push(await T.page.evaluate(() => {
    const P = window.__pusher, out = []; P.S.pen.lv = 20; P.S.wins = 20; const cv = P.renderer.domElement;
    const grab = tag => { P.draw(); const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const g = c.getContext('2d'); g.drawImage(cv, 0, 0); out.push([tag, c.toDataURL('image/png'), P.coins.length, P.calls, P.tris]); };
    for (let i = 0; i < 1500; i++) {
      if (i % 20 === 0) P.drop(-2.2 + ((i / 20 * 7) % 10) * .48);
      if (i === 200) P.C.cStart('blizzard', 0, 1.6); if (i === 420) P.XC.spawn('ju', 2, 0); if (i === 500) P.forcePenalty('nuke', 0); if (i === 700) P.startFrenzy(); if (i === 1150) P.J.win(130, 0);
      P.S.coins = 1e6; P.tick(1 / 60); if (i % 3 === 0) P.draw();
      if ([5, 120, 260, 330, 460, 620, 760, 1000, 1020, 1060, 1200, 1499].includes(i)) grab(i);
    }
    return out;
  }));
  console.error(f.split('/').pop(), qs, 'errs', T.errs.length, T.errs[0] || ''); if (f === fb && qs === qb) {
    const res = await T.page.evaluate(async ([A, B]) => { const load = u => new Promise(r => { const im = new Image(); im.onload = () => r(im); im.src = u; }); const out = [];
      for (let i = 0; i < A.length; i++) { const a = await load(A[i][1]), b = await load(B[i][1]); const c = document.createElement('canvas'); c.width = a.width; c.height = a.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(a, 0, 0); const da = g.getImageData(0, 0, c.width, c.height).data; g.clearRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0); const db = g.getImageData(0, 0, c.width, c.height).data; let n = 0, mx = 0; for (let k = 0; k < da.length; k += 4) { const d = Math.max(Math.abs(da[k] - db[k]), Math.abs(da[k + 1] - db[k + 1]), Math.abs(da[k + 2] - db[k + 2]), Math.abs(da[k + 3] - db[k + 3])); if (d > 8) n++; if (d > mx) mx = d; } out.push([A[i][0], n, mx, c.width * c.height, A[i][2], B[i][2], A[i][3], B[i][3]]); }
      return out; }, shots);
    console.log('frame, pixels differing by >8/255, max channel diff, total px, coinsA, coinsB, callsA, callsB'); res.forEach(r => console.log(' ', JSON.stringify(r)));
    for (const i of [3, 8]) { fs.writeFileSync('../out/pix-a-' + i + '.png', Buffer.from(shots[0][i][1].split(',')[1], 'base64')); fs.writeFileSync('../out/pix-b-' + i + '.png', Buffer.from(shots[1][i][1].split(',')[1], 'base64')); }
  }
  await T.close();
}
