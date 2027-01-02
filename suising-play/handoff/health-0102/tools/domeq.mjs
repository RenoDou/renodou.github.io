// DOM equality of sheets and a quoted message between two files: node domeq.mjs <a> <b>
import { open } from '../bench/lib.mjs'; const out = [];
for (const f of process.argv.slice(2, 4)) {
  const T = await open(f, { manual: true, hold: true, seed: true, qs: 'debug&fix', dsf: 0.5, port: 46118, ls: { 'blanket-pusher-mute': '1', 'blanket-pusher-eco': 'off', 'blanket-pusher-save-v1': JSON.stringify({ coins: 400, total: 3000, drops: 900, wins: 12, share: { rec: [{ k: 'sleeper', t: 1798000000000, d: { n: '他說"好"<b>\'x\'', k: 3 } }] } }) } });
  await T.page.waitForTimeout(1500);
  out.push(await T.page.evaluate(() => { const P = window.__pusher, r = {}; window.__run(120);
    for (const id of ['openUp', 'openCol', 'openMs', 'eqChip']) { document.getElementById(id).click(); window.__run(3); r[id] = document.getElementById('sheetBody').innerHTML.replace(/src="data:[^"]+"/g, 'src=""'); r[id + ':text'] = document.getElementById('sheetBody').textContent; document.getElementById('closeSheet').click(); window.__run(3); }
    P.notify({ k: 'good', p: 5, t: '他說"好"', tag: "'x'", s: '引號 " 和 \' 和 <b> & 都要照字面出現', ms: 4000 }); window.__run(2); r.msg = document.getElementById('bandMsg').innerHTML; r.msgText = document.getElementById('bandMsg').textContent; r.share = JSON.stringify(P.S.share && P.S.share.rec); return r; }));
  console.error(f.split('/').pop(), 'errs', T.errs.length, T.errs[0] || ''); await T.close();
}
for (const k of Object.keys(out[0])) console.log(k.padEnd(14), out[0][k] === out[1][k] ? 'SAME' : 'DIFFERENT', String(out[0][k]).length, String(out[1][k]).length, out[0][k] === out[1][k] ? '' : '\n   A: ' + String(out[0][k]).slice(0, 300) + '\n   B: ' + String(out[1][k]).slice(0, 300));
