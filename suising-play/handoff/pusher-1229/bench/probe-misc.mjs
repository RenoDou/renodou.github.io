import { open } from './lib.mjs';
const T = await open(process.argv[2], { qs: 'debug', dsf: 1, seed: false, ls: { 'blanket-pusher-save-v1': JSON.stringify({ coins: 3, total: 500, drops: 300, wins: 2 }) } });
const P = T.page; const out = {};
out.before = await P.evaluate(() => window.__pusher.S.coins);
await P.evaluate(() => document.getElementById('openUp').click()); await P.waitForTimeout(600);
await P.evaluate(() => document.getElementById('reset').click()); await P.waitForTimeout(200);
await P.evaluate(() => document.getElementById('reset').click()); await P.waitForTimeout(600);
out.afterReset = await P.evaluate(() => ({ coins: window.__pusher.S.coins, hud: document.getElementById('coins').textContent, total: window.__pusher.S.total }));
await P.evaluate(() => document.getElementById('closeSheet').click());
// bed-collapse flash length
out.flash = await P.evaluate(async () => { const P = window.__pusher, el = document.getElementById('flash'); P.breakBed(); const t0 = performance.now(); let lastOn = 0, peak = 0; while (performance.now() - t0 < 1500) { await new Promise(r => requestAnimationFrame(r)); const o = +getComputedStyle(el).opacity; if (o > 0) lastOn = P.realT; peak = Math.max(peak, o); } return { peak, FLASH: P.realT }; });
out.flashCfg = await P.evaluate(() => { const P = window.__pusher; const t0 = P.realT; return 0; });
out.errs = T.errs; console.log(JSON.stringify(out)); await T.close();
