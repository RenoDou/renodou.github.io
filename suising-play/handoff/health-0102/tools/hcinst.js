/* hitch-detector instrumentation: runs before any page script. Everything it records goes to window.__hc.
   f = counters of the frame in progress (reset by __hc.next()), ev = rare events with a stack (compile, link, upload, resize …). */
(() => {
  Error.stackTraceLimit = 80;
  const pnow = Performance.prototype.now.bind(performance);
  const K = ['audio', 'domW', 'domSame', 'inner', 'layR', 'layF', 'texN', 'texPx', 'buf', 'c2d', 'cvNew', 'cvSize', 'elNew', 'comp', 'link', 'tmr', 'geo'];
  const H = window.__hc = { pnow, K, f: {}, ev: [], frame: -1, scene: '', callers: {}, dirty: false, on: false, texLog: [] };
  for (const k of K) H.f[k] = 0;
  const where = () => { const s = (new Error().stack || '').split('\n').slice(2).filter(l => /localhost/.test(l) && !/hcinst|__hc/.test(l)).slice(0, 5).map(l => { const m = /at (?:new )?([\w$.<>\[\] ]+?) \(.*?:(\d+):\d+\)/.exec(l) || /at ()\S*?:(\d+):\d+/.exec(l); return m ? (m[1] || 'anon') + ':' + m[2] : '?'; }); return s.join(' < '); };
  H.where = where;
  const note = (k, d) => { if (!H.on) return; H.ev.push([H.frame, H.scene, k, d, where()]); };
  let samp = 0; const caller = k => { if (!H.on) return; if (++samp % 23) return; const w = k + ' @ ' + where().split(' < ').slice(0, 2).join(' < '); H.callers[w] = (H.callers[w] || 0) + 23; };
  /* ---- WebGL ---- */
  const hookGL = P => { if (!P) return;
    const w = (n, fn) => { const o = P[n]; if (!o) return; P[n] = function () { fn.apply(this, arguments); return o.apply(this, arguments); }; };
    w('compileShader', function () { H.f.comp++; note('compileShader', ''); });
    w('linkProgram', function () { H.f.link++; note('linkProgram', ''); });
    const dim = a => { /* (target, level, ifmt, w, h, border, fmt, type, src) or (target, level, ifmt, fmt, type, source) */ if (a.length >= 9) return [a[3], a[4]]; const s = a[5]; return s ? [s.width || s.videoWidth || 0, s.height || s.videoHeight || 0] : [0, 0]; };
    w('texImage2D', function () { const d = dim(arguments), lv = arguments[1]; H.f.texN++; H.f.texPx += d[0] * d[1]; if (lv === 0) note('texImage2D', d[0] + 'x' + d[1]); });
    w('texSubImage2D', function () { const a = arguments, d = a.length >= 9 ? [a[4], a[5]] : [a[6] && a[6].width || 0, a[6] && a[6].height || 0]; H.f.texN++; H.f.texPx += d[0] * d[1]; if (a[1] === 0) note('texSubImage2D', d[0] + 'x' + d[1]); });
    w('texStorage2D', function () { note('texStorage2D', arguments[3] + 'x' + arguments[4]); });
    w('generateMipmap', function () { H.f.texN++; });
    w('createBuffer', function () { H.f.buf++; });
    w('createVertexArray', function () { H.f.geo++; note('createVertexArray', ''); });
  };
  hookGL(window.WebGL2RenderingContext && WebGL2RenderingContext.prototype); hookGL(window.WebGLRenderingContext && WebGLRenderingContext.prototype);
  /* ---- canvases ---- */
  for (const p of ['width', 'height']) { const d = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, p); Object.defineProperty(HTMLCanvasElement.prototype, p, { get: d.get, set(v) { H.f.cvSize++; if (this.isConnected || d.get.call(this) !== v) note('canvas.' + p, d.get.call(this) + '->' + v + (this.isConnected ? ' (in DOM)' : '')); d.set.call(this, v); }, configurable: true }); }
  const C2 = CanvasRenderingContext2D.prototype; for (const n of ['fillText', 'strokeText', 'drawImage', 'fill', 'stroke', 'fillRect', 'getImageData', 'putImageData', 'clearRect']) { const o = C2[n]; C2[n] = function () { H.f.c2d++; if (n === 'getImageData') note('getImageData', this.canvas.width + 'x' + this.canvas.height); caller('c2d'); return o.apply(this, arguments); }; }
  for (const n of ['toDataURL', 'toBlob']) { const o = HTMLCanvasElement.prototype[n]; HTMLCanvasElement.prototype[n] = function () { note('canvas.' + n, this.width + 'x' + this.height); return o.apply(this, arguments); }; }
  const ce = Document.prototype.createElement; Document.prototype.createElement = function (t) { H.f.elNew++; if (/^canvas$/i.test(t)) { H.f.cvNew++; note('new canvas', ''); } return ce.apply(this, arguments); };
  const cen = Document.prototype.createElementNS; Document.prototype.createElementNS = function () { H.f.elNew++; return cen.apply(this, arguments); };
  /* ---- DOM writes ---- */
  const wr = (same) => { H.f.domW++; if (same) H.f.domSame++; H.dirty = true; };
  const acc = (P, n, cmp, big) => { const d = Object.getOwnPropertyDescriptor(P, n); if (!d || !d.set) return; Object.defineProperty(P, n, { get: d.get, set(v) { let same = false; if (cmp) { try { same = String(d.get.call(this)) === String(v); } catch (e) {} } wr(same); if (big) { H.f.inner++; caller('innerHTML'); } else caller(same ? 'domSame.' + n : 'domW.' + n); d.set.call(this, v); }, configurable: true, enumerable: d.enumerable }); };
  acc(Element.prototype, 'innerHTML', false, true); acc(Element.prototype, 'outerHTML', false, true); acc(Node.prototype, 'textContent', true); acc(HTMLElement.prototype, 'innerText', true); acc(HTMLElement.prototype, 'hidden', true); acc(Element.prototype, 'className', true); acc(HTMLElement.prototype, 'title', true);
  const SD = CSSStyleDeclaration.prototype; let nsty = 0;
  for (const n of Object.getOwnPropertyNames(SD)) { const d = Object.getOwnPropertyDescriptor(SD, n); if (d && d.set && d.get && n !== 'length' && n !== 'parentRule') { nsty++; Object.defineProperty(SD, n, { get: d.get, set(v) { let same = false; try { same = d.get.call(this) === String(v); } catch (e) {} wr(same); caller((same ? 'domSame.style.' : 'domW.style.') + n); d.set.call(this, v); }, configurable: true, enumerable: d.enumerable }); } }
  H.styleProps = nsty;
  { const o = SD.setProperty; SD.setProperty = function (n, v) { let same = false; try { same = this.getPropertyValue(n) === String(v); } catch (e) {} wr(same); caller((same ? 'domSame.setProperty.' : 'domW.setProperty.') + n); return o.apply(this, arguments); }; }
  const TL = DOMTokenList.prototype;
  { const o = TL.add; TL.add = function (c) { const same = arguments.length === 1 && this.contains(c); wr(same); caller(same ? 'domSame.classList' : 'domW.classList'); return o.apply(this, arguments); }; }
  { const o = TL.remove; TL.remove = function (c) { const same = arguments.length === 1 && !this.contains(c); wr(same); caller(same ? 'domSame.classList' : 'domW.classList'); return o.apply(this, arguments); }; }
  { const o = TL.toggle; TL.toggle = function (c, f) { const same = arguments.length === 2 && this.contains(c) === !!f; wr(same); caller(same ? 'domSame.classList' : 'domW.classList'); return o.apply(this, arguments); }; }
  { const o = Element.prototype.setAttribute; Element.prototype.setAttribute = function (n, v) { const same = this.getAttribute(n) === String(v); wr(same); caller(same ? 'domSame.attr' : 'domW.attr'); return o.apply(this, arguments); }; }
  for (const n of ['removeAttribute', 'toggleAttribute', 'append', 'prepend', 'remove', 'replaceChildren', 'insertAdjacentHTML', 'before', 'after', 'replaceWith']) { const o = Element.prototype[n]; if (o) Element.prototype[n] = function () { wr(false); caller('domW.' + n); return o.apply(this, arguments); }; }
  for (const n of ['appendChild', 'removeChild', 'insertBefore', 'replaceChild']) { const o = Node.prototype[n]; Node.prototype[n] = function () { wr(false); caller('domW.' + n); return o.apply(this, arguments); }; }
  /* ---- layout reads ---- */
  const rd = n => { H.f.layR++; if (H.dirty) { H.f.layF++; H.dirty = false; caller('forcedLayout.' + n); } else caller('layoutRead.' + n); };
  for (const [P, names] of [[HTMLElement.prototype, ['offsetWidth', 'offsetHeight', 'offsetLeft', 'offsetTop', 'offsetParent', 'innerText']], [Element.prototype, ['clientWidth', 'clientHeight', 'clientLeft', 'clientTop', 'scrollWidth', 'scrollHeight', 'scrollTop', 'scrollLeft']]]) for (const n of names) { const d = Object.getOwnPropertyDescriptor(P, n); if (!d || !d.get) continue; const cur = Object.getOwnPropertyDescriptor(P, n); Object.defineProperty(P, n, { get() { rd(n); return cur.get.call(this); }, set: cur.set, configurable: true }); }
  for (const n of ['getBoundingClientRect', 'getClientRects']) { const o = Element.prototype[n]; Element.prototype[n] = function () { rd(n); return o.apply(this, arguments); }; }
  { const o = window.getComputedStyle; window.getComputedStyle = function () { rd('getComputedStyle'); return o.apply(this, arguments); }; }
  /* ---- audio ---- */
  const AP = (window.BaseAudioContext || window.AudioContext || {}).prototype;
  if (AP) for (const k of Object.getOwnPropertyNames(AP)) if (/^create/.test(k)) { const f = AP[k]; AP[k] = function () { H.f.audio++; caller('audio.' + k); return f.apply(this, arguments); }; }
  /* ---- timers set (native ones; the virtual clock wraps these later) ---- */
  for (const n of ['setTimeout', 'setInterval']) { const o = window[n]; window[n] = function () { H.f.tmr++; caller(n); return o.apply(this, arguments); }; }
  H.next = () => { const f = H.f, o = []; for (const k of K) { o.push(f[k]); f[k] = 0; } return o; };
})();
