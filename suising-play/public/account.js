/* 棉被怪遊樂場：登入與雲端存檔（首頁和每個遊戲共用）。
   不登入也能玩，進度存在瀏覽器裡；用 Google 登入後，進度會另外保存到伺服器，換裝置也拿得回來。
   遊戲頁在載入這支程式前先設定：
     window.SuisingGame = { game:'duvet', get:()=>存檔物件, set:(存檔物件)=>套用, score:(存檔物件)=>數字 }
   頁面上有 [data-sa-slot] 的元素會被放進一顆帳號按鈕；有 [data-sa-card] 的元素會被放進首頁用的帳號卡片。 */
(function () {
  'use strict';
  if (window.SuisingAccount) return;

  var G = window.SuisingGame || null;
  var st = { status: null, user: null, lastSig: '', lastUpload: 0, gsi: null, busy: false };
  var REMIND_KEY = 'suising-remind-at';
  var REMIND_AFTER_MS = 150 * 1000;        // 這次玩了多久之後提醒
  var REMIND_EVERY_MS = 20 * 3600 * 1000;  // 按過「先不要」後，多久內不再提醒
  var UPLOAD_GAP_MS = 65 * 1000;
  var listeners = [];

  function api(path, body) {
    return fetch(path, body === undefined ? { credentials: 'same-origin' } : {
      method: 'POST', credentials: 'same-origin', keepalive: true,
      headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
    }).then(function (r) { return r.json(); });
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  /* ---------- 樣式（和遊戲同一套：奶油布、針腳、補丁） ---------- */
  var css = document.createElement('style');
  css.textContent = [
    '.sa-chip{font:inherit;font-weight:900;font-size:12px;line-height:1.3;padding:4px 12px;border-radius:999px;border:2px dashed #5A3A2E;background:#F6CE6B;color:#5A3A2E;cursor:pointer;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}',
    '.sa-chip.in{background:#FFF9EE}',
    '.sa-chip:focus-visible,.sa-btn:focus-visible,.sa-link:focus-visible{outline:3px solid #5A3A2E;outline-offset:2px}',
    '.sa-back{position:fixed;inset:0;z-index:50;background:rgba(60,36,26,.45);display:flex;flex-direction:column;justify-content:flex-end;font-family:"Chiron GoRound TC","Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif;color:#5A3A2E;line-height:1.55}',
    '.sa-back[hidden]{display:none}',
    '.sa-sheet{background:#F8EFDF;border-radius:24px 24px 0 0;width:100%;max-width:520px;margin:0 auto;padding:18px 16px 22px;max-height:88%;overflow-y:auto;display:flex;flex-direction:column;gap:12px;animation:sa-up .22s ease-out}',
    '@keyframes sa-up{from{transform:translateY(40px);opacity:0}}',
    '.sa-sheet h2{font-size:19px;font-weight:900;margin:0}',
    '.sa-sheet p{font-size:14px;margin:0}',
    '.sa-soft{color:#A08876}',
    '.sa-box{background:#FFF9EE;border:2px dashed #5A3A2E;border-radius:16px;padding:12px 14px;display:flex;flex-direction:column;gap:8px}',
    '.sa-slots{font-weight:900;font-size:14px}',
    '.sa-slots b{font-family:"Baloo 2","Chiron GoRound TC",sans-serif;font-size:20px}',
    '.sa-check{display:flex;gap:10px;align-items:flex-start;font-size:13px;cursor:pointer}',
    '.sa-check input{width:20px;height:20px;flex:0 0 20px;margin:1px 0 0;accent-color:#5A3A2E}',
    '.sa-g{min-height:44px;display:flex;justify-content:center}',
    '.sa-row{display:flex;gap:8px;flex-wrap:wrap}',
    '.sa-btn{font:inherit;font-weight:900;font-size:14px;padding:9px 16px;border-radius:999px;border:2px dashed #5A3A2E;background:#FFF9EE;color:#5A3A2E;cursor:pointer;flex:1 1 auto}',
    '.sa-btn.main{background:#F6CE6B}',
    '.sa-link{font:inherit;font-size:12px;color:#A08876;text-decoration:underline;background:none;border:0;padding:4px 0;cursor:pointer}',
    '.sa-msg{font-size:13px;font-weight:700;min-height:1.2em}',
    '.sa-card{display:flex;align-items:center;gap:14px;background:#FFF9EE;border-radius:24px;padding:16px 18px;position:relative}',
    '.sa-card::after{content:"";position:absolute;inset:7px;border:2.5px dashed #5A3A2E;border-radius:18px;pointer-events:none}',
    '.sa-card>div{flex:1;min-width:0;position:relative;z-index:1}',
    '.sa-card h3{font-size:16px;font-weight:900;margin:0}',
    '.sa-card p{font-size:13px;color:#A08876;margin:2px 0 0}',
    '.sa-card .sa-btn{flex:0 0 auto;position:relative;z-index:1}',
    '.sa-toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:60;background:#5A3A2E;color:#FFF9EE;font-weight:700;font-size:13px;padding:8px 16px;border-radius:999px;max-width:calc(100% - 32px);text-align:center;pointer-events:none;font-family:"Chiron GoRound TC","Noto Sans TC",system-ui,sans-serif}',
    '@media (prefers-reduced-motion: reduce){.sa-sheet{animation:none}}'
  ].join('\n');
  document.head.appendChild(css);

  var toastT;
  function toast(text) {
    var t = document.querySelector('.sa-toast') || document.body.appendChild(el('div', 'sa-toast'));
    t.textContent = text; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 3200);
  }

  /* ---------- 面板 ---------- */
  var back = el('div', 'sa-back'); back.hidden = true; back.id = 'sa-back';
  var sheet = el('div', 'sa-sheet'); sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-labelledby', 'sa-title');
  back.appendChild(sheet);
  back.addEventListener('click', function (e) { if (e.target === back) close(); });
  function close() { back.hidden = true; }
  function mount() { if (!back.parentNode) document.body.appendChild(back); }

  function render(reason) {
    sheet.textContent = '';
    var s = st.status, u = st.user;
    if (u) {
      var h = el('h2', null, '嗨，' + (u.name || '賴床的人')); h.id = 'sa-title'; sheet.appendChild(h);
      sheet.appendChild(el('p', null, '進度會自動保存，換手機用同一個 Google 帳號登入就拿得回來。'));
      var box = el('div', 'sa-box');
      box.appendChild(el('p', 'sa-soft', '登入信箱：' + u.email));
      var lab = el('label', 'sa-check'), cb = el('input'); cb.type = 'checkbox'; cb.id = 'sa-mkt'; cb.checked = !!u.marketing;
      lab.appendChild(cb); lab.appendChild(el('span', null, '有新遊戲或活動時，寄信通知我。'));
      cb.addEventListener('change', function () {
        api('/api/marketing', { marketing: cb.checked }).then(function (r) { if (r.ok) { st.user = r.user; toast(cb.checked ? '好，有新東西會寄信給你。' : '好，不會寄信給你。'); } });
      });
      box.appendChild(lab); sheet.appendChild(box);
      var msg = el('p', 'sa-msg'); sheet.appendChild(msg);
      var row = el('div', 'sa-row');
      var now = el('button', 'sa-btn main', '現在存一次'); now.type = 'button'; now.id = 'sa-save-now';
      now.addEventListener('click', function () { if (!G) { msg.textContent = '進到遊戲裡才有進度可以存。'; return; } upload(true).then(function (r) { msg.textContent = r && r.ok ? (r.skipped ? '剛剛才存過，一分鐘後再試。' : '存好了。') : '沒存成功，晚點再試。'; }); });
      var out = el('button', 'sa-btn', '登出'); out.type = 'button'; out.id = 'sa-logout';
      out.addEventListener('click', function () { api('/api/logout', {}).then(function () { st.user = null; changed(); close(); toast('已登出。進度還留在這台裝置上。'); }); });
      var done = el('button', 'sa-btn', '關閉'); done.type = 'button'; done.addEventListener('click', close);
      row.appendChild(now); row.appendChild(out); row.appendChild(done); sheet.appendChild(row);
      var del = el('button', 'sa-link', '刪除帳號和伺服器上的進度'); del.type = 'button'; del.id = 'sa-delete';
      var armed = 0;
      del.addEventListener('click', function () {
        if (Date.now() - armed < 5000) { api('/api/delete', {}).then(function () { st.user = null; changed(); refreshStatus(); close(); toast('帳號已刪除。這台裝置上的進度還在。'); }); }
        else { armed = Date.now(); del.textContent = '再按一次確認刪除（刪了就救不回來）'; }
      });
      sheet.appendChild(del);
      return;
    }
    var t = el('h2', null, reason === 'remind' ? '玩到這裡了，要不要把進度存起來？' : '登入保存進度'); t.id = 'sa-title'; sheet.appendChild(t);
    sheet.appendChild(el('p', null, '現在的進度只存在這台裝置的瀏覽器裡，清掉瀏覽資料或換手機就沒了。用 Google 登入後會另外保存一份，之後拿得回來。不登入也可以繼續玩。'));
    var slots = el('div', 'sa-box');
    var line = el('div', 'sa-slots');
    if (s && s.left > 0) { line.appendChild(document.createTextNode('目前暫時只開放 ' + s.cap + ' 個名額，還剩 ')); line.appendChild(el('b', null, String(s.left))); line.appendChild(document.createTextNode(' 個。')); }
    else line.textContent = '目前暫時只開放 ' + (s ? s.cap : 100) + ' 個名額，已經滿了。之前登入過的人仍然可以登入。';
    slots.appendChild(line);
    var lab2 = el('label', 'sa-check'), cb2 = el('input'); cb2.type = 'checkbox'; cb2.id = 'sa-mkt-new';
    lab2.appendChild(cb2); lab2.appendChild(el('span', null, '有新遊戲或活動時，寄信通知我。（可以不勾，之後也能改）'));
    slots.appendChild(lab2);
    sheet.appendChild(slots);
    var g = el('div', 'sa-g'); g.id = 'sa-google'; sheet.appendChild(g);
    var m = el('p', 'sa-msg'); m.id = 'sa-msg'; sheet.appendChild(m);
    var note = el('p', 'sa-soft'); note.style.fontSize = '12px';
    note.appendChild(document.createTextNode('登入後我們會保存你的 Google 名字、信箱和遊戲進度。詳見'));
    var a = el('a', null, '隱私權說明'); a.href = '/privacy'; a.style.color = 'inherit'; note.appendChild(a); note.appendChild(document.createTextNode('。'));
    sheet.appendChild(note);
    var later = el('button', 'sa-btn', reason === 'remind' ? '先不要，繼續玩' : '關閉'); later.type = 'button'; later.id = 'sa-later';
    later.addEventListener('click', function () { lsSet(REMIND_KEY, String(Date.now())); close(); });
    sheet.appendChild(later);
    loadGoogle().then(function () {
      if (!st.gsi || !document.getElementById('sa-google')) { m.textContent = 'Google 登入按鈕載入失敗，重新整理頁面再試。'; return; }
      google.accounts.id.renderButton(g, { theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', locale: 'zh-TW' });
    });
  }
  function open(reason) { mount(); render(reason); back.hidden = false; }

  /* ---------- Google 登入 ---------- */
  function loadGoogle() {
    if (st.gsi !== null) return Promise.resolve();
    return new Promise(function (resolve) {
      if (!st.status || !st.status.clientId) { st.gsi = false; resolve(); return; }
      var sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true;
      sc.onload = function () {
        try { google.accounts.id.initialize({ client_id: st.status.clientId, callback: function (r) { onCredential(r.credential); } }); st.gsi = true; }
        catch (e) { st.gsi = false; }
        resolve();
      };
      sc.onerror = function () { st.gsi = false; resolve(); };
      document.head.appendChild(sc);
    });
  }
  function onCredential(credential) {
    if (st.busy) return Promise.resolve(); st.busy = true;
    var cb = document.getElementById('sa-mkt-new'), msg = document.getElementById('sa-msg');
    if (msg) msg.textContent = '登入中……';
    return api('/api/login', { credential: credential, marketing: !!(cb && cb.checked) }).then(function (r) {
      st.busy = false;
      if (!r.ok) { if (msg) msg.textContent = r.message || '登入沒有成功。'; if (r.error === 'full') refreshStatus(); return; }
      st.user = r.user; changed(); close(); refreshStatus();
      var pulled = sync(r.saves);
      toast(pulled ? '登入了。已載入你之前保存的進度。' : '登入了。現在的進度已經保存。');
    }, function () { st.busy = false; if (msg) msg.textContent = '連不上伺服器，晚點再試。'; });
  }

  /* ---------- 同步：誰的進度多就用誰的 ---------- */
  function sync(saves) {
    if (!G) return false;
    var cloud = saves && saves[G.game], local = G.get();
    if (cloud && cloud.data && G.score(cloud.data) > G.score(local)) { G.set(cloud.data); st.lastSig = JSON.stringify(cloud.data); return true; }
    upload(true); return false;
  }
  function upload(force) {
    if (!G || !st.user) return Promise.resolve(null);
    var data = G.get(), sig = JSON.stringify(data), now = Date.now();
    if (!force && (sig === st.lastSig || now - st.lastUpload < UPLOAD_GAP_MS)) return Promise.resolve(null);
    st.lastUpload = now;
    return api('/api/save', { game: G.game, data: data }).then(function (r) {
      if (r.ok && !r.skipped) st.lastSig = sig;
      if (!r.ok && r.error === 'not_signed_in') { st.user = null; changed(); }
      return r;
    }, function () { return null; });
  }

  /* ---------- 頁面上的按鈕和卡片 ---------- */
  function changed() {
    document.querySelectorAll('[data-sa-slot]').forEach(function (slot) {
      slot.textContent = '';
      var b = el('button', 'sa-chip' + (st.user ? ' in' : ''), st.user ? '已保存 · ' + (st.user.name || '帳號') : '登入保存進度');
      b.type = 'button'; b.addEventListener('click', function (e) { e.stopPropagation(); open(); });
      b.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
      slot.appendChild(b);
    });
    document.querySelectorAll('[data-sa-card]').forEach(function (card) {
      card.textContent = ''; card.className = 'sa-card';
      var d = el('div'), s = st.status;
      if (st.user) { d.appendChild(el('h3', null, '嗨，' + (st.user.name || '賴床的人'))); d.appendChild(el('p', null, '你的進度會自動保存。')); }
      else {
        d.appendChild(el('h3', null, '登入保存進度'));
        d.appendChild(el('p', null, s && s.left > 0 ? '不登入也能玩。目前暫時只開放 ' + s.cap + ' 個名額，還剩 ' + s.left + ' 個。' : '不登入也能玩。目前 ' + (s ? s.cap : 100) + ' 個名額已滿。'));
      }
      var b = el('button', 'sa-btn' + (st.user ? '' : ' main'), st.user ? '帳號' : '登入'); b.type = 'button'; b.addEventListener('click', function () { open(); });
      card.appendChild(d); card.appendChild(b);
    });
    listeners.forEach(function (f) { try { f(st.user); } catch (e) {} });
  }
  function refreshStatus() { return api('/api/status').then(function (s) { if (s && s.ok) { st.status = s; changed(); } }, function () {}); }

  /* ---------- 玩到一半的提醒 ---------- */
  function scheduleRemind() {
    if (!G) return;
    var played = 0, t = setInterval(function () {
      if (document.hidden) return;
      played += 5000;
      if (st.user) { clearInterval(t); return; }
      if (played < REMIND_AFTER_MS || !back.hidden) return;
      if (!st.status || st.status.left <= 0) return;
      if (Date.now() - Number(lsGet(REMIND_KEY) || 0) < REMIND_EVERY_MS) { clearInterval(t); return; }
      if (G.score(G.get()) <= 0) return;
      clearInterval(t); lsSet(REMIND_KEY, String(Date.now())); open('remind');
    }, 5000);
  }

  /* ---------- 啟動 ---------- */
  var ready = api('/api/status').then(function (s) {
    if (!s || !s.ok || !s.clientId) throw new Error('no api');   // 後端或 Google 用戶端 ID 還沒設定好，就不顯示登入
    st.status = s;
    return api('/api/me');
  }).then(function (me) {
    st.user = me && me.user ? me.user : null;
    changed();
    if (st.user) sync(me.saves);
    scheduleRemind();
    document.addEventListener('visibilitychange', function () { if (document.hidden) upload(false); });
    window.addEventListener('pagehide', function () { upload(false); });
    setInterval(function () { if (!document.hidden) upload(false); }, 5 * 60 * 1000);
    return true;
  }).catch(function () { return false; });   // 沒有後端（例如預覽頁）就當作沒這個功能

  window.SuisingAccount = {
    ready: ready, open: open, close: close,
    user: function () { return st.user; },
    onChange: function (f) { listeners.push(f); },
    _onCredential: onCredential
  };
})();
