// node report.mjs <hitch json> [thresholdMs] : human summary of a hitch-detector run
import fs from 'fs';
const R = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); const TH = +process.argv[3] || 16 * Math.max(1, R.rate * .75); const K = R.K, ki = k => K.indexOf(k);
const skip = s => s === 'settle';
const q = (a, p) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.floor(b.length * p))] : 0; };
let F = 0, over = 0, over50 = 0; const tot = K.map(() => 0); const all = [];
console.log('file', R.file, R.bytes, 'rate', R.rate, 'wall s', R.wallSec | 0, 'errs', R.errs.length, 'scene errors', R.serr.length);
console.log('\n## per scene: JS ms (tick + draw prep, GL submission excluded) p50 / p95 / max | frames > ' + TH + ' ms | uploads (n, Mpx) | compiles | new canvases | layouts | innerHTML | audio nodes/frame | domW/frame (same) | programs tex geo dom');
for (const s of R.scenes) {
  const js = s.t.map((x, i) => x + Math.max(0, s.d[i])); const c = K.map((k, j) => s.c.reduce((a, x) => a + x[j], 0));
  const up = R.ev.filter(e => e[1] === s.name && /texSubImage2D|texImage2D/.test(e[2])); const mpx = up.reduce((a, e) => { const [w, h] = e[3].split('x').map(Number); return a + w * h; }, 0) / 1e6;
  const n = js.filter(x => x > TH).length;
  console.log(s.name.padEnd(30), q(js, .5).toFixed(1).padStart(6), q(js, .95).toFixed(1).padStart(6), q(js, 1).toFixed(0).padStart(6), '|', String(n).padStart(4), '|', String(up.length).padStart(3), mpx.toFixed(2).padStart(5), '|', String(c[ki('comp')]).padStart(2), '|', String(c[ki('cvNew')]).padStart(3), '|', String(s.layouts).padStart(4), '|', String(c[ki('inner')]).padStart(4), '|', (c[ki('audio')] / s.frames).toFixed(2).padStart(5), '|', (c[ki('domW')] / s.frames).toFixed(2), '(' + (c[ki('domSame')] / s.frames).toFixed(2) + ')', '|', s.programs, s.tex, s.geo, s.dom, s.garbKB !== undefined ? '| garb KB/f ' + s.garbKB : '', s.gc && s.gc.length ? '| gc ms ' + s.gc.reduce((a, b) => a + b, 0).toFixed(0) : '');
  if (!skip(s.name)) { F += s.frames; over += n; over50 += js.filter(x => x > 50 * Math.max(1, R.rate * .75)).length; c.forEach((v, j) => tot[j] += v); all.push(...js); }
}
console.log('\n## totals after the first scene (' + F + ' frames): JS p50', q(all, .5).toFixed(1), 'p95', q(all, .95).toFixed(1), 'p99', q(all, .99).toFixed(1), 'max', q(all, 1).toFixed(0), '| frames >' + TH + 'ms:', over, '| >' + 50 * Math.max(1, R.rate * .75) + 'ms:', over50);
console.log(K.map((k, j) => k + ' ' + tot[j] + ' (' + (tot[j] / F).toFixed(3) + '/f)').join(' | '));
const lay = R.scenes.filter(s => !skip(s.name)).reduce((a, s) => a + s.layouts, 0), rec = R.scenes.filter(s => !skip(s.name)).reduce((a, s) => a + s.recalcs, 0);
console.log('forced layouts (CDP LayoutCount)', lay, (lay / F).toFixed(3) + '/f', '| style recalcs', rec, (rec / F).toFixed(3) + '/f', '| layout ms', R.scenes.reduce((a, s) => a + s.layoutMs, 0).toFixed(0), 'recalc ms', R.scenes.reduce((a, s) => a + s.recalcMs, 0).toFixed(0));
console.log('\n## rare events after the first scene, by kind and source (count, scenes)');
const m = {}; for (const e of R.ev) { if (skip(e[1])) continue; const k = e[2] + ' ' + e[3] + ' @ ' + (e[4].split(' < ').filter(x => !/^(anon|\?)/.test(x)).slice(0, 4).join(' < ') || '-'); (m[k] = m[k] || { n: 0, sc: {} }).n++; m[k].sc[e[1]] = (m[k].sc[e[1]] || 0) + 1; }
for (const [k, v] of Object.entries(m).sort((a, b) => b[1].n - a[1].n).slice(0, 90)) console.log(String(v.n).padStart(5), k.slice(0, 170), '|', Object.entries(v.sc).sort((a, b) => b[1] - a[1]).slice(0, 5).map(x => x[0] + '×' + x[1]).join(' '));
console.log('\n## slow frames (JS > ' + TH + ' ms) after the first scene, grouped by scene and dominant block');
const g = {}; for (const h of R.hitches) { if (skip(h.scene)) continue; const js = h.tick + Math.max(0, h.draw); if (js <= TH) continue; const b = (h.blk && h.blk[0] || '?').replace(/ [\d.]+$/, ''); const k = h.scene + ' :: ' + b; (g[k] = g[k] || { n: 0, mx: 0, ex: null }); g[k].n++; if (js > g[k].mx) { g[k].mx = js; g[k].ex = h; } }
for (const [k, v] of Object.entries(g).sort((a, b) => b[1].mx - a[1].mx).slice(0, 70)) console.log(String(v.n).padStart(4), v.mx.toFixed(0).padStart(6) + ' ms', k.slice(0, 80).padEnd(80), 'k=' + v.ex.k, 'gc', v.ex.gcMs, JSON.stringify(v.ex.c), '|', (v.ex.self || []).slice(0, 4).join(', '));
console.log('\n## top callers (sampled): DOM writes, layout reads, audio, 2D canvas');
for (const [k, v] of Object.entries(R.callers).sort((a, b) => b[1] - a[1]).slice(0, 60)) console.log(String(v).padStart(7), k);
console.log('\ncoverage: combos', JSON.stringify(R.cdex), '\npens met', JSON.stringify(R.penMet), '\nchess', JSON.stringify(R.pc), '\nscene errors', R.serr.slice(0, 20), '\npage errors', R.errs.slice(0, 5), '\nlong tasks outside steps:', (R.lt || []).length);
