import { open } from './lib.mjs';
for (const f of process.argv.slice(2)) {
  const T = await open(f, { dsf: 1, qs: 'debug&fix&wx=typhoon' }); await T.page.waitForTimeout(500);
  const r = await T.page.evaluate(() => { const real = innerHeight; Object.defineProperty(window, 'innerHeight', { get: () => real - 70, configurable: true }); document.querySelector('.wx-chip').click(); const R = e => { const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; }; return { pop: R(document.querySelector('.wx-pop')), chip: R(document.querySelector('.wx-chip')), shake: R(document.getElementById('shake')) }; });
  console.log(f.split('/').pop(), JSON.stringify(r), r.pop[1] > r.shake[0] ? 'COVERS BUTTONS' : 'clear'); await T.close();
}
