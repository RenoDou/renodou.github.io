import { open } from './lib.mjs';
for (const [vw, vh] of [[390, 844], [360, 640], [320, 568], [412, 915]]) {
  const T = await open(process.argv[2], { vw, vh, dsf: 1, qs: 'debug&fix&wx=' + (process.argv[3] || 'typhoon') });
  await T.page.waitForTimeout(600);
  const r = await T.page.evaluate(() => {
    const chip = document.querySelector('.wx-chip'); if (!chip) return 'nochip'; chip.click();
    const R = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
    const pop = document.querySelector('.wx-pop');
    return { ih: innerHeight, chip: R(chip), pop: R(pop), hidden: pop.hidden, shake: R(document.getElementById('shake')), up: R(document.getElementById('openUp')), tray: R(document.getElementById('tray')), popParent: pop.parentElement.id || pop.parentElement.className, bottomCss: pop.style.bottom };
  });
  console.log(vw, vh, JSON.stringify(r)); if (vw === 390) await T.page.screenshot({ path: process.argv[4] || 'wx.png' });
  await T.close();
}
