/* 棉被怪遊樂場：上方導覽列（每個遊戲頁共用）。詳見 GAMES-nav.md。

   一行接上（放在 <head> 最前面、account.js / start.js / sound.js 之前；不要加 async 或 defer）：
     <script src="/nav.js" data-game="slug" data-title="短名"></script>
   伺服器自動注入時只有 data-game 也可以：名稱會從 /games.json 查（這個分頁查過一次就記著）。

   它做三件事：
   1. 在畫面最上面放一條導覽列：左邊「‹ 首頁」、中間遊戲短名、右邊喇叭和圓形的帳號按鈕（兩顆一樣大，是一對）。
      導覽列「佔位置」，不蓋遊戲：<html> 多一圈 padding，遊戲整個往下排。
   2. 導覽列裡有 [data-sa-home]、[data-sa-slot]、[data-sound-slot] 三個位置，
      account.js 和 sound.js 會把自己的按鈕放進來，不再浮在遊戲上面。
      遊戲自己版面裡原本的那幾個位置會被收掉（不然會有兩顆）。
   3. 讓「以為自己佔滿整個螢幕」的寫法照樣正確：100vh／100dvh、position:fixed 的滿版元素、
      window.innerHeight／innerWidth、env(safe-area-inset-*)。

   屬性：
     data-game         slug（沒寫就用網址第一段）
     data-title        中間顯示的短名（沒寫就查 /games.json 的 short）
     data-nav          top（預設）｜side（橫式遊戲：直條放在玩家的右手邊）｜left（橫著拿時直條放左邊）｜off（不要導覽列）
     data-nav-height   導覽列的厚度，px（預設：直拿 44、橫拿 36、直條 44）
     data-nav-links    keep ＝ 不要收掉遊戲自己的「回遊樂場」連結（class="home" 而且 href="/" 的那種）
     data-nav-topbar   keep ＝ 不要收掉遊戲自己的 <header id="topbar">（裡面只有「‹ 首頁」、名稱、靜音鈕的那種）
     data-nav-zoom     keep ＝ 不要在整頁擋兩指觸碰／捏合／連點兩下（真的需要兩指手勢的遊戲才用）

   給遊戲和其他共用程式用的：
     window.SuisingNav = { mode, edge, insets(), el, refresh() }
     document 事件 suising:nav-ready（列好了）、suising:nav-change（厚度或方向變了），detail 同 insets()
     <html> 上的 class：sn-on、sn-top／sn-right／sn-bottom／sn-left（列在螢幕的哪一邊）
     CSS 變數：--sn-t／--sn-r／--sn-b／--sn-l（四邊各佔多少）、--sn-y（上下合計）、--sn-x（左右合計） */
(function () {
  'use strict';
  var W = window, doc = document, root = doc.documentElement;
  if (W.SuisingNav || !root) return;

  var tag = doc.currentScript, ds = (tag && tag.dataset) || {};
  var seg = String(location.pathname.split('/')[1] || '');
  var GAME = String(ds.game || seg || '');
  /* 橫式遊戲：直條放在玩家右手邊，畫面原點不動（這兩款用視窗座標直接換算，見 GAMES-nav.md 的表） */
  var PRESET = { 'd-maple': { nav: 'side' }, 'd-war': { nav: 'side' }, 'd-lane': { nav: 'side' }, 'd-maker': { nav: 'side' } };
  var TKEY = 'suising-nav-games';
  function cached() { try { return JSON.parse(W.sessionStorage.getItem(TKEY) || 'null') || null; } catch (e) { return null; } }
  var known = (cached() || {})[GAME] || null;                 // 這個分頁查過 games.json 的話：{ t: 短名, h: '橫式'|'直式' }
  var pre = PRESET[GAME] || (known && known.h === '橫式' ? { nav: 'side' } : {});
  var MODE = String(ds.nav || pre.nav || 'top');
  if (!/^(top|side|left|off)$/.test(MODE)) MODE = 'top';
  if (!GAME || /^(admin|privacy|api|icons)$/.test(seg) || location.pathname === '/' || location.pathname === '/index.html') MODE = 'off';   // 首頁、管理頁、隱私頁沒有導覽列
  if (MODE === 'off') { W.SuisingNav = { mode: 'off', edge: '', el: null, insets: function () { return { top: 0, right: 0, bottom: 0, left: 0 }; }, refresh: function () {} }; return; }

  var THICK = parseInt(ds.navHeight || pre.height || '', 10); if (!(THICK >= 28 && THICK <= 72)) THICK = 0;
  var KEEP_LINKS = ds.navLinks === 'keep', KEEP_TOPBAR = ds.navTopbar === 'keep';
  var INK = '#5A3A2E', PATCH = '#FFF9EE', YELLOW = '#F6CE6B';
  var FONT = '"Chiron GoRound TC","Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif';

  function el(t, cls, text) { var e = doc.createElement(t); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function emit(name, detail) {
    var ev; try { ev = new CustomEvent(name, { detail: detail, bubbles: false }); } catch (e) { ev = doc.createEvent('CustomEvent'); ev.initCustomEvent(name, false, false, detail); }
    doc.dispatchEvent(ev);
  }

  /* ================= 1. 真正的視窗大小（之後 innerWidth／innerHeight 會被換成「扣掉導覽列」的版本） ================= */
  var dW = Object.getOwnPropertyDescriptor(W, 'innerWidth'), dH = Object.getOwnPropertyDescriptor(W, 'innerHeight');
  function realW() { try { if (dW && dW.get) return dW.get.call(W); } catch (e) {} return root.clientWidth; }
  function realH() { try { if (dH && dH.get) return dH.get.call(W); } catch (e) {} return root.clientHeight; }

  /* ================= 2. 樣式 ================= */
  var css = el('style'); css.id = 'sn-css';
  css.textContent = [
    /* 佔位：<html> 的 padding。遊戲的 html,body{height:100%} 會自己變矮；絕對定位的東西跟著 body 走 */
    'html.sn-on{box-sizing:border-box!important;padding:var(--sn-t,0px) var(--sn-r,0px) var(--sn-b,0px) var(--sn-l,0px)!important}',
    ':where(html.sn-on) body{position:relative}',
    '[data-sn-was],.sn-hide{display:none!important}',
    '#sn-bar,#sn-bar *{box-sizing:border-box;touch-action:manipulation;-webkit-tap-highlight-color:transparent}',
    '#sn-bar{position:fixed;z-index:1000;margin:0;overflow:hidden;background:' + PATCH + ';color:' + INK + ';font-family:' + FONT + ';font-size:13px;font-weight:900;line-height:1;text-align:left;letter-spacing:0;-webkit-user-select:none;user-select:none;-webkit-font-smoothing:antialiased;transform:none;opacity:1;visibility:visible;pointer-events:auto}',
    /* 左右兩組一樣寬（放得下的時候），名稱就在正中間；放不下時名稱先縮成「…」 */
    '#sn-in{display:grid;grid-template-columns:minmax(max-content,1fr) minmax(0,auto) minmax(max-content,1fr);align-items:center;gap:8px;margin:0;padding:0;position:absolute}',
    '#sn-bar .sn-g{display:flex;align-items:center;gap:8px;min-width:0;margin:0;padding:0}',
    '#sn-bar .sn-gr{justify-content:flex-end}',
    '#sn-bar .sn-slot{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;margin:0;padding:0;min-width:0}',
    '#sn-bar .sn-slot:empty{display:none}',
    '#sn-bar [data-nav-extra]{gap:6px;max-width:96px;overflow:hidden}',
    '#sn-bar [data-nav-extra]>*{flex:0 0 auto;max-width:44px;max-height:44px}',
    'html.sn-col #sn-bar [data-nav-extra]{flex-direction:column;max-width:none;max-height:96px}',
    '#sn-title{min-width:0;max-width:100%;min-height:0;max-height:100%;margin:0;padding:0 2px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;text-align:center;font-size:15px;font-weight:900;line-height:1.4;color:' + INK + '}',
    /* 會按的東西：2px 實線＋平的底影（ux.md）。點擊範圍用 ::after 撐到 44px */
    '#sn-bar .sa-home,#sn-bar .sa-chip,#sn-bar .sx-btn{position:relative!important;left:auto!important;top:auto!important;right:auto!important;bottom:auto!important;margin:0 0 2px!important;float:none;transform:none;opacity:1!important;visibility:visible!important;z-index:auto;border:2px solid ' + INK + '!important;border-radius:999px;color:' + INK + ';font-family:inherit;font-weight:900;line-height:1;text-decoration:none;white-space:nowrap;cursor:pointer;flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;min-height:0;min-width:0;height:30px;max-width:none;overflow:visible;text-shadow:none;letter-spacing:0;transition:transform .08s,box-shadow .08s}',
    '#sn-bar .sa-home::after,#sn-bar .sa-chip::after,#sn-bar .sx-btn::after{content:"";position:absolute;top:-8px;bottom:-8px;left:-4px;right:-4px;border:0;background:none}',
    '#sn-bar .sa-home{gap:3px;padding:0 11px 0 7px;background:' + PATCH + ';box-shadow:0 2px 0 rgba(90,58,46,.28);font-size:13px}',
    '#sn-bar .sa-home::before{content:"";width:7px;height:7px;margin:0 1px 0 4px;border-left:2.4px solid ' + INK + ';border-bottom:2.4px solid ' + INK + ';border-radius:1px;transform:rotate(45deg);flex:0 0 auto}',
    '#sn-bar .sa-home svg{display:none;width:16px;height:16px;flex:0 0 16px;fill:none;stroke:' + INK + ';stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}',
    '#sn-bar .sa-chip{padding:0 10px;background:' + YELLOW + ';box-shadow:0 2px 0 ' + INK + ';font-size:12px;max-width:132px;display:inline-block;overflow:hidden;text-overflow:ellipsis;line-height:26px}',
    '#sn-bar .sa-chip.in{background:' + PATCH + ';box-shadow:0 2px 0 rgba(90,58,46,.28)}',
    '#sn-bar .sx-btn{width:30px;height:30px;padding:0;background:' + PATCH + ';box-shadow:0 2px 0 rgba(90,58,46,.28)}',
    '#sn-bar .sx-btn.sx-off{background:' + YELLOW + '}',
    '#sn-bar .sx-btn svg{width:18px;height:18px}',
    '#sn-bar .sa-home:active,#sn-bar .sa-chip:active,#sn-bar .sx-btn:active{transform:translateY(2px);box-shadow:0 0 0 ' + INK + '}',
    '#sn-bar .sa-home:focus-visible,#sn-bar .sa-chip:focus-visible,#sn-bar .sx-btn:focus-visible{outline:3px solid ' + INK + ';outline-offset:1px}',
    /* 上面一條 */
    'html.sn-top #sn-bar{top:0;left:0;right:0;height:var(--sn-t);border-bottom:2px solid #E7D9C3}',
    'html.sn-top #sn-in{left:max(8px,env(safe-area-inset-left,0px));right:max(8px,env(safe-area-inset-right,0px));bottom:0;height:var(--sn-k)}',
    'html.sn-thin #sn-bar .sa-home,html.sn-thin #sn-bar .sa-chip,html.sn-thin #sn-bar .sx-btn{height:26px}',
    'html.sn-thin #sn-bar .sa-chip{line-height:22px}',
    'html.sn-thin #sn-bar .sx-btn{width:26px}',
    'html.sn-thin #sn-title{font-size:14px}',
    /* 直條（橫著拿：螢幕右邊或左邊；直著拿而遊戲自己轉 90 度：螢幕下面，裡面跟著轉） */
    'html.sn-right #sn-bar{top:0;right:0;bottom:0;width:var(--sn-r);border-left:2px solid #E7D9C3}',
    'html.sn-left #sn-bar{top:0;left:0;bottom:0;width:var(--sn-l);border-right:2px solid #E7D9C3}',
    'html.sn-bottom #sn-bar{left:0;right:0;bottom:0;height:var(--sn-b);border-top:2px solid #E7D9C3}',
    'html.sn-col #sn-in{grid-template-columns:none;grid-template-rows:minmax(max-content,1fr) minmax(0,auto) minmax(max-content,1fr);justify-items:center;width:var(--sn-k)}',
    'html.sn-col #sn-bar .sn-g{flex-direction:column}',
    'html.sn-right #sn-in{left:0;top:max(8px,env(safe-area-inset-top,0px));bottom:max(8px,env(safe-area-inset-bottom,0px))}',
    'html.sn-left #sn-in{right:0;top:max(8px,env(safe-area-inset-top,0px));bottom:max(8px,env(safe-area-inset-bottom,0px))}',
    'html.sn-bottom #sn-in{left:0;top:0;height:calc(100vw - 16px);transform-origin:0 0;transform:translateX(calc(100vw - 8px)) rotate(90deg)}',
    'html.sn-col #sn-title,html.sn-col #sn-bar .sa-home,html.sn-col #sn-bar .sa-chip{writing-mode:vertical-rl;-webkit-writing-mode:vertical-rl;text-orientation:mixed}',
    'html.sn-col #sn-title{padding:2px 0;line-height:1.2}',
    'html.sn-col #sn-bar .sa-home,html.sn-col #sn-bar .sa-chip,html.sn-col #sn-bar .sx-btn{margin:0 2px 0 0!important;width:30px;height:auto}',
    'html.sn-col #sn-bar .sa-home{padding:7px 0 10px;gap:4px;box-shadow:2px 0 0 rgba(90,58,46,.28)}',
    'html.sn-col #sn-bar .sa-home::before{display:none}',
    'html.sn-col #sn-bar .sa-home svg{display:block}',
    'html.sn-col #sn-bar .sa-chip{padding:9px 0;max-width:none;max-height:124px;line-height:26px;box-shadow:2px 0 0 ' + INK + '}',
    'html.sn-col #sn-bar .sa-chip.in{box-shadow:2px 0 0 rgba(90,58,46,.28)}',
    'html.sn-col #sn-bar .sx-btn{height:30px;box-shadow:2px 0 0 rgba(90,58,46,.28)}',
    'html.sn-col #sn-bar .sa-home::after,html.sn-col #sn-bar .sa-chip::after,html.sn-col #sn-bar .sx-btn::after{top:-4px;bottom:-4px;left:-8px;right:-8px}',
    'html.sn-col #sn-bar .sa-home:active,html.sn-col #sn-bar .sa-chip:active,html.sn-col #sn-bar .sx-btn:active{transform:translateX(2px);box-shadow:0 0 0 ' + INK + '}',
    /* 保險：這台裝置的字型排不了直排（量到直排的字高度是 0）時，改成一個字一行往下疊，樣子幾乎一樣 */
    'html.sn-novert.sn-col #sn-title,html.sn-novert.sn-col #sn-bar .sa-home,html.sn-novert.sn-col #sn-bar .sa-chip{writing-mode:horizontal-tb;-webkit-writing-mode:horizontal-tb;white-space:normal;word-break:break-all;overflow-wrap:anywhere;text-align:center}',
    'html.sn-novert.sn-col #sn-title{width:1.1em;padding:2px 0;line-height:1.15;box-sizing:content-box}',
    'html.sn-novert.sn-col #sn-bar .sa-home{flex-direction:column}',
    'html.sn-novert.sn-col #sn-bar .sa-home span{display:block;width:1em;line-height:1.15}',
    'html.sn-novert.sn-col #sn-bar .sa-chip{padding:9px 7px;line-height:1.2}',
    /* 開始畫面（start.js）蓋著的時候，導覽列的「首頁」照樣看得到 */
    'html.ss-open #sn-bar #sa-home{visibility:visible!important}',
    'html.sn-on .ss-screen .ss-top{display:none!important}'          /* 開始畫面自己那排「回首頁／登入」：列上已經有了 */
  ].join('\n');
  (doc.head || root).appendChild(css);

  /* ================= 3. 導覽列本體：馬上建好，放在 <html> 底下、<body> 前面 =================
     這樣 account.js 找 [data-sa-home]／[data-sa-slot] 時，不管它什麼時候跑，第一個找到的都是這裡。 */
  var bar = el('div'); bar.id = 'sn-bar'; bar.setAttribute('role', 'navigation'); bar.setAttribute('aria-label', '遊戲導覽');
  var inner = el('div'); inner.id = 'sn-in';
  var homeSlot = el('span', 'sn-slot'); homeSlot.setAttribute('data-sa-home', '');
  var titleEl = el('span'); titleEl.id = 'sn-title';
  var extraSlot = el('span', 'sn-slot'); extraSlot.setAttribute('data-nav-extra', '');   // 其他共用程式的小按鈕（例如「下載離線版」）
  var soundSlot = el('span', 'sn-slot'); soundSlot.setAttribute('data-sound-slot', '');
  var chipSlot = el('span', 'sn-slot'); chipSlot.setAttribute('data-sa-slot', '');
  /* account.js 還沒來（或沒有）之前的「首頁」：一條普通連結，長得一樣；account.js 來了會換成它那顆（會先問要不要存進度） */
  function fallbackHome() {
    var a = el('a', 'sa-home sn-fallback'); a.href = '/'; a.setAttribute('aria-label', '返回首頁');
    var svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
    var p = doc.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', 'M4 11.5 12 4l8 7.5M6.5 10v9.5h11V10M10.5 19.5v-5h3v5'); svg.appendChild(p);
    a.appendChild(svg); a.appendChild(el('span', null, '首頁'));
    return a;
  }
  homeSlot.appendChild(fallbackHome());
  var left = el('span', 'sn-g sn-gl'), right = el('span', 'sn-g sn-gr');
  left.appendChild(homeSlot); right.appendChild(extraSlot); right.appendChild(soundSlot); right.appendChild(chipSlot);
  inner.appendChild(left); inner.appendChild(titleEl); inner.appendChild(right);
  bar.appendChild(inner);
  function placeBar() { if (bar.parentNode !== root || (doc.body && bar.nextSibling !== doc.body && bar.compareDocumentPosition(doc.body) & 2)) { try { root.insertBefore(bar, doc.body || null); } catch (e) {} } }
  placeBar();

  /* 防放大和誤觸：連點兩下不放大；touchend 不往上傳，免得遊戲那層「350ms 內第二下就擋掉」把這裡的點擊吃掉。
     這裡自己不擋任何 touchend（那個做法會吃掉快速連點）。 */
  bar.addEventListener('touchend', function (e) { e.stopPropagation(); }, { passive: true });
  bar.addEventListener('dblclick', function (e) { e.preventDefault(); e.stopPropagation(); });
  ['gesturestart', 'gesturechange'].forEach(function (t) { bar.addEventListener(t, function (e) { e.preventDefault(); }); });

  /* 整頁的防放大（iPhone Safari 不理 user-scalable=no）：兩根手指同時碰到畫面、捏合手勢、連點兩下，一律擋掉。
     以前每個遊戲要自己抄這三段（GAMES.md 第 4 節），現在由這裡統一做；遊戲自己還留著同樣的幾行也沒關係（擋兩次和擋一次一樣）。
     遊戲只要保留 CSS 的 touch-action（*{touch-action:manipulation}、遊玩區 none、會捲的面板 pan-y）。
     這裡「不」擋任何 touchend：那個舊做法會把快速連點的第二下吃掉。真的需要兩指手勢的遊戲：data-nav-zoom="keep"。 */
  if (ds.navZoom !== 'keep') {
    ['touchstart', 'touchmove'].forEach(function (t) { doc.addEventListener(t, function (e) { if (e.touches && e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false }); });
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (t) { doc.addEventListener(t, function (e) { e.preventDefault(); }, { passive: false }); });
    doc.addEventListener('dblclick', function (e) { if (!(e.target && e.target.closest && e.target.closest('input,textarea,[contenteditable]'))) e.preventDefault(); }, { passive: false });
  }

  /* ---- 名稱 ---- */
  function setTitle(t) { t = String(t || '').trim(); if (t) { titleEl.textContent = t; titleEl.title = t; } }
  (function () {
    if (ds.title) { setTitle(ds.title); return; }
    if (known && known.t) { setTitle(known.t); return; }
    var t0 = (doc.title || '').split(/[｜|\-–—·:：]/)[0]; if (t0 && t0.length <= 10) setTitle(t0);   // 先用頁面標題頂著
    var late = function () { if (!titleEl.textContent && doc.title) setTitle(doc.title.split(/[｜|\-–—·:：]/)[0].trim().slice(0, 10)); };
    doc.addEventListener('DOMContentLoaded', late);
    try {
      fetch('/games.json', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (list) {
        if (!list || !list.length) return;
        var map = {}; list.forEach(function (g) { if (g && g.slug) map[g.slug] = { t: String(g.short || g.title || ''), h: String(g.hold || '') }; });
        try { W.sessionStorage.setItem(TKEY, JSON.stringify(map)); } catch (e) {}
        if (map[GAME] && map[GAME].t) setTitle(map[GAME].t);
        /* 伺服器沒有寫 data-nav、這裡的表也沒有的橫式遊戲：第一次來要等 games.json 才知道，這一次會跳一下；之後就記得了 */
        if (map[GAME] && map[GAME].h === '橫式' && !ds.nav && MODE === 'top') { MODE = 'side'; api.mode = MODE; onResize(); try { W.dispatchEvent(new Event('resize')); } catch (e) {} }
      }, function () {});
    } catch (e) {}
  })();

  /* ================= 4. 要佔哪一邊、佔多少 ================= */
  var cur = { edge: '', top: 0, right: 0, bottom: 0, left: 0, k: 0 }, dirty = true, api = null;
  function apply() {
    var w = realW(), h = realH(), land = w > h, edge, k;
    if (MODE === 'side') edge = land ? 'right' : 'bottom';          // 橫式遊戲：永遠在玩家右手邊（直拿時遊戲自己轉 90 度，右手邊＝螢幕下面）
    else if (MODE === 'left') edge = land ? 'left' : 'top';
    else edge = 'top';
    k = THICK || (edge === 'top' && land ? 36 : 44);
    var cl = root.classList;
    ['sn-top', 'sn-right', 'sn-bottom', 'sn-left'].forEach(function (c) { cl.toggle(c, c === 'sn-' + edge); });
    cl.add('sn-on'); cl.toggle('sn-col', edge !== 'top'); cl.toggle('sn-thin', edge === 'top' && k < 40);
    var s = root.style, e = { top: 't', right: 'r', bottom: 'b', left: 'l' };
    for (var name in e) {
      var on = name === edge;
      s.setProperty('--sn-' + e[name], on ? 'calc(' + k + 'px + env(safe-area-inset-' + name + ',0px))' : '0px');
      if (on) s.setProperty('--sn-s' + e[name], '0px'); else s.removeProperty('--sn-s' + e[name]);   // 那一邊的安全區由導覽列吃掉，遊戲不用再留一次
    }
    s.setProperty('--sn-k', k + 'px');
    s.setProperty('--sn-y', 'calc(var(--sn-t) + var(--sn-b))'); s.setProperty('--sn-x', 'calc(var(--sn-l) + var(--sn-r))');
    /* 量出實際的 px（含安全區），給 innerWidth／innerHeight 用 */
    var r = bar.getBoundingClientRect(), m = { top: 0, right: 0, bottom: 0, left: 0 };
    var size = edge === 'top' || edge === 'bottom' ? r.height : r.width;
    m[edge] = size >= k ? Math.round(size) : k;
    var changed = cur.edge !== edge || cur[edge] !== m[edge];
    cur = { edge: edge, top: m.top, right: m.right, bottom: m.bottom, left: m.left, k: k };
    dirty = false;
    return changed;
  }
  function insets() { if (dirty) apply(); return { top: cur.top, right: cur.right, bottom: cur.bottom, left: cur.left }; }
  apply();

  /* innerWidth／innerHeight：遊戲拿來算畫布大小的，回傳扣掉導覽列之後的大小 */
  var innerOk = false;
  try {
    Object.defineProperty(W, 'innerHeight', { configurable: true, enumerable: true, get: function () { var i = insets(); return realH() - i.top - i.bottom; }, set: function () {} });
    Object.defineProperty(W, 'innerWidth', { configurable: true, enumerable: true, get: function () { var i = insets(); return realW() - i.left - i.right; }, set: function () {} });
    innerOk = W.innerHeight === realH() - cur.top - cur.bottom;
  } catch (e) {}
  if (!innerOk) root.classList.add('sn-noinner');

  function onResize() { dirty = true; if (apply()) emit('suising:nav-change', insets()); }
  W.addEventListener('resize', onResize);                    // 這支在最前面載入，所以會比遊戲自己的 resize 先跑
  W.addEventListener('orientationchange', onResize);
  W.addEventListener('pageshow', onResize);

  /* ================= 5. 改寫樣式表：vh／vw、安全區、position:fixed ================= */
  var seen = typeof WeakSet === 'function' ? new WeakSet() : null;
  var UNIT = /(^|[\s,(:\/*+-])(\d*\.?\d+)(d|s|l)?(vh|vw)\b/g;
  var ENV = /env\(\s*safe-area-inset-(top|right|bottom|left)\s*(?:,[^()]*(?:\([^()]*\)[^()]*)*)?\)/g;
  function fixText(t) {
    if (t.indexOf('safe-area-inset') >= 0) t = t.replace(ENV, function (m, side) { return 'var(--sn-s' + side.charAt(0) + ',' + m + ')'; });
    if (/v[hw]\b/.test(t)) t = t.replace(UNIT, function (m, p, n, kind, unit) {
      return p + 'calc(' + n + ' * (100' + (kind || '') + unit + ' - var(' + (unit === 'vh' ? '--sn-y' : '--sn-x') + ',0px)) / 100)';
    });
    return t;
  }
  function isZero(v) { return /^0(px|%)?$/.test(v); }
  function isFull(v) { return /^100%$/.test(v) || /100[dsl]?v[hw]/.test(v); }
  function shift(st, prop, own, opp) {
    var v = st.getPropertyValue(prop), pri = st.getPropertyPriority(prop); if (!v || v === 'auto' || v.indexOf('--sn-' + own) >= 0) return;
    var pm = /^(-?\d*\.?\d+)%$/.exec(v), out;
    if (pm) { var kf = parseFloat(pm[1]) / 100; out = 'calc(' + v + ' + var(--sn-' + own + ',0px) * ' + (1 - kf).toFixed(4) + ' - var(--sn-' + opp + ',0px) * ' + kf.toFixed(4) + ')'; }
    else out = 'calc(' + v + ' + var(--sn-' + own + ',0px))';
    st.setProperty(prop, out, pri);
  }
  function fixFixed(st) {
    var t = st.top, l = st.left, r = st.right, b = st.bottom, w = st.width, h = st.height;
    /* 釘在左上角 (0,0)、靠 transform 跟著手指走的小東西（拖曳中的方塊、教學的手指）：座標是視窗座標，不能動 */
    var origin = isZero(t) && isZero(l) && (!r || r === 'auto') && (!b || b === 'auto') && !isFull(w) && !isFull(h);
    if (!origin) { shift(st, 'top', 't', 'b'); shift(st, 'left', 'l', 'r'); }
    shift(st, 'bottom', 'b', 't'); shift(st, 'right', 'r', 'l');
    if (w === '100%') st.setProperty('width', 'calc(100% - var(--sn-x,0px))', st.getPropertyPriority('width'));
    if (h === '100%') st.setProperty('height', 'calc(100% - var(--sn-y,0px))', st.getPropertyPriority('height'));
  }
  function fixRules(rules) {
    for (var i = 0; i < rules.length; i++) {
      var rule = rules[i];
      if (rule.cssRules && rule.cssRules.length) fixRules(rule.cssRules);
      var st = rule.style; if (!st) continue;
      var sel = rule.selectorText || '';
      if (sel.indexOf('#sn-') >= 0 || sel.indexOf('.sn-') >= 0 || sel.indexOf('.sa-float') >= 0) continue;
      var txt = st.cssText;
      if (txt && (txt.indexOf('safe-area-inset') >= 0 || /\dv[hw]\b|\d[dsl]v[hw]\b/.test(txt))) { var nt = fixText(txt); if (nt !== txt) st.cssText = nt; }
      if (st.position === 'fixed') fixFixed(st);
    }
  }
  function fixSheets() {
    var sheets = doc.styleSheets;
    for (var i = 0; i < sheets.length; i++) {
      var sh = sheets[i], node = sh.ownerNode;
      if (!node || node === css || (seen && seen.has(sh))) continue;
      if (node.tagName === 'STYLE' && node.__snLen === node.textContent.length && !seen) continue;
      try { var rules = sh.cssRules; if (!rules) continue; if (seen) seen.add(sh); node.__snLen = node.textContent ? node.textContent.length : 0; fixRules(rules); } catch (e) {}   // 別的網域的樣式表讀不到：跳過
    }
  }
  /* 寫在元素上的 style="height:100vh"（少見，但有） */
  function fixInline(scope) {
    var list; try { list = (scope || doc).querySelectorAll('[style*="vh"],[style*="vw"],[style*="safe-area-inset"]'); } catch (e) { return; }
    for (var i = 0; i < list.length; i++) {
      var e = list[i]; if (e === root || bar.contains(e) || e.__snStyle === e.getAttribute('style')) continue;
      var t = e.getAttribute('style'), nt = fixText(t); if (nt !== t) e.setAttribute('style', nt); e.__snStyle = e.getAttribute('style');
    }
  }

  /* ================= 6. 把散在外面的按鈕收進來 ================= */
  function sweep() {
    placeBar();
    var i, list = doc.querySelectorAll('[data-sa-home],[data-sa-slot],[data-sound-slot]');
    for (i = 0; i < list.length; i++) {
      var p = list[i]; if (bar.contains(p)) continue;
      var kind = p.hasAttribute('data-sa-home') ? 'home' : p.hasAttribute('data-sa-slot') ? 'slot' : 'sound';
      adopt(p);
      if (p.classList && p.classList.contains('sa-float') || (p.parentNode && p.parentNode.classList && p.parentNode.classList.contains('sa-float'))) { var f = p.closest('.sa-float'); if (f) f.remove(); continue; }
      p.removeAttribute('data-sa-home'); p.removeAttribute('data-sa-slot'); p.removeAttribute('data-sound-slot');
      p.setAttribute('data-sn-was', kind);                    // 遊戲自己留的位置：收掉（導覽列裡已經有了）
    }
    list = doc.querySelectorAll('.sa-float');                 // account.js 自己做的浮動按鈕（順序放錯時才會出現）
    for (i = 0; i < list.length; i++) { adopt(list[i]); list[i].remove(); }
    list = doc.querySelectorAll('.sx-btn');                   // sound.js 的浮動喇叭
    for (i = 0; i < list.length; i++) if (!bar.contains(list[i]) && !list[i].closest('.ss-screen')) adopt(list[i].parentNode || doc.body);   // 開始畫面開著時 sound.js 自己把它放在開始畫面上：不搶
    if (!KEEP_TOPBAR && doc.body) retireTopbar();
    if (!KEEP_LINKS && doc.body) {                            // 遊戲自己的「回遊樂場」連結：導覽列已經有「首頁」了
      list = doc.body.querySelectorAll('a[href="/"]:not(.sn-hide)');
      for (i = 0; i < list.length; i++) {
        var a = list[i]; if (a.id === 'sa-home' || a.closest('.sa-back,.ss-screen')) continue;
        if (a.classList.contains('home') || /^[‹<←〈]?\s*回?首頁$/.test((a.textContent || '').trim())) a.classList.add('sn-hide');   // 「回遊樂場」備援連結、遊戲自己頂列的「‹ 首頁」
      }
    }
  }
  /* 遊戲自己的頂列 <header id="topbar">：‹ 首頁｜名稱｜靜音鈕。這三樣導覽列都有了（靜音由 sound.js 的喇叭接手，見 sound.js「遊戲自己的靜音鍵」），整排收掉，畫面上只留一條。
     只收「裡面全部都是這三樣」的頂列：只要多一顆別的按鈕（暫停、規則、設定…）或別的內容，就只收掉首頁連結（下面那一段）和重複的名稱，其他留著。
     靜音鈕只有在 sound.js 在場時才算「導覽列有了」；沒有 sound.js 的頁面，有靜音鈕的頂列會留著。 */
  var MUTE = /mute|靜音|聲音|sound|snd/i;
  function isHomeLink(a) { return a.tagName === 'A' && /^(\/|\.\/|\.\.\/|https?:\/\/play\.suising\.com\/?)$/.test(a.getAttribute('href') || ''); }
  function isMute(b) { return (b.tagName === 'BUTTON' || b.getAttribute('role') === 'button') && MUTE.test((b.id || '') + ' ' + (b.className && b.className.baseVal == null ? b.className : '') + ' ' + (b.getAttribute('aria-label') || '') + ' ' + (b.getAttribute('data-act') || '')); }
  function isName(e) { return !e.children.length || (e.children.length <= 2 && !e.querySelector('a,button,input,select,canvas,[role=button],[onclick],[data-act]')) ? (e.textContent || '').trim().length <= 14 && !/\d/.test(e.textContent || '') : false; }
  function retireTopbar() {
    var tb = doc.getElementById('topbar');
    if (!tb || tb.__snSeen || bar.contains(tb) || !/^(HEADER|DIV|NAV)$/.test(tb.tagName)) return;
    var kids = tb.children, i, k, home = 0, mute = [], names = [], other = 0;
    if (!kids.length) return;                                // 還沒畫好：下次再看
    if (doc.readyState === 'loading' && !tb.nextSibling) return;   // 頁面還在讀、這一排可能還沒讀完（後面也許還有別的按鈕）：等讀完再判斷
    for (i = 0; i < kids.length; i++) {
      k = kids[i];
      if (isHomeLink(k)) home++; else if (isMute(k)) mute.push(k); else if (isName(k)) names.push(k); else other++;
    }
    if (!home) { tb.__snSeen = 1; return; }                   // 不是「首頁｜名稱｜…」那種頂列：不碰
    tb.__snSeen = 1;
    var hasSound = !!W.SuisingSound;
    if (!other && (!mute.length || hasSound)) { tb.classList.add('sn-hide'); tb.setAttribute('data-sn-topbar', 'hidden'); setTimeout(function () { try { W.dispatchEvent(new Event('resize')); } catch (e) {} }, 0); return; }   // 頂列收掉後遊戲區變高：通知遊戲重新排版
    tb.setAttribute('data-sn-topbar', 'kept');               // 還有別的東西：整排留著，只收重複的（首頁連結由下面那段收；名稱和導覽列的一樣才收）
    var t = (titleEl.textContent || '').trim();
    for (i = 0; i < names.length; i++) if (names.length === 1 || (t && (names[i].textContent || '').trim() === t)) names[i].style.visibility = 'hidden';
    if (hasSound) for (i = 0; i < mute.length; i++) mute[i].style.visibility = 'hidden';
  }
  function adopt(from) {
    if (!from || !from.querySelector) return;
    var h = from.querySelector('#sa-home');
    if (h && !bar.contains(h)) { homeSlot.textContent = ''; homeSlot.appendChild(h); }
    var chips = from.querySelectorAll('.sa-acct,.sa-chip');   // 帳號按鈕（圓的那顆；.sa-chip 是舊版 account.js 的文字按鈕）
    for (var i = 0; i < chips.length; i++) { if (bar.contains(chips[i])) continue; if (!chipSlot.querySelector('.sa-acct,.sa-chip')) chipSlot.appendChild(chips[i]); else chips[i].remove(); }
    var s = from.querySelector('.sx-btn');
    if (s && !bar.contains(s)) { if (soundSlot.querySelector('.sx-btn')) s.remove(); else { s.classList.add('sx-in'); s.style.left = ''; s.style.top = ''; s.style.right = ''; s.style.bottom = ''; soundSlot.appendChild(s); } }
  }
  var pending = 0;
  function tick() { clearTimeout(pending); pending = 0; fixSheets(); fixInline(); sweep(); }
  function soon() { if (!pending) pending = setTimeout(tick, 60); }
  /* 遊戲玩到一半一直冒出來的小東西（+1、火花、換掉的字）跟導覽列無關：只有樣式表、我們要收的按鈕、首頁連結、帶 vh／vw 行內樣式的才馬上整理，其他的等閒下來一起看 */
  var CARE = 'style,link,[data-sa-home],[data-sa-slot],[data-sound-slot],.sa-float,.sx-btn,.sa-acct,.sa-chip,#sa-home,#topbar,#topbar *,a[href="/"],[style*="vh"],[style*="vw"],[style*="safe-area-inset"]', lateT = 0;
  function matters(m) {
    try { for (var i = 0, a = m.addedNodes; i < a.length; i++) if (a[i].nodeType === 1 ? a[i].matches(CARE) || (a[i].firstElementChild && a[i].querySelector(CARE)) : m.target.nodeType === 1 && m.target.matches(CARE)) return true; } catch (e) { return true; }
    return doc.readyState === 'loading';
  }
  function later() { if (!lateT) lateT = setTimeout(function () { var f = function () { lateT = 0; tick(); }; if (W.requestIdleCallback) W.requestIdleCallback(f, { timeout: 2000 }); else f(); }, 1000); }
  var mo = null;
  function watch() {
    if (mo || typeof MutationObserver !== 'function') return;
    mo = new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        if (m.type === 'childList') {
          if (m.target === root) { placeBar(); if (doc.body) { fixSheets(); } }      // <body> 剛出現：<head> 的樣式都到齊了，第一次畫面之前改好
          if (m.addedNodes.length && !pending && !bar.contains(m.target)) { if (matters(m)) soon(); else later(); }
        }
      }
    });
    mo.observe(root, { childList: true, subtree: true });
  }
  watch();
  /* 直排字量得到高度嗎？（少數字型沒有直排的資料，整段字會被算成 0 高：按鈕會縮成一小顆、字跑到外面） */
  function probeVertical() {
    try {
      var s = el('span', null, '首頁'); s.style.cssText = 'position:absolute;left:-99px;top:0;visibility:hidden;writing-mode:vertical-rl;-webkit-writing-mode:vertical-rl;font:900 13px/1 ' + FONT + ';white-space:nowrap;padding:0;border:0';
      bar.appendChild(s); var h = s.getBoundingClientRect().height; bar.removeChild(s);
      var bad = h < 13;
      if (root.classList.contains('sn-novert') !== bad) { root.classList.toggle('sn-novert', bad); dirty = true; }
    } catch (e) {}
  }
  function ready() { probeVertical(); fixSheets(); fixInline(); sweep(); if (dirty || apply()) { /* 量到的厚度有變 */ } dirty = true; apply(); emit('suising:nav-ready', insets()); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', ready); else ready();
  W.addEventListener('load', function () { probeVertical(); tick(); onResize(); });
  try { if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(function () { probeVertical(); }); } catch (e) {}   // 網頁字型到了之後再量一次

  api = W.SuisingNav = {
    mode: MODE, el: bar, game: GAME, extra: extraSlot,
    get edge() { return cur.edge; },
    insets: insets,
    refresh: function () { tick(); onResize(); },
    setTitle: setTitle
  };
})();
