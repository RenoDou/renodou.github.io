// finger held on the table while the tab goes to the background without a pointercancel: do coins keep dropping? node hold.mjs <abs html>
import { open } from '../bench/lib.mjs';
const T = await open(process.argv[2], { qs: 'debug&fix', dsf: 0.5, seed: false, port: 46119, ls: { 'blanket-pusher-mute': '1' } }); const p = T.page;
await p.waitForTimeout(2500); const st = await p.locator('#stage').boundingBox();
await p.evaluate(() => { window.__pusher.S.coins = 500; });
await p.evaluate(([x, y]) => { document.getElementById('stage').dispatchEvent(new PointerEvent('pointerdown', { clientX: x, clientY: y, pointerId: 7, bubbles: true, cancelable: true })); }, [st.x + st.width / 2, st.y + st.height * .5]);
await p.waitForTimeout(1200); const a = await p.evaluate(() => ({ drops: window.__pusher.S.drops, coins: window.__pusher.S.coins }));
await p.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
await p.waitForTimeout(300); const b = await p.evaluate(() => ({ drops: window.__pusher.S.drops, coins: window.__pusher.S.coins }));
await p.waitForTimeout(3000); const c = await p.evaluate(() => ({ drops: window.__pusher.S.drops, coins: window.__pusher.S.coins, simT: window.__pusher.simT }));
console.log(JSON.stringify({ whileHeldVisible: a, justHidden: b, after3sHidden: c, droppedWhileHidden: c.drops - b.drops, errs: T.errs.length })); await T.close();
