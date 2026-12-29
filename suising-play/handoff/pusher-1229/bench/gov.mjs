// governor + switch test: node gov.mjs <abs html>
import { open } from './lib.mjs';
const out = {}; const f = process.argv[2];
{ // 1. auto: fake slow -> steps down with message once; fake fast -> steps up cautiously
  const T = await open(f, { qs: 'debug', dsf: 2, seed: false });
  const g = () => T.page.evaluate(() => { const P = window.__pusher, c = document.querySelector('#stage canvas'); return { lv: P.PF.level, mode: P.PF.mode, dpr: +(c.width / c.clientWidth).toFixed(2), q: [P.B.BCFG.q, P.C.CCFG.q, P.J.C.scale], lim: P.limit, log: P.PF.st.log.slice(), msg: P.MSG.all.filter(m => m.key === 'eco').length, tris: P.tris, eco: document.documentElement.dataset.eco }; });
  out.start = await g();
  await T.page.evaluate(() => { window.__pusher.fakeIv = 30; window.__pusher.fakeWork = 12; });
  await T.page.waitForTimeout(16000); out.slow1 = await g();
  await T.page.waitForTimeout(22000); out.slow2 = await g();
  await T.page.evaluate(() => { window.__pusher.fakeIv = 16.7; window.__pusher.fakeWork = 2; window.__pusher.PF.C.upN = 2; });
  await T.page.waitForTimeout(14000); out.fast1 = await g();
  out.ls = await T.page.evaluate(() => [localStorage.getItem('blanket-pusher-eco'), localStorage.getItem('blanket-pusher-eco-lv'), localStorage.getItem('blanket-pusher-eco-told')]);
  // 2. the switch in the sheet
  await T.page.evaluate(() => { window.__pusher.fakeIv = undefined; document.getElementById('openCol').click(); });
  await T.page.waitForTimeout(800);
  out.row = await T.page.evaluate(() => { const r = document.querySelector('.eco-row'); if (!r) return null; r.scrollIntoView(); const bs = [...r.querySelectorAll('button')]; return { text: r.textContent, sizes: bs.map(b => { const q = b.getBoundingClientRect(); return [Math.round(q.width), Math.round(q.height)]; }), checked: bs.map(b => b.getAttribute('aria-checked')), prevIsLab: r.previousElementSibling.classList.contains('lab-row') }; });
  await T.page.screenshot({ path: 'eco-row.png' });
  await T.page.evaluate(() => document.querySelector('.eco-row [data-eco="on"]').click()); await T.page.waitForTimeout(500); out.on = await g();
  await T.page.evaluate(() => document.querySelector('.eco-row [data-eco="off"]').click()); await T.page.waitForTimeout(500); out.off = await g();
  await T.page.evaluate(() => { document.querySelector('.eco-row [data-eco="on"]').click(); document.getElementById('closeSheet').click(); }); await T.page.waitForTimeout(1500);
  out.onPlay = await g(); await T.page.screenshot({ path: 'eco-on.png' });
  out.errs1 = T.errs.slice(0, 5); await T.close();
}
{ // 3. reload with mode on: starts at level 3, antialias off
  const T = await open(f, { qs: 'debug', dsf: 2, seed: false, ls: { 'blanket-pusher-eco': 'on' } });
  await T.page.waitForTimeout(2500);
  out.reloadOn = await T.page.evaluate(() => { const P = window.__pusher, c = document.querySelector('#stage canvas'); return { lv: P.PF.level, dpr: +(c.width / c.clientWidth).toFixed(2), aa: P.renderer.getContext().getContextAttributes().antialias, tris: P.tris, calls: P.calls }; });
  out.errs2 = T.errs.slice(0, 5); await T.close();
}
console.log(JSON.stringify(out, null, 1));
