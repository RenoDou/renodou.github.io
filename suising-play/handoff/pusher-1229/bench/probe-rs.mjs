import { open } from './lib.mjs';
const T = await open(process.argv[2], { qs: 'debug', dsf: 2, seed: false, port: 46059 }); const P = T.page;
await P.waitForTimeout(2500);
const g = () => P.evaluate(() => { const p = window.__pusher, f = p.PFACE; return { draws: f.draws, swaps: f.swaps, keys: [...f.m.keys()], lv: p.PF.level }; });
const a = await g(); await P.evaluate(() => window.__pusher.startFrenzy()); await P.waitForTimeout(1500); const b = await g();
await P.setViewportSize({ width: 360, height: 560 }); await P.waitForTimeout(1500); const c = await g(); await P.screenshot({ path: '../out/rs-360.png' });
await P.setViewportSize({ width: 412, height: 915 }); await P.waitForTimeout(1500); const d = await g();
console.log(JSON.stringify({ a, b, c, d, errs: T.errs })); await T.close();
