import { open } from '../bench/lib.mjs';
for (const hold of [true, false]) { const T = await open(process.argv[2], { manual: true, hold, seed: true, qs: 'debug&fix', dsf: 0.5, port: 46119, ls: { 'blanket-pusher-mute': '1' } });
await T.page.waitForTimeout(2500);
console.log('hold', hold, JSON.stringify(await T.page.evaluate(() => { const P = window.__pusher; window.__run(600); return { titleHidden: document.getElementById('title').hidden, live: P.PSET.live, blocked: P.PSET.blocked, penStop: P.PEN.stop, simT: P.simT, warmed: P.PF.st.warmed }; }))); await T.close(); }
