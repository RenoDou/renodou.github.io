/* 棉被怪遊樂場：音效與音樂（每個遊戲共用）。詳見 GAMES-sound.md。

   一行接上（放在 <head>、遊戲自己的 script 之前）：
     <script src="/sound.js" data-game="slug" data-music="auto"></script>
   data-music：calm｜puzzle｜bouncy｜action｜party｜auto（照 slug 表或 games.json 的 tags 挑）｜off
   其他屬性：data-auto-ui="off"（不要自動的按鈕聲）、data-sfx-map='{".buy":"coin","#win":"appear:win"}'、
     data-sound-button="top-right|bottom-right|top-left|bottom-left|mid-right|mid-left|none"（可加 :數字 往裡推）、
     data-intensity="0..1"、data-idle="snore:20"（20 秒沒碰就打呼）、data-adopt="off"（不要接管遊戲自己的 AudioContext 音量）。
   頁面上放 <span data-sound-slot></span>，喇叭按鈕就放進去、不浮動。有上方導覽列（nav.js）時喇叭永遠住在導覽列裡。
     data-mute-key="key"（遊戲自己的靜音 localStorage key，預設 suising-<slug>-mute；"off"＝不要對照）：見下面「遊戲自己的靜音鍵」。

   全部聲音都是 Web Audio 現場合成的，沒有音檔、沒有外部函式庫。
   設定存在 localStorage 的 suising-sound-v1：{v:1,sfx:true,sfxVol:.7,music:true,musicVol:.5,mute:false}，全站共用。
   設定一變就在 window 發 suising:sound-settings（detail 同 SuisingSound.settings()）。
   遊戲發聲：SuisingSound.play('coin')，或 window.dispatchEvent(new CustomEvent('suising:sfx',{detail:{name:'coin'}}))。 */
(function () {
  'use strict';
  if (window.SuisingSound) return;
  var W = window, D = document, tag = D.currentScript, ds = (tag && tag.dataset) || {};
  var GAME = String(ds.game || location.pathname.split('/')[1] || '');
  var KEY = 'suising-sound-v1', DEF = { v: 1, sfx: true, sfxVol: 0.7, music: true, musicVol: 0.5, mute: false };
  var AC = W.AudioContext || W.webkitAudioContext, OAC = W.OfflineAudioContext || W.webkitOfflineAudioContext;
  var R = Math.random, M = Math, noop = function () {};
  function rr(a, b) { return a + R() * (b - a); }
  function clamp(x) { x = +x; return x !== x ? 0 : x < 0 ? 0 : x > 1 ? 1 : x; }
  function $(t, c, x) { var e = D.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function onReady(f) { if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', f); else f(); }

  /* slug → [音樂, 基本強度, 遊戲自己已經有音效(1), 喇叭按鈕預設角落] */
  var TABLE = {
    'duvet': ['calm', .3, 0], 'duvet-coin': ['bouncy', .35, 0, 'top-right:140'], 'd-snooze': ['party', .45, 0],
    'd-maple': ['action', .5, 0, 'top-right:44'], 'd-sort': ['puzzle', .35, 0], 'd-doku': ['puzzle', .25, 0],
    'd-run': ['action', .6, 0], 'd-army': ['action', .55, 0], 'd-ludo': ['party', .5, 0],
    'd-war': ['action', .45, 1], 'duvet-alarm': ['bouncy', .55, 1], 'd-block': ['puzzle', .4, 1],
    'd-jam': ['puzzle', .4, 1], 'd-flow': ['puzzle', .35, 1], 'd-agent': ['action', .6, 0]
  };
  var row = TABLE[GAME] || [];
  /* 自己有音樂的遊戲（節奏遊戲：音樂和玩法綁在一起）。這幾款共用的背景音樂不播；games.json 的 "sound": {"music": false} 是同一件事。 */
  var OWN_MUSIC = { 'd-beat': 1, 'd-dash': 1 };

  /* ---------- 設定 ---------- */
  var set = (function () {
    var s = {}, k; for (k in DEF) s[k] = DEF[k];
    try { var d = JSON.parse(W.localStorage.getItem(KEY) || 'null'); if (d) for (k in DEF) if (typeof d[k] === typeof DEF[k]) s[k] = d[k]; if (d && d.seen) s.seen = 1; } catch (e) {}
    s.sfxVol = clamp(s.sfxVol); s.musicVol = clamp(s.musicVol); return s;
  })();
  var subs = [];
  function sfxG() { return set.sfx && !set.mute ? set.sfxVol * set.sfxVol : 0; }
  function musG() { return set.music && !set.mute ? set.musicVol * set.musicVol * MGAIN : 0; }
  function pub() { var o = {}, k; for (k in set) o[k] = set[k]; o.sfxGain = sfxG(); o.musicGain = set.music && !set.mute ? set.musicVol * set.musicVol : 0; o.key = KEY; return o; }
  function commit(silent) {
    if (!silent) try { W.localStorage.setItem(KEY, JSON.stringify(set)); } catch (e) {}
    applyGains(); paint();
    var o = pub(); subs.forEach(function (f) { try { f(o); } catch (e) {} });
    try { W.dispatchEvent(new CustomEvent('suising:sound-settings', { detail: o })); } catch (e) {}
    if (musG() > 0) startMusic(); else stopMusic();
    if (mkLast === '1' && !mkBusy && set.sfx && !set.mute) wakeGame();
  }

  /* ---------- 遊戲自己的靜音鍵（很多款有 localStorage 的 suising-<slug>-mute：'1'＝靜音） ----------
     畫面上只留導覽列那一顆喇叭，所以要讓兩邊一致：
     1. 這支程式在遊戲的 script 之前執行。那時候鍵如果是 '1'（玩家以前在這款按過靜音）：把共用設定改成「全部靜音」，再把鍵寫回 '0'。
        這樣遊戲自己一律從「有聲音」開始，聲音大小和開關都交給共用設定（遊戲的 AudioContext 會先經過我們的增益）。
     2. 遊戲之後自己寫這個鍵（玩家按了遊戲裡還看得到的靜音鈕，例如暫停選單裡的「聲音：關」）：照著改共用設定（'1'→全部靜音；'0'→取消靜音並打開音效）。
     3. 反過來，玩家用共用的喇叭把聲音開回來、而遊戲自己這時還在靜音：替玩家按一下遊戲的靜音鈕（#mute／#muteBtn），讓它也開回來。 */
  var MK = ds.muteKey === 'off' ? '' : String(ds.muteKey || (GAME ? 'suising-' + GAME + '-mute' : '')), mkLast = null, mkBusy = 0;
  function gameMute(v) {
    v = v === '1' || v === 'true' ? '1' : '0';
    if (v === mkLast || (mkLast === null && v === '0')) { mkLast = v; return; }     // 沒變（遊戲開場時把原本的值再寫一次）：不動
    mkLast = v;
    if (mkBusy) return;
    if (v === '1') { if (!set.mute && (set.sfx || set.music)) { set.mute = true; commit(); } }
    else if (set.mute || !set.sfx) { set.mute = false; set.sfx = true; commit(); }
  }
  function wakeGame() {
    var b = D.querySelector('#muteBtn,#mute,button.mute,[data-act="mute"]'), LS;
    if (!b) return;
    mkBusy = 1;
    try {
      LS = W.localStorage;
      try { b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerId: 1, pointerType: 'touch', isPrimary: true })); } catch (e) {}
      if (LS.getItem(MK) === '1') b.click();
      if (LS.getItem(MK) === '1') LS.setItem(MK, '0');          // 按不動（這款的按鈕不是這樣接的）：至少下次開這款時是有聲音的
    } catch (e) {}
    mkLast = '0'; mkBusy = 0;
  }
  (function () {
    if (!MK) return;
    var LS, SPt = W.Storage && W.Storage.prototype, raw = SPt && SPt.setItem, v;
    try { LS = W.localStorage; v = LS.getItem(MK); } catch (e) { return; }
    if (v === '1' || v === 'true') {
      try { LS.setItem(MK, '0'); mkLast = '0'; if (!set.mute) { set.mute = true; LS.setItem(KEY, JSON.stringify(set)); } } catch (e) {}
    } else if (v != null) mkLast = '0';
    if (!raw) return;
    try { SPt.setItem = function (k, val) { var r = raw.apply(this, arguments); try { if (this === LS && String(k) === MK) gameMute(String(val)); } catch (e) {} return r; }; } catch (e) {}
  })();
  W.addEventListener('storage', function (e) {
    if (e.key !== KEY || !e.newValue) return;
    try { var d = JSON.parse(e.newValue), k; for (k in DEF) if (typeof d[k] === typeof DEF[k]) set[k] = d[k]; commit(1); } catch (x) {}
  });

  /* ---------- 聲音圖：sfx、music(→sleepy 低通→duck) → pre → 限幅 → 軟削波 → out ---------- */
  var MGAIN = 1.0, OUTG = 0.716;      // 音樂匯流排的基準、限幅器自動補償的抵銷（數字是離線量出來的，見 RESEARCH.md）
  var ctx = null, G = null, unlocked = false, hidden = false, readyRes, foreign = !!row[2], ownMusic = 0, explicit = 0;
  /* 雜訊（1 秒）和殘響（自己算的 1.3 秒衰減雜訊，左右各一份）的取樣：一次算完、再交給瀏覽器，會讓第一次點畫面那一下卡住（慢的手機上百毫秒）。
     所以開頁面之後就趁空檔一小段一小段先算好；第一次點的時候只接線，殘響等畫面有空再一小塊一小塊接上。 */
  var baked = {}, SR = 48000;
  function bake(n, max) {   // 最多再算 max 個取樣；回傳這個取樣率的那一份
    var b = baked[n] || (baked[n] = { i: 0, lp: 0, pw: 0, noise: new Float32Array(n), ir: [new Float32Array((n * 1.3) | 0), new Float32Array((n * 1.3) | 0)], ok: false }), len = b.ir[0].length, end = M.min(n + len * 2, b.i + max), i, k, v;
    for (i = b.i; i < end; i++) {
      if (i < n) { b.noise[i] = R() * 2 - 1; continue; }
      k = i - n; if (k >= len) k -= len; if (!k) b.lp = 0;
      b.lp += ((R() * 2 - 1) - b.lp) * .35; v = b.lp * M.pow(1 - k / len, 2.6); b.ir[i - n < len ? 0 : 1][k] = v; b.pw += v * v;
    }
    b.i = i; b.ok = i >= n + len * 2; return b;
  }
  function bakeSoon(n, done) { setTimeout(function () { if (bake(n, 4000).ok) done && done(); else bakeSoon(n, done); }, 16); }
  if (AC) onReady(function () { setTimeout(bakeSoon, 250, SR); });
  function whenIdle(f) { if (W.requestIdleCallback) W.requestIdleCallback(f, { timeout: 500 }); else setTimeout(f, 120); }
  /* 把 IR 交給 ConvolverNode 時瀏覽器會在主執行緒先算一輪 FFT，整條一次要幾十毫秒。卷積是線性的：切成左右 × 前後四段，各自一顆、後面的先延遲，加起來和一整顆一樣，
     每一段只要兩三毫秒。音量照瀏覽器 normalize 的算法（整條一起算）自己乘。 */
  function reverb(c, g, now) {
    var n = c.sampleRate, b = bake(n, now ? 1e9 : 0), k = 0, SEG = 4, mg, tap = [];
    function part() {
      var ir = b.ir[k % 2], len = M.ceil(ir.length / SEG), q = k >> 1, v = c.createConvolver(), d = ir.subarray(q * len, (q + 1) * len), ab = c.createBuffer(1, d.length, n);
      ab.copyToChannel(d, 0); v.normalize = false; v.buffer = ab; v.connect(mg, 0, k % 2);
      if (!tap[q]) { if (q) { tap[q] = c.createDelay(2); tap[q].delayTime.value = q * len / n; g.rv.connect(tap[q]); } else tap[q] = g.rv; }
      tap[q].connect(v); return ++k < SEG * 2;
    }
    function next() { if (part()) whenIdle(next); }
    function go() {
      g.rv = c.createGain(); g.rv.gain.value = .22 * .00125 * 44100 / n / M.max(.000125, M.sqrt(b.pw / (2 * b.ir[0].length)));
      mg = c.createChannelMerger(2); mg.connect(g.duck); g.mf.connect(g.rv);
      if (now) while (part()); else whenIdle(next);
    }
    if (b.ok) go(); else bakeSoon(n, go);
  }
  function mkGraph(c, now) {
    var g = { fr: parts(), vg: [], dead: [] }, i, n = c.sampleRate, b = c.createBuffer(1, n, n), src = baked[SR] && n <= SR && baked[SR].i >= n ? baked[SR].noise : bake(n, M.max(0, n - (baked[n] ? baked[n].i : 0))).noise;
    b.copyToChannel(n < src.length ? src.subarray(0, n) : src, 0);
    g.noise = b;
    g.out = c.createGain(); g.out.gain.value = OUTG; g.out.connect(c.destination);
    g.clip = c.createWaveShaper(); var cv = new Float32Array(1025);
    for (i = 0; i < 1025; i++) { var x = (i - 512) / 512, a = M.abs(x); cv[i] = (a < .6 ? a : .6 + .38 * M.tanh((a - .6) / .38)) * (x < 0 ? -1 : 1); }
    g.clip.curve = cv; g.clip.connect(g.out);
    g.comp = c.createDynamicsCompressor();
    g.comp.threshold.value = -6; g.comp.knee.value = 3; g.comp.ratio.value = 20; g.comp.attack.value = .001; g.comp.release.value = .1;
    g.comp.connect(g.clip);
    g.pre = c.createGain(); g.pre.connect(g.comp);
    g.sfx = c.createGain(); g.sfx.gain.value = sfxG(); g.sfx.connect(g.pre);
    g.mus = c.createGain(); g.mus.gain.value = musG(); g.mus.connect(g.pre);
    g.duck = c.createGain(); g.duck.connect(g.mus);
    g.mf = c.createBiquadFilter(); g.mf.type = 'lowpass'; g.mf.frequency.value = 1500; g.mf.Q.value = .4; g.mf.connect(g.duck);
    reverb(c, g, now);                                         // 殘響只給音樂用
    return g;
  }
  function applyGains() {
    if (ctx && G) { var t = ctx.currentTime; G.sfx.gain.setTargetAtTime(sfxG(), t, .015); G.mus.gain.setTargetAtTime(musG(), t, .04); }
    var f = set.sfx && !set.mute ? M.min(1.5, M.pow(set.sfxVol / DEF.sfxVol, 2)) : 0;
    fgn = fgn.filter(function (g) { try { if (g.context.state === 'closed') return false; g.gain.value = f; } catch (e) {} return true; });
  }
  function ensure() {
    if (ctx || !AC) return ctx;
    try {
      ctx = new AC(); G = mkGraph(ctx);
      ctx.onstatechange = onState;
      try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) {}   // 跟著 iPhone 的靜音鍵，也不打斷別的 App 的音樂
    } catch (e) { ctx = null; G = null; }
    return ctx;
  }
  var pend = null;
  function onState() {
    if (!ctx) return;
    if (ctx.state === 'running') {
      if (!unlocked) { unlocked = true; readyRes(true); firstHint(); }
      if (pend && performance.now() - pend[2] < 500) play(pend[0], pend[1]); pend = null;
      if (!hidden) startMusic();
    }
  }
  function unlock() {
    lastIn = Date.now(); idleN = 0;
    if (!AC || hidden) return;
    if (!ensure()) return;
    if (ctx.state !== 'running') { try { var p = ctx.resume(); if (p && p.then) p.then(onState, noop); } catch (e) {} }
    else onState();
  }
  ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'].forEach(function (t) { W.addEventListener(t, unlock, { capture: true, passive: true }); });
  function vis() {
    hidden = D.hidden;
    if (!ctx) return;
    try {
      if (hidden) { stopMusic(1); if (ctx.state === 'running') ctx.suspend(); }
      else if (unlocked) { var p = ctx.resume(); if (p && p.then) p.then(onState, noop); }
    } catch (e) {}
  }
  D.addEventListener('visibilitychange', vis);
  W.addEventListener('pagehide', function () { hidden = true; stopMusic(1); try { ctx && ctx.suspend(); } catch (e) {} });
  W.addEventListener('pageshow', vis);

  /* 遊戲自己開的 AudioContext：接到輸出之前先過一個增益，讓共用的音效開關和音量也管得到它（data-adopt="off" 可關） */
  var fgn = [];
  (function () {
    var AN = W.AudioNode, P = AN && AN.prototype, oc = P && P.connect, od = P && P.disconnect, px = new WeakMap();
    if (!oc || ds.adopt === 'off') return;
    function proxy(d) {
      try {
        var c = d && d.context; if (!c || c === ctx || d !== c.destination || (OAC && c instanceof OAC)) return null;
        var g = px.get(c);
        if (!g) { g = c.createGain(); oc.call(g, d); px.set(c, g); fgn.push(g); foreign = true; applyGains(); }
        return g;
      } catch (e) { return null; }
    }
    P.connect = function (d) { var g = proxy(d); if (!g) return oc.apply(this, arguments); oc.call(this, g); return d; };
    P.disconnect = function (d) { var g = d && proxy(d); if (!g) return od.apply(this, arguments); return od.call(this, g); };
    /* 猜「這款遊戲自己在放音樂」：音樂是提前排好的（start(未來的時間)），而且一直排；音效是現在就響、偶爾才有。
       遊戲的 AudioContext 連續 4 個 2 秒的區間、每個區間都排了 6 個以上「0.08 秒以後才開始」的音，就當作它有自己的音樂，把共用的音樂收掉。
       只是保險：確定有自己音樂的遊戲請寫進 games.json（"sound": {"music": false}）或上面的 OWN_MUSIC。 */
    var SN = W.AudioScheduledSourceNode, SP = SN && SN.prototype, os = SP && SP.start, win = [0, 0, 0, 0], wi = 0, wt = 0;
    if (os) {
      SP.start = function (when) {
        try {
          var c = this.context;
          if (c && c !== ctx && !ownMusic && !explicit && !(OAC && c instanceof OAC) && when > c.currentTime + .08) {
            var now = Date.now(), k = M.floor(now / 2000);
            if (k !== wt) { if (k - wt > 1) win = [0, 0, 0, 0]; wt = k; wi = (wi + 1) % 4; win[wi] = 0; }
            win[wi]++;
            if (win[0] >= 6 && win[1] >= 6 && win[2] >= 6 && win[3] >= 6) { ownMusic = 2; stat.own = 2; want = null; stopMusic(); }
          }
        } catch (e) {}
        return os.apply(this, arguments);
      };
    }
  })();

  /* ---------- 合成用的小零件（共用 OUT、T0、PM 三個「目前狀態」） ---------- */
  var OUT, T0 = 0, PM = 1, SRC = null, THRU = null, END = 0, WV = { s: 'sine', t: 'triangle', q: 'square', w: 'sawtooth' }, FT = { lp: 'lowpass', bp: 'bandpass', hp: 'highpass' };
  function env(g, t, a, d, pk, sus) {
    var p = g.gain; p.setValueAtTime(0, t); p.linearRampToValueAtTime(pk, t + a);
    if (sus) { var r = M.min(d * .35, .3); p.setValueAtTime(pk, M.max(t + a, t + d - r)); p.linearRampToValueAtTime(0, t + d); }
    else p.exponentialRampToValueAtTime(.0008, t + M.max(d, a + .01));
    if (t + d > END) END = t + d;
  }
  /* 聲音來源（振盪器、雜訊）照規格只能用一次；振盪器後面的包絡增益可以一直用：響完就放回 FR.a，下一個音接著用。
     雜訊那一串（濾波器→增益）和 FM 的深度增益不重複用，離線比對會不一樣：濾波器記得上一段的尾巴、清不掉；雜訊有時比第一個自動化事件早一個取樣開始，
     那一個取樣會聽到增益「之前的值」，只有全新的增益才會和原來一樣。它們響完、尾巴也過了就拔線。
     什麼時候響完看聲音的時鐘（FR.u 裡記的 t），不掛 onended：每個音多一次事件，省下來的又花掉了。
     FR＝目前這條匯流排：音效共用一份，音樂每個 Player 一份。a＝可以用的增益，u＝用到 t 為止的（s＝來源，沒有 s 就是用完要拔的），end＝最後一個音什麼時候結束 */
  var FR = null, KEEP = 64;
  function parts() { return { a: [], u: [], at: -1, end: 0 }; }
  function part() {
    var c = FR.a.pop(), p;
    if (!c) return { g: ctx.createGain(), to: null, s: null, t: 0 };
    p = c.g.gain; p.cancelScheduledValues(0); p.value = 1;    // 回到全新增益的預設值
    return c;
  }
  function busy(c, s, t) { c.s = s; c.t = t; FR.u.push(c); if (t > FR.end) FR.end = t; }
  function sweep(fr, now) {   // 響完的收回來；同一個時間只看一次
    if (fr.at === now) return; fr.at = now;
    for (var u = fr.u, i = 0, k = 0, c; i < u.length; i++) {
      c = u[i]; if (c.t >= now) { u[k++] = c; continue; }
      if (c.s) { c.s.disconnect(); c.s = null; if (fr.a.length < KEEP) { fr.a.push(c); continue; } }
      c.g.disconnect();
    }
    u.length = k;
  }
  function fin(src, c, t, d) {
    src.connect(c.g); if (c.to !== OUT) { if (c.to) c.g.disconnect(); c.g.connect(OUT); c.to = OUT; }
    busy(c, src, t + d + .1); src.start(t); src.stop(t + d + .04); if (SRC) SRC.push(src);
  }
  /* 振盪器：波形、起始頻率、結束頻率、長度、音量、延後、起音、是否持續音 */
  function o(w, f0, f1, d, g, dl, a, sus) {
    var t = T0 + (dl || 0), s = ctx.createOscillator(), e = part();
    s.type = WV[w]; s.frequency.setValueAtTime(f0 * PM, t);
    if (f1 && f1 !== f0) s.frequency.exponentialRampToValueAtTime(f1 * PM, t + d);
    env(e.g, t, a || .004, d, g, sus); fin(s, e, t, d); return s;
  }
  /* 沿著一串頻率滑動的持續音（哈欠、公雞、打呼） */
  function cv(w, fs, d, g, dl, a) {
    var t = T0 + (dl || 0), s = ctx.createOscillator(), e = part(), c = new Float32Array(fs.length), i;
    for (i = 0; i < c.length; i++) c[i] = fs[i] * PM;
    s.type = WV[w]; s.frequency.setValueCurveAtTime(c, t, d);
    env(e.g, t, a || .02, d, g, 1); fin(s, e, t, d);
  }
  /* 雜訊過濾波器 */
  function n(ft, f0, f1, d, g, dl, a, q) {
    var t = T0 + (dl || 0), s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), e = ctx.createGain();
    s.buffer = G.noise; s.loop = true; f.type = FT[ft]; f.Q.value = q || .7;
    f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + d);
    env(e, t, a || .003, d, g); s.connect(f); f.connect(e); e.connect(OUT); busy({ g: e }, null, t + d + .1); s.start(t, R() * .9); s.stop(t + d + .04); if (SRC) SRC.push(s);
  }
  /* 簡單 FM：金屬、玻璃、鬧鐘鈴 */
  function fm(f, ratio, idx, d, g, dl) {
    var t = T0 + (dl || 0), m = ctx.createOscillator(), mg = ctx.createGain(), c = o('s', f, f, d, g, dl, .002);
    m.frequency.value = f * ratio * PM; mg.gain.setValueAtTime(idx * f * PM, t); mg.gain.exponentialRampToValueAtTime(idx * f * PM * .05, t + d);
    m.connect(mg); mg.connect(c.frequency); busy({ g: mg }, null, t + d + .1); m.start(t); m.stop(t + d + .04);
  }
  function thru(ft, f, q, fn) { var k = OUT, b = ctx.createBiquadFilter(); b.type = FT[ft]; b.frequency.value = f; b.Q.value = q; b.connect(k); if (THRU) THRU.push(b); OUT = b; fn(); OUT = k; }
  /* 音樂盒的音色：基音＋很短的三倍、五倍泛音 */
  function bx(f, d, g, dl) { o('s', f, f, d, g, dl, .002); o('s', f * 3.01, 0, d * .3, g * .2, dl, .001); o('s', f * 5.4, 0, d * .12, g * .07, dl, .001); }
  var PENT = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  function pn(i) { return 523.25 * M.pow(2, PENT[i] / 12); }
  function seq(a, gap, d, g, dl) { for (var i = 0; i < a.length; i++) bx(pn(a[i]), d, g, (dl || 0) + i * gap); }
  function thump(g, dl) { o('s', 110, 45, .2, g, dl); n('lp', 600, 150, .14, g * .65, dl, .006); n('bp', 750, 350, .1, g * .5, dl, .004, .8); }   // 手機喇叭 300 Hz 以下幾乎沒有，所以低的聲音都疊一層中頻
  function trill(dl, cnt, g) { for (var i = 0; i < cnt; i++) fm(i % 2 ? 2600 : 2200, 2.76, 3, .05, g, dl + i * .055); }

  /* ---------- 音效表：名字 → [做法, 音量, 隨機音高(半音), 同時最多幾個, 最短間隔(ms), 旗標] ----------
     旗標 k＝跟著目前音樂的調；d＝播的時候把音樂壓低。 */
  var S = {
    /* 介面 */
    tap: [function () { o('s', 660, 440, .07, .5); n('bp', 2200, 1800, .03, .22, 0, .001, 1); }, .9, 1, 3, 45],
    tick: [function () { o('s', 1250, 1100, .03, .4); }, .8, .6, 3, 30],
    toggle: [function () { o('s', 520, 0, .05, .4); o('s', 780, 0, .08, .4, .06); }, .9, .3, 2, 60],
    open: [function () { n('bp', 500, 2400, .16, .5, 0, .03, 1.2); o('s', 330, 660, .14, .25, 0, .02); }, .9, .5, 2, 120],
    close: [function () { n('bp', 2400, 500, .14, .45, 0, .02, 1.2); o('s', 660, 330, .12, .22, 0, .01); }, .9, .5, 2, 120],
    error: [function () { o('t', 220, 180, .12, .5); o('t', 196, 150, .16, .5, .11); }, 1, .3, 2, 120],
    deny: [function () { o('s', 240, 200, .07, .4); n('lp', 500, 300, .05, .2); }, .8, .5, 2, 90],
    success: [function () { bx(784, .25, .4); bx(1046.5, .4, .4, .09); }, 1, 0, 2, 150, 'k'],
    confirm: [function () { bx(659.3, .14, .4); o('s', 988, 0, .12, .25, .05); }, .9, .2, 2, 80, 'k'],
    toast: [function () { bx(988, .2, .3); bx(1318.5, .3, .25, .07); }, .8, 0, 1, 400, 'k'],
    /* 遊戲 */
    coin: [function () { bx(1568, .22, .4); bx(2093, .32, .4, .055); }, .85, .7, 4, 40],
    coins: [function () { for (var i = 0; i < 6; i++) bx(pn(5 + (R() * 5 | 0)), .2, .32, i * .05 + R() * .015); n('hp', 5000, 7000, .3, .1, 0, .05); }, .9, .5, 2, 150],
    pop: [function () { o('s', 380, 920, .07, .6, 0, .002); n('bp', 1200, 1200, .02, .2); }, .9, 1.5, 4, 35],
    thud: [function () { o('s', 130, 48, .16, .8); n('lp', 380, 120, .09, .5); n('bp', 600, 300, .07, .45, 0, .003, .8); }, 1, 1, 3, 50],
    squish: [function () { o('s', 300, 150, .09, .5); o('s', 170, 340, .12, .45, .07, .01); n('bp', 700, 400, .08, .25, 0, .01, 2); }, 1, 1.2, 4, 40],
    bounce: [function () { cv('s', [200, 520, 380, 440, 400], .26, .5, 0, .005); }, .9, 1.5, 3, 60],
    swoosh: [function () { n('bp', 700, 3200, .2, .55, 0, .07, .9); }, 1, 2, 3, 60],
    hit: [function () { n('lp', 1400, 300, .07, .6); o('t', 240, 90, .09, .6); }, .9, 1.5, 4, 35],
    crit: [function () { n('lp', 1800, 300, .09, .6); o('t', 280, 80, .12, .6); bx(1760, .2, .3, .02); n('hp', 4000, 8000, .12, .25, .01); }, 1, 1, 3, 60],
    explode: [function () { n('lp', 1800, 70, .5, .8, 0, .004); o('s', 110, 32, .45, .8); }, 1, 1.5, 2, 90],
    magnet: [function () { cv('s', [300, 620, 560, 900], .35, .35); o('t', 150, 450, .35, .2, 0, .05); }, .9, 1, 2, 120],
    freeze: [function () { fm(2100, 1.41, 2, .45, .3); fm(2794, 1.41, 2, .5, .25, .06); n('hp', 6000, 9000, .35, .2, 0, .05); }, .9, .5, 2, 150],
    laser: [function () { o('t', 1500, 300, .13, .5); o('s', 900, 200, .16, .3); }, .8, 2, 3, 50],
    shoot: [function () { n('bp', 900, 300, .09, .5, 0, .01, 1); o('s', 320, 180, .08, .3); }, .8, 2, 4, 45],
    jump: [function () { o('s', 280, 640, .16, .5, 0, .01); }, .9, 1, 2, 60],
    land: [function () { o('s', 150, 70, .1, .6); n('bp', 650, 300, .06, .5, 0, .003, .8); }, .9, 1, 2, 60],
    slide: [function () { n('bp', 1800, 600, .26, .4, 0, .04, .7); }, 1, 1.5, 2, 90],
    pickup: [function () { o('s', 660, 1320, .09, .45); bx(1320, .15, .3, .06); }, .85, 1, 4, 40],
    powerup: [function () { [392, 523.25, 659.3, 784].forEach(function (f, i) { o('t', f, 0, .1, .4, i * .07); }); bx(1568, .3, .3, .28); }, .95, 0, 2, 200, 'k'],
    levelup: [function () { seq([0, 2, 3, 5], .08, .25, .36); bx(pn(5), .7, .3, .36); bx(pn(7), .7, .25, .36); bx(pn(8), .7, .22, .36); }, 1, 0, 1, 300, 'kd'],
    alarm: [function () { trill(0, 8, .32); }, .8, .3, 2, 200],
    rooster: [function () { thru('bp', 1400, 2, function () { cv('w', [450, 640, 620, 430], .2, .5); cv('w', [480, 700, 680, 460], .15, .5, .25); cv('w', [520, 900, 940, 880, 700, 420], .6, .55, .44); }); }, 1.2, 1, 1, 500],
    'phone-buzz': [function () { thru('lp', 420, 1, function () { o('q', 155, 0, .2, .4, 0, .01, 1); o('q', 155, 0, .2, .4, .3, .01, 1); }); n('bp', 2500, 2500, .2, .06, 0, .01, 3); n('bp', 2500, 2500, .2, .06, .3, .01, 3); }, 1.1, .5, 1, 400],
    snore: [function () { thru('lp', 750, 2, function () { cv('w', [62, 74, 70], .9, .45, 0, .25); cv('w', [84, 96, 92], .9, .4, 0, .25); }); n('bp', 600, 900, .85, .22, 0, .3, 1); o('s', 900, 650, .7, .1, 1.05, .2, 1); n('bp', 1500, 900, .7, .08, 1.05, .25, 2); }, 1.3, 1, 1, 1500],
    yawn: [function () { thru('bp', 900, 1.2, function () { cv('w', [180, 300, 340, 300, 160], 1.1, .4, 0, .3); }); cv('s', [180, 300, 340, 300, 160], 1.1, .3, 0, .3); n('lp', 1200, 500, .9, .1, .2, .3); }, 1.1, 2, 1, 800],
    zipper: [function () { n('bp', 1500, 4200, .35, .35, 0, .03, 3); for (var i = 0; i < 14; i++) o('q', 900 + i * 120, 0, .008, .13, i * .024, .001); }, 1, 1.5, 2, 200],
    'blanket-rustle': [function () { n('lp', 900, 1600, .14, .35, 0, .05); n('lp', 1400, 700, .2, .3, .1, .06); n('bp', 2500, 1500, .12, .12, .05, .04, .7); }, 1.3, 0, 2, 120],
    'pillow-thump': [function () { thump(.9); n('lp', 1500, 600, .25, .12, .03, .05); }, 1, 1.5, 3, 60],
    door: [function () { for (var i = 0; i < 2; i++) { o('t', 180, 120, .05, .7, i * .16); n('lp', 900, 300, .04, .5, i * .16); } thru('bp', 1200, 2, function () { cv('w', [160, 210, 190, 260], .5, .14, .4, .1); }); }, 1, .8, 1, 400],
    'mom-footsteps': [function () { for (var i = 0; i < 4; i++) { o('s', 95, 55, .09, .5 + i * .12, i * .27); n('bp', 520, 260, .06, .35 + i * .08, i * .27, .003, .8); } }, 1.1, .8, 1, 600],
    dice: [function () { for (var i = 0; i < 5; i++) { var d = i * .055 + R() * .02; o('t', 700 + R() * 600, 0, .02, .4, d, .001); n('bp', 3000, 2000, .02, .25, d, .001); } }, .9, 1, 2, 200],
    card: [function () { n('bp', 2500, 5000, .06, .4, 0, .01, 1); o('s', 500, 700, .04, .2, .03); }, .9, 1.5, 3, 50],
    drop: [function () { o('s', 420, 300, .05, .5); n('lp', 800, 400, .03, .3); }, .9, 1.2, 4, 40],
    heal: [function () { seq([2, 4, 6], .08, .3, .3); o('s', 440, 880, .3, .12, 0, .1); }, .9, 0, 2, 200, 'k'],
    countdown: [function () { o('s', 880, 0, .09, .5); }, .8, 0, 1, 150, 'k'],
    clock: [function () { o('s', 1800, 1500, .015, .4, 0, .001); o('s', 1300, 1100, .02, .35, .5, .001); }, .7, .3, 1, 300],
    /* 短樂句（會把音樂壓低） */
    start: [function () { thump(.35); seq([0, 2, 3, 5], .09, .3, .36, .02); o('t', pn(0) / 2, 0, .5, .15, .29, .02); }, 1, 0, 1, 500, 'kd'],
    win: [function () { seq([3, 5, 7, 8], .12, .3, .34); [5, 7, 8, 10].forEach(function (i) { bx(pn(i), 1, .22, .52); }); o('t', pn(0), 0, .9, .18, .52, .02); n('hp', 6000, 9000, .5, .06, .52, .05); }, 1, 0, 1, 800, 'kd'],
    lose: [function () { o('t', 392, 370, .25, .4, 0, .02); o('t', 330, 311, .25, .4, .28, .02); o('t', 262, 196, .6, .45, .56, .02); o('s', 131, 98, .6, .25, .56, .02); }, 1, 0, 1, 800, 'kd'],
    'boss-appear': [function () { thru('lp', 320, 2, function () { o('w', 82.4, 80, .5, .5, 0, .05, 1); o('w', 58.3, 55, .8, .55, .5, .05, 1); }); thump(.7); thump(.8, .5); trill(.9, 6, .2); }, 1, 0, 1, 1500, 'd'],
    'boss-down': [function () { n('lp', 1800, 70, .5, .7, 0, .004); o('s', 110, 32, .45, .7); cv('s', [200, 500, 1600], .35, .2, .25); [5, 7, 8, 10].forEach(function (i) { bx(pn(i), 1.1, .22, .62); }); }, 1, 0, 1, 1500, 'kd'],
    reward: [function () { seq([5, 6, 7, 8, 9, 10], .06, .25, .26); [5, 7, 8].forEach(function (i) { bx(pn(i), .9, .2, .42); }); n('hp', 6000, 9000, .4, .06, .3, .05); }, 1, 0, 1, 800, 'kd'],
    evolve: [function () { var t = 0, i; for (i = 0; i < 9; i++) { bx(261.63 * M.pow(2, [0, 2, 4, 6, 7, 9, 11, 12, 14][i] / 12), .3, .22 + i * .012, t); t += .13 - i * .008; } n('bp', 400, 6000, .9, .16, 0, .6, 1.5); [0, 4, 7, 11, 16].forEach(function (s) { bx(523.25 * M.pow(2, s / 12), 1.4, .17, t + .04); }); thump(.5, t + .04); }, 1, 0, 1, 1500, 'kd']
  };
  /* combo1..combo8：音高沿五聲音階往上爬 */
  for (var ci = 1; ci <= 8; ci++) (function (i) {
    S['combo' + i] = [function () { bx(pn(i - 1), .2, .4); o('t', pn(i - 1) / 2, 0, .07, .2); if (i > 6) bx(pn(i + 2), .3, .16, .05); }, .9, 0, 3, 30, 'k'];
  })(ci);
  /* 每個音效再乘一個倍率，讓大家聽起來差不多大聲（work/tests/calib.mjs 離線量完自動寫回這一行） */
  /*GN*/var GN = {"tap":0.98,"tick":1.2,"toggle":0.88,"open":1.11,"close":1.34,"error":0.95,"deny":1.17,"success":0.7,"confirm":0.86,"toast":0.85,"coin":0.82,"coins":0.88,"pop":1.15,"thud":0.61,"squish":0.86,"bounce":0.39,"swoosh":2.34,"hit":1.04,"crit":0.8,"explode":0.38,"magnet":0.54,"freeze":0.82,"laser":1.04,"shoot":2.28,"jump":1.02,"land":0.99,"slide":2.44,"pickup":1.25,"powerup":1.15,"levelup":0.78,"alarm":2.47,"rooster":0.9,"phone-buzz":0.37,"snore":0.3,"yawn":0.45,"zipper":3.4,"blanket-rustle":3.02,"pillow-thump":0.5,"door":0.92,"mom-footsteps":0.7,"dice":1.49,"card":2.25,"drop":1.24,"heal":0.97,"countdown":0.79,"clock":2.09,"start":0.96,"win":0.77,"lose":0.83,"boss-appear":0.69,"boss-down":0.72,"reward":0.94,"evolve":0.66,"combo":1.05};/*GN*/
  (function () { for (var k in S) S[k][1] *= GN[k.replace(/^combo\d$/, 'combo')] || 1; })();
  var ALIAS = { click: 'tap', buy: 'coin', fanfare: 'win', fail: 'lose', ding: 'success', combo: 'combo1', appear: 'open' };

  /* ---------- 播放：限制同時發聲數，超過就把最舊的收掉 ---------- */
  var voices = [], MAXV = 14, keyMul = 1, stat = { plays: 0, dropped: 0, stolen: 0, ticks: 0, ms: 0, log: [] };
  function kill(v, now) {
    try { v.g.gain.cancelScheduledValues(now); v.g.gain.setTargetAtTime(0, now, .008); v.s.forEach(function (s) { try { s.stop(now + .05); } catch (e) {} }); } catch (e) {}
    v.e = now + .06; v.x = 1; stat.stolen++;
  }
  function prune(now) { voices = voices.filter(function (v) { if (v.e > now) return true; v.f.forEach(function (b) { b.disconnect(); }); G.vg.push(v.g); return false; }); }   // 每個音效的總音量增益也重複用（一直接在 G.sfx 上）
  function voice(name, d, t, opt) {
    var vg = G.vg.pop(); if (vg) vg.gain.cancelScheduledValues(0); else { vg = ctx.createGain(); vg.connect(G.sfx); }
    vg.gain.value = d[1] * (opt.volume == null ? 1 : M.max(0, M.min(2, +opt.volume || 0)));
    OUT = vg; T0 = t; SRC = []; THRU = []; FR = G.fr; sweep(FR, ctx.currentTime); END = t;
    PM = M.pow(2, ((+opt.pitch || 0) + rr(-1, 1) * (d[2] || 0) * .5) / 12) * (d[5] && d[5].indexOf('k') >= 0 ? keyMul : 1);
    d[0](opt);
    var v = { n: name, g: vg, s: SRC, f: THRU, e: END + .08 }; SRC = THRU = null; PM = 1; return v;
  }
  function play(name, opt) {
    try {
      opt = opt || {}; name = ALIAS[name] || name;
      if (name === 'combo1' && opt.step) name = 'combo' + M.max(1, M.min(8, opt.step | 0));
      var d = S[name]; if (!d || !AC || hidden || sfxG() <= 0) return false;
      if (!ctx || ctx.state !== 'running') { pend = [name, opt, performance.now()]; return false; }
      var now = ctx.currentTime, t = now + M.max(0, +opt.delay || 0), gap = (d[4] || 30) / 1000, last = d.last == null ? -9 : d.last, i, mine = [];
      if (t < last + gap) { if (last + gap - t > .13) { stat.dropped++; return false; } t = last + gap; }   // 同一個聲音擠在一起：往後排一點，排太遠就不播
      d.last = t; prune(now); bury(now);
      var live = voices.filter(function (v) { return !v.x; });
      if (voices.length - live.length >= MAXV) { stat.dropped++; return false; }                        // 正在收掉的已經一堆了：這一個不播
      for (i = 0; i < live.length; i++) if (live[i].n === name) mine.push(live[i]);
      while (mine.length >= (d[3] || 3)) kill(mine.shift(), now);
      live = live.filter(function (v) { return !v.x; });
      while (live.length >= MAXV) kill(live.shift(), now);
      voices.push(voice(name, d, t, opt)); stat.plays++; stat.log.push(name); if (stat.log.length > 60) stat.log.shift();
      if (d[5] && d[5].indexOf('d') >= 0) duck(END - now);
      return true;
    } catch (e) { return false; }
  }
  function duck(len) {
    if (!G) return; var p = G.duck.gain, t = ctx.currentTime;
    try { p.cancelScheduledValues(t); p.setTargetAtTime(.3, t, .03); p.setTargetAtTime(1, t + M.min(len, 2.2), .35); } catch (e) {}
  }

  /* ---------- 音樂 ----------
     每首：b 速度、k 調（離 C 幾個半音）、n 一小節幾格（一格是八分音符）、sw 搖擺、I 預設強度、ld 主旋律樂器、lo 主旋律八度、
     pad 鋪底音量、bs 低音型（r 根音 f 五度 o 高八度 t 三度）、st 和弦節奏型、sI 和弦樂器、sT/aT/… 各層要多少強度才進來、
     dr 鼓 {k 大鼓(枕頭) s 刷 h 沙 t 滴答 c 拍手}：[型, 門檻, 音量]、S 段落 {c 和弦, m 旋律的幾種版本}、ord 段落順序。
     旋律一格一個字：1–7 是音階第幾音，a–g 是高八度的 1–7，- 延長，. 休息，| 只是給人看的小節線。 */
  var TR = {
    calm: { g: 1, b: 72, k: 5, n: 6, sw: 0, I: .3, ld: 'box', lo: 1, pad: .1, bs: 'r.....', st: '..x.x.', sI: 'felt', sT: .28, ar: 'kal', aT: .5, dr: { t: ['x.....', .7, .1], h: ['..x.x.', .85, .05] }, ord: 'AABACABC',
      S: { A: { c: '1M 6m 4M 5 1M 6m 2m 5s', m: ['3-5-a-|6---5-|6-a-6-|5---2-|3-5-a-|b---a-|6-5-3-|2-----', '5---3-|a---6-|a-6-5-|5-2-3-|5---3-|a-b-c-|b-a-6-|5-----'] },
        B: { c: '4M 1M 4M 1M 2m 6m 4M 5', m: ['a---6-|5-3-5-|a-b-a-|5-----|6-a-b-|c---a-|6-a-6-|5-.-2-', '6-a-c-|b---5-|6-a-c-|b-a-5-|6---b-|a---6-|a-6-5-|2-----'] },
        C: { c: '1M 1M 4n 1M 6m 2m 5s 5', m: ['3-----|5---3-|a-----|5-----|3-5-6-|a---6-|5---2-|......', '....5-|3---1-|a---5-|3-----|6-5-3-|2---6-|5-----|..2-..'] } } },
    puzzle: { g: 1.07, b: 88, k: 2, n: 8, sw: .1, I: .35, ld: 'kal', lo: 1, pad: .07, bs: 'r...f...', st: '..x...x.', sI: 'felt', sT: .3, ar: 'pluck', aT: .45, dr: { t: ['x.o.x.o.', .15, .1], k: ['x.......', .6, .28], h: ['.x.x.x.x', .75, .05] }, ord: 'AABACABB',
      S: { A: { c: '1M 2 1M 2 6m 4M 1M 5s', m: ['1-3-5-3-|6-5-3---|1-3-5-a-|6---5---|a-6-a-c-|b-a-6---|5-3-2-3-|2-------', '5-.-5-3-|2-3-6---|5-.-5-a-|b---6---|c-a-6-a-|6-5-a---|3-5-2-1-|2---5---'] },
        B: { c: '6m 6m 4M 4M 2m 2m 5s 5', m: ['6-.-a-.-|c-b-a---|6-.-a-.-|c---a---|6-a-b-a-|6---2---|5-2-5-b-|b-------', '3-6-a-6-|3-6-a-c-|a-6-a-6-|5---6---|2-6-b-6-|a---6---|5---2-3-|5-------'] },
        C: { c: '4M 5 3m 6m 4M 5 1M 1M', m: ['6-a-6-a-|5-b-5-b-|5-3-5-3-|6-a-c---|6-a-6-a-|5-b-5-b-|c-b-a-5-|a-------', 'a---6---|b---5---|5---3---|6-a-c-a-|a---6---|b---5---|3-5-a-5-|3-------'] } } },
    bouncy: { g: 1.14, b: 112, k: -3, n: 8, sw: .14, I: .5, ld: 'pluck', lo: 1, pad: 0, bs: 'r..rf..f', st: '.x.x.x.x', sI: 'kal', sT: .2, ar: 'box', aT: .7, dr: { k: ['x...x...', .25, .3], s: ['..x...x.', .4, .22], h: ['x.xxx.xx', .55, .06] }, ord: 'AABACABA',
      S: { A: { c: '1 4 1 5 1 4 5 1', m: ['1.3.5.3.|6.a.6.5.|1.3.5.a.|b.5.2...|1.3.5.3.|6.a.c.a.|b.b.5.2.|1...a...', '5.5.3.1.|6.6.a...|5.5.3.5.|2...5...|a.a.5.3.|6.a.6.a.|5.2.3.2.|1.......'] },
        B: { c: '6m 4 1 5 6m 4 5 5', m: ['6.a.c.a.|6.a.c.a.|5.a.c.a.|5.b.b...|c.a.6.a.|c.a.6.5.|2.5.b.5.|b...5...', '3.6.3.6.|a.6.a.6.|3.5.3.5.|2.5.2...|6.6.a.c.|a.a.6.5.|5.5.b.b.|b.......'] },
        C: { c: '4 4 5 5 4 4 5 5', m: ['a...6...|a.6.a.6.|b...5...|5.5.b.b.|a...6...|c.a.6.a.|b.5.b.5.|b.......', '6...a...|6.a.c.a.|5...b...|b.5.2.5.|6...a...|a.c.a.6.|5.b.5.2.|5.......'] } } },
    action: { g: 1.14, b: 132, k: 0, n: 8, sw: 0, I: .6, tp: .06, ld: 'lead', lo: 0, pad: .05, bs: 'rrrrrror', st: '..x..x..', sI: 'pluck', sT: .5, ar: 'pluck', aT: .35, a16: 1, dr: { k: ['x...x...', 0, .36], s: ['..x...x.', .3, .24], h: ['xxxxxxxx', .5, .05] }, ord: 'AABAABBA',
      S: { A: { c: '6m 6m 4 5 6m 6m 4 5', m: ['6---a-c-|b-a-6---|a---c-a-|b---5---|6---a-c-|e-c-b-a-|c---a-6-|b-------', '6-6-a-6-|c-c-b-a-|6-6-a-6-|5-5-b---|6-6-a-6-|c-c-e-c-|a-c-a-6-|5---b---'] },
        B: { c: '4 5 6m 6m 4 5 1 5', m: ['a-----6-|b-----5-|c---b-a-|6-------|a-----c-|b-----e-|e---c-a-|b-------', '6-a-6-a-|5-b-5-b-|6-a-c-e-|c-------|6-a-6-a-|5-b-5-b-|c-e-c-a-|b---5---'] } } },
    party: { g: 0.97, b: 104, k: -5, n: 8, sw: .22, I: .5, ld: 'kal', lo: 1, pad: 0, bs: 'r.t.f.t.', st: '..x...x.', sI: 'felt', sT: .15, ar: 'box', aT: .6, dr: { c: ['..x...x.', .3, .16], k: ['x..x....', .45, .3], h: ['xxxxxxxx', .6, .05] }, ord: 'AABABAAB',
      S: { A: { c: '1 6m 2m 5 1 6m 2m 5', m: ['5.3.5.a.|6.5.3...|2.6.a.6.|5.b.5...|5.3.5.a.|c.a.6...|b.a.6.a.|5.......', 'a.a.5.3.|a.a.6.3.|6.6.2.6.|5.5.2...|a.a.5.3.|a.c.a.6.|2.6.a.b.|b...5...'] },
        B: { c: '4 1 4 1 2m 6m 2 5', m: ['6.a.6.a.|5.a.5.3.|6.a.c.a.|5...3...|6.a.b.a.|6.5.3.5.|6.2.6.b.|b.5.b...', 'a...6.a.|5...3.5.|a...6.c.|b.a.5...|b.b.a.6.|a.a.6.5.|6.6.b.b.|5.......'] } } },
    boss: { g: 0.8, b: 144, k: 0, n: 8, sw: 0, I: .9, ld: 'lead', lo: 0, pad: .05, bs: 'rorororo', st: 'x..x..x.', sI: 'pluck', sT: 0, ar: 'bell', aT: 0, a16: 1, dr: { k: ['x.x.x.x.', 0, .38], s: ['..x...xx', 0, .26], h: ['xxxxxxxx', 0, .06] }, ord: 'AA',
      S: { A: { c: '6m 6m 5 5 4 4 5 3', m: ['6-.-6-a-|c-b-a-6-|5-.-5-b-|b-5-b---|a-.-a-c-|e-c-a-6-|b-.-b-5-|3-3-3-3-', '6---c---|e---c-a-|b---5---|b-5-b-5-|a---c---|e-c-a---|b---b-b-|3-------'] } } }
  };
  var MAJ = [0, 2, 4, 5, 7, 9, 11], QL = { M: [0, 4, 7, 11], m: [0, 3, 7, 10], '': [0, 4, 7], s: [0, 5, 7], n: [0, 3, 7] };
  (function () {
    for (var k in TR) for (var s in TR[k].S) {
      var x = TR[k].S[s];
      x.ch = x.c.split(' ').map(function (c) { return { r: MAJ[c.charAt(0) - 1], q: QL[c.slice(1)] }; });
      x.mb = x.m.map(function (m) { return m.split('|'); });
    }
  })();
  /* 樂器：頻率、時間、長度、力度 */
  var INS = {
    box: function (f, t, d, v) { T0 = t; o('s', f, 0, 1.1, v, 0, .002); o('s', f * 3, 0, .25, v * .18, 0, .001); },
    kal: function (f, t, d, v) { T0 = t; o('s', f, 0, .6, v, 0, .002); o('t', f * 2, 0, .12, v * .3, 0, .001); },
    felt: function (f, t, d, v) { T0 = t; o('t', f, 0, M.max(.5, d + .3), v * .8, 0, .012); o('s', f * 2, 0, .3, v * .15); },
    pluck: function (f, t, d, v) { T0 = t; o('q', f, 0, .16, v * .3, 0, .003); o('t', f, 0, .22, v * .6, 0, .003); },
    lead: function (f, t, d, v) { T0 = t; o('w', f, 0, d, v * .22, 0, .02, 1); o('t', f * 1.004, 0, d, v * .55, 0, .02, 1); },
    bell: function (f, t, d, v) { T0 = t; fm(f * 2, 2.76, 2, .08, v * .5); },
    pad: function (f, t, d, v) { T0 = t; o('s', f, 0, d, v, 0, d * .3, 1); o('t', f * 1.004, 0, d, v * .35, 0, d * .3, 1); },
    bass: function (f, t, d, v) { T0 = t; o('s', f, 0, d, v, 0, .008); o('t', f * 2, 0, d * .7, v * .3, 0, .008); }
  };
  var DRUM = {
    k: function (t, v) { T0 = t; o('s', 120, 45, .16, v); n('bp', 520, 240, .06, v * .5, 0, .002, .8); },
    s: function (t, v) { T0 = t; n('bp', 1700, 1500, .09, v, 0, .002, .8); o('t', 190, 150, .05, v * .3); },
    h: function (t, v) { T0 = t; n('hp', 7000, 7000, .03, v, 0, .001); },
    t: function (t, v, soft) { T0 = t; if (soft) o('s', 1500, 1350, .016, v * .7, 0, .001); else o('s', 2100, 1900, .012, v, 0, .001); },
    c: function (t, v) { T0 = t; n('bp', 1200, 1100, .07, v, 0, .001, 1.2); n('bp', 1300, 1100, .06, v * .7, .012, .001, 1.2); }
  };
  var ARP = [[0, 1, 2, 3, 4, 3, 2, 1], [0, 2, 1, 3, 2, 4, 3, 1], [4, 3, 2, 1, 0, 1, 2, 3]];
  var inten = .3, apiI = null, title = false, players = [], cur = null, want = null, prev = null, timer = 0, LOOK = .35, kShift = 0;
  (function () { var h = 0, i; for (i = 0; i < GAME.length; i++) h = (h * 31 + GAME.charCodeAt(i)) >>> 0; kShift = GAME ? (h % 5) - 2 : 0; })();
  function hum(v) { return v * rr(.86, 1.12); }
  function Player(name) {
    var me = this, tr = TR[name];
    me.n = name; me.tr = tr; me.s = 0; me.oi = -1; me.pass = 0; me.on = 1; me.lv = -1; me.key = tr.k + kShift; me.L = {}; me.fr = parts(); bury(ctx.currentTime);
    me.g = ctx.createGain(); me.g.gain.value = 0; me.g.connect(G.mf); me.t = ctx.currentTime + .1;
    me.g.gain.setTargetAtTime(tr.g || 1, me.t, .5);
  }
  Player.prototype.f = function (semi) { return 261.63 * M.pow(2, (semi + this.key) / 12); };
  Player.prototype.next = function () {
    var me = this, tr = me.tr, I = inten, id;
    me.pass++; me.oi = (me.oi + 1) % tr.ord.length; id = tr.ord.charAt(me.oi);
    me.sec = tr.S[id]; var nv = me.sec.mb.length, v = (R() * nv) | 0; if (id === me.lid && v === me.lv) v = (v + 1) % nv; me.lv = v; me.lid = id; me.mel = me.sec.mb[v];
    me.L = { lead: me.pass < 3 || R() > .16, from: me.pass > 2 && R() < .15 ? 4 : 0, echo: R() < .3, arp: R() < .35 + I * .5, fill: R() < .45, ap: ARP[(R() * 3) | 0], id: id };
  };
  Player.prototype.step = function () {
    var me = this, tr = me.tr, N = tr.n, st = me.s % N, bar = ((me.s / N) | 0) % 8, I = inten, sd = 30 / (tr.b * (1 + (tr.tp || 0) * I)), i, c, f;
    if (!st && !bar) me.next();
    var ch = me.sec.ch[bar], t = me.t + (st % 2 ? tr.sw * sd : 0), q = ch.q, L = me.L, acc = st ? (st % 2 ? .8 : .92) : 1.08, lv = .5 + I * .5;
    OUT = me.g; PM = 1; SRC = THRU = null; FR = me.fr; sweep(FR, ctx.currentTime);
    if (!st && tr.pad) for (i = 0; i < 3; i++) INS.pad(me.f(ch.r + q[i === 2 && q.length > 3 ? 3 : i] - 12), t, N * sd + .5, tr.pad);
    c = tr.bs.charAt(st);
    if (c !== '.') INS.bass(me.f(ch.r - 24 + (c === 'f' ? 7 : c === 'o' ? 12 : c === 't' ? q[1] : 0)), t, sd * (c === 'r' && tr.bs.charAt(st + 1) === '.' ? 2.2 : 1.1), hum(.13 + I * .22));
    if (tr.st.charAt(st) === 'x' && I >= tr.sT) for (i = 0; i < 3; i++) INS[tr.sI](me.f(ch.r + q[i]), t + i * .014 + R() * .004, sd, hum(.13 * lv));
    c = me.mel[bar].charAt(st);
    if (c !== '-' && c !== '.' && L.lead && bar >= L.from) {
      var dg = c >= 'a' ? c.charCodeAt(0) - 90 : +c - 1, len = 1; while (me.mel[bar].charAt(st + len) === '-') len++;
      f = me.f(MAJ[dg % 7] + 12 * ((dg / 7) | 0) + 12 * tr.lo);
      INS[tr.ld](f, t + R() * .008, len * sd, hum(.42 * acc * (.6 + I * .55)));
      if (L.echo) INS[tr.ld](f * 2, t + sd * 2 + R() * .008, sd, hum(.1));
    }
    if (L.arp && I >= tr.aT) for (i = 0; i < (tr.a16 ? 2 : 1); i++) {
      var ai = L.ap[(st * (tr.a16 ? 2 : 1) + i) % 8];
      INS[tr.ar](me.f(ch.r + q[ai % q.length] + 12 * ((ai / q.length) | 0) + (tr.ar === 'bell' ? 12 : 0)), t + i * sd / 2 + R() * .006, sd / 2, hum(.14 * lv * (i ? .8 : 1)));
    }
    for (c in tr.dr) { var dr = tr.dr[c], pc = dr[0].charAt(st); if (pc !== '.' && I >= dr[1]) DRUM[c](t + R() * .004, hum(dr[2] * (.45 + I * .75)), pc === 'o'); }
    if (bar === 7 && L.fill && st >= N - 4) {
      if (tr.dr.s && I >= tr.dr.s[1]) { if (st >= N - 2) { DRUM.s(t, .14); DRUM.s(t + sd / 2, .2); } }
      else for (i = 0; i < 2; i++) { var fi = (st - N + 4) * 2 + i; INS.box(me.f(PENT[fi + 3] + 12), t + i * sd / 2, sd, .1 + fi * .018); }
    }
    me.s++; me.t += sd;
  };
  function curI() {
    var boss = cur && cur.n === 'boss', x = apiI != null ? apiI : boss ? .9 : ds.intensity != null ? clamp(ds.intensity) : row[1] != null ? row[1] : cur ? cur.tr.I : .3;
    if (boss) x = M.max(.85, x);
    return title ? x * .6 : x;
  }
  function sched(until, now) {
    inten += (curI() - inten) * .12;
    G.mf.frequency.setTargetAtTime(700 * M.pow(14, inten), now, .3);
    players = players.filter(function (p) {
      if (!p.on && now > p.off) { retire(p); return false; }
      if (p.t < now) p.t = now + .05;
      while (p.t < until && (p.on || p.t < p.off)) p.step();
      return true;
    });
    if (cur) keyMul = M.pow(2, ((((cur.key % 12) + 18) % 12) - 6) / 12);
  }
  function tick() { stat.ticks++; if (!ctx || ctx.state !== 'running' || hidden) return; var t0 = performance.now(); try { sched(ctx.currentTime + LOOK, ctx.currentTime); } catch (e) {} stat.ms += performance.now() - t0; }
  /* 收掉的 Player：先轉成 0，等已經排好的音都結束再拔線（先拔線的話，瀏覽器不會再去算那些音，它們就永遠不會結束、一直留在記憶體裡）。下次放音效或換歌時順便看 */
  function retire(p) { try { p.g.gain.cancelScheduledValues(0); p.g.gain.value = 0; G.dead.push(p); } catch (e) {} }
  function bury(now) { if (G.dead.length) G.dead = G.dead.filter(function (p) { if (p.fr.end >= now) return true; p.g.disconnect(); return false; }); }
  function fade(p) { if (!p || !p.on) return; p.on = 0; p.off = ctx.currentTime + 1.4; try { p.g.gain.cancelScheduledValues(ctx.currentTime); p.g.gain.setTargetAtTime(0, ctx.currentTime, .3); } catch (e) {} }
  function startMusic() {
    if (!want || !TR[want] || !ctx || ctx.state !== 'running' || hidden || musG() <= 0) return;
    if (cur && cur.n === want && cur.on) { if (!timer) timer = setInterval(tick, 100); return; }
    try { fade(cur); cur = new Player(want); players.push(cur); inten = curI(); if (!timer) timer = setInterval(tick, 100); tick(); } catch (e) {}
  }
  function stopMusic(now) {
    if (!ctx || !cur) { if (timer && !players.length) { clearInterval(timer); timer = 0; } return; }
    try { fade(cur); if (now) { players.forEach(function (p) { p.off = 0; retire(p); }); players = []; } } catch (e) {}
    cur = null; clearInterval(timer); timer = 0;
    if (!now) { timer = setInterval(function () { tick(); if (!players.length && !cur) { clearInterval(timer); timer = 0; } }, 100); }
  }
  function music(name) {
    if (name) explicit = 1;                                   // 遊戲自己用 API／事件點了歌：照它的，下面「猜它有自己的音樂」就不再插手
    if (name === 'resume') name = prev || want;
    if (name === 'boss' && want !== 'boss') prev = want;
    if (name === 'arcade') name = 'bouncy';
    want = name && TR[name] ? name : null;
    if (want) startMusic(); else stopMusic();
    return want;
  }
  function autoMood(tags) {
    var s = (tags || []).join(' ');
    return /多人|擲骰|輪流|連線/.test(s) ? 'party' : /射擊|破關|魔王|對戰|跑酷/.test(s) ? 'action' : /反應|拉霸|街機/.test(s) ? 'bouncy' : /解謎|益智|數獨|分類|排序|方塊|消除/.test(s) ? 'puzzle' : 'calm';
  }
  (function () {
    var m = ds.music || 'auto';
    if (m === 'off' || m === 'none') return;
    if (m === 'auto' && OWN_MUSIC[GAME]) { ownMusic = 1; return; }
    if (m !== 'auto') { explicit = 1; want = m === 'arcade' ? 'bouncy' : TR[m] ? m : 'calm'; return; }
    if (row[0]) { want = row[0]; return; }
    want = 'calm';
    try { fetch('/games.json').then(function (r) { return r.json(); }).then(function (l) { l.forEach(function (g) { if (g.slug === GAME && !ownMusic && !explicit) { want = autoMood(g.tags); startMusic(); } }); }).catch(noop); } catch (e) {}
  })();

  /* ---------- 設定介面 ---------- */
  var INK = '#5A3A2E', FONT = '"Chiron GoRound TC","Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif';
  var css = $('style');
  css.textContent = [
    '.sx-btn{margin:0;min-width:0;min-height:0;max-width:none;box-sizing:border-box;-webkit-appearance:none;appearance:none;text-shadow:none;letter-spacing:0;text-transform:none;position:fixed;z-index:41;width:36px;height:36px;padding:0;border-radius:50%;border:2px solid ' + INK + ';background:#FFF9EE;color:' + INK + ';cursor:pointer;display:grid;place-items:center;box-shadow:0 3px 0 rgba(90,58,46,.22);touch-action:manipulation;-webkit-tap-highlight-color:transparent;transition:transform .08s,box-shadow .08s}',
    '.sx-btn.sx-in{position:relative;z-index:auto;vertical-align:middle}',
    '.sx-btn::after{content:"";position:absolute;inset:-4px}',
    '.sx-btn:active{transform:translateY(2px);box-shadow:0 1px 0 rgba(90,58,46,.22)}',
    '.sx-btn svg{width:20px;height:20px;fill:none;stroke:' + INK + ';stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}',
    '.sx-btn.sx-off{background:#F6CE6B}.sx-btn .sx-x{display:none}.sx-btn.sx-off .sx-x{display:inline}.sx-btn.sx-off .sx-w{display:none}',
    '.sx-btn:focus-visible,.sx-sw:focus-visible,.sx-b:focus-visible,.sx-rng:focus-visible{outline:3px solid ' + INK + ';outline-offset:3px}',
    '.sx-tip{position:fixed;z-index:41;max-width:220px;background:' + INK + ';color:#FFF9EE;font:700 13px/1.4 ' + FONT + ';padding:7px 12px;border-radius:14px;pointer-events:none;transition:opacity .3s;white-space:nowrap}',
    '.sx-back{position:fixed;inset:0;z-index:70;background:rgba(60,36,26,.45);display:flex;align-items:center;justify-content:center;padding:12px 16px;touch-action:none;font-family:' + FONT + ';-webkit-tap-highlight-color:transparent}',
    '.sx-back.sx-rot{position:absolute;top:0;right:0;bottom:0;left:0;z-index:2147483100}',
    '.sx-card,.sx-card *,.sx-ctl,.sx-ctl *{box-sizing:border-box}',
    '.sx-card{width:min(360px,100%);max-height:100%;overflow:auto;background:#FFF9EE;color:' + INK + ';border-radius:22px;padding:16px 16px 14px;box-shadow:0 5px 0 rgba(60,36,26,.35);text-align:left;line-height:1.5}',
    '.sx-h{color:inherit;font-family:inherit;text-align:left;padding:0;border:0;background:none;display:flex;align-items:center;justify-content:space-between;font-size:20px;font-weight:900;margin:0}',
    '.sx-p{padding:0;text-align:left;font-size:13px;font-weight:700;color:#A08876;margin:2px 0 6px}',
    '.sx-ctl{font-family:' + FONT + ';color:' + INK + ';user-select:none;-webkit-user-select:none}',
    '.sx-row{display:flex;align-items:center;gap:10px;min-height:52px}',
    '.sx-lab{flex:0 0 2.6em;font-size:16px;font-weight:900}',
    '.sx-sw{margin:0;min-width:0;min-height:0;max-width:none;box-sizing:border-box;-webkit-appearance:none;appearance:none;text-shadow:none;letter-spacing:0;text-transform:none;flex:0 0 auto;position:relative;width:54px;height:32px;padding:0;border-radius:999px;border:2px solid ' + INK + ';background:#EADBC6;cursor:pointer;transition:background .12s;touch-action:manipulation}',
    '.sx-sw::before{content:"";position:absolute;inset:-8px -4px}',
    '.sx-sw::after{content:"";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#FFF9EE;border:2px solid ' + INK + ';transition:transform .12s}',
    '.sx-sw[aria-checked=true]{background:#F6A6B5}.sx-sw[aria-checked=true]::after{transform:translateX(22px)}',
    '.sx-rng{flex:1 1 0;min-width:0;min-height:0;width:auto;padding:0;border:0;box-shadow:none;height:44px;margin:0;background:none;-webkit-appearance:none;appearance:none;cursor:pointer;touch-action:none;--p:50%}',
    '.sx-rng::-webkit-slider-runnable-track{height:12px;border-radius:999px;background:linear-gradient(90deg,#E8869B var(--p),#EADBC6 var(--p))}',
    '.sx-rng::-moz-range-track{height:12px;border-radius:999px;background:linear-gradient(90deg,#E8869B var(--p),#EADBC6 var(--p))}',
    '.sx-rng::-webkit-slider-thumb{-webkit-appearance:none;width:28px;height:28px;margin-top:-8px;border-radius:50%;background:#FFF9EE;border:2px solid ' + INK + ';box-shadow:0 2px 0 rgba(90,58,46,.22)}',
    '.sx-rng::-moz-range-thumb{width:24px;height:24px;border-radius:50%;background:#FFF9EE;border:2px solid ' + INK + '}',
    '.sx-rng:disabled{opacity:.4}',
    '.sx-acts{display:flex;gap:10px;margin-top:8px}',
    '.sx-b{margin:0;min-width:0;min-height:0;max-width:none;box-sizing:border-box;-webkit-appearance:none;appearance:none;text-shadow:none;letter-spacing:0;text-transform:none;flex:1;font:900 15px/1.2 ' + FONT + ';min-height:46px;padding:0 12px;border-radius:999px;border:2px solid ' + INK + ';background:#FFF9EE;color:' + INK + ';cursor:pointer;box-shadow:0 3px 0 rgba(90,58,46,.22);touch-action:manipulation;transition:transform .08s,box-shadow .08s}',
    '.sx-b.sx-main{background:#F6CE6B;box-shadow:0 3px 0 ' + INK + '}',
    '.sx-b:active{transform:translateY(2px);box-shadow:0 1px 0 ' + INK + '}',
    '.sx-b[aria-pressed=true]{background:#F6A6B5}'
  ].join('\n');
  (D.head || D.documentElement).appendChild(css);
  var ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path class="sx-w" d="M15.5 9.5a4 4 0 0 1 0 5M18 7a7.5 7.5 0 0 1 0 10"/><path class="sx-x" d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';
  var paints = [];
  /* 開關一個：靜音中打開其中一個，只開那一個 */
  function turn(k, on) {
    var other = k === 'sfx' ? 'music' : 'sfx';
    if (on && set.mute) { set.mute = false; set[other] = false; }
    set[k] = !!on; commit();
  }
  function paint() { paints = paints.filter(function (f) { return f() !== false; }); }
  function quiet() { return set.mute || (!set.sfx && !set.music); }

  /* 兩列控制（音效、音樂）＋「全部靜音」。開始畫面、帳號面板也可以拿去放：SuisingSound.renderControls(容器) */
  function renderControls(box, opt) {
    opt = opt || {};
    var w = $('div', 'sx-ctl'), rows = [['sfx', '音效'], ['music', '音樂']], ui = {};
    rows.forEach(function (r) {
      var k = r[0], line = $('div', 'sx-row'), sw = $('button', 'sx-sw'), rg = $('input', 'sx-rng');
      sw.type = 'button'; sw.setAttribute('role', 'switch'); sw.setAttribute('aria-label', r[1] + '開關'); sw.setAttribute('data-sfx', 'off');
      rg.type = 'range'; rg.min = 0; rg.max = 100; rg.step = 1; rg.setAttribute('aria-label', r[1] + '音量');
      line.appendChild($('span', 'sx-lab', r[1])); line.appendChild(sw); line.appendChild(rg); w.appendChild(line);
      sw.addEventListener('click', function () { turn(k, !(set[k] && !set.mute)); play('toggle'); });
      var lastPv = 0;
      rg.addEventListener('input', function () {
        set[k + 'Vol'] = clamp(rg.value / 100); if (set[k + 'Vol'] > 0 && !set.mute) set[k] = true; commit();
        if (k === 'sfx' && Date.now() - lastPv > 110) { lastPv = Date.now(); play('pop', { pitch: (rg.value - 60) / 12 }); }
      });
      ui[k] = [sw, rg];
    });
    var mb = null;
    if (opt.mute !== false) {
      var acts = $('div', 'sx-acts'); mb = $('button', 'sx-b'); mb.type = 'button'; mb.setAttribute('data-sfx', 'off');
      mb.addEventListener('click', function () { set.mute = !quiet(); if (!set.mute && !set.sfx && !set.music) set.sfx = set.music = true; commit(); play('toggle'); });
      acts.appendChild(mb); w.appendChild(acts); w._acts = acts;
    }
    paints.push(function () {
      if (!w.isConnected && w._was) return false; w._was = w.isConnected;
      rows.forEach(function (r) {
        var k = r[0], on = set[k] && !set.mute, v = M.round(set[k + 'Vol'] * 100);
        ui[k][0].setAttribute('aria-checked', on ? 'true' : 'false');
        if (D.activeElement !== ui[k][1]) ui[k][1].value = v; ui[k][1].style.setProperty('--p', v + '%');
      });
      if (mb) { mb.textContent = quiet() ? '恢復聲音' : '全部靜音'; mb.setAttribute('aria-pressed', quiet() ? 'true' : 'false'); }
    });
    if (box) box.appendChild(w); paint(); return w;
  }

  var back = null, lastFocus = null;
  function host() { var s = D.documentElement.classList.contains('ss-open') && D.querySelector('.ss-screen:not(.ss-out)'); return s || D.body; }
  /* 橫式遊戲在手機直拿時會把自己的根節點轉 90 度：設定面板放進那個根節點，才會和遊戲同一個方向（和 account.js 的面板同一套判斷） */
  function rotRoot() {
    var kids = D.body ? D.body.children : [], w = W.innerWidth, h = W.innerHeight, i, e, m, v, r;
    for (i = 0; i < kids.length; i++) {
      e = kids[i]; if (/^(sa|sx|ss)-/.test(e.className || '') || e.id === 'ss-screen') continue;
      m = /^matrix\(([^)]+)\)/.exec(getComputedStyle(e).transform || ''); if (!m) continue;
      v = m[1].split(',').map(Number);
      if (M.abs(v[0]) > .02 || M.abs(v[3]) > .02 || M.abs(M.abs(v[1]) - 1) > .02 || M.abs(M.abs(v[2]) - 1) > .02) continue;
      r = e.getBoundingClientRect(); if (r.width >= w * .9 && r.height >= h * .9) return e;
    }
    return null;
  }
  function panelHost() { var h = host(); if (h !== D.body) return h; var m = null; try { m = D.querySelector('[data-sa-mount]') || rotRoot(); } catch (e) {} return m || D.body; }
  /* 可以放東西的範圍（視窗座標）。有導覽列時 innerWidth／innerHeight 是扣掉導覽列之後的大小，但 position:fixed 的座標還是整個視窗的，所以要自己把導覽列那一邊加回來 */
  function area() {
    var n = W.SuisingNav, i = n && n.mode !== 'off' && n.insets ? n.insets() : null;
    if (!i) return { l: 0, t: 0, r: W.innerWidth, b: W.innerHeight };
    return { l: i.left, t: i.top, r: i.left + W.innerWidth, b: i.top + W.innerHeight };
  }
  function openSettings() {
    if (back || !D.body) return;
    lastFocus = D.activeElement;
    back = $('div', 'sx-back'); var card = $('div', 'sx-card'), h = $('h2', 'sx-h', '聲音');
    card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-label', '聲音設定');
    card.appendChild(h); card.appendChild($('p', 'sx-p', '我在睡覺，你自己調。每一款遊戲都會記得。'));
    var c = renderControls(card), ok = $('button', 'sx-b sx-main', '好了'); ok.type = 'button'; ok.setAttribute('data-sfx', 'off');
    c._acts.appendChild(ok); ok.addEventListener('click', closeSettings);
    var ph = panelHost(); back.appendChild(card); ph.appendChild(back);
    if (ph !== D.body && ph !== host()) { back.classList.add('sx-rot'); try { if (getComputedStyle(ph).position === 'static') ph.style.position = 'relative'; } catch (e) {} }
    back.addEventListener('click', function (e) { if (e.target === back) closeSettings(); });
    ['pointerdown', 'pointerup', 'mousedown', 'touchstart', 'touchend', 'click', 'keyup', 'keypress'].forEach(function (t) { back.addEventListener(t, function (e) { e.stopPropagation(); }); });
    back.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Escape') { closeSettings(); return; }
      if (e.key !== 'Tab') return;
      var f = back.querySelectorAll('button,input'), i = Array.prototype.indexOf.call(f, D.activeElement);
      e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    });
    try { card.querySelector('.sx-sw').focus({ preventScroll: true }); } catch (e) {}
    play('open');
  }
  /* Esc 關面板：掛在 window 的 capture 上，比開始畫面（start.js）那一層早收到；只關面板，不往下傳（開始畫面不會被關掉，遊戲也收不到這一下） */
  W.addEventListener('keydown', function (e) { if (back && e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); closeSettings(); } }, true);
  function closeSettings() {
    if (!back) return;
    back.remove(); back = null; play('close');
    try { if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); } catch (e) {}
  }

  /* 喇叭按鈕：有 [data-sound-slot] 就放進去；不然挑一個沒有蓋到東西的角落浮著 */
  var btn = null, tip = null, spot = '', slot = null;
  function findSlot() { return D.querySelector('#sn-bar [data-sound-slot]') || D.querySelector('[data-sound-slot]'); }
  function inBar() { return !!(slot && slot.closest && slot.closest('#sn-bar')); }
  /* 有導覽列：喇叭永遠在導覽列裡（開始畫面開著時導覽列也看得到）。沒有導覽列：開始畫面開著時浮在開始畫面上，其餘時間在 slot（有的話）或浮在遊戲上 */
  function home() { if (!slot || !slot.isConnected) slot = findSlot(); if (inBar()) return slot; var h = host(); return h === D.body && slot ? slot : h; }
  function mkBtn() {
    btn = $('button', 'sx-btn'); btn.type = 'button'; btn.innerHTML = ICON; btn.setAttribute('data-sfx', 'off');
    btn.addEventListener('click', function (e) { e.stopPropagation(); if (back) closeSettings(); else openSettings(); });
    ['pointerdown', 'pointerup', 'mousedown', 'touchstart', 'touchend'].forEach(function (t) { btn.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });
    paints.push(function () { var q = quiet(); btn.classList.toggle('sx-off', q); btn.setAttribute('aria-label', q ? '聲音設定（現在靜音）' : '聲音設定'); });
  }
  var SPOTS = ['home-left', 'home-right', 'home-below', 'top-right', 'bottom-right', 'top-left', 'bottom-left', 'mid-right', 'mid-left'], SZ = 36, covered = 0;
  function xy(name, push) {
    var A = area(), m = 8, h, r;
    if (name.indexOf('home') === 0) {           // 貼著「首頁」按鈕：那是每個遊戲自己留好的空位
      h = D.getElementById('sa-home'); r = h && h.getBoundingClientRect();
      if (!r || !r.width || getComputedStyle(h).visibility === 'hidden') return null;
      return name === 'home-left' ? [r.left - SZ - 6, r.top + (r.height - SZ) / 2] : name === 'home-right' ? [r.right + 6, r.top + (r.height - SZ) / 2] : [r.right - SZ, r.bottom + 6];
    }
    return [/left/.test(name) ? A.l + m : A.r - SZ - m, /top/.test(name) ? A.t + m + push : /bottom/.test(name) ? A.b - SZ - m - push : (A.t + A.b - SZ) / 2 + push];
  }
  function cost(p) {
    var A = area();
    if (!p || p[0] < A.l + 2 || p[1] < A.t + 2 || p[0] + SZ > A.r - 2 || p[1] + SZ > A.b - 2) return 1e6;
    var c = 0, a = 3, z = SZ - 3, pts = [[SZ / 2, SZ / 2], [a, a], [z, a], [a, z], [z, z], [SZ / 2, -3], [SZ / 2, SZ + 3], [-3, SZ / 2], [SZ + 3, SZ / 2]], i, j, els, e;
    for (i = 0; i < pts.length; i++) {
      try { els = D.elementsFromPoint(p[0] + pts[i][0], p[1] + pts[i][1]); } catch (x) { els = []; }
      for (j = 0; j < els.length && j < 6; j++) {
        e = els[j];
        if (e === btn || e === tip || e === D.body || e === D.documentElement || e.closest('.sx-back')) continue;
        if (e.closest('button,a,input,select,textarea,label,[role=button],[onclick],#sa-home,.sa-float,#sn-bar')) { c += i < 5 ? 10 : 3; break; }
        if (e.tagName === 'CANVAS') { c += i < 5 ? 1 : 0; break; }
        if (/^(IMG|svg|path|VIDEO)$/i.test(e.tagName) || Array.prototype.some.call(e.childNodes, function (x) { return x.nodeType === 3 && x.nodeValue.trim(); })) { c += i < 5 ? 4 : 1; break; }
      }
    }
    return c;
  }
  function place(force) {
    if (!btn) return;
    var h = home(); if (btn.parentNode !== h) h.appendChild(btn);
    btn.classList.toggle('sx-in', h === slot);
    if (h === slot) { btn.style.left = btn.style.top = ''; return; }
    var inStart = h !== D.body, fixed = !inStart && (ds.soundButton || row[3]), name, push = 0, best = 1e9, c, p;
    if (fixed) { p = String(fixed).split(':'); name = p[0]; push = +p[1] || 0; }
    else {
      if (!force && spot && cost(xy(spot, 0)) < 4) name = spot;
      else SPOTS.forEach(function (s, i) { c = cost(xy(s, 0)) + i * .1 + (i > 6 ? 7 : 0); if (c < best) { best = c; name = s; } });   // 畫面中段是遊玩區，最後才考慮
    }
    spot = name; covered = 0; p = xy(name, push) || xy('top-right', 0);
    btn.style.left = M.round(p[0]) + 'px'; btn.style.top = M.round(p[1]) + 'px';
  }
  /* 畫面換了（開始卡收掉、進了關卡表…）之後如果壓到可以按的東西，連續兩次都壓到就換位置 */
  function recheck() {
    if (!btn || btn.classList.contains('sx-in') || ds.soundButton || row[3] || back || openDlg.length) return;
    var r = btn.getBoundingClientRect(), p = spot.indexOf('home') ? 0 : xy(spot, 0);
    if (!spot.indexOf('home') && (!p || M.abs(p[0] - r.left) > 2 || M.abs(p[1] - r.top) > 2)) { place(1); return; }   // 「首頁」按鈕搬家了，跟著搬
    if (cost([r.left, r.top]) >= 10) { if (++covered >= 2) place(1); } else covered = 0;
  }
  function firstHint() {
    if (set.seen || !btn || btn.classList.contains('sx-in') || musG() <= 0) return;
    set.seen = 1; try { W.localStorage.setItem(KEY, JSON.stringify(set)); } catch (e) {}
    setTimeout(function () {
      if (!btn || !btn.isConnected) return;
      var r = btn.getBoundingClientRect(); tip = $('div', 'sx-tip', '有聲音喔，嫌吵按這裡');
      var A = area(), fullW = D.documentElement.clientWidth || A.r;
      tip.style.top = (r.top + 4) + 'px'; if (r.left > (A.l + A.r) / 2) tip.style.right = (fullW - r.left + 8) + 'px'; else tip.style.left = (r.right + 8) + 'px';
      btn.parentNode.appendChild(tip);
      setTimeout(function () { if (tip) tip.style.opacity = 0; }, 3200); setTimeout(function () { if (tip) tip.remove(); tip = null; }, 3600);
    }, 600);
  }
  onReady(function () {
    if (ds.soundButton === 'none') { btn = null; }
    else {
      mkBtn(); slot = findSlot();
      place(1); setTimeout(place, 700, 1); setTimeout(place, 2500); W.addEventListener('resize', function () { place(1); });
      paint();
    }
    title = !!(W.SuisingStart && W.SuisingStart.isOpen && W.SuisingStart.isOpen());
    autoUi();
  });

  /* ---------- 不用寫程式的基本聲音：按鈕、面板開關、提示 ---------- */
  var MAP = [], lastIn = Date.now(), idleN = 0;
  try { var mp = JSON.parse(ds.sfxMap || '{}'), mk; for (mk in mp) { var mv = String(mp[mk]).split(':'); MAP.push(mv.length > 1 ? [mk, mv[0], mv[1]] : [mk, 'tap', mv[0]]); } } catch (e) {}
  var DLG = '[role=dialog],[role=alertdialog],dialog[open],.sheet,.modal,.sa-back', TST = '.toast,.sa-toast,[role=alert]';
  /* 自動的按鈕／面板／提示聲什麼時候加：
     1. 遊戲有自己的 AudioContext（foreign）就整個不加（它自己有一套音效）。data-auto-ui="on"／"off" 可以強制。
     2. 遊戲用 suising:sfx 事件或 SuisingSound.play() 自己配聲音時，照樣加，但「同一下」不重複：
        - 自動的按鈕聲晚一個 tick 才播；這一下點擊裡遊戲自己已經播了聲音，自動的就不播，而且記住這顆按鈕（以後也不播）。
        - 遊戲是在 click（手指放開）才播的：第一次會兩聲都響，之後記住這顆按鈕就只剩遊戲的那一聲。
        - 遊戲剛播過聲音的 0.4 秒內出現的面板／提示，不加自動的 open／toast／close。
     data-sfx-map 和元素上的 data-sfx 是明寫的，永遠照播。 */
  var aware = false, gameAt = -1e9, lastAuto = null, selfEl = typeof WeakSet === 'function' ? new WeakSet() : null, selfSig = {};
  function autoOn() { return ds.autoUi === 'on' || (ds.autoUi !== 'off' && !foreign); }
  function sig(el) { return el.id ? '#' + el.id : el.tagName + '.' + (typeof el.className === 'string' ? el.className.replace(/\s+/g, '.') : ''); }
  function markSelf(el) { try { if (selfEl) selfEl.add(el); selfSig[sig(el)] = 1; } catch (e) {} }
  function isSelf(el) { try { return (selfEl && selfEl.has(el)) || selfSig[sig(el)] === 1; } catch (e) { return false; } }
  function gamePlay(name, opt) {   // 遊戲自己叫的（API 或事件）
    var now = performance.now(); aware = true; gameAt = now;
    if (lastAuto && now - lastAuto.t < 350) { markSelf(lastAuto.el); lastAuto = null; }
    return play(name, opt);
  }
  function mapped(el, kind) {
    for (var i = 0; i < MAP.length; i++) if (MAP[i][1] === kind) { try { var m = el.closest(MAP[i][0]); if (m) return MAP[i][2]; } catch (e) {} }
    return null;
  }
  function onTap(e) {
    var t = e.target; if (!t || !t.closest) return;
    if (t.closest('.sx-btn,.sx-back,.sx-ctl')) return;
    var own = t.closest('[data-sfx]'), name = own ? own.getAttribute('data-sfx') : mapped(t, 'tap');
    if (!name) {
      if (!autoOn()) return;
      var b = t.closest('button,a[href],[role=button],[role=tab],[role=switch],[role=menuitem],summary,select,input[type=checkbox],input[type=radio],input[type=range],label[for]');
      if (!b) return;
      name = b.disabled || b.getAttribute('aria-disabled') === 'true' ? 'deny' : b.matches('[type=submit],.primary,.main,.ss-main,.sa-go,[data-primary]') ? 'confirm' : 'tap';
      if (isSelf(b)) return;                                  // 這顆按鈕遊戲自己會配聲音
      var t0 = performance.now();
      setTimeout(function () {                               // 等這一下點擊的處理都跑完：遊戲自己播了就不重複
        if (gameAt >= t0) { markSelf(b); return; }
        lastAuto = { el: b, t: performance.now() }; play(name);
      }, 0);
      return;
    }
    if (name !== 'off') play(name);
  }
  var seenEl = new WeakMap(), openDlg = [], scanT = 0, scanT2 = 0, mutAt = 0, slowT = 0, dlgs = [], armed = false;
  var SEL = DLG + ',' + TST + ',[data-sfx-appear]' + MAP.filter(function (m) { return m[1] === 'appear'; }).map(function (m) { return ',' + m[0]; }).join('');
  function shown(el) { if (!el.isConnected || (el.checkVisibility && !el.checkVisibility()) || !el.getClientRects().length) return false;   // 收著的面板先用 checkVisibility 擋掉：只看樣式，不用排版
    var r = el.getBoundingClientRect(), cs; var A = area(); if (r.bottom <= A.t + 2 || r.right <= A.l + 2 || r.top >= A.b - 2 || r.left >= A.r - 2) return false; cs = getComputedStyle(el); return cs.visibility !== 'hidden' && +cs.opacity > .05; }
  function scan() {
    var els, i, el, v, was, nm;
    try { els = D.querySelectorAll(SEL); } catch (e) { els = []; }
    dlgs = els;
    for (i = 0; i < els.length; i++) {
      el = els[i]; if (el.closest('.sx-back,.ss-screen,.ss-tut')) continue;   // 自己的面板、開始畫面和教學卡有自己的聲音
      v = shown(el); was = seenEl.get(el); seenEl.set(el, v);
      if (!v || was || !armed) { if (v && !armed && el.matches(DLG) && openDlg.indexOf(el) < 0) openDlg.push(el); continue; }
      nm = el.getAttribute('data-sfx-appear') || mapped(el, 'appear');
      var quietNow = performance.now() - gameAt < 400;         // 遊戲剛剛自己播了聲音：不再疊一個自動的
      if (el.matches(DLG)) { openDlg.push(el); if (!nm && autoOn() && !quietNow) nm = 'open'; }
      else if (!nm && autoOn() && !quietNow && el.matches(TST)) nm = 'toast';
      if (nm && nm !== 'off') play(nm);
    }
    recheck();
    var n0 = openDlg.length; openDlg = openDlg.filter(function (d) { var k = shown(d); if (!k) seenEl.set(d, false); return k; });
    if (openDlg.length < n0 && armed && autoOn() && performance.now() - gameAt >= 400) play('close');
  }
  /* 遊戲玩到一半，畫面每一格都有小東西在動（style、class、冒出來又消失的字）。只有跟面板／提示有關的才馬上去看：
     動到面板自己、面板的外層，或（換 class 時）同一層的兄弟。喇叭浮在遊戲上的時候每一種都要看（要知道有沒有壓到東西）。 */
  function holds(e) { for (var i = 0; i < dlgs.length; i++) if (e.contains(dlgs[i])) return true; return false; }
  function anyIn(nodes) { for (var i = 0; i < nodes.length; i++) { var e = nodes[i]; if (e.nodeType === 1 && (e.matches(SEL) || (e.firstElementChild && e.querySelector(SEL)))) return true; } return false; }
  function touches(list) {
    if (!armed || (btn && !btn.classList.contains('sx-in') && !ds.soundButton && !row[3])) return true;
    try {
      for (var i = 0, m, t, last = null; i < list.length; i++) {
        m = list[i]; t = m.target;
        if (m.type === 'childList') { if (anyIn(m.addedNodes) || anyIn(m.removedNodes) || (t.nodeType === 1 && t.matches(SEL))) return true; }
        else if (m.attributeName === 'style') { if (t !== last && holds(t)) return true; last = t; }
        else if (holds(t.parentNode || t) || t.matches(SEL)) return true;
      }
    } catch (e) { return true; }
    return false;
  }
  function tail() { var left = mutAt + 380 - performance.now(); if (left > 8) { scanT2 = setTimeout(tail, left); return; } calm(function () { scanT2 = 0; scan(); }); }
  /* 量位置排在一格剛畫完的時候：那時版面是算好的，不會逼瀏覽器多排一次版 */
  var chan = typeof MessageChannel === 'function' ? new MessageChannel() : null, calmQ = [];
  if (chan) chan.port1.onmessage = function () { var q = calmQ; calmQ = []; q.forEach(function (f) { f(); }); };
  function calm(f) {
    if (!chan || D.hidden) { f(); return; }
    requestAnimationFrame(function () { calmQ.push(f); if (calmQ.length === 1) chan.port2.postMessage(0); });
  }
  function autoUi() {
    W.addEventListener('pointerdown', onTap, { capture: true, passive: true });
    W.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) onTap(e); }, { capture: true, passive: true });
    scan(); setTimeout(function () { scan(); armed = true; }, 900);
    try {
      new MutationObserver(function (list) {
        if (touches(list)) {                                    // 有動靜後 0.12 秒看一次，最後一次動靜後 0.38 秒再看一次
          mutAt = performance.now();
          if (!scanT) scanT = setTimeout(function () { calm(function () { scanT = 0; scan(); if (!scanT2) scanT2 = setTimeout(tail, M.max(0, mutAt + 380 - performance.now())); }); }, 120);
        } else if (!slowT) slowT = setTimeout(function () { calm(function () { slowT = 0; scan(); }); }, 1000);   // 看起來不相干的：一秒看一次就好
        if (btn && btn.parentNode !== home()) place(1);
      }).observe(D.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden', 'style', 'open', 'aria-hidden'] });
    } catch (e) {}
    var idle = String(ds.idle || '').split(':');
    if (idle[0] && S[idle[0]]) setInterval(function () {
      if (hidden || Date.now() - lastIn < (+idle[1] || 20) * 1000 + idleN * 7000 || idleN >= 4) return;
      idleN++; play(idle[0], { volume: .7 });
    }, 1000);
  }
  /* 站上已經有的事件 */
  D.addEventListener('suising:start', function () { title = false; play('start'); setTimeout(place, 400, 1); });
  D.addEventListener('suising:tutorial-end', function (e) { if (!e.detail || e.detail.completed !== false) play('levelup'); });
  W.addEventListener('suising:reward', function () { setTimeout(play, 300, 'reward'); });
  W.addEventListener('suising:sfx', function (e) { var d = e.detail; if (typeof d === 'string') gamePlay(d); else if (d && d.name) gamePlay(d.name, d); });
  W.addEventListener('suising:music', function (e) { var d = e.detail || {}; if (d.intensity != null) apiI = clamp(d.intensity); if ('track' in d) music(d.track); });

  /* ---------- 對外 ---------- */
  var api = {
    version: 1, key: KEY, game: GAME,
    play: gamePlay,
    music: music,
    intensity: function (x) { if (x == null) return inten; apiI = clamp(x); return apiI; },
    boss: function (on) { return music(on === false ? 'resume' : 'boss'); },
    setSfx: function (on) { turn('sfx', on); },
    setMusic: function (on) { turn('music', on); },
    setSfxVolume: function (v) { set.sfxVol = clamp(v); commit(); },
    setMusicVolume: function (v) { set.musicVol = clamp(v); commit(); },
    setMute: function (on) { set.mute = !!on; commit(); },
    settings: pub,
    openSettings: function () { onReady(openSettings); }, closeSettings: closeSettings,
    renderControls: renderControls,
    onChange: function (f) { subs.push(f); return function () { subs = subs.filter(function (x) { return x !== f; }); }; },
    place: function () { place(1); },
    names: Object.keys(S), tracks: Object.keys(TR),
    ready: new Promise(function (r) { readyRes = r; }),
    /* 測試和試聽頁用的：看內部狀態、離線算出一段聲音 */
    _debug: {
      state: function () { return { ctx: ctx ? ctx.state : 'none', unlocked: unlocked, hidden: hidden, foreign: foreign, aware: aware, ownMusic: ownMusic, track: cur ? cur.n : null, want: want, players: players.length, timer: !!timer, intensity: inten, voices: voices.filter(function (v) { return ctx && !v.x && v.e > ctx.currentTime; }).length, nodes: voices.length, stat: stat, spot: spot, gains: G ? { sfx: G.sfx.gain.value, music: G.mus.gain.value, duck: G.duck.gain.value, filter: G.mf.frequency.value } : null, target: { sfx: sfxG(), music: musG() }, section: cur ? cur.L.id : null, pass: cur ? cur.pass : 0, foreignGains: fgn.map(function (g) { return g.gain.value; }) }; },
      tracks: TR, sounds: S,
      analyser: function () { if (!G) return null; if (!G.an) { G.an = ctx.createAnalyser(); G.an.fftSize = 2048; G.out.connect(G.an); } return G.an; },
      /* kind 'sfx'|'music'、名字、秒數；opt {sr, intensity, raw（不過總音量，量單一聲音的原始大小）, count（同一格連發幾次）} */
      render: function (kind, name, secs, opt) {
        opt = opt || {};
        var sr = opt.sr || 44100, oc = new OAC(1, M.ceil(sr * secs), sr), keep = [ctx, G, voices, inten, cur, players, keyMul, apiI, title];
        try {
          ctx = oc; G = mkGraph(oc, 1); voices = []; keyMul = 1; players = []; title = false;
          if (opt.raw) { G.sfx.gain.value = 1; G.mus.gain.value = 1; G.pre.disconnect(); G.pre.connect(oc.destination); }
          if (opt.sfxVol != null) G.sfx.gain.value = opt.sfxVol * opt.sfxVol;
          if (opt.musicVol != null) G.mus.gain.value = opt.musicVol * opt.musicVol * MGAIN;
          if (kind === 'sfx') {
            var d = S[name], i, c = opt.count || 1;
            for (i = 0; i < c; i++) voices.push(voice(name, d, .3 + i * (opt.gap || 0), {}));   // 從 0.3 秒開始：Chrome 的壓縮器剛建好的前幾十毫秒會把聲音壓小
          } else {
            apiI = opt.intensity == null ? null : opt.intensity; cur = new Player(name); cur.g.gain.setValueAtTime(cur.tr.g || 1, 0); players = [cur]; inten = curI();
            var t = 0; while (t < secs) { t += .25; inten = curI(); sched(M.min(t, secs), t - .25); }
          }
        } finally { ctx = keep[0]; G = keep[1]; voices = keep[2]; inten = keep[3]; cur = keep[4]; players = keep[5]; keyMul = keep[6]; apiI = keep[7]; title = keep[8]; }
        return oc.startRendering().then(function (buf) {
          var x = buf.getChannelData(0), pk = 0, sq = 0, nan = 0, i, a;
          for (i = 0; i < x.length; i++) { a = x[i]; if (a !== a) { nan++; continue; } sq += a * a; a = a < 0 ? -a : a; if (a > pk) pk = a; }
          return { peak: pk, rms: M.sqrt(sq / x.length), nan: nan, data: x, sr: sr };
        });
      }
    }
  };
  if (!AC) readyRes(false);
  W.SuisingSound = api;
})();
