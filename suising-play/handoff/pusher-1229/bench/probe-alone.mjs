import { open } from './lib.mjs';
for (const rate of [1, 6]) { const T = await open(process.argv[2], { qs: 'debug', dsf: 1, seed: false, play: false, port: 46059, rate });
  await T.page.waitForFunction(() => window.__pusher.PSET.live, null, { timeout: 60000 });
  const r = await T.page.evaluate(async () => { const S = window.__pusher.PSET; const a = { why: S.why, readyToLive: Math.round(S.liveAt - S.readyAt), pre: document.documentElement.classList.contains('pf-pre') };
    document.getElementById('goPlay').click(); await new Promise(r => setTimeout(r, 300)); a.synthClickPlays = document.getElementById('title').hidden; return a; });
  console.log(rate + 'x', JSON.stringify(r), 'errs', T.errs.length); await T.close(); }
