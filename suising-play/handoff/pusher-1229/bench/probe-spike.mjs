import { open } from './lib.mjs';
const f = process.argv[2], which = process.argv[3] || 'nuke';
const T = await open(f, { manual: true, dsf: 2, port: 46055, qs: 'debug&fix' + (process.argv[4] ? '&warm' : ''), patch: s => s.replace("<script type=\"module\">", "<script>(()=>{const U=window.__up=[];window.__fr=0;const hook=P=>{if(!P)return;for(const k of ['texImage2D','texSubImage2D','texStorage2D','compileShader','linkProgram','generateMipmap']){const o=P[k];P[k]=function(){let w=0,h=0;const a=arguments,src=a[a.length-1];if(src&&src.width){w=src.width;h=src.height;}else if(typeof a[3]==='number'&&k!=='texSubImage2D'){w=a[3];h=a[4];}else if(k==='texSubImage2D'){w=a[4];h=a[5];}const t=performance.now();const r=o.apply(this,a);U.push([window.__fr,k,w,h,+(performance.now()-t).toFixed(2),(new Error().stack||'').split('\\n').slice(2,9).map(x=>x.trim().replace(/https?:\\/\\/[^ )]*\\//,'').slice(0,60)).join(' < ')]);return r;};}};hook(window.WebGL2RenderingContext&&WebGL2RenderingContext.prototype);const cd=CanvasRenderingContext2D.prototype;window.__c2d=0;for(const k of ['fill','stroke','drawImage','fillText','fillRect']){const o=cd[k];cd[k]=function(){window.__c2d++;return o.apply(this,arguments);};}})();</script><script type=\"module\">") });
const r = await T.page.evaluate(which => {
  const P = window.__pusher, out = { frames: [], atlas: null };
  const run = (n, tag) => { for (let i = 0; i < n; i++) { window.__fr++; const c0 = window.__c2d, u0 = window.__up.length; const t0 = performance.now(); P.tick(1 / 60); const t1 = performance.now(); P.draw(); const t2 = performance.now(); P.renderer.getContext().finish(); const t3 = performance.now();
    if (tag) out.frames.push([window.__fr, +(t1 - t0).toFixed(1), +(t2 - t1).toFixed(1), +(t3 - t2).toFixed(1), window.__c2d - c0, window.__up.length - u0, P.FX.live, P.calls, P.simT.toFixed(2)]); } };
  if (location.search.includes('warm')) {
    const R = P.renderer, sc = P.scene, sv = []; const rt = new (R.getRenderTarget() || {}).constructor === Object ? null : null;
    sc.traverse(o => { sv.push([o, o.visible, o.count, o.frustumCulled, o.geometry && o.geometry.drawRange ? o.geometry.drawRange.count : null]); o.visible = true; o.frustumCulled = false; if (o.isInstancedMesh && !o.count) o.count = 1; if (o.geometry && o.geometry.drawRange && o.geometry.drawRange.count === 0) o.geometry.setDrawRange(0, 3); });
    const t0 = performance.now(); R.render(sc, P.camera); R.getContext().finish(); out.warmMs = performance.now() - t0;
    for (const [o, v, c, f, d] of sv) { o.visible = v; o.frustumCulled = f; if (o.isInstancedMesh) o.count = c; if (d !== null) o.geometry.setDrawRange(0, d); }
  }
  run(300); window.__up.length = 0; out.start = window.__fr;
  P.S.pen.met.nuke = 3; P.S.pen.met.ufo = 3;
  if (which === 'nuke') { P.forcePenalty('nuke', 0); run(1000, true); }
  else { P.forcePenalty('ufo', 0); run(900, true); }
  out.up = window.__up.slice(0, 400);
  const tx = []; P.scene.traverse(o => { const m = o.material; if (m && m.map && m.map.image && !tx.find(t => t[0] === m.map.uuid)) tx.push([m.map.uuid, m.map.image.width, m.map.image.height, m.map.generateMipmaps, o.name || o.type]); });
  out.tex = tx.map(t => t.slice(1)).sort((a, b) => b[0] * b[1] - a[0] * a[1]).slice(0, 14); out.texN = tx.length; out.texPx = tx.reduce((a, t) => a + t[1] * t[2], 0); out.mem = P.mem;
  return out;
}, which);
const fr = r.frames; const top = fr.slice().sort((a, b) => b[2] - a[2]).slice(0, 12);
console.log('frames [n, tick, draw, finish, c2dOps, glUploads, particles, calls, simT]; median draw', fr.map(x => x[2]).sort((a, b) => a - b)[fr.length >> 1]);
console.log('warmMs', r.warmMs, 'frames with draw > 12ms:', JSON.stringify(fr.filter(x => x[2] > 12)), 'first-time uploads (texStorage):', r.up.filter(u => u[1] === 'texStorage2D').map(u => (u[0] - r.start) + ':' + u[2] + 'x' + u[3]).join(' '));

const by = {}; for (const u of r.up) { const k = u[1] + ' ' + u[2] + 'x' + u[3] + ' | ' + u[5]; (by[k] = by[k] || { n: 0, ms: 0, frames: [] }); by[k].n++; by[k].ms += u[4]; if (by[k].frames.length < 6) by[k].frames.push(u[0] - r.start); }
if (0) Object.entries(by).sort((a, b) => b[1].ms - a[1].ms).slice(0, 14).forEach(([k, v]) => console.log(' ', v.n, v.ms.toFixed(1) + 'ms', 'frames+' + v.frames.join(','), k));
if (0) console.log('uploads by frame:', JSON.stringify(Object.entries(r.up.filter(u => u[1] !== 'generateMipmap').reduce((a, u) => { const k = u[0] - r.start; (a[k] = a[k] || []).push(u[1].replace('tex', '').replace('2D', '') + u[2] + 'x' + u[3]); return a; }, {})))); if (0) console.log('textures', r.texN, 'px', r.texPx, 'biggest', JSON.stringify(r.tex), 'mem', JSON.stringify(r.mem), 'errs', T.errs.length);
await T.close();
