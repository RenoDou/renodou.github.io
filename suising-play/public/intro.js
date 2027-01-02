/* 棉被怪遊樂場：開始畫面上的「介紹」和「五秒沒選就自動開始」（每個遊戲共用）。詳見 GAMES.md 第 12 節。

   伺服器自動在每個遊戲頁的 <head> 插入一行（遊戲作者什麼都不用加）：
     <script src="/intro.js" data-game="slug" data-info='{…games.json 的標籤、介紹、排行…}' data-cfg='{…games.json 的 intro 欄位…}'></script>

   它做兩件事：
   1. 介紹：以前點首頁的圖示會先跳出說明卡，現在直接進遊戲，說明卡的內容（標籤、介紹、同類玩法的榜上位置、手機怎麼拿）
      改放在遊戲自己的開始畫面上，插在「新手教學／直接開始玩」那組按鈕的正上方。
      放得下就全部寫出來；放不下就一級一級收短，其餘收進「更多」。收短的標準是：遊戲原本看得到、按得到的東西一樣都不能被擠掉。
   2. 倒數：開始畫面五秒沒有人碰，就替玩家按下去。第一次來的人按「新手教學」，玩過的人按「繼續玩／直接開始玩」。
      按鈕上有數字和慢慢流掉的底色。碰了別的地方、按了鍵盤、有面板蓋上來，就取消，這一頁不會再倒數；分頁切到背景時暫停。

   怎麼認得開始畫面：畫面上同時看得到、按得到「新手教學」和「直接開始玩／繼續…」兩顆按鈕，就是開始畫面。
   認不得就什麼都不做（不畫、不倒數、不報錯）。遊戲不用配合改任何東西。
   遊戲自己已經有倒數：在開始卡片上加 data-autostart="own"，這支就只放介紹、不倒數。

   data-cfg（games.json 的 "intro"，都選填）：
     before     介紹要插在哪個元素前面（CSS 選擇器）。沒寫就是那組按鈕的正上方
     icon       true：開始畫面自己沒有插圖，介紹裡放遊戲圖示
     countdown  false：只放介紹，不倒數
     save       這款存檔的 localStorage key，逗號分隔（沒寫就用 account.js 那一行的 data-keys，再沒有就用 suising-<slug>-save-v1）
   只寫一個 key：suising-start:<slug>（和 start.js 同一個，意思也一樣：這台裝置玩過這款了；account.js 不會把它當成存檔）。 */
(function () {
  'use strict';
  if (window.SuisingIntro) return;
  var W = window, doc = document, root = doc.documentElement, tag = doc.currentScript, ds = (tag && tag.dataset) || {};
  function parse(s) { try { var o = JSON.parse(s || 'null'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  var GAME = String(ds.game || ''), info = parse(ds.info), cfg = parse(ds.cfg);
  if (!GAME) return;
  var SECONDS = 5, FLAG = 'suising-start:' + GAME;
  var FONT = '"Chiron GoRound TC","Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif';
  var OURS = '#sn-bar,.sa-back,.sx-back,.sa-toast,.sa-float,.ss-tut,#si-box,#si-panel';
  var api = W.SuisingIntro = { game: GAME, state: 'wait', level: null, returning: null };   // 只給測試和除錯看

  function el(t, cls, text) { var e = doc.createElement(t); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function lsGet(k) { try { return W.localStorage.getItem(k); } catch (e) { return null; } }

  /* ================= 1. 找開始畫面的兩顆按鈕 ================= */
  var TUT = /新手教學/, GO = /^(繼續|接著|直接開始|開始新的一輪|無盡滾)/;
  function label(b) { var s = ''; for (var n = b.firstChild; n; n = n.nextSibling) if (!(n.nodeType === 1 && n.classList.contains('si-cd'))) s += n.textContent; return s.trim(); }
  function rect(e) { return e.getBoundingClientRect(); }
  function hit(e) {   // 看得到、而且中心點按得到
    var r = rect(e); if (r.width < 2 || r.height < 2) return false;
    var t = doc.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!t && (t === e || e.contains(t));
  }
  function find() {
    var list = doc.body.querySelectorAll('button,a,[role="button"]'), tut = null, go = null;
    for (var i = 0; i < list.length; i++) {
      var b = list[i], t = label(b); if (!t || b.disabled) continue;
      if (!tut && TUT.test(t)) { if (!b.closest(OURS) && hit(b)) tut = b; }
      else if (!go && GO.test(t)) { if (!b.closest(OURS) && hit(b)) go = b; }
      if (tut && go) break;
    }
    return tut && go ? { tut: tut, go: go } : null;
  }

  /* ================= 2. 玩過了沒 ================= */
  /* 三種線索，有一個就算：這台裝置的旗標、遊戲自己把按鈕寫成「繼續…」、存檔裡有進度（有些遊戲一打開就寫一份空的存檔，所以要看內容）。 */
  var PROGRESS = ['tut', 'tutDone', 'tip', 'coach', 'played', 'plays', 'runs', 'cleared', 'clr', 'clear', 'done', 'wins', 'won', 'loss', 'total', 'games', 'hunts', 'kills', 'xp', 'taps', 'drops', 'rolls', 'best', 'stars', 'lvl', 'stats'];
  function some(v) {
    if (typeof v === 'number') return v > 0;
    if (typeof v === 'string') return /[1-9]/.test(v);
    if (v && typeof v === 'object') { for (var k in v) if (some(v[k])) return true; return false; }
    return v === true;
  }
  function saveKeys() {
    var a = doc.querySelector('script[src*="account.js"][data-keys]'), s = cfg.save || (a && a.getAttribute('data-keys')) || 'suising-' + GAME + '-save-v1';
    return String(s).split(',').map(function (x) { return x.trim(); }).filter(Boolean);
  }
  function hasProgress() {
    return saveKeys().some(function (k) {
      var raw = lsGet(k); if (!raw) return false; if (raw === '1') return true;
      var o = parse(raw); return PROGRESS.some(function (f) { return f === 'lvl' ? +o.lvl > 1 : some(o[f]); });
    });
  }
  function markSeen() { try { var f = parse(lsGet(FLAG)); if (f.seen) return; f.seen = 1; f.at = Date.now(); W.localStorage.setItem(FLAG, JSON.stringify(f)); } catch (e) {} }
  function isReturning(go) { return !!parse(lsGet(FLAG)).seen || !/^直接開始/.test(label(go)) || hasProgress(); }

  /* ================= 3. 樣式 ================= */
  /* 每款遊戲的 CSS 都不一樣（.card p、section div……）：先用 all:unset 把繼承以外的東西全部歸零，再寫自己的。 */
  var css = el('style'); css.id = 'si-css';
  css.textContent = [
    '#si-box,#si-box *,#si-panel,#si-panel *{all:unset;box-sizing:border-box;touch-action:manipulation;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none}',
    '#si-box,#si-panel{display:block;font-family:' + FONT + ';font-size:14px;font-weight:700;line-height:1.5;color:#5A3A2E;text-align:center;letter-spacing:0;white-space:normal;overflow-wrap:anywhere;-webkit-font-smoothing:antialiased}',
    '#si-box{position:relative;flex:0 0 auto;align-self:center;justify-self:center;grid-column:1/-1;width:100%;max-width:400px;margin:0 auto}',
    '#si-box[data-gap]{margin-bottom:10px}',
    '#si-box[hidden],#si-panel[hidden],#si-box [hidden],#si-panel [hidden]{display:none!important}',
    '#si-box .si-top,#si-panel .si-top{display:flex;align-items:center;justify-content:center;gap:10px}',
    '#si-box .si-icon,#si-panel .si-icon{display:block;flex:0 0 40px;width:40px;height:40px;border-radius:24%;overflow:hidden;box-shadow:0 2px 0 rgba(90,58,46,.18)}',
    '#si-box .si-icon img,#si-panel .si-icon img{display:block;width:100%;height:100%}',
    '#si-box .si-tags,#si-box .si-ranks,#si-panel .si-tags,#si-panel .si-ranks{display:flex;flex-wrap:wrap;justify-content:center;gap:5px 6px;min-width:0}',
    '#si-box .si-tags span,#si-panel .si-tags span{display:block;font-size:12px;font-weight:700;line-height:18px;background:rgba(90,58,46,.1);border-radius:999px;padding:1px 10px;white-space:nowrap}',
    '#si-box .si-ranks span,#si-panel .si-ranks span{display:block;max-width:100%;font-size:12px;font-weight:900;line-height:18px;background:#F6CE6B;border:1.5px solid #5A3A2E;border-radius:999px;padding:0 9px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '#si-box .si-ranks .reno,#si-panel .si-ranks .reno{background:#F6A6B5}',
    '#si-box .si-desc,#si-panel .si-desc{display:block;margin-top:6px;font-size:14px;line-height:1.5;text-wrap:balance}',
    '#si-box .si-rh,#si-panel .si-rh{display:block;margin:7px 0 4px;font-size:12px;font-weight:900;color:#A08876}',
    '#si-box .si-note,#si-box .si-hold,#si-panel .si-note,#si-panel .si-hold{display:block;margin-top:5px;font-size:12px;color:#A08876;text-wrap:balance}',
    '#si-box .si-line{display:block;height:18px;margin-top:6px;font-size:12px;line-height:18px;font-weight:900;color:#5A3A2E;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '#si-box .si-more,#si-panel .si-less{position:relative;display:inline-block;flex:0 0 auto;font-size:12px;font-weight:900;line-height:18px;padding:12px 10px 8px;margin:-11px -6px -7px;color:#5A3A2E;text-decoration:underline;text-underline-offset:3px;white-space:nowrap;cursor:pointer}',
    '#si-box .si-more:focus-visible,#si-panel .si-less:focus-visible{outline:3px solid #5A3A2E;outline-offset:2px;border-radius:6px}',
    /* 收短的級數（data-lv）：0 全部寫出來；1 收掉補充說明和拿法；2 收掉排行；3 介紹剩一行；4 只剩標籤；5 只剩一行字 */
    '#si-box:not([data-lv="0"]) .si-note,#si-box:not([data-lv="0"]) .si-hold{display:none}',
    '#si-box:not([data-lv="0"]):not([data-lv="1"]) .si-rh,#si-box:not([data-lv="0"]):not([data-lv="1"]) .si-ranks{display:none}',
    '#si-box[data-lv="0"] .si-more{display:none}',
    '#si-box[data-lv="3"] .si-desc{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:4px;line-height:20px}',
    '#si-box[data-lv="4"] .si-desc,#si-box[data-lv="5"] .si-desc,#si-box[data-lv="5"] .si-tags,#si-box[data-lv="2"] .si-icon,#si-box[data-lv="3"] .si-icon,#si-box[data-lv="4"] .si-icon,#si-box[data-lv="5"] .si-icon{display:none}',
    '#si-box[data-lv="3"] .si-tags,#si-box[data-lv="4"] .si-tags{flex-wrap:nowrap;overflow:hidden}',
    '#si-box[data-lv="3"] .si-top,#si-box[data-lv="4"] .si-top{gap:6px}',
    '#si-box[data-lv="4"] .si-line{margin-top:3px}',
    '#si-box[data-lv="5"]{display:flex;align-items:center;justify-content:center;gap:8px;height:20px}',
    '#si-box[data-lv="5"] .si-line{margin:0}',
    /* 「更多」打開的那一塊：貼在按鈕上方，兩顆大按鈕照樣看得到、按得到 */
    '#si-panel{position:absolute;z-index:60;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;background:#FFF9EE;border-radius:18px;padding:14px 14px 8px;box-shadow:0 4px 0 1px rgba(90,58,46,.3),0 0 0 1.5px rgba(90,58,46,.3);animation:si-in .16s ease-out}',
    '#si-panel *{touch-action:pan-y}',
    '#si-panel .si-less{display:block;width:max-content;margin:0 auto;padding:12px 20px 8px;font-size:13px}',
    '@keyframes si-in{from{opacity:0;transform:translateY(8px)}}',
    /* 倒數：底色用按鈕自己的 background-image 畫（在字的下面），數字是一顆小圓 */
    '.si-run{background-repeat:no-repeat!important;background-position:100% 0!important;background-size:var(--si-gone,0%) 100%!important;background-image:linear-gradient(rgba(255,249,238,.62),rgba(255,249,238,.62))!important}',
    '.si-run.si-pale{background-position:0 0!important;background-size:var(--si-left,100%) 100%!important;background-image:linear-gradient(rgba(246,206,107,.6),rgba(246,206,107,.6))!important}',   // 米白色的按鈕：變淡看不出來，改成黃色的一條慢慢流掉
    '.si-run:not(.si-abs){position:relative!important}',
    '.si-run .si-cd{all:unset;position:absolute;right:12px;top:50%;width:26px;height:26px;margin-top:-13px;border-radius:50%;background:#5A3A2E;color:#FFF9EE;font:800 15px/27px "Baloo 2",' + FONT + ';text-align:center;letter-spacing:0;pointer-events:none;box-sizing:border-box;animation:si-tick 1s ease-out infinite}',
    '@keyframes si-tick{0%{transform:scale(1.18)}25%,100%{transform:scale(1)}}'
  ].join('\n');

  /* ================= 4. 介紹那一塊 ================= */
  var box = null, panel = null, line = null, cur = null, state = 'wait';
  function strs(a, n, len) { return (Array.isArray(a) ? a : []).filter(function (t) { return typeof t === 'string' && t.trim(); }).slice(0, n).map(function (t) { return t.trim().slice(0, len); }); }
  var ranks = strs(info.r, 12, 20), tags = strs(info.t, 5, 20).filter(function (t) { return t !== ranks[0]; }).slice(0, 4), desc = String(info.d || '');
  function fill(into, moreBtn) {   // 和以前首頁說明卡同樣的內容、同樣的字、同樣的膠囊
    var top = el('div', 'si-top'), t = el('div', 'si-tags'), r = el('div', 'si-ranks');
    if (cfg.icon && /^\/icons\/[a-z0-9-]+\.svg$/.test(info.i || '')) { var ic = el('span', 'si-icon'), im = el('img'); im.alt = ''; im.draggable = false; im.onerror = function () { ic.remove(); }; im.src = info.i; ic.appendChild(im); top.appendChild(ic); }
    tags.forEach(function (x) { t.appendChild(el('span', null, x)); });
    top.appendChild(t); if (moreBtn) top.appendChild(moreBtn);
    into.appendChild(top);
    if (desc) into.appendChild(el('div', 'si-desc', desc));
    if (ranks.length) {
      into.appendChild(el('div', 'si-rh', '同類玩法的榜上位置（2026/12 調查）'));
      ranks.forEach(function (x) { r.appendChild(el('span', /^Reno/i.test(x) ? 'reno' : null, x)); }); into.appendChild(r);
      if (info.n) into.appendChild(el('div', 'si-note', String(info.n)));
    }
    into.appendChild(el('div', 'si-hold', info.h ? '這款要把手機轉橫著玩。' : '手機直著拿就能玩。'));
  }
  function build() {
    box = el('div'); box.id = 'si-box'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', '遊戲介紹');
    var more = el('button', 'si-more', '更多'); more.type = 'button'; more.setAttribute('aria-expanded', 'false'); more.setAttribute('aria-label', '看完整介紹');
    more.addEventListener('click', function () { openPanel(more); });
    fill(box, more);
    line = el('div', 'si-line'); line.hidden = true; box.appendChild(line);
  }
  /* 那組按鈕共同的外層；裡面只有按鈕的話介紹放在它前面，還有別的東西（標題、說明）就放在第一顆按鈕前面 */
  function spot(f) {
    if (cfg.before) { try { var c = doc.querySelector(cfg.before); if (c && rect(c).height) return c; } catch (e) {} }
    var p = f.tut.parentElement; while (p && !p.contains(f.go)) p = p.parentElement;
    if (!p || p === doc.body) return f.tut.compareDocumentPosition(f.go) & 2 ? f.go : f.tut;
    var only = true, w = doc.createTreeWalker(p, 5), n;
    while ((n = w.nextNode())) {
      var e = n.nodeType === 1 ? n : n.parentElement;
      if (e.closest('button,a,[role="button"]') || box.contains(e)) continue;
      if (n.nodeType === 3 ? n.nodeValue.trim() : /^(svg|canvas|img|input|select)$/i.test(n.tagName)) { only = false; break; }
    }
    if (only) {
      var dir = function (e) { var c = getComputedStyle(e); return /flex/.test(c.display) && /^row/.test(c.flexDirection); };
      return p.parentElement && dir(p.parentElement) && !dir(p) ? p.firstElementChild : p;   // 圖和按鈕左右並排的版面：放進按鈕那一欄，不要變成第三欄
    }
    var first = f.tut.compareDocumentPosition(f.go) & 2 ? f.go : f.tut; while (first.parentElement !== p) first = first.parentElement;
    return first;
  }

  /* ---------- 放得下嗎 ---------- */
  function area() {
    var nv = W.SuisingNav, i = nv && nv.insets ? nv.insets() : { left: 0, top: 0 };
    return { l: i.left, t: i.top, r: i.left + W.innerWidth, b: i.top + W.innerHeight };
  }
  function inside(r, A, s) { return r.left >= A.l - s && r.top >= A.t - s && r.right <= A.r + s && r.bottom <= A.b + s; }
  function baseline() {   // 還沒放介紹時，畫面上看得到的東西
    var A = area(), out = { items: [], over: [], A: A }, list = doc.body.querySelectorAll('button,a,input,select,[role="button"],h1,h2,h3,p,small,canvas,svg,img'), i, e, r;
    for (i = 0; i < list.length; i++) {
      e = list[i]; if (e.closest(OURS) || (e.ownerSVGElement)) continue;
      r = rect(e); if (r.width < 2 || r.height < 2 || !inside(r, A, 1)) continue;
      var ctl = /^(BUTTON|A|INPUT|SELECT)$/.test(e.tagName) || e.getAttribute('role') === 'button', pic = /^(canvas|svg|img)$/i.test(e.tagName);
      if (pic) { if (e.closest('button,a') || r.height < 56) continue; var t = doc.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!t || !(e.contains(t) || t.contains(e))) continue; }
      if (!pic && !hit(e)) continue;                          // 被開始卡片蓋住的遊戲介面不算
      out.items.push({ e: e, ctl: ctl, pic: pic, w: r.width, h: r.height, near: !inside(r, A, -6) });
    }
    for (e = box.parentElement; e && e !== root; e = e.parentElement) out.over.push({ e: e, h: e.scrollHeight - e.clientHeight, w: e.scrollWidth - e.clientWidth, card: inside(rect(e), A, -6) });
    return out;
  }
  function fits(b) { var y = squeezed(b); if (y) api.why.push(box.getAttribute('data-lv') + ' ' + y); return !y; }
  function squeezed(b) {   // 有東西被擠掉就回傳是什麼（空字串＝放得下）
    var i, r, br = rect(box);
    if (!inside(br, b.A, 0) || !hit(cur.tut) || !hit(cur.go)) return 'box';
    for (i = 0; i < b.over.length; i++) {
      var o = b.over[i]; r = rect(o.e);
      if (o.e.scrollHeight - o.e.clientHeight > Math.max(0, o.h) + 2 || o.e.scrollWidth - o.e.clientWidth > Math.max(0, o.w) + 2) return 'scroll';
      if (o.card && !inside(r, b.A, -6)) return 'card';       // 開始卡片原本四邊都有留白的，不要頂到畫面邊緣
    }
    for (i = 0; i < b.items.length; i++) {
      var it = b.items[i]; r = rect(it.e);
      if (!inside(r, b.A, it.near ? 1 : -6)) return 'edge ' + it.e.tagName;
      if (it.pic) { if (r.height < it.h * .55 || r.width < it.w * .55) return 'pic'; if (r.height * r.width > (b.A.r - b.A.l) * (b.A.b - b.A.t) * .5) continue; }
      else if (r.height < it.h - 2 || r.width < it.w - 2 || (it.ctl && !hit(it.e))) return 'small ' + it.e.tagName;   // 按鈕和字不准被壓扁
      if (!it.e.contains(box) && Math.min(r.right, br.right) - Math.max(r.left, br.left) > 1 && Math.min(r.bottom, br.bottom) - Math.max(r.top, br.top) > 1) return 'overlap ' + it.e.tagName;
    }
    return '';
  }
  var lastFit = '';
  function repaint() { api.auto = 1; try { W.dispatchEvent(new Event('resize')); } catch (e) {} api.auto = 0; }
  function fit() {
    if (!box || !box.isConnected || !cur) return;
    box.hidden = true; box.removeAttribute('data-gap');
    var b = baseline(), lv, more = box.querySelector('.si-more'); box.hidden = more.hidden = false; api.why = [];
    var next = box.nextElementSibling; if (next && Math.min(Math.abs(rect(next).top - rect(box).bottom), Math.abs(rect(next).right - rect(box).left)) < 6) box.setAttribute('data-gap', '');   // 外層沒有用 gap 排的：自己留一點距離
    for (lv = 0; lv <= 5; lv++) { box.setAttribute('data-lv', lv); if (fits(b)) break; }
    api.tight = lv > 5; if (lv > 5) { lv = 5; box.hidden = true; }   // 連一行都放不下（直式遊戲把手機橫過來）：介紹先收掉，遊戲原本的版面優先；倒數照樣在按鈕上
    api.level = lv;
    var k = lv + '|' + W.innerWidth + '|' + W.innerHeight;
    if (k !== lastFit) {                                      // 開始畫面用 canvas 畫插圖的遊戲：高度變了，請它重畫一次；重畫之後擠掉東西就再收短一級
      lastFit = k; repaint();
      while (!api.tight && !fits(b)) { if (lv === 5) { api.tight = box.hidden = true; repaint(); } else { box.setAttribute('data-lv', ++lv); repaint(); } }
      api.level = lv; lastFit = lv + '|' + W.innerWidth + '|' + W.innerHeight;
    }
    more.hidden = lv === 0 || box.hidden;                     // 看不到的時候也要從 Tab 順序拿掉（start.js 會照 [hidden] 判斷）
  }

  /* ---------- 「更多」 ---------- */
  function hostOf(e) {   // 最裡面那層「蓋滿遊戲區、有定位」的容器：放在它裡面，轉了 90 度的橫式遊戲方向才會對
    var A = area(), p = e.parentElement;
    for (; p && p !== doc.body; p = p.parentElement) { var r = rect(p); if (getComputedStyle(p).position !== 'static' && r.width >= (A.r - A.l) * .9 && r.height >= (A.b - A.t) * .85) return p; }
    return doc.body;
  }
  function local(e, host) { var x = 0, y = 0, n = e; while (n && n !== host) { x += n.offsetLeft; y += n.offsetTop; var q = n.offsetParent; for (var s = n.parentElement; s && s !== q && s !== host; s = s.parentElement) { y -= s.scrollTop; } n = q; if (n && n !== host) { x += n.clientLeft; y += n.clientTop - n.scrollTop; } } return { x: x, y: y }; }
  function openPanel(btn) {
    if (panel) { closePanel(); return; }
    var host = hostOf(box), f = cur; panel = el('div'); panel.id = 'si-panel'; panel.setAttribute('role', 'region'); panel.setAttribute('aria-label', '完整介紹');
    fill(panel, null);
    var less = el('button', 'si-less', '收起'); less.type = 'button'; less.addEventListener('click', function () { closePanel(); try { btn.focus({ preventScroll: true }); } catch (e) {} }); panel.appendChild(less);
    host.appendChild(panel);
    var hw = host.clientWidth, hh = host.clientHeight, w = Math.min(hw - 24, 400), b = local(box, host), top = Math.min(local(f.tut, host).y, local(f.go, host).y) - 8, st = panel.style;
    var room = top - 8; if (room < 110) { top = hh - 8; room = hh - 16; }   // 按鈕上面實在沒有空間（很矮的橫式畫面）：用整個高度
    st.width = w + 'px'; st.left = Math.max(12, Math.min(hw - w - 12, b.x + box.offsetWidth / 2 - w / 2)) + 'px'; st.maxHeight = room + 'px';
    var ph = panel.offsetHeight; st.top = Math.max(8, Math.min(top - ph, b.y + box.offsetHeight - ph)) + 'px';
    btn.setAttribute('aria-expanded', 'true'); api.panel = true;
    try { less.focus({ preventScroll: true }); } catch (e) {}
  }
  function closePanel() { if (!panel) return; panel.remove(); panel = null; api.panel = false; var m = box && box.querySelector('.si-more'); if (m) m.setAttribute('aria-expanded', 'false'); }

  /* ================= 5. 倒數 ================= */
  var left = SECONDS * 1000, target = null, badge = null, last = 0, lastCheck = 0;
  function own() { return !!doc.querySelector('[data-autostart="own"]'); }
  function linked() {   // 帶著邀請代碼、分享碼進來的：玩家有自己要去的地方，不要替他選
    if (location.hash.length > 1) return true;
    try { var odd = false; new URLSearchParams(location.search).forEach(function (v, k) { if (!/^(utm_|fbclid$|gclid$|igsh|ref$|source$|v$)/.test(k)) odd = true; }); return odd; } catch (e) { return false; }
  }
  function undress() { if (badge) { badge.remove(); badge = null; } if (target) { target.classList.remove('si-run', 'si-abs', 'si-pale'); target.style.removeProperty('--si-left'); target.style.removeProperty('--si-gone'); } }
  function dress() {
    if (!badge || badge.parentNode !== target) { if (!badge) { badge = el('span', 'si-cd'); badge.setAttribute('aria-hidden', 'true'); } target.appendChild(badge); }
    if (!target.classList.contains('si-run')) { var cs = getComputedStyle(target), c = /(\d+)\D+(\d+)\D+(\d+)/.exec(cs.backgroundColor); if (/absolute|fixed/.test(cs.position)) target.classList.add('si-abs'); if (!c || (+c[1] > 235 && +c[2] > 225 && +c[3] > 205) || /, 0\)$/.test(cs.backgroundColor)) target.classList.add('si-pale'); target.classList.add('si-run'); }
    var n = String(Math.max(1, Math.ceil(left / 1000))); if (badge.textContent !== n) badge.textContent = n;
    var pc = left / SECONDS / 10; target.style.setProperty('--si-left', pc.toFixed(2) + '%'); target.style.setProperty('--si-gone', (100 - pc).toFixed(2) + '%');
  }
  function setState(s) { state = api.state = s; }
  function cancel(quiet) {
    if (state !== 'run') return;
    setState('cancelled'); undress(); if (line && quiet) line.textContent = '\u00a0';   // 有的遊戲按了之後還留在同一張畫面（換成選模式）：倒數那句話不要留著
    if (line && !quiet) { line.style.minWidth = line.offsetWidth + 'px'; line.textContent = '不急，慢慢選。'; }   // 換一句話、留著同樣的大小：版面不會跳，手指底下的「更多」也不會跑掉
  }
  function startCountdown() {
    if (cfg.countdown === false || own() || linked()) { setState('off'); return; }
    api.returning = isReturning(cur.go); target = api.returning ? cur.go : cur.tut;
    line.textContent = SECONDS + ' 秒沒有選擇，就會' + (!api.returning ? '開始新手教學。' : /^直接開始/.test(label(cur.go)) ? '直接開始玩。' : '繼續玩。'); line.hidden = false;
    setState('run'); dress();
  }
  function frame(t) {
    if (state !== 'run') return;
    var dt = last ? t - last : 0; last = t;
    if (doc.hidden || dt > 500) dt = 0;                       // 切到背景時 rAF 會停：回來的第一格不算時間＝暫停
    if (t - lastCheck > 100) {
      lastCheck = t;
      if (own()) { undress(); line.hidden = true; setState('off'); return; }
      if (!doc.hidden && !hit(target)) { cancel(); return; }  // 開始畫面不見了，或有東西蓋上來
    }
    left -= dt;
    if (left <= 0) { fire(); return; }
    dress(); requestAnimationFrame(frame);
  }
  var firing = false;
  /* 自動開始的那一下不是真的手指，瀏覽器不准出聲音：遊戲這時候建的 AudioContext 會一直是 suspended，而有些遊戲只在建立的時候開一次聲音。
     所以從自動開始到玩家第一次真的碰畫面之間，記下誰用過聲音；第一次碰的時候替它們叫醒。之後把原本的函式還回去。 */
  function keepAudio() {
    var P = (W.BaseAudioContext || W.AudioContext || W.webkitAudioContext || {}).prototype, used = [], old = {}, ours = {}; if (!P) return;
    ['createGain', 'createOscillator', 'createBufferSource'].forEach(function (n) {
      var f = P[n]; if (typeof f !== 'function') return;
      old[n] = f; P[n] = ours[n] = function () { if (used.indexOf(this) < 0) used.push(this); return f.apply(this, arguments); };
    });
    var ctors = {};
    if (typeof Proxy === 'function' && typeof Reflect === 'object') ['AudioContext', 'webkitAudioContext'].forEach(function (n) {   // 這段時間才建立、還沒發過聲音的也要記
      var A = W[n]; if (typeof A !== 'function') return;
      var px = new Proxy(A, { construct: function (t, args, nt) { var c = Reflect.construct(t, args, nt === px ? t : nt); if (used.indexOf(c) < 0) used.push(c); return c; } });
      try { W[n] = px; ctors[n] = [A, px]; } catch (e) {}
    });
    var EV = ['pointerup', 'touchend', 'click', 'keydown'];   // 這幾種才算「使用者手勢」
    function wake(e) {
      if (!e.isTrusted) return;
      used.forEach(function (c) { if (c.state === 'suspended') try { var q = c.resume(); if (q && q.catch) q.catch(function () {}); } catch (x) {} });
      if (e.type !== 'click' && e.type !== 'keydown') return;  // 一次點擊會依序來 pointerup、touchend、click：到最後一個才收工
      EV.forEach(function (n) { W.removeEventListener(n, wake, true); });
      for (var n in old) if (P[n] === ours[n]) P[n] = old[n];
      for (n in ctors) if (W[n] === ctors[n][1]) W[n] = ctors[n][0];
    }
    EV.forEach(function (n) { W.addEventListener(n, wake, true); });
  }
  function fire() {
    if (state !== 'run') return;
    setState('fired'); undress(); closePanel(); line.textContent = '\u00a0';
    var b = target, r = rect(b), o = { bubbles: true, cancelable: true, composed: true, view: W, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
    /* 照真的手指點一下的順序送：有的遊戲聽 pointerdown，有的聽 click */
    firing = true; try { keepAudio(); } catch (e) {}
    try {
      ['pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach(function (n) {
        var p = /^pointer/.test(n), C = p && W.PointerEvent ? W.PointerEvent : W.MouseEvent, d = {}; for (var k in o) d[k] = o[k];
        d.buttons = /down$/.test(n) ? 1 : 0; if (p) { d.pointerId = 1; d.pointerType = 'touch'; d.isPrimary = true; }
        b.dispatchEvent(new C(n, d));
      });
      if (b.isConnected && rect(b).width) b.click();
    } finally { firing = false; }
    /* 真的有人在玩（之後碰過一下）才記成「玩過了」；放著沒人理的分頁不算 */
    var once = function (e) { if (!e.isTrusted) return; W.removeEventListener('pointerdown', once, true); W.removeEventListener('keydown', once, true); markSeen(); };
    W.addEventListener('pointerdown', once, true); W.addEventListener('keydown', once, true);
  }
  function within(n, e) { return !!(n && e.target && e.target.nodeType && n.contains(e.target)); }
  W.addEventListener('pointerdown', function (e) {
    if (firing) return;
    if (panel && !within(panel, e) && !(box && within(box.querySelector('.si-more'), e))) closePanel();
    cancel(within(target, e));                                // 按的就是那一顆：安靜地停掉，讓遊戲自己處理這一下
  }, true);
  W.addEventListener('keydown', function (e) { if (firing) return; if (e.key === 'Escape' && panel) closePanel(); cancel(); }, true);
  W.addEventListener('wheel', function () { cancel(); }, { capture: true, passive: true });
  ['pointerup', 'click'].forEach(function (n) { W.addEventListener(n, function (e) { if (!firing && e.isTrusted && cur && (within(cur.tut, e) || within(cur.go, e))) markSeen(); }, true); });

  /* ================= 6. 開始 ================= */
  function place(f) {
    cur = f; if (!box) build();
    if (!css.isConnected) (doc.head || root).appendChild(css);
    var at = spot(f); at.parentElement.insertBefore(box, at);
    return true;
  }
  var t0 = 0, againT = 0, slowT = 0, refitT = 0;   // againT：0 沒在等、1 馬上看、2 慢慢看
  function refit() { clearTimeout(refitT); refitT = setTimeout(function () { try { if (box && box.isConnected && cur && cur.tut.isConnected && rect(cur.tut).width && !panel) fit(); } catch (e) {} }, 60); }
  /* 遊戲把開始畫面整塊重畫（例如玩家回到標題）：介紹被洗掉了就補回去。倒數不會再來一次。 */
  function again() { if (box && !box.isConnected) { var f = find(); if (f) { place(f); if (state !== 'run') line.hidden = true; fit(); } } }
  function begin() {
    var f = null; try { f = find(); } catch (e) {}
    if (!f) { if (Date.now() - t0 < 6000) setTimeout(begin, 80); return; }
    try {
      place(f); startCountdown(); fit();
      if (state === 'run') requestAnimationFrame(frame);
      W.addEventListener('resize', function () { if (!api.auto) refit(); });
      doc.addEventListener('suising:nav-change', refit); W.addEventListener('load', refit);
      if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(refit);
      if (typeof MutationObserver === 'function') { new MutationObserver(function (list) {   // 有按鈕冒出來就馬上看；遊戲裡其他的小東西（火花、數字）一秒看一次就好
        if (box.isConnected || againT === 1) return;
        var quick = list.some(function (m) { return Array.prototype.some.call(m.addedNodes, function (e) { return e.nodeType === 1 && (e.matches('button,a,[role="button"]') || (e.firstElementChild && e.querySelector('button,a,[role="button"]'))); }); });
        if (!quick && againT) return;
        clearTimeout(slowT); againT = quick ? 1 : 2; slowT = setTimeout(function () { againT = 0; try { again(); } catch (e) {} }, quick ? 120 : 1000);
      }).observe(doc.body, { childList: true, subtree: true }); }
    } catch (e) { undress(); if (box) box.remove(); setState('off'); }   // 出任何錯都退回遊戲原本的樣子
  }
  function go() { t0 = Date.now(); begin(); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', go); else go();
})();
