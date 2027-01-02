/* 棉被怪遊樂場：開始畫面與新手教學（每個遊戲共用）。

   遊戲怎麼接（詳見 GAMES.md 第 8 節）：在 <head> 裡、遊戲自己的 script 之前放一行
     <script src="/start.js" data-game="slug" data-title="遊戲名稱" data-tagline="一句話" data-icon="/icons/slug.svg" data-tutorial="#tutorial-data"></script>
   進頁面會先蓋一張開始畫面：圖示、名稱、一句話、「新手教學」和「直接開始玩」兩顆大按鈕、登入按鈕（有 account.js 時）、「回首頁」。
   玩過的人看到的是「繼續玩」（主要）和「新手教學」（次要）。按了之後畫面收起來，並發出 DOM 事件 suising:start，
   detail 是 { game, mode:'tutorial'|'play', first:boolean }。

   新手教學有兩種：
   1. 不用寫程式：把步驟寫成 JSON（<script type="application/json" id="tutorial-data"> 或 data-steps），
      每一步 { text, image?, target?, action? }。有 target（CSS 選擇器）就把那個東西打亮；action:'tap' 表示玩家要真的點它才會往下。
   2. 遊戲自己帶教學關：data-tutorial="game"，遊戲聽 suising:start，mode 是 'tutorial' 時跑自己的教學，
      用 SuisingStart.say(文字, {target, action}) 顯示說明卡，結束時呼叫 SuisingStart.done()。

   屬性：data-game（必填）、data-title、data-tagline、data-icon（本站路徑）、data-tutorial（'#id' 或 'game'）、data-steps（JSON）、
        data-save（存檔的 localStorage key，逗號分隔；有存檔就當作玩過。沒寫會去讀 account.js 那一行的 data-keys）、
        data-time（教學大概多久，例如「30 秒」）、data-hold（'橫式' 時直拿會提醒轉橫）、data-skip-if（網址有這些參數就不顯示，例如邀請連結 'room'）。
   這支程式不碰遊戲存檔，只寫自己的 key：suising-start:<slug>。 */
(function () {
  'use strict';
  if (window.SuisingStart) return;

  var tag = document.currentScript, ds = (tag && tag.dataset) || {};
  var GAME = String(ds.game || '');
  var FLAG = 'suising-start:' + (GAME || location.pathname);
  var FONT = '"Chiron GoRound TC","Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif';
  var doc = document, root = doc.documentElement;

  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  function el(t, cls, text) { var e = doc.createElement(t); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function onReady(f) { if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', f); else f(); }
  function emit(name, detail) {
    var ev; try { ev = new CustomEvent(name, { detail: detail, bubbles: true, cancelable: true }); } catch (e) { ev = doc.createEvent('CustomEvent'); ev.initCustomEvent(name, true, true, detail); }
    doc.dispatchEvent(ev); return ev;
  }

  /* ---------- 玩過了沒：自己的旗標，或遊戲的存檔已經在 ---------- */
  function readFlag() { try { return JSON.parse(lsGet(FLAG) || 'null') || {}; } catch (e) { return {}; } }
  function writeFlag(patch) { var f = readFlag(); for (var k in patch) f[k] = patch[k]; lsSet(FLAG, JSON.stringify(f)); }
  function saveKeys() {
    var s = ds.save;
    if (!s) { var a = doc.querySelector('script[src*="account.js"][data-keys]'); s = a ? a.getAttribute('data-keys') : ''; }
    var keys = String(s || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
    if (!keys.length) { try { var learned = JSON.parse(lsGet('suising-keys:' + GAME) || '[]'); if (Array.isArray(learned)) keys = learned.filter(function (k) { return typeof k === 'string'; }); } catch (e) {} }   // account.js 自動模式記下來的 key
    return keys;
  }
  function hasSave() {
    var keys = saveKeys();
    try {
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (k.charAt(k.length - 1) !== '*') { if (window.localStorage.getItem(k) != null) return true; continue; }
        var pre = k.slice(0, -1);
        for (var j = 0; j < window.localStorage.length; j++) { var n = window.localStorage.key(j); if (n && n.indexOf(pre) === 0 && n.indexOf('suising-') !== 0) return true; }
      }
    } catch (e) {}
    return false;
  }
  var returning = !!readFlag().seen || hasSave();

  /* ---------- 樣式（新的框線規則：虛線只留給角色和圖示；會按的東西一律實線＋底下一條平的影子） ---------- */
  var css = doc.createElement('style');
  css.textContent = [
    'html.ss-cover::before{content:"";position:fixed;inset:0;z-index:45;background:#F8EFDF}',
    'html.ss-open #sa-home,html.ss-open .sa-float{visibility:hidden}',
    'html.ss-open #sn-bar #sa-home{visibility:visible}',     // 導覽列上的「首頁」在開始畫面開著時照樣看得到、按得到
    '.ss-screen,.ss-screen *,.ss-tut,.ss-tut *{box-sizing:border-box;margin:0}',
    '.ss-screen{position:fixed;inset:0;z-index:45;display:flex;flex-direction:column;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
    '  padding:calc(10px + env(safe-area-inset-top,0px)) calc(16px + env(safe-area-inset-right,0px)) calc(14px + env(safe-area-inset-bottom,0px)) calc(16px + env(safe-area-inset-left,0px));',
    '  background-color:#F8EFDF;background-image:repeating-linear-gradient(45deg,rgba(90,58,46,.055) 0 1.5px,transparent 1.5px 34px),repeating-linear-gradient(-45deg,rgba(90,58,46,.055) 0 1.5px,transparent 1.5px 34px);',
    '  color:#5A3A2E;font-family:' + FONT + ';font-size:16px;line-height:1.5;-webkit-font-smoothing:antialiased;text-align:center;transition:opacity .18s ease-out,transform .18s ease-out}',
    '.ss-screen *{touch-action:manipulation}',
    '.ss-screen.ss-out{opacity:0;transform:scale(1.03);pointer-events:none}',
    '.ss-screen:focus{outline:none}',
    '.ss-top{flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:44px}',
    '.ss-home{display:inline-flex;align-items:center;gap:4px;min-height:44px;padding:0 10px 0 2px;color:#5A3A2E;font-weight:700;font-size:14px;text-decoration:none;border-radius:999px;white-space:nowrap}',
    '.ss-home svg{width:18px;height:18px;fill:none;stroke:#5A3A2E;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}',
    '.ss-chip{position:relative;font:inherit;font-weight:900;font-size:13px;line-height:1.2;min-height:34px;padding:0 14px;border-radius:999px;border:2px solid #5A3A2E;background:#F6CE6B;color:#5A3A2E;cursor:pointer;white-space:nowrap;max-width:62vw;overflow:hidden;text-overflow:ellipsis}',
    '.ss-chip::after{content:"";position:absolute;inset:-7px -4px}',
    '.ss-chip.in{background:#FFF9EE;border-color:transparent;box-shadow:0 2px 0 rgba(90,58,46,.14)}',
    '.ss-chip[hidden]{display:none}',
    '.ss-mid{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(18px,4.5vh,36px);width:100%;max-width:420px;margin:0 auto}',
    '.ss-hero{display:flex;flex-direction:column;align-items:center;gap:14px;min-width:0;max-width:100%}',
    '.ss-icon{flex:0 0 auto;width:clamp(96px,32vw,132px);aspect-ratio:1;border-radius:24%;overflow:hidden;box-shadow:0 5px 0 rgba(90,58,46,.18);background:#F6A6B5;display:flex;align-items:center;justify-content:center;animation:ss-bob 3.4s ease-in-out infinite}',
    '.ss-icon img,.ss-icon svg{width:100%;height:100%;display:block}',
    '@keyframes ss-bob{50%{transform:translateY(-4px) scale(1.02,.98)}}',
    '.ss-title{font-size:clamp(28px,8.6vw,38px);font-weight:900;line-height:1.15;text-wrap:balance;overflow-wrap:anywhere}',
    '.ss-tag{font-size:15px;font-weight:700;color:#A08876;margin-top:6px;text-wrap:balance;max-width:22em}',
    '.ss-acts{display:flex;flex-direction:column;align-items:stretch;gap:14px;width:100%;max-width:320px}',
    '.ss-btn{position:relative;font:inherit;font-weight:900;font-size:18px;line-height:1.2;min-height:56px;padding:8px 20px;border-radius:999px;border:2px solid #5A3A2E;background:#FFF9EE;color:#5A3A2E;cursor:pointer;box-shadow:0 4px 0 rgba(90,58,46,.22);transition:transform .08s,box-shadow .08s;display:flex;align-items:center;justify-content:center;gap:8px}',
    '.ss-btn small{font-size:12px;font-weight:700;opacity:.75}',
    '.ss-btn.ss-main{background:#F6CE6B;box-shadow:0 4px 0 #5A3A2E;min-height:60px;font-size:20px}',
    '.ss-btn:active{transform:translateY(3px);box-shadow:0 1px 0 #5A3A2E}',
    '.ss-btn.ss-low{min-height:48px;font-size:16px}',
    '.ss-home:focus-visible,.ss-chip:focus-visible,.ss-btn:focus-visible,.ss-next:focus-visible,.ss-skip:focus-visible{outline:3px solid #5A3A2E;outline-offset:3px}',
    '.ss-foot{flex:0 0 auto;font-size:12px;font-weight:700;color:#A08876;min-height:18px}',
    '.ss-turn{display:inline-block;background:#5A3A2E;color:#FFF9EE;border-radius:999px;padding:3px 12px;font-size:12px;font-weight:700;margin-bottom:6px}',
    '@media (orientation:landscape) and (max-height:520px){',
    '  .ss-mid{flex-direction:row;max-width:760px;gap:clamp(20px,5vw,48px)}',
    '  .ss-hero{flex:1 1 0;flex-direction:row;text-align:left;gap:16px;justify-content:flex-end}',
    '  .ss-icon{width:clamp(84px,24vh,112px)}',
    '  .ss-title{font-size:clamp(24px,7.5vh,32px)}',
    '  .ss-tag{font-size:14px;max-width:16em}',
    '  .ss-acts{flex:1 1 0;max-width:300px;gap:12px}',
    '  .ss-btn{min-height:50px}.ss-btn.ss-main{min-height:54px}',
    '}',
    /* 教學：四塊透明擋板圍出一個洞，洞裡的東西可以點；說明卡是一張補丁 */
    '.ss-tut{position:fixed;inset:0;z-index:45;pointer-events:none;font-family:' + FONT + ';color:#5A3A2E;line-height:1.5;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}',
    '.ss-tut[hidden]{display:none}',
    '.ss-blk{position:fixed;pointer-events:auto;touch-action:none}',
    '.ss-ring{position:fixed;pointer-events:none;border-radius:18px;box-shadow:0 0 0 200vmax rgba(60,36,26,.5);transition:top .18s,left .18s,width .18s,height .18s}',
    '.ss-ring::after{content:"";position:absolute;inset:-4px;border:4px solid #F6CE6B;border-radius:inherit;animation:ss-pulse 1.1s ease-in-out infinite}',
    '.ss-ring.ss-look::after{animation:none;border-color:#FFF9EE;border-width:3px}',
    '@keyframes ss-pulse{50%{inset:-10px;opacity:.55}}',
    '.ss-tut.ss-nohole .ss-ring{top:50%!important;left:50%!important;width:0!important;height:0!important}',
    '.ss-tut.ss-nohole .ss-ring::after{display:none}',
    '.ss-coach{position:fixed;pointer-events:auto;width:min(360px,calc(100vw - 32px));background:#FFF9EE;border-radius:20px;padding:14px 14px 12px;box-shadow:0 5px 0 rgba(60,36,26,.35);display:flex;flex-direction:column;gap:10px;text-align:left;touch-action:manipulation;transition:top .18s,left .18s}',
    '.ss-coach *{touch-action:manipulation}',
    '.ss-coach-row{display:flex;gap:10px;align-items:flex-start}',
    '.ss-face{flex:0 0 44px;width:44px;height:38px;margin-top:1px}',
    '.ss-text{flex:1;min-width:0;font-size:16px;font-weight:700;line-height:1.5;overflow-wrap:anywhere;white-space:pre-line}',
    '.ss-img{width:100%;max-height:30vh;object-fit:contain;border-radius:12px;background:#F8EFDF}',
    '.ss-coach-foot{display:flex;align-items:center;gap:10px;min-height:44px}',
    '.ss-skip{font:inherit;font-size:13px;font-weight:700;color:#A08876;background:none;border:0;padding:0 6px 0 2px;min-height:44px;cursor:pointer;text-decoration:underline;text-underline-offset:3px}',
    '.ss-dots{flex:1;display:flex;gap:5px;justify-content:center;align-items:center}',
    '.ss-dots i{width:7px;height:7px;border-radius:50%;background:rgba(90,58,46,.2)}',
    '.ss-dots i.on{background:#5A3A2E;width:16px;border-radius:4px}',
    '.ss-next{font:inherit;font-weight:900;font-size:15px;min-height:42px;padding:0 20px;border-radius:999px;border:2px solid #5A3A2E;background:#F6CE6B;color:#5A3A2E;cursor:pointer;box-shadow:0 3px 0 #5A3A2E;white-space:nowrap;transition:transform .08s,box-shadow .08s}',
    '.ss-next:active{transform:translateY(2px);box-shadow:0 1px 0 #5A3A2E}',
    '.ss-do{font-size:14px;font-weight:900;white-space:nowrap;display:inline-flex;align-items:center;gap:7px;padding-right:4px}',
    '.ss-do::before{content:"";width:12px;height:12px;border-radius:50%;border:3px solid #F6CE6B;box-shadow:0 0 0 2px #5A3A2E;animation:ss-blink 1.1s ease-in-out infinite}',
    '@keyframes ss-blink{50%{transform:scale(.7)}}',
    '.ss-next[hidden],.ss-do[hidden],.ss-skip[hidden],.ss-img[hidden]{display:none}',
    '@media not all{.ss-icon,.ss-ring::after,.ss-do::before{animation:none}.ss-screen,.ss-ring,.ss-coach{transition:none}}'
  ].join('\n');
  (doc.head || root).appendChild(css);

  /* ---------- 狀態與對外介面 ---------- */
  var resolveReady, screen = null, opened = false, lastFocus = null;
  var api = {
    game: GAME, mode: null, first: !returning,
    ready: new Promise(function (r) { resolveReady = r; }),
    show: function () { onReady(openScreen); },
    tutorial: function () { choose('tutorial'); },
    say: say, done: done,
    isOpen: function () { return opened; },
    inTutorial: function () { return !!tut.on; }
  };
  window.SuisingStart = api;

  /* ---------- 開始畫面 ---------- */
  var FACE = '<svg class="ss-face" viewBox="0 0 64 56" aria-hidden="true"><path d="M8 50C3 50 3 42 7 34C12 18 22 10 32 10C42 10 52 18 57 34C61 42 61 50 56 50Z" fill="#F6A6B5"/><path d="M8 50C3 50 3 42 7 34C12 18 22 10 32 10C42 10 52 18 57 34C61 42 61 50 56 50Z" fill="none" stroke="#5A3A2E" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="4.5 4.5"/><path d="M19 34q4 4 8 0M37 34q4 4 8 0" fill="none" stroke="#5A3A2E" stroke-width="2.4" stroke-linecap="round"/><circle cx="32" cy="41" r="1.8" fill="#5A3A2E"/></svg>';
  function iconInto(box) {
    var src = String(ds.icon || '');
    if (/^\/[A-Za-z0-9_\-./]+\.(svg|png|webp|jpg)$/.test(src) && src.indexOf('..') < 0) {
      var im = el('img'); im.alt = ''; im.draggable = false; im.onerror = function () { box.innerHTML = FACE.replace('class="ss-face"', ''); }; im.src = src; box.appendChild(im);
    } else box.innerHTML = FACE.replace('class="ss-face"', '');
  }
  function hasTutorial() { return !!(ds.tutorial || ds.steps); }
  function build() {
    var s = el('div', 'ss-screen'); s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true'); s.setAttribute('aria-labelledby', 'ss-title'); s.id = 'ss-screen';
    var top = el('div', 'ss-top');
    var home = el('a', 'ss-home'); home.href = '/'; home.id = 'ss-home';
    home.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg>'; home.appendChild(el('span', null, '回首頁'));
    var chip = el('button', 'ss-chip'); chip.type = 'button'; chip.id = 'ss-chip'; chip.hidden = true;
    chip.addEventListener('click', function () { if (window.SuisingAccount) window.SuisingAccount.open(); });
    top.appendChild(home); top.appendChild(chip);
    /* 有上方導覽列（nav.js）時，「首頁」和登入按鈕都在導覽列上、開始畫面開著也看得到：這一排就不放了（也不會被 Tab 走到） */
    var hasNav = root.classList.contains('sn-on');

    var mid = el('div', 'ss-mid'), hero = el('div', 'ss-hero'), icon = el('span', 'ss-icon'), words = el('div');
    iconInto(icon);
    var h = el('h1', 'ss-title', String(ds.title || doc.title || '棉被怪遊樂場')); h.id = 'ss-title';
    words.appendChild(h); if (ds.tagline) words.appendChild(el('p', 'ss-tag', String(ds.tagline)));
    hero.appendChild(icon); hero.appendChild(words);

    var acts = el('div', 'ss-acts'); acts.id = 'ss-acts';
    mid.appendChild(hero); mid.appendChild(acts);
    var foot = el('div', 'ss-foot'); foot.id = 'ss-foot';
    if (!hasNav) s.appendChild(top); s.appendChild(mid); s.appendChild(foot);

    /* 這張畫面自己的防放大：只擋兩指觸碰（捏合）；連點兩下放大已經由 touch-action 關掉了。
       touchend 不往外傳：有些遊戲還留著舊版「350ms 內第二次 touchend 就 preventDefault」那一層，會把這裡按鈕的連續點擊吃掉。 */
    guardTouch(s);
    return s;
  }
  function guardTouch(node) {
    ['touchstart', 'touchmove'].forEach(function (t) { node.addEventListener(t, function (e) { if (e.touches.length > 1) e.preventDefault(); }, { passive: false }); });
    node.addEventListener('touchend', function (e) { e.stopPropagation(); });
  }
  function fillActs() {
    var acts = screen.querySelector('#ss-acts'); acts.textContent = '';
    var tutBtn = null, playBtn = el('button', 'ss-btn', returning ? '繼續玩' : '直接開始玩'); playBtn.type = 'button'; playBtn.id = 'ss-play';
    playBtn.addEventListener('click', function () { choose('play'); });
    if (hasTutorial()) {
      tutBtn = el('button', 'ss-btn', '新手教學'); tutBtn.type = 'button'; tutBtn.id = 'ss-tutorial';
      if (ds.time) tutBtn.appendChild(el('small', null, '約 ' + ds.time));
      tutBtn.addEventListener('click', function () { choose('tutorial'); });
    }
    if (returning || !tutBtn) { playBtn.className = 'ss-btn ss-main'; acts.appendChild(playBtn); if (tutBtn) { tutBtn.className = 'ss-btn ss-low'; acts.appendChild(tutBtn); } }
    else { tutBtn.className = 'ss-btn ss-main'; acts.appendChild(tutBtn); acts.appendChild(playBtn); }
    var foot = screen.querySelector('#ss-foot'); foot.textContent = '';
    if (ds.hold === '橫式' && window.innerHeight > window.innerWidth) foot.appendChild(el('span', 'ss-turn', '這款要把手機轉橫著玩'));
    foot.appendChild(el('div', null, returning ? '歡迎回來。牠還在睡。' : '不登入也能玩，進度存在這台裝置。'));
  }
  function syncChip() {
    if (!screen) return;
    var chip = screen.querySelector('#ss-chip'), A = window.SuisingAccount;
    if (!A || !chip) return;
    if (!syncChip.bound) {
      syncChip.bound = true;
      A.ready.then(function (ok) { syncChip.ok = !!ok; syncChip(); });
      A.onChange(function () { syncChip(); });
    }
    if (!syncChip.ok) return;
    var u = A.user();
    chip.hidden = false; chip.className = 'ss-chip' + (u ? ' in' : '');
    chip.textContent = u ? '已保存 · ' + (u.name || '帳號') : '登入保存進度';
  }
  function watchAccount() {   // account.js 可能比這支晚載入（有的遊戲是動態插入的）：等一下它
    var n = 0, t = setInterval(function () { if (window.SuisingAccount || ++n > 40) { clearInterval(t); syncChip(); } }, 150);
    syncChip();
  }
  function sheetOpen() { var b = doc.querySelector('.sa-back'); return !!(b && !b.hidden) || !!doc.querySelector('.sx-back'); }   // 帳號面板或聲音面板開著：鍵盤交給它
  function navBar() { return root.classList.contains('sn-on') ? doc.getElementById('sn-bar') : null; }
  function focusables() {   // Tab 的順序：導覽列（首頁、喇叭、登入）→ 開始畫面的按鈕
    if (!screen) return [];
    var nb = navBar(), list = nb ? Array.prototype.slice.call(nb.querySelectorAll('a[href],button:not([hidden])')) : [];
    return list.concat(Array.prototype.slice.call(screen.querySelectorAll('a[href],button:not([hidden])')));
  }

  function openScreen() {
    if (opened) return;
    if (tut.on) endTutorial(false, true);
    opened = true; api.mode = null;
    if (!screen) screen = build();
    fillActs();
    screen.classList.remove('ss-out');
    lastFocus = doc.activeElement;
    doc.body.appendChild(screen);
    root.classList.add('ss-open'); root.classList.remove('ss-cover');
    watchAccount();
    /* 焦點放在畫面本身（不畫外框）；Enter 等於按主要按鈕，Tab 才會走到按鈕上 */
    screen.tabIndex = -1; try { screen.focus({ preventScroll: true }); } catch (e) {}
  }
  function choose(mode) {
    if (mode === 'tutorial' && !hasTutorial()) mode = 'play';
    var first = !returning;
    writeFlag({ seen: 1, at: Date.now() }); returning = true;
    api.mode = mode; api.first = first;
    if (opened) {
      opened = false; root.classList.remove('ss-open');
      var s = screen; s.classList.add('ss-out');
      setTimeout(function () { if (!opened && s.parentNode) s.parentNode.removeChild(s); }, 200);
      try { if (lastFocus && lastFocus.focus && lastFocus !== doc.body) lastFocus.focus({ preventScroll: true }); else if (doc.activeElement) doc.activeElement.blur(); } catch (e) {}
    }
    root.classList.remove('ss-cover', 'ss-open');   // 沒打開過畫面就直接開始（自動模式讓位、網址參數）時也要拿掉，不然浮動按鈕會一直被藏著
    var detail = { game: GAME, mode: mode, first: first };
    /* 事件在點擊的處理函式裡同步發出：遊戲可以在這裡啟動音效（AudioContext.resume）。 */
    var ev = emit('suising:start', detail);
    resolveReady(detail);
    if (mode === 'tutorial' && ds.tutorial !== 'game' && !ev.defaultPrevented) runSlides();
  }

  /* 開始畫面開著的時候：鍵盤不會漏到遊戲、Tab 只在畫面裡繞、Esc 沒有作用（帳號面板開著時交給它）。 */
  window.addEventListener('keydown', function (e) {
    if (!opened || sheetOpen()) return;
    var inside = screen && (screen.contains(e.target) || !!(e.target && e.target.closest && e.target.closest('#sn-bar')));
    if (e.key === 'Tab') {
      var f = focusables(); if (!f.length) return;
      var i = f.indexOf(doc.activeElement);
      e.preventDefault(); e.stopPropagation();
      f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
      return;
    }
    if (e.key === 'Enter' && doc.activeElement === screen) { e.preventDefault(); e.stopPropagation(); var mb = screen.querySelector('.ss-main'); if (mb) mb.click(); return; }
    e.stopPropagation();                                   // 不往下傳：遊戲掛在 document 上的快捷鍵收不到（按鈕本身的 Enter／空白鍵照樣有效）
    if (e.key === 'Escape' || !inside) e.preventDefault();
  }, true);
  ['keyup', 'keypress'].forEach(function (t) { window.addEventListener(t, function (e) { if (opened && !sheetOpen()) e.stopPropagation(); }, true); });
  doc.addEventListener('focusin', function (e) {
    if (!opened || !screen || screen.contains(e.target)) return;
    if (e.target.closest && e.target.closest('.sa-back,.sa-toast,#sn-bar,.sx-back')) return;
    try { screen.focus({ preventScroll: true }); } catch (x) {}
  });
  /* 保險：萬一有東西疊在開始畫面上面（遊戲自己的浮層 z-index 很高），指標事件也不讓它收到。 */
  ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'touchstart'].forEach(function (t) {
    window.addEventListener(t, function (e) {
      if (!opened || !screen || screen.contains(e.target)) return;
      if (e.target.closest && e.target.closest('.sa-back,.sa-toast,#credential_picker_container,#sn-bar,.sx-back')) return;   // 帳號面板、導覽列（首頁／喇叭／登入）、聲音面板照常能按
      e.stopPropagation(); if (t === 'click' && e.cancelable) e.preventDefault();
    }, true);
  });

  /* ---------- 新手教學：說明卡＋打亮 ---------- */
  var tut = { on: false, node: null, cur: null, raf: 0, manual: false, shownAt: 0 };
  function buildTut() {
    var t = el('div', 'ss-tut'); t.id = 'ss-tut'; t.hidden = true;
    tut.blk = [];
    for (var i = 0; i < 5; i++) { var b = el('div', 'ss-blk'); t.appendChild(b); tut.blk.push(b); }
    tut.ring = el('div', 'ss-ring'); t.appendChild(tut.ring);
    var c = el('div', 'ss-coach'); c.id = 'ss-coach'; c.setAttribute('role', 'dialog'); c.setAttribute('aria-label', '新手教學');
    var row = el('div', 'ss-coach-row'); row.innerHTML = FACE;
    tut.text = el('p', 'ss-text'); tut.text.id = 'ss-text'; tut.text.setAttribute('aria-live', 'polite'); row.appendChild(tut.text);
    tut.img = el('img', 'ss-img'); tut.img.alt = ''; tut.img.hidden = true;
    var foot = el('div', 'ss-coach-foot');
    tut.skip = el('button', 'ss-skip', '跳過教學'); tut.skip.type = 'button'; tut.skip.id = 'ss-skip';
    tut.dots = el('div', 'ss-dots');
    tut.next = el('button', 'ss-next', '下一步'); tut.next.type = 'button'; tut.next.id = 'ss-next';
    tut.doit = el('span', 'ss-do', '點亮起來的地方'); tut.doit.id = 'ss-do';
    foot.appendChild(tut.skip); foot.appendChild(tut.dots); foot.appendChild(tut.next); foot.appendChild(tut.doit);
    c.appendChild(row); c.appendChild(tut.img); c.appendChild(foot); t.appendChild(c);
    tut.coach = c; tut.node = t;
    tut.next.addEventListener('click', function () { settle('next'); });
    tut.skip.addEventListener('click', function () { settle('skip'); endTutorial(false); });
    tut.blk.forEach(function (b) { ['pointerdown', 'click'].forEach(function (ev) { b.addEventListener(ev, function (e) { e.preventDefault(); e.stopPropagation(); }); }); });
    guardTouch(t);
    /* 教學中 Esc 也不做事；Tab 不特別攔（遊戲可能需要鍵盤）。 */
  }
  function settle(v) { var c = tut.cur; if (c && c.resolve) { var r = c.resolve; c.resolve = null; r(v); } }
  function findTarget(sel) { if (!sel) return null; if (typeof sel !== 'string') return sel.nodeType === 1 ? sel : null; try { return doc.querySelector(sel); } catch (e) { return null; } }
  /* 目標實際看得到的範圍：被會捲的清單裁掉的部分不算（洞只開在看得到的地方） */
  /* 遊戲區在視窗裡的範圍（視窗座標）。教學的洞、擋板、說明卡都是 position:fixed＋行內的 left/top（視窗座標），目標也是用 getBoundingClientRect() 量的，
     所以全部用視窗座標算。有上方導覽列（nav.js）時 innerWidth／innerHeight 是「扣掉導覽列之後」的大小，要自己把導覽列那一邊加回來：
     擋板只蓋遊戲區（蓋到最下面，不會漏一條），說明卡不會放到導覽列上。沒有導覽列時就是 (0,0)～(innerWidth,innerHeight)。 */
  function area() {
    var nv = window.SuisingNav, i = nv && nv.mode !== 'off' && nv.insets ? nv.insets() : null, l = i ? i.left : 0, t = i ? i.top : 0;
    return { l: l, t: t, r: l + window.innerWidth, b: t + window.innerHeight };
  }
  function visibleRect(t) {
    var b = t.getBoundingClientRect(), r = { left: b.left, top: b.top, right: b.right, bottom: b.bottom, full: true };
    for (var p = t.parentElement; p && p !== doc.body && p !== root; p = p.parentElement) {
      var cs = getComputedStyle(p); if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      var c = p.getBoundingClientRect();
      if (c.left > r.left + 1 || c.top > r.top + 1 || c.right < r.right - 1 || c.bottom < r.bottom - 1) r.full = false;
      r.left = Math.max(r.left, c.left); r.top = Math.max(r.top, c.top); r.right = Math.min(r.right, c.right); r.bottom = Math.min(r.bottom, c.bottom);
    }
    var A = area();
    if (r.left < A.l || r.top < A.t || r.right > A.r || r.bottom > A.b) r.full = false;
    r.width = r.right - r.left; r.height = r.bottom - r.top;
    return r;
  }
  function px(n) { return Math.round(n) + 'px'; }
  /* 教學開著時每一格都會跑：和上一格一樣的就不寫，版面才不會每一格重排 */
  function setBox(n, l, t, w, h) {
    l = Math.round(l); t = Math.round(t); w = Math.round(Math.max(0, w)); h = Math.round(Math.max(0, h)); var o = n.__b;
    if (o && o[0] === l && o[1] === t && o[2] === w && o[3] === h) return;
    n.__b = [l, t, w, h]; n.style.left = l + 'px'; n.style.top = t + 'px'; n.style.width = w + 'px'; n.style.height = h + 'px';
  }
  function hide(n, v) { if (n.hidden !== v) n.hidden = v; }
  function setSt(n, k, v) { var c = n.__s || (n.__s = {}); if (c[k] !== v) { c[k] = v; n.style[k] = v; } }
  function layout() {
    tut.raf = 0; if (!tut.on || !tut.cur) return;
    var c = tut.cur, A = area(), vw = A.r, vh = A.b, target = findTarget(c.target), r = null;   // vw／vh：遊戲區的右緣和下緣（視窗座標）
    if (target) { var b = visibleRect(target); if (b.width > 0 && b.height > 0) r = b; }
    var pass = (c.action === 'tap' || c.action === 'free') && r && Date.now() - tut.shownAt > 400;
    /* 目標不在了（遊戲重畫、選擇器寫錯）：不要把玩家卡住，改成一般的「下一步」。 */
    var stuck = !r && c.action === 'tap' && Date.now() - tut.shownAt > 900;
    hide(tut.next, !(c.action === 'next' || stuck)); hide(tut.doit, !((c.action === 'tap' && !stuck) || (c.action === 'free' && c.hint && r)));
    tut.node.classList.toggle('ss-nohole', !r);
    var cw = tut.coach.offsetWidth, ch = tut.coach.offsetHeight, G = 16, x, y;
    if (!r) {
      setBox(tut.blk[0], A.l, A.t, vw - A.l, vh - A.t); for (var i = 1; i < 5; i++) setBox(tut.blk[i], 0, 0, 0, 0);
      x = A.l + (vw - A.l - cw) / 2; y = c.at === 'top' ? A.t + G + 44 : c.at === 'bottom' ? vh - ch - G - 8 : A.t + (vh - A.t - ch) / 2;
    } else {
      var pad = c.pad == null ? 6 : c.pad;
      var L = Math.max(A.l, r.left - pad), T = Math.max(A.t, r.top - pad), R = Math.min(vw, r.right + pad), B = Math.min(vh, r.bottom + pad);
      setBox(tut.ring, L, T, R - L, B - T);
      var rad = parseFloat(getComputedStyle(target).borderTopLeftRadius) || 0;
      setSt(tut.ring, 'borderRadius', px(Math.min(Math.max(rad + pad, 12), (B - T) / 2 + 2)));
      tut.ring.classList.toggle('ss-look', c.action === 'next');
      setBox(tut.blk[0], A.l, A.t, vw - A.l, T - A.t); setBox(tut.blk[1], A.l, B, vw - A.l, vh - B); setBox(tut.blk[2], A.l, T, L - A.l, B - T); setBox(tut.blk[3], R, T, vw - R, B - T);
      if (pass) setBox(tut.blk[4], 0, 0, 0, 0); else setBox(tut.blk[4], L, T, R - L, B - T);
      var gap = 14, below = vh - B, above = T - A.t, right = vw - R, left = L - A.l;
      x = Math.min(Math.max(A.l + G, (L + R) / 2 - cw / 2), vw - cw - G);
      if (below >= ch + gap + G) y = B + gap;
      else if (above >= ch + gap + G) y = T - gap - ch;
      else if (right >= cw + gap + G) { x = R + gap; y = Math.min(Math.max(A.t + G, (T + B) / 2 - ch / 2), vh - ch - G); }
      else if (left >= cw + gap + G) { x = L - gap - cw; y = Math.min(Math.max(A.t + G, (T + B) / 2 - ch / 2), vh - ch - G); }
      else y = below >= above ? vh - ch - G : A.t + G;   // 四邊都放不下：貼著比較空的那一邊（會蓋到一點目標，但蓋不到中心）
    }
    setSt(tut.coach, 'left', px(x)); setSt(tut.coach, 'top', px(Math.max(A.t + 8, y)));
    tut.raf = requestAnimationFrame(layout);
  }
  function startTutLayer() {
    if (!tut.node) buildTut();
    if (!tut.node.parentNode) doc.body.appendChild(tut.node);
    tut.node.hidden = false; tut.on = true; root.classList.add('ss-tutoring');
  }
  function showStep(step) {
    startTutLayer();
    settle('replaced');
    var prev = tut.cur, c = {
      text: String(step.text == null ? '' : step.text), target: step.target || null,
      action: step.action === 'tap' || step.action === 'free' ? step.action : 'next',
      pad: typeof step.pad === 'number' ? step.pad : null, at: step.at || null, hint: step.hint ? String(step.hint) : '', resolve: null
    };
    if (!c.target && c.action !== 'next') c.action = 'next';
    tut.cur = c;
    tut.text.textContent = c.text;
    var img = typeof step.image === 'string' && /^\/[A-Za-z0-9_\-./]+\.(svg|png|webp|jpg|gif)$/.test(step.image) && step.image.indexOf('..') < 0 ? step.image : '';
    tut.img.hidden = !img; if (img) tut.img.src = img; else tut.img.removeAttribute('src');
    tut.next.textContent = step.button ? String(step.button) : (step.last ? '開始玩' : '下一步');
    if (step.hint) tut.doit.textContent = String(step.hint); else tut.doit.textContent = '點亮起來的地方';
    tut.skip.hidden = step.skip === false;
    tut.dots.textContent = '';
    if (step.of > 1) for (var i = 1; i <= step.of; i++) { var d = el('i'); if (i === step.step) d.className = 'on'; tut.dots.appendChild(d); }
    /* 同一個目標只是換字（例如「還要戳 3 下」）：不重新計時，洞不用再鎖 0.4 秒 */
    if (!(prev && prev.target === c.target && prev.action === c.action && c.action === 'free')) tut.shownAt = Date.now();
    var t = findTarget(c.target);
    if (t && t.scrollIntoView && step.scroll !== false) {   // 只有目標不在畫面裡（例如在會捲的清單下面）才捲
      if (!visibleRect(t).full) { try { t.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (e) {} }
    }
    if (!tut.raf) tut.raf = requestAnimationFrame(layout);
    if (c.action === 'next') setTimeout(function () { if (tut.cur === c && !tut.next.hidden) try { tut.next.focus({ preventScroll: true }); } catch (e) {} }, 60);
    return new Promise(function (res) { c.resolve = res; });
  }
  /* 玩家點了洞裡的東西：action 是 'tap' 的那一步就往下。等遊戲自己先處理完（click 之後，或 pointerup 後 250ms）。 */
  var tapT = 0;
  function onTargetEvent(e) {
    var c = tut.cur; if (!tut.on || !c || c.action !== 'tap' || !c.resolve) return;
    var t = findTarget(c.target); if (!t || !(t === e.target || t.contains(e.target))) return;
    if (Date.now() - tut.shownAt < 400) return;
    clearTimeout(tapT);
    tapT = setTimeout(function () { if (tut.cur === c) settle('tap'); }, e.type === 'click' ? 0 : 250);
  }
  doc.addEventListener('click', onTargetEvent, true);
  doc.addEventListener('pointerup', onTargetEvent, true);

  function endTutorial(completed, quiet) {
    if (!tut.on) return;
    tut.on = false; tut.manual = false; settle(completed ? 'done' : 'skip'); tut.cur = null;
    if (tut.raf) { cancelAnimationFrame(tut.raf); tut.raf = 0; }
    if (tut.node) tut.node.hidden = true;
    root.classList.remove('ss-tutoring');
    if (completed) writeFlag({ tut: 1 });
    if (!quiet) emit('suising:tutorial-end', { game: GAME, completed: !!completed });
  }
  /* 給遊戲用：顯示一張說明卡。回傳 Promise：'next'（按了下一步）、'tap'（點了目標）、'skip'（跳過）、'replaced'（被下一張取代）、'done'。 */
  function say(text, opts) {
    var step = {}; for (var k in (opts || {})) step[k] = opts[k];
    step.text = text; tut.manual = true;
    if (doc.body) return showStep(step);
    return new Promise(function (res) { onReady(function () { showStep(step).then(res); }); });
  }
  function done() { endTutorial(true); }

  function readSteps() {
    var raw = null;
    try {
      if (ds.steps) raw = JSON.parse(ds.steps);
      else if (ds.tutorial && ds.tutorial !== 'game') { var n = doc.querySelector(ds.tutorial); if (n) raw = JSON.parse(n.textContent); }
    } catch (e) { raw = null; }
    if (raw && !Array.isArray(raw) && Array.isArray(raw.steps)) raw = raw.steps;
    return (Array.isArray(raw) ? raw : []).filter(function (s) { return s && typeof s.text === 'string'; }).slice(0, 12);
  }
  function runSlides() {
    var steps = readSteps(), i = 0;
    if (!steps.length) { emit('suising:tutorial-end', { game: GAME, completed: false }); return; }
    function nextStep() {
      if (i >= steps.length) { endTutorial(true); return; }
      var s = {}; for (var k in steps[i]) s[k] = steps[i][k];
      s.step = i + 1; s.of = steps.length; s.last = i === steps.length - 1;
      i++;
      showStep(s).then(function (v) { if (v === 'next' || v === 'tap') nextStep(); });
    }
    nextStep();
  }

  /* ---------- 啟動 ---------- */
  var q = null; try { q = new URLSearchParams(location.search); } catch (e) {}
  var skipIf = String(ds.skipIf || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  var forced = q && /^(play|tutorial)$/.test(q.get('start') || '') ? q.get('start') : null;
  if (!forced && q && skipIf.some(function (k) { return q.has(k); })) forced = 'play';
  /* 自動模式（伺服器幫每個遊戲插入的那一行，data-auto）：
     - 遊戲自己已經有「新手教學／直接開始玩」的卡片就不出現（兩張開始畫面連在一起比沒有更糟），
       但 SuisingStart 和 suising:start 事件（mode:'play'）照樣有，等這個事件的程式不會卡住。
     - 網址帶參數（邀請連結、指定房間之類）也不出現。 */
  var AUTO = ds.auto != null;
  function ownCard() {
    var list = doc.body ? doc.body.querySelectorAll('button,a,[role="button"],input[type="button"]') : [];
    for (var i = 0; i < list.length; i++) {
      var e = list[i], t = (e.textContent || e.value || '');
      if (t.indexOf('直接開始') < 0 && t.indexOf('新手教學') < 0) continue;
      if (e.closest('.ss-screen,.ss-tut,.sa-back')) continue;
      var r = e.getBoundingClientRect();
      if (r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden') return true;
    }
    return false;
  }
  function standDown() { api.own = true; choose('play'); }   // 讓位給遊戲自己的開始卡片
  if (AUTO && !forced && q && String(location.search).length > 1) forced = 'play';
  if (forced) onReady(function () { choose(forced); });     // 邀請連結之類：不顯示開始畫面，直接進去
  else if (!AUTO) { root.classList.add('ss-cover', 'ss-open'); opened = false; onReady(openScreen); }
  else {
    root.classList.add('ss-cover', 'ss-open'); opened = false;
    onReady(function () {
      if (ownCard()) { standDown(); return; }
      // 有些遊戲晚一點才把卡片畫出來：先等 300ms 再決定；我們的畫面出來之後 1.5 秒內發現遊戲的卡片，也會收掉自己的
      var t0 = Date.now(), timer = setInterval(function () {
        if (api.mode) { clearInterval(timer); return; }       // 玩家已經按了
        if (ownCard()) { clearInterval(timer); standDown(); return; }
        if (!opened && Date.now() - t0 >= 300) openScreen();
        if (Date.now() - t0 > 1500) clearInterval(timer);
      }, 100);
    });
  }
})();
