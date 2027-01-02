import { open } from '../bench/lib.mjs';
const T = await open(process.argv[2], { manual: true, hold: true, seed: 'game', qs: 'debug&fix', dsf: 0.5, port: 46119, ls: { 'blanket-pusher-mute': '1' } });
await T.page.waitForTimeout(2000);
console.log(JSON.stringify(await T.page.evaluate(() => { const P = window.__pusher; P.S.pen.lv = 20; P.S.wins = 20; const seen = new Set(), tally = {}; const scan = first => { P.scene.traverse(o => { const g = o.geometry; if (!g || seen.has(g.uuid)) return; seen.add(g.uuid); if (first) return; let n = o, path = []; for (let k = 0; k < 4 && n; k++, n = n.parent) path.push(n.type + (n.name ? ':' + n.name : '') + (n.isInstancedMesh ? '#i' : '')); const key = g.type + ' v' + (g.attributes.position ? g.attributes.position.count : 0) + ' @ ' + path.join('<') + ' mat ' + (Array.isArray(o.material) ? 'multi' : o.material && o.material.type); tally[key] = (tally[key] || 0) + 1; }); };
  window.__run(30); scan(true); const log = [];
  for (let i = 0; i < 3000; i++) { if (i % 30 === 0) { P.S.coins = 1e6; P.drop(-2.2 + ((i / 30 * 7) % 10) * .48); } if (i % 300 === 100) P.XC.spawn(P.XC.XIDS[(i / 300 | 0) % 20], 1 + (i / 300 | 0) % 7); if (i === 1500) P.C.cStart('blizzard', 0, 1.6); P.tick(1 / 60); if (i % 3 === 0) { P.draw(); scan(false); } }
  return { geo: P.mem.geometries, tally: Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 25) }; })).replace(/\],\[/g, ']\n['));
await T.close();
