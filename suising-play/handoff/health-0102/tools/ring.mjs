import { open } from '../bench/lib.mjs';
const T = await open(process.argv[2], { qs: 'debug', dsf: 3, seed: false, port: 46118, ls: { 'blanket-pusher-save-v1': JSON.stringify({ coins: 40, total: 300, drops: 200, wins: 2 }) } }); const p = T.page;
await p.waitForTimeout(9000);
await p.screenshot({ path: process.argv[3] || 'ring.png' });
const r = await p.evaluate(() => { const P = window.__pusher, out = []; const vis = o => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
  P.scene.traverse(o => { if (!(o.isMesh || o.isSprite) || !vis(o)) return; if (o.isInstancedMesh && !o.count) return; const w = o.getWorldPosition(new o.position.constructor()); if (w.y < .5 || w.y > 1.2 || w.z > 0) return; const m = Array.isArray(o.material) ? o.material[0] : o.material; out.push([o.type, o.geometry && o.geometry.type, [w.x, w.y, w.z].map(v => +v.toFixed(2)).join(','), m && m.color ? '#' + m.color.getHexString() : '', m && m.opacity, m && m.map ? m.map.image.width + 'x' + m.map.image.height : '', o.isInstancedMesh ? 'inst ' + o.count : '', o.renderOrder, o.scale.x.toFixed(2)].join(' ')); });
  return out; });
console.log(r.join('\n')); await T.close();
