/* 管理頁的程式。
   安全做法：這一頁不使用遊樂場的登入狀態（cookie）。要在這裡用 Google 登入一次，拿到的憑證（ID token）只放在這一頁的記憶體裡，
   每次呼叫 /api/admin/* 都放在 Authorization 標頭送出；伺服器驗證憑證並比對 ADMIN_EMAILS。
   這一頁只在管理專用的主機（伺服器設定的 ADMIN_HOST）上才有，用的是管理專用的 Google 用戶端 ID（ADMIN_CLIENT_ID）：
   用戶端 ID 由伺服器的 /api/admin/config 告訴這一頁，這裡不寫死。遊樂場（遊戲頁）的登入在這裡不算數，那邊的頁面也拿不到這裡的憑證。
   伺服器只收簽發 10 分鐘內的憑證，過期後會請你再按一次登入。重新整理或關掉分頁，憑證就不在了。 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var token = null;                       // Google ID token：只存在這個變數裡，不寫進 cookie 或 localStorage
  var users = [], games = [], cap = 100, sortK = 'created', sortDir = -1, clientId = '', gsiReady = false;
  var DAY = 86400000;
  var API = '/api/admin';                 // 同一個主機上的管理 API；沒有別的來源
  var MKT = { explicit: '明確同意', notice: '未拒絕', none: '未同意', off: '已拒絕' }, MKT_ORDER = { explicit: 3, notice: 2, none: 1, off: 0 }, mode = 'notice', counter = 0;
  // 名單說明跟著伺服器的 MARKETING_MODE 走
  var NOTES = {
    notice: '「明確同意名單」只有勾選同意的人，是同意程度最高的一份。「可聯絡名單」是明確同意加上未拒絕的人（登入時的說明寫了會寄遊戲消息、可以隨時關閉）：只用來寄信，而且每封信都要附名單裡的取消連結。已拒絕、未同意和 13–17 歲的人兩份都不會出現。每次使用前重新下載，舊檔刪掉。',
    optin: '目前是「只聯絡勾選同意的人」模式：兩份名單內容相同，都只有明確同意的人；每封信都要附名單裡的取消連結。未同意、已拒絕和 13–17 歲的人不會出現。每次使用前重新下載，舊檔刪掉。'
  };

  function fmtT(t) { return t ? new Date(t).toLocaleString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }) : '—'; }
  function fmtN(n) {
    n = Math.floor(n || 0); if (n < 10000) return n.toLocaleString('en-US');
    var units = [[1e12, '兆'], [1e8, '億'], [1e4, '萬']];
    for (var i = 0; i < units.length; i++) if (n >= units[i][0]) { var x = n / units[i][0]; return (x >= 100 ? x.toFixed(0) : x.toFixed(1)) + units[i][1]; }
  }
  function place(u) { return [u.country, u.city].filter(Boolean).join(' · ') || '—'; }
  function val(u, k) {
    if (k === 'place') return place(u);
    if (k === 'marketing') return MKT_ORDER[u.marketing] || 0;
    if (k.indexOf('g:') === 0) { var g = u.games[k.slice(2)]; return g ? (g.score == null ? 0.5 : g.score) : -1; }
    return u[k];
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function state(text, withLogin) {
    var s = $('state'); s.textContent = ''; s.appendChild(document.createTextNode(text));
    if (withLogin) { var g = el('div'); g.id = 'g-btn'; s.appendChild(g); renderGoogle(); }
    s.hidden = false; $('board').hidden = true;
  }
  function api(path, body) {
    var opt = { headers: { authorization: 'Bearer ' + token }, credentials: 'omit', cache: 'no-store' };   // 連 cookie 都不帶
    if (body) { opt.method = 'POST'; opt.headers['content-type'] = 'application/json'; opt.body = JSON.stringify(body); }
    return fetch(path, opt);
  }
  function denied(r) {   // 回傳 true 表示已經處理（要重新登入或沒有權限）
    if (r.status === 401) { token = null; $('who').textContent = ''; state('登入已過期，請再登入一次。', true); return true; }
    if (r.status === 403) { token = null; state('這個 Google 帳號沒有管理權限。管理者信箱要設定在 ADMIN_EMAILS。', true); return true; }
    return false;
  }

  function columns() {
    return [['name', '名字'], ['email', '信箱'], ['place', '地區'], ['marketing', '行銷狀態'], ['created', '註冊時間'], ['lastLogin', '上次登入'], ['updated', '上次存檔']]
      .concat(games.map(function (g) { return ['g:' + g.slug, g.title, 'n']; }));
  }
  function render() {
    var cols = columns(), head = $('head'); head.textContent = '';
    cols.forEach(function (c) {
      var th = el('th', c[2] || null, c[1]); th.dataset.k = c[0];
      if (c[0] === sortK) th.setAttribute('aria-sort', sortDir > 0 ? 'ascending' : 'descending');
      head.appendChild(th);
    });
    head.appendChild(el('th', null, ''));
    var q = $('q').value.trim().toLowerCase();
    var list = users.filter(function (u) { return !q || (u.name + ' ' + u.email + ' ' + place(u)).toLowerCase().indexOf(q) >= 0; })
      .sort(function (a, b) { var x = val(a, sortK), y = val(b, sortK); return (typeof x === 'string' ? x.localeCompare(y, 'zh-Hant') : x - y) * sortDir; });
    var tb = $('rows'); tb.textContent = '';
    list.forEach(function (u) {
      var tr = el('tr');
      tr.appendChild(el('td', null, u.name || '—')); tr.appendChild(el('td', null, u.email)); tr.appendChild(el('td', null, place(u)));
      var td = el('td'); td.appendChild(el('span', 'pill ' + (MKT[u.marketing] ? u.marketing : 'off'), (MKT[u.marketing] || u.marketing) + (u.teen ? '・13–17 歲' : ''))); td.title = fmtT(u.marketingAt); tr.appendChild(td);
      tr.appendChild(el('td', null, fmtT(u.created))); tr.appendChild(el('td', null, fmtT(u.lastLogin))); tr.appendChild(el('td', null, fmtT(u.updated)));
      games.forEach(function (g) { var s = u.games[g.slug]; tr.appendChild(el('td', 'n', s ? (s.score == null ? '有存檔' : fmtN(s.score)) : '—')); });
      var act = el('td'), rm = el('button', 'small', '移除'); rm.type = 'button'; var armed = 0;
      rm.addEventListener('click', function () {
        if (Date.now() - armed > 5000) { armed = Date.now(); rm.textContent = '再按一次確認'; return; }
        api(API + '/remove', { id: u.id }).then(function (r) { if (!denied(r)) { $('msg').textContent = '已移除 ' + u.email + ' 的帳號和所有資料。'; load(); } });
      });
      act.appendChild(rm); tr.appendChild(act); tb.appendChild(tr);
    });
    if (!list.length) { var tr = el('tr'), td = el('td', null, users.length ? '沒有符合的人。' : '還沒有人註冊。'); td.colSpan = cols.length + 1; td.style.color = 'var(--soft)'; tr.appendChild(td); tb.appendChild(tr); }
    var now = Date.now(), count = function (f) { return users.filter(f).length; };
    $('t-users').textContent = users.length; $('t-cap').textContent = '已註冊 / ' + cap + ' 名額';
    $('t-explicit').textContent = count(function (u) { return u.marketing === 'explicit'; }); $('t-off').textContent = count(function (u) { return u.marketing === 'off'; });
    $('t-notice').textContent = count(function (u) { return u.marketing === 'notice' || u.marketing === 'none'; }); $('t-notice-label').textContent = mode === 'optin' ? '未同意' : '未拒絕';
    $('list-note').textContent = NOTES[mode] || NOTES.notice;
    $('recount').hidden = counter === users.length;   // 名額計數和實際人數不一樣時才出現
    $('t-active').textContent = count(function (u) { return u.updated && now - u.updated < 7 * DAY; });
    $('t-new').textContent = count(function (u) { return now - u.created < 7 * DAY; });
  }
  function load() {
    if (!token) { state('這一頁只有管理者看得到。請用管理者的 Google 帳號登入。（遊樂場那邊的登入不算，這裡要另外登入一次。）', true); return; }
    state('讀取名單中……');
    api(API + '/users').then(function (r) {
      if (denied(r)) return;
      return r.json().then(function (d) {
        if (!d.ok) { state(d.message || '讀不到名單。'); return; }
        users = d.users; games = d.games; cap = d.cap; mode = d.marketingMode || 'notice'; counter = d.counter; $('who').textContent = '管理者：' + d.admin;
        $('state').hidden = true; $('board').hidden = false; render();
      });
    }).catch(function () { state('連不上伺服器，晚點再試。'); });
  }
  // CSV 由伺服器產生（含公式字元的處理）；這裡只負責帶著憑證去拿，再存成檔案。
  function download(list) {
    $('msg').textContent = '下載中……';
    api(API + '/export?list=' + list).then(function (r) {
      if (denied(r)) return;
      if (!r.ok) { $('msg').textContent = '下載失敗。'; return; }
      var m = /filename\*=UTF-8''([^;]+)/.exec(r.headers.get('content-disposition') || ''), name = m ? decodeURIComponent(m[1]) : list + '.csv';
      return r.blob().then(function (b) {
        var a = el('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove();
        $('msg').textContent = '已下載「' + name + '」。用完記得刪掉，下次要用再重新下載。';
      });
    }).catch(function () { $('msg').textContent = '下載失敗。'; });
  }

  /* ---------- 這一頁自己的 Google 登入 ---------- */
  function renderGoogle() {
    var box = $('g-btn'); if (!box || !gsiReady) return;
    google.accounts.id.renderButton(box, { theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', locale: 'zh-TW' });
  }
  function start() {
    fetch(API + '/config', { credentials: 'omit', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (s) {
      clientId = s && s.ok && typeof s.clientId === 'string' ? s.clientId : '';
      if (!clientId) { state('管理功能沒有啟用：這一頁只能從管理專用的網址打開，而且伺服器要設定 ADMIN_HOST、ADMIN_CLIENT_ID 和 ADMIN_EMAILS。'); return; }
      var sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true;
      sc.onload = function () {
        try {
          google.accounts.id.initialize({ client_id: clientId, callback: function (r) { token = r.credential; load(); } });
          gsiReady = true; load();
        } catch (e) { state('Google 登入載入失敗，重新整理頁面再試。'); }
      };
      sc.onerror = function () { state('Google 登入載入失敗，重新整理頁面再試。'); };
      document.head.appendChild(sc);
    }).catch(function () { state('連不上伺服器，晚點再試。'); });
  }

  $('q').addEventListener('input', render);
  $('csv-explicit').addEventListener('click', function () { download('explicit'); });
  $('csv-contact').addEventListener('click', function () { download('contact'); });
  $('csv-all').addEventListener('click', function () { download('all'); });
  $('reload').addEventListener('click', load);
  $('recount').addEventListener('click', function () { api(API + '/recount', {}).then(function (r) { if (!denied(r)) { $('msg').textContent = '名額已經重新計算。'; load(); } }); });
  $('head').addEventListener('click', function (e) {
    var th = e.target.closest('th'); if (!th || !th.dataset.k) return;
    if (sortK === th.dataset.k) sortDir = -sortDir; else { sortK = th.dataset.k; sortDir = ['name', 'email', 'place'].indexOf(sortK) >= 0 ? 1 : -1; }
    render();
  });
  start();
})();
