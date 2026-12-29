import { open } from './lib.mjs';
const T = await open(process.argv[2], { qs: 'debug', dsf: 2, seed: false, port: 46056 }); const P = T.page; const out = {};
await P.waitForTimeout(3000);
out.warm = await P.evaluate(() => { const p = window.__pusher; return { warmed: p.PF.st.warmed, newPrograms: p.PF.st.warmProg, programs: p.renderer.info.programs.length, tex: p.mem.textures }; });
// faces
for (const ex of ['joy', 'cross', 'poke', 'sleep', 'frown', 'poke']) { await P.evaluate(e => { const p = window.__pusher; p.setExpr ? p.setExpr(e, 1.2) : 0; }, ex); await P.waitForTimeout(700); }
out.face = await P.evaluate(() => { const f = window.__pusher.PFACE; return { draws: f.draws, swaps: f.swaps, keys: [...f.m.keys()] }; });
// limit restore
out.lim = await P.evaluate(async () => { const p = window.__pusher, a = [p.limit]; p.limit = 140; a.push(p.limit); p.PF.force(3); a.push(p.limit); p.PF.force(0); a.push(p.limit); p.PF.force(2); p.PF.force(3); p.PF.force(1); a.push(p.limit); p.PF.force(0); a.push(p.limit); return a; });
await P.screenshot({ path: '../out/p2-l0.png' });
out.errs = T.errs; console.log(JSON.stringify(out)); await T.close();
