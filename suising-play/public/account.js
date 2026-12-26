/* 棉被怪遊樂場：登入與雲端存檔（第二版；首頁和每個遊戲共用）。
   不登入也能玩，進度存在瀏覽器裡；用 Google 登入後，進度會另外保存到伺服器，換裝置也拿得回來。

   遊戲怎麼接（詳見 GAMES.md）：
   A. 一行就好：在 <head> 裡、遊戲自己的 script 之前放
        <script src="/account.js" data-game="slug" data-keys="localStorage 的 key" data-score="欄位"></script>
      這支程式會自己看管那些 localStorage key：登入後上傳、換裝置時載回（必要時重新整理頁面一次）。
   B. 進階：載入前先設定 window.SuisingGame = { game, get, set, score }，雲端進度會直接套用、不用重新整理。
   頁面上有 [data-sa-slot] 會放進一顆帳號按鈕（沒有就自動浮在角落）；[data-sa-card] 會放進首頁用的帳號卡片。

   行銷同意的文字版本（MKT_VER）。畫面上的字只要改了就加一版，舊版留在這裡當紀錄：
     1、2（沒有上線過）：只寄信的版本；單一勾選框加長說明的版本。
     3：勾選框「有新遊戲和好康時通知我」＋下面 DISCLOSURE 那段說明＝明確同意（explicit）；
        沒勾＝依登入說明 NOTICE 接收遊戲與活動消息（notice），可隨時關閉（off）。 */
(function () {
  'use strict';

  /* ================= 1. 同步引擎（不碰畫面；Node 測試也直接載入這一段） ================= */
  function hash(s) {   // cyrb53：只用來看內容有沒有變
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  }
  function canon(v) {  // key 排序過的 JSON，同樣內容一定得到同樣字串
    if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v);
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + canon(v[k]); }).join(',') + '}';
  }
  function cmpScore(a, b) {  // 分數是一串數字，從前面比起；沒有分數算最小
    if (!a || !b) return a ? 1 : b ? -1 : 0;
    for (var i = 0; i < Math.max(a.length, b.length); i++) { var x = a[i] || 0, y = b[i] || 0; if (x !== y) return x > y ? 1 : -1; }
    return 0;
  }
  var TRIVIAL_MS = 5 * 60 * 1000;   // 沒同步的遊玩少於這麼久、而且別台比較晚玩，就直接讓給雲端（本機那份留備份）

  // 整套規則就是這一個函式。cloud＝伺服器上那份的 {rev,h,playedAt}；meta＝這台裝置上次同步的紀錄。
  // 回傳 act：noop 不用做事｜push 上傳｜adopt 改用雲端那份｜fastfwd 內容一樣，只更新紀錄｜conflict 兩邊都有進度
  function decide(a) {
    var cloud = a.cloud, meta = a.meta, localH = a.localH, hasLocal = a.hasLocal;
    if (!cloud) return hasLocal ? { act: 'push', base: 0 } : { act: 'noop' };
    var known = !!meta && meta.uid === a.uid;                 // 這台裝置用這個帳號同步過嗎？
    if (!known) {
      if (cloud.h === localH) return { act: 'fastfwd' };
      if (!hasLocal) return { act: 'adopt' };
      if (!(meta && (meta.legacy || meta.playedAt > 0))) return { act: 'adopt', backup: true };   // 沒人玩過：只是遊戲自己寫的起始存檔
      return { act: 'conflict', kind: 'first' };
    }
    var rev = meta.rev, h = meta.h, acked = false;
    if (meta.sent && cloud.rev === meta.sent.base + 1 && cloud.h === meta.sent.h) { rev = cloud.rev; h = meta.sent.h; acked = true; }  // 是自己上次送出、但沒收到回覆的那份
    var dirty = localH !== h;
    if (cloud.rev === rev) return dirty ? { act: 'push', base: rev, acked: acked } : { act: acked ? 'fastfwd' : 'noop' };
    if (cloud.h === localH) return { act: 'fastfwd' };
    if (!dirty) return { act: 'adopt' };
    if ((meta.playedAt || 0) <= (cloud.playedAt || 0) && (meta.unsyncedMs || 0) < TRIVIAL_MS) return { act: 'adopt', backup: true };  // 放著沒關的舊分頁
    return { act: 'conflict', kind: 'fork' };
  }

  // env：{ ls, ss, now(), uid(), net:{pull(game,have), push(game,body)}, reload(), ask(info), playing(), offer(fn), tooBig(snap), retry(秒), signedOut() }
  // adapter：{ game, live, read()→快照或 null, apply(快照), score?(快照)→[數字], isEmpty?, empty?, legacy?() }
  function createSync(env, adapter) {
    var g = adapter.game, K = { meta: 'suising-sync:' + g, pend: 'suising-pending:' + g, bak: 'suising-backup:' + g, rl: 'suising-rl:' + g };
    function get(st, k) { try { var v = JSON.parse(st.getItem(k) || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } }
    function put(st, k, v) { try { if (v == null) st.removeItem(k); else st.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
    function isEmpty(s) { return s == null || !!(adapter.isEmpty && adapter.isEmpty(s)); }
    function H(s) { return isEmpty(s) ? '' : hash(canon(s)); }
    function blank(legacy) { return { uid: null, rev: 0, h: null, seenH: null, playedAt: 0, unsyncedMs: 0, sent: null, legacy: !!legacy }; }
    var meta = get(env.ls, K.meta), inputSince = false, lastObs = env.now(), state = 'idle', keepLocal = false, busy = null, firstObs = true, last = '', kindNow = '';
    function saveMeta() { put(env.ls, K.meta, meta); }
    function cur() { var s = adapter.read(); if (isEmpty(s)) s = null; return { snap: s, h: H(s), has: s != null }; }

    // 1. 程式一載入就同步執行（放在 <head> 時會早於遊戲讀 localStorage）。
    function boot() {
      var p = get(env.ls, K.pend);
      if (!meta && !p) { meta = blank(adapter.legacy ? adapter.legacy() : !isEmpty(adapter.read())); saveMeta(); }   // legacy：這支程式出現之前就有的進度
      if (!p) return;
      if (H(adapter.read()) !== H(p.snap)) adapter.apply(p.snap);      // 上一頁關閉時把舊進度寫回來了：再放一次
      var ok = H(adapter.read()) === H(p.snap);
      if (ok && p.local) {                                             // 還原本機備份：內容換了，還沒上傳
        meta = meta || blank(true); meta.playedAt = env.now(); meta.unsyncedMs = TRIVIAL_MS; meta.seenH = H(p.snap); meta.legacy = true; saveMeta();
      } else if (ok) { meta = { uid: p.uid, rev: p.rev, h: H(p.snap), seenH: H(p.snap), playedAt: p.playedAt || 0, unsyncedMs: 0, sent: null, sc: adapter.score ? adapter.score(p.snap) : null }; saveMeta(); }
      put(env.ls, K.pend, null);
      if (!ok) state = 'broken';                                       // 這台裝置寫不進去：停止同步，絕不重複重新整理
    }
    // 2. 每 15 秒、以及每次同步前呼叫：記下「內容有變、而且是人在玩」的時間。
    function observe() {
      var c = cur(), t = env.now();
      if (!meta) meta = blank(false);
      if (c.h !== meta.seenH) {
        if (inputSince && !firstObs) { meta.playedAt = t; meta.unsyncedMs = (meta.unsyncedMs || 0) + Math.max(0, Math.min(t - lastObs, 20000)); }
        meta.seenH = c.h; saveMeta();
      }
      firstObs = false; inputSince = false; lastObs = t; return c;
    }

    function adopt(cloud, backup) {
      var c = cur(), uid = env.uid();
      if (backup && c.has) put(env.ls, K.bak, { at: env.now(), snap: c.snap });
      if (adapter.live) {                                              // 進階接法：遊戲自己重畫，不用重新整理
        adapter.apply(cloud.data);
        var h = H(adapter.read());
        meta = { uid: uid, rev: cloud.rev, h: h, seenH: h, playedAt: cloud.playedAt || 0, unsyncedMs: 0, sent: null, sc: adapter.score ? adapter.score(adapter.read()) : null };
        saveMeta(); last = 'adopted'; return;
      }
      var n = get(env.ss, K.rl) || { rev: -1, n: 0 }, count = n.rev === cloud.rev ? n.n : 0;   // 同一份雲端進度、同一個分頁最多重新整理 2 次
      if (count >= 2) { state = 'broken'; last = 'guard'; return; }
      put(env.ss, K.rl, { rev: cloud.rev, n: count + 1 });
      if (!put(env.ls, K.pend, { uid: uid, rev: cloud.rev, playedAt: cloud.playedAt || 0, snap: cloud.data })) { state = 'broken'; last = 'guard'; return; }
      adapter.apply(cloud.data);
      state = 'reloading'; last = 'reload'; env.reload();
    }
    function push(base, force, depth) {
      var c = observe(), uid = env.uid(), snap = c.snap, keep = false;
      if (!c.has) {                                                    // key 被刪掉＝玩家按了重置：已同步過的裝置才把「空的」傳上去
        if (!adapter.empty || !(meta.uid === uid && meta.rev > 0)) { last = 'noop'; return Promise.resolve(); }
        snap = adapter.empty; keep = true;
      }
      var sc = adapter.score && c.has ? adapter.score(c.snap) : null;
      if (sc && meta.sc && cmpScore(sc, meta.sc) < 0) keep = true;     // 分數變少也當作重置：伺服器留著上一份
      if (env.tooBig && env.tooBig(snap)) { state = 'toobig'; last = 'toobig'; return Promise.resolve(); }
      meta.sent = { base: base, h: c.h }; saveMeta();
      return env.net.push(g, { base: base, force: !!force, keep: keep, h: c.h, playedAt: meta.playedAt || 0, score: sc ? sc[0] : null, data: snap }).then(function (r) {
        if (!r) { last = 'push-lost'; return; }                        // 斷線或頁面正在關：留著 sent，下次靠它認出是自己傳的
        if (r.ok) { meta.uid = uid; meta.rev = r.rev; meta.h = c.h; meta.sc = sc; meta.unsyncedMs = 0; meta.sent = null; saveMeta(); last = 'pushed'; return; }
        meta.sent = null; saveMeta(); last = 'push-err:' + r.error;
        if (r.error === 'conflict') return resolve(r.save || null, (depth || 0) + 1);
        if (r.error === 'too_soon' && env.retry) env.retry(r.retryAfter || 5);
        if (r.error === 'not_signed_in' && env.signedOut) env.signedOut();
        if (r.error === 'bad_game') state = 'off';
      });
    }
    function resolve(cloud, depth) {
      var c = observe(), uid = env.uid();
      var d = decide({ cloud: cloud, meta: meta, localH: c.h, hasLocal: c.has, uid: uid });
      if (d.act === 'noop') { last = 'noop'; return Promise.resolve(); }
      if (d.act === 'fastfwd') {
        meta = { uid: uid, rev: cloud.rev, h: cloud.h === c.h ? c.h : meta.sent.h, seenH: c.h, playedAt: Math.max(meta.playedAt || 0, cloud.playedAt || 0), unsyncedMs: 0, sent: null, sc: adapter.score && c.has ? adapter.score(c.snap) : null, legacy: meta.legacy };
        saveMeta(); last = 'noop'; return Promise.resolve();
      }
      if (d.act === 'push') {
        if (d.acked) { meta.rev = cloud.rev; meta.h = meta.sent.h; meta.sent = null; saveMeta(); }
        return depth > 2 ? Promise.resolve() : push(d.base, false, depth);
      }
      if (d.act === 'adopt') {
        if (kindNow === 'local-only' && env.playing && env.playing()) {  // 正在玩：不打斷，改成請玩家自己點
          state = 'offer'; last = 'offer';
          env.offer(function () { if (state !== 'offer') return; state = 'idle'; adopt(cloud, true); });
          return Promise.resolve();
        }
        adopt(cloud, d.backup); return Promise.resolve();
      }
      // 兩邊都有進度：有分數就用分數大的；沒有分數就問玩家
      if (!c.has) { adopt(cloud, false); return Promise.resolve(); }
      var pick = keepLocal ? 'local' : null;
      if (!pick && adapter.score) { var x = cmpScore(adapter.score(c.snap), adapter.score(cloud.data)); pick = x > 0 ? 'local' : x < 0 ? 'cloud' : d.kind === 'first' ? 'cloud' : 'local'; }
      var asked = pick ? Promise.resolve(pick) : (state = 'asking', env.ask({ kind: d.kind, cloud: cloud, localPlayedAt: meta.playedAt || 0 }));
      return asked.then(function (choice) {
        if (state === 'asking') state = 'idle';
        if (choice === 'cloud') { adopt(cloud, true); return; }                       // 本機那份放進備份
        if (choice === 'local') { keepLocal = d.kind === 'fork'; return push(cloud.rev, true, depth); }   // 伺服器把被蓋掉的那份留在 prev_data
        state = 'paused'; last = 'paused';                                            // 「先不要決定」：這一頁不再同步，下次開頁面再問
      });
    }
    // 3. 所有時機（開頁面、登入、定時、切到背景、切回來）都走這裡；一次只跑一個。
    //    kind：'local-only'＝只在本機有變時上傳，不先問伺服器；其他＝先看伺服器。pre＝已經拿到的 /api/me 回覆。
    function sync(kind, pre) {
      if (state !== 'idle' || !env.uid()) return Promise.resolve();
      if (busy) return kind === 'local-only' ? busy.then(function () { return sync(kind); }) : busy;
      var done = function () { busy = null; };
      busy = Promise.resolve().then(function () {
        kindNow = kind || 'full';
        var c = observe(), uid = env.uid();
        var clean = meta.uid === uid && c.h === meta.h && !meta.sent;
        if (kind === 'local-only') { if (clean) { last = 'noop'; return; } return push(meta.uid === uid ? meta.rev : 0, false, 0); }
        if (pre && pre.save && pre.save.data === undefined && !(clean && pre.save.rev === meta.rev)) pre = null;   // 伺服器省略了內容，但這台其實需要
        return Promise.resolve(pre || env.net.pull(g, clean ? meta.rev : -1)).then(function (r) {
          if (!r || !r.ok) { last = 'pull-err'; if (r && r.error === 'not_signed_in' && env.signedOut) env.signedOut(); if (r && r.error === 'bad_game') state = 'off'; return; }
          if (r.gameUnknown) { state = 'off'; return; }
          if (r.same || (r.save && r.save.data === undefined)) { last = 'noop'; return; }
          return resolve(r.save || null, 0);
        });
      }).then(done, function (e) { done(); last = 'error'; });
      return busy;
    }
    // 還原本機備份（之前選了雲端那份時，本機被換掉的那一份）。
    function restoreLocal() {
      var b = get(env.ls, K.bak);
      if (!b || isEmpty(b.snap) || state === 'reloading') return false;
      var c = cur();
      if (adapter.live) {
        put(env.ls, K.bak, c.has ? { at: env.now(), snap: JSON.parse(JSON.stringify(c.snap)) } : null);
        adapter.apply(b.snap); meta.playedAt = env.now(); meta.unsyncedMs = TRIVIAL_MS; saveMeta(); return true;
      }
      if (!put(env.ls, K.pend, { local: true, snap: b.snap })) return false;
      put(env.ls, K.bak, c.has ? { at: env.now(), snap: c.snap } : null);
      adapter.apply(b.snap); state = 'reloading'; env.reload(); return true;
    }
    return {
      boot: boot, observe: observe, sync: sync, restoreLocal: restoreLocal, K: K,
      input: function () { inputSince = true; },
      have: function () { var c = cur(); return meta && meta.uid && c.h === meta.h && !meta.sent ? meta.rev : -1; },
      backupAt: function () { var b = get(env.ls, K.bak); return b && !isEmpty(b.snap) ? b.at || 1 : 0; },
      resume: function () { if (state === 'paused') state = 'idle'; keepLocal = false; },
      forget: function () { if (meta) { meta.uid = null; meta.rev = 0; meta.h = null; meta.sent = null; meta.legacy = true; saveMeta(); } },   // 刪除帳號後：下次登入當作第一次
      reloadMeta: function () { var m = get(env.ls, K.meta); if (m) meta = m; },                                                           // 別的分頁更新了紀錄
      played: function () { return !!meta && (meta.playedAt > 0 || !!meta.legacy); },
      get state() { return state; }, get meta() { return meta; }, get last() { return last; }
    };
  }

  if (typeof window === 'undefined' || typeof document === 'undefined') {   // Node 測試只要上面的引擎
    if (typeof module !== 'undefined') module.exports = { createSync: createSync, decide: decide, hash: hash, canon: canon, cmpScore: cmpScore };
    return;
  }
  if (window.SuisingAccount) return;

  /* ================= 2. 這一頁是哪個遊戲、存檔在哪裡 ================= */
  var tag = document.currentScript, ds = (tag && tag.dataset) || {};
  var G = window.SuisingGame || null;                         // 有 SuisingGame 就用進階接法，data-keys 會被忽略
  var GAME = String((G && G.game) || ds.game || '');
  var KEYS = String(ds.keys || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  var MODE = G ? 'api' : GAME && KEYS.length ? 'mirror' : 'none';
  var REWARD = String((G && typeof G.reward === 'string' && G.reward) || ds.reward || '');   // 這個遊戲送什麼禮物（給面板顯示）
  var MKT_VER = '3';
  var MAX_SAVE_BYTES = 32 * 1024;
  var OWN_KEYS = /^suising-(sync|pending|backup|rl):|^suising-remind-at$/;     // 這支程式自己的 key，永遠不當成遊戲存檔

  var LS = null, SS = null;
  try { LS = window.localStorage; SS = window.sessionStorage; LS.getItem('suising-x'); } catch (e) { LS = null; SS = null; }
  var rawSet = Storage.prototype.setItem, rawRemove = Storage.prototype.removeItem, rawClear = Storage.prototype.clear;
  function store(st) {   // 寫入失敗會丟例外，由引擎接住；讀取失敗當作沒有
    return {
      getItem: function (k) { try { return st ? st.getItem(k) : null; } catch (e) { return null; } },
      setItem: function (k, v) { if (!st) throw new Error('no storage'); rawSet.call(st, k, v); },
      removeItem: function (k) { if (st) rawRemove.call(st, k); }
    };
  }
  var ls = store(LS), ss = store(SS);
  function lsGet(k) { return ls.getItem(k); }
  function lsSet(k, v) { try { ls.setItem(k, v); } catch (e) {} }

  /* ---- 一行接法：看管宣告的 localStorage key ---- */
  function isSaveKey(k) {
    if (OWN_KEYS.test(k)) return false;
    for (var i = 0; i < KEYS.length; i++) { var s = KEYS[i]; if (s.charAt(s.length - 1) === '*' ? k.indexOf(s.slice(0, -1)) === 0 : k === s) return true; }
    return false;
  }
  function presentKeys() {
    var out = [];
    try { for (var i = 0; i < LS.length; i++) { var k = LS.key(i); if (k != null && isSaveKey(k)) out.push(k); } } catch (e) {}
    return out;
  }
  // data-score="total,drops" 或 "key:total"：存檔 JSON 裡「越大代表玩越多」的欄位；是物件就把裡面的數字加起來
  var SCORE = String(ds.score || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean).map(function (s) {
    var i = s.indexOf(':'), key = i > 0 && KEYS.indexOf(s.slice(0, i)) >= 0 ? s.slice(0, i) : null;
    return { key: key || KEYS[0], path: (key ? s.slice(i + 1) : s).split('.') };
  });
  function mirrorScore(snap) {
    if (!snap || !snap.ls) return null;
    return SCORE.map(function (sp) {
      try {
        var o = JSON.parse(snap.ls[sp.key]);
        sp.path.forEach(function (p) { o = o == null ? o : o[p]; });
        if (typeof o === 'number' && isFinite(o)) return o;
        if (o && typeof o === 'object') { var sum = 0; Object.keys(o).forEach(function (k) { if (typeof o[k] === 'number' && isFinite(o[k])) sum += o[k]; }); return sum; }
      } catch (e) {}
      return 0;
    });
  }
  var mirror = {
    game: GAME, live: false, empty: { ls: {} },
    isEmpty: function (s) { return !s || !s.ls || !Object.keys(s.ls).length; },
    read: function () { var o = {}, n = 0; presentKeys().forEach(function (k) { var v = lsGet(k); if (v != null) { o[k] = v; n++; } }); return n ? { ls: o } : null; },
    apply: function (snap) {   // 只會寫宣告過的 key；雲端資料裡多出來的 key 一律忽略
      var want = (snap && snap.ls) || {};
      try {
        presentKeys().forEach(function (k) { if (!(k in want)) rawRemove.call(LS, k); });
        Object.keys(want).forEach(function (k) { if (isSaveKey(k)) rawSet.call(LS, k, String(want[k])); });
      } catch (e) {}
    },
    score: SCORE.length ? mirrorScore : null
  };
  /* ---- 進階接法：window.SuisingGame ---- */
  var apiAdapter = G && {
    game: GAME, live: true,
    read: function () { try { var s = G.get(); return s && typeof s === 'object' ? s : null; } catch (e) { return null; } },
    apply: function (d) { try { G.set(d); } catch (e) {} },
    score: typeof G.score === 'function' ? function (s) { var n = 0; try { n = Number(G.score(s)) || 0; } catch (e) {} return [n]; } : null,
    legacy: function () { var s = this.read(); return this.score ? this.score(s)[0] > 0 : s != null; }
  };

  // 寫入凍結：把雲端進度寫進 localStorage 之後、重新整理之前，擋掉遊戲對這些 key 的寫入（遊戲關頁時會把舊進度存回去）
  var frozen = false;
  function freeze() {
    if (frozen) return; frozen = true;
    Storage.prototype.setItem = function (k) { if (this === LS && isSaveKey(String(k))) return; return rawSet.apply(this, arguments); };
    Storage.prototype.removeItem = function (k) { if (this === LS && isSaveKey(String(k))) return; return rawRemove.apply(this, arguments); };
    Storage.prototype.clear = function () { if (this === LS) return; return rawClear.apply(this, arguments); };
  }

  /* ================= 3. 和伺服器說話 ================= */
  var st = { info: null, user: null, gsi: null, busy: false };
  var clockOffset = 0, lastInput = 0, inputSinceUp = false, sinceUp = 0, listeners = [], rewardFns = [], rewardBusy = false;
  function req(path, body) {
    var opt = body === undefined ? { credentials: 'same-origin' } :
      { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
    var p;
    try { p = fetch(path, opt); } catch (e) { p = Promise.reject(e); }
    return p.then(function (r) { return r.json(); }).then(function (r) {
      if (r && typeof r.now === 'number') clockOffset = r.now - Date.now();
      return r;
    }, function () {
      // 頁面正在關、fetch 送不出去時，改用 sendBeacon 再試一次（收不到回覆，下次開頁面會認得）
      if (body !== undefined && document.hidden && navigator.sendBeacon) { try { navigator.sendBeacon(path, new Blob([JSON.stringify(body)], { type: 'application/json' })); } catch (e) {} }
      return null;
    });
  }
  var retryT = 0;
  var env = {
    ls: ls, ss: ss,
    now: function () { return Date.now() + clockOffset; },    // 用伺服器的時鐘，不同裝置才比得準
    uid: function () { return st.user ? st.user.uid : null; },
    net: {
      pull: function (g, have) { return req('/api/save/' + g + '?have=' + have); },
      push: function (g, body) { return req('/api/save/' + g, body); }
    },
    reload: function () { freeze(); location.reload(); },
    ask: function (info) { return askFork(info); },
    playing: function () { return Date.now() - lastInput < 10000; },
    offer: function (fn) { toast('帳號裡有比較新的進度，點這裡載入', fn); },
    tooBig: function (snap) { try { return new Blob([JSON.stringify(snap)]).size > MAX_SAVE_BYTES; } catch (e) { return false; } },
    retry: function (sec) { clearTimeout(retryT); retryT = setTimeout(function () { engine.sync('local-only').then(afterSync); }, Math.min(60, sec) * 1000 + 300); },
    signedOut: function () { st.user = null; changed(); }
  };
  var engine = MODE === 'none' ? null : createSync(env, MODE === 'api' ? apiAdapter : mirror);
  if (engine) engine.boot();   // 一行接法放在 <head>：這一步會早於遊戲讀存檔

  /* ================= 4. 畫面（和遊戲同一套：奶油布、針腳、補丁） ================= */
  // 浮動按鈕的位置：data-chip / data-home ＝ "top-left"、"bottom-right"…，後面可以加「:數字」再往畫面裡面推幾 px（避開遊戲自己的 HUD）
  function floater(spec, fallback) {
    var m = /^(top|bottom)-(left|right)(?::(\d{1,3}))?$/.exec(spec || '') || /^(top|bottom)-(left|right)()$/.exec(fallback);
    var f = el('div', 'sa-float ' + m[1] + '-' + m[2]);
    if (m[3]) f.style[m[1] === 'top' ? 'marginTop' : 'marginBottom'] = m[3] + 'px';
    return f;
  }
  function el(tagName, cls, text) { var e = document.createElement(tagName); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function onReady(f) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', f); else f(); }
  var css = document.createElement('style');
  css.textContent = [
    '.sa-chip{font:inherit;font-weight:900;font-size:12px;line-height:1.3;padding:4px 12px;border-radius:999px;border:2px dashed #5A3A2E;background:#F6CE6B;color:#5A3A2E;cursor:pointer;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}',
    '.sa-chip.in{background:#FFF9EE}',
    '.sa-chip:focus-visible,.sa-btn:focus-visible,.sa-link:focus-visible{outline:3px solid #5A3A2E;outline-offset:2px}',
    '.sa-float{position:fixed;z-index:40;max-width:60%;font-family:"Chiron GoRound TC","Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif}',
    '.sa-float.top-right{top:calc(6px + env(safe-area-inset-top,0px));right:calc(8px + env(safe-area-inset-right,0px))}',
    '.sa-float.top-left{top:calc(6px + env(safe-area-inset-top,0px));left:calc(8px + env(safe-area-inset-left,0px))}',
    '.sa-float.bottom-right{bottom:calc(6px + env(safe-area-inset-bottom,0px));right:calc(8px + env(safe-area-inset-right,0px))}',
    '.sa-float.bottom-left{bottom:calc(6px + env(safe-area-inset-bottom,0px));left:calc(8px + env(safe-area-inset-left,0px))}',
    '.sa-float .sa-chip{font-size:11px;padding:3px 10px;opacity:.94}',
    '.sa-home{display:inline-flex;align-items:center;gap:5px;min-height:40px;padding:0 13px 0 10px;border-radius:999px;border:2px dashed #5A3A2E;background:rgba(255,249,238,.88);color:#5A3A2E;font:inherit;font-weight:900;font-size:13px;line-height:1;text-decoration:none;cursor:pointer;white-space:nowrap;-webkit-tap-highlight-color:transparent}',
    '.sa-home svg{width:18px;height:18px;flex:0 0 18px;fill:none;stroke:#5A3A2E;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}',
    '.sa-home:focus-visible{outline:3px solid #5A3A2E;outline-offset:2px}',
    '.sa-back{position:fixed;inset:0;z-index:50;background:rgba(60,36,26,.45);display:flex;flex-direction:column;justify-content:flex-end;font-family:"Chiron GoRound TC","Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif;color:#5A3A2E;line-height:1.55;text-align:left}',
    '.sa-back[hidden]{display:none}',
    '.sa-sheet{background:#F8EFDF;border-radius:24px 24px 0 0;width:100%;max-width:520px;margin:0 auto;padding:18px 16px 22px;max-height:88%;overflow-y:auto;touch-action:pan-y;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:12px;animation:sa-up .22s ease-out}',
    '.sa-sheet *{touch-action:pan-y}',
    '@keyframes sa-up{from{transform:translateY(40px);opacity:0}}',
    '.sa-sheet h2{font-size:19px;font-weight:900;margin:0}',
    '.sa-sheet h3{font-size:15px;font-weight:900;margin:0}',
    '.sa-sheet p{font-size:14px;margin:0}',
    '.sa-soft{color:#A08876}',
    '.sa-small{font-size:12px!important}',
    '.sa-small a,.sa-soft a{color:inherit}',
    '.sa-box{background:#FFF9EE;border:2px dashed #5A3A2E;border-radius:16px;padding:12px 14px;display:flex;flex-direction:column;gap:8px}',
    '.sa-slots{font-weight:900;font-size:14px}',
    '.sa-slots b{font-family:"Baloo 2","Chiron GoRound TC",sans-serif;font-size:20px}',
    '.sa-check{display:flex;gap:10px;align-items:flex-start;font-size:14px;font-weight:700;cursor:pointer;flex-wrap:wrap}',
    '.sa-check input{width:20px;height:20px;flex:0 0 20px;margin:1px 0 0;accent-color:#5A3A2E}',
    '.sa-check span{flex:1 1 auto;min-width:0}',
    '.sa-tag{flex:0 0 auto!important;font-size:11px;font-weight:900;background:#F6CE6B;border:2px solid #5A3A2E;border-radius:999px;padding:0 8px;white-space:nowrap}',
    '.sa-g{min-height:44px;display:flex;justify-content:center}',
    '.sa-row{display:flex;gap:8px;flex-wrap:wrap}',
    '.sa-btn{font:inherit;font-weight:900;font-size:14px;padding:9px 16px;border-radius:999px;border:2px dashed #5A3A2E;background:#FFF9EE;color:#5A3A2E;cursor:pointer;flex:1 1 auto}',
    '.sa-btn.main{background:#F6CE6B}',
    '.sa-link{font:inherit;font-size:12px;color:#A08876;text-decoration:underline;background:none;border:0;padding:4px 0;cursor:pointer;text-align:left;align-self:flex-start}',
    '.sa-msg{font-size:13px;font-weight:700;min-height:1.2em}',
    '.sa-card{display:flex;align-items:center;gap:14px;background:#FFF9EE;border-radius:24px;padding:16px 18px;position:relative}',
    '.sa-card::after{content:"";position:absolute;inset:7px;border:2.5px dashed #5A3A2E;border-radius:18px;pointer-events:none}',
    '.sa-card>div{flex:1;min-width:0;position:relative;z-index:1}',
    '.sa-card h3{font-size:16px;font-weight:900;margin:0}',
    '.sa-card p{font-size:13px;color:#A08876;margin:2px 0 0}',
    '.sa-card .sa-btn{flex:0 0 auto;position:relative;z-index:1}',
    '.sa-toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:60;background:#5A3A2E;color:#FFF9EE;font-weight:700;font-size:13px;padding:8px 16px;border-radius:999px;border:0;max-width:calc(100% - 32px);text-align:center;pointer-events:none;font-family:"Chiron GoRound TC","Noto Sans TC",system-ui,sans-serif}',
    '.sa-toast.act{pointer-events:auto;cursor:pointer;text-decoration:underline;border:2px dashed #F6CE6B}',
    '.sa-toast[hidden]{display:none}',
    '@media not all{.sa-sheet{animation:none}}'
  ].join('\n');
  (document.head || document.documentElement).appendChild(css);

  var toastT;
  function toast(text, action) {   // action：點了要做的事（這時不會自動消失）
    onReady(function () {
      var old = document.querySelector('.sa-toast'); if (old) old.remove();
      var t = document.body.appendChild(el(action ? 'button' : 'div', 'sa-toast' + (action ? ' act' : ''), text));
      clearTimeout(toastT);
      if (action) { t.type = 'button'; t.addEventListener('click', function () { t.remove(); action(); }); }
      else toastT = setTimeout(function () { t.remove(); }, 3200);
    });
  }
  function fmtWhen(t) {
    if (!t) return '不確定';
    var d = new Date(t - clockOffset), n = new Date(), hm = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    var days = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
    return (days === 0 ? '今天 ' : days === 1 ? '昨天 ' : (d.getMonth() + 1) + '/' + d.getDate() + ' ') + hm;
  }

  /* ---------- 面板 ---------- */
  var back = el('div', 'sa-back'); back.hidden = true; back.id = 'sa-back';
  var sheet = el('div', 'sa-sheet'); sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-labelledby', 'sa-title');
  back.appendChild(sheet);
  var onDismiss = null;   // 「哪一份要留」面板被關掉時＝先不要決定
  back.addEventListener('click', function (e) { if (e.target === back) close(); });
  var lastFocus = null, homeAfterLogin = false;
  function close() {
    var was = !back.hidden; back.hidden = true; homeAfterLogin = false;
    if (onDismiss) { var f = onDismiss; onDismiss = null; f(); }
    if (was && lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} } lastFocus = null;
  }
  function mount() { if (!back.parentNode) document.body.appendChild(back); }
  function show() {   // 打開面板：記住原本的焦點，把焦點移進面板；Esc 可以關
    if (back.hidden) lastFocus = document.activeElement;
    back.hidden = false; sheet.tabIndex = -1; sheet.scrollTop = 0;
    try { sheet.focus({ preventScroll: true }); } catch (e) {}
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !back.hidden) { e.stopPropagation(); close(); } }, true);
  function link(text, id, fn) { var b = el('button', 'sa-link', text); b.type = 'button'; if (id) b.id = id; b.addEventListener('click', fn); return b; }
  function button(text, cls, id, fn) { var b = el('button', 'sa-btn' + (cls ? ' ' + cls : ''), text); b.type = 'button'; if (id) b.id = id; b.addEventListener('click', fn); return b; }

  var DISCLOSURE = '勾選代表你明確同意：我們會寄新遊戲與活動通知給你，也可能把你的信箱加密後提供給 Meta、Google 等廣告平台，用來顯示相關廣告或尋找相似的受眾。沒勾也能登入和存檔；我們仍可能偶爾寄遊戲消息給你，你隨時可以在帳號面板關閉。';
  // 勾選框＋「勾了送禮物」標籤＋可展開的完整說明（預設收起來）
  function consentBlock(box, id, checked, onChange) {
    var lab = el('label', 'sa-check'), cb = el('input'); cb.type = 'checkbox'; cb.id = id; cb.checked = !!checked;
    lab.appendChild(cb); lab.appendChild(el('span', null, '有新遊戲和好康時通知我')); lab.appendChild(el('span', 'sa-tag', '勾了送禮物'));
    if (onChange) cb.addEventListener('change', function () { onChange(cb); });
    box.appendChild(lab);
    disclosure(box);
    return cb;
  }
  function disclosure(box) {
    var more = link('了解我們怎麼使用你的信箱', null, function () { text.hidden = !text.hidden; more.setAttribute('aria-expanded', String(!text.hidden)); });
    more.className += ' sa-more'; more.setAttribute('aria-expanded', 'false');
    var text = el('p', 'sa-soft sa-small sa-disc', DISCLOSURE); text.hidden = true;
    box.appendChild(more); box.appendChild(text);
  }
  function setMarketing(state, okText) {
    return req('/api/marketing', { state: state, ver: MKT_VER, source: 'account_panel' }).then(function (r) {
      if (!r || !r.ok) { toast('沒有改成功，晚點再試。'); render(); return; }
      st.user.marketing = r.marketing; toast(okText); render(); maybeReward();
    });
  }

  function render(reason) {
    sheet.textContent = '';
    var s = st.info, u = st.user;
    if (u) { renderAccount(u); return; }
    // ---- 登入面板：標題、一句話、名額、同意區塊、Google 按鈕、條款、先不要 ----
    var t = el('h2', null, reason === 'remind' ? '玩到這裡了，要不要把進度存起來？' : reason === 'home' ? '登入並保存' : '登入保存進度'); t.id = 'sa-title'; sheet.appendChild(t);
    sheet.appendChild(el('p', null, '不登入也能玩，但進度只存在這台裝置；用 Google 登入後，換手機也拿得回來。'));
    var slots = el('div', 'sa-box');
    var line = el('div', 'sa-slots'); line.id = 'sa-slots';
    if (s && s.left > 0) { line.appendChild(document.createTextNode('目前暫時只開放 ' + s.cap + ' 個名額，還剩 ')); line.appendChild(el('b', null, String(s.left))); line.appendChild(document.createTextNode(' 個。')); }
    else line.textContent = '目前暫時只開放 ' + (s ? s.cap : 100) + ' 個名額，已經滿了。之前登入過的人仍然可以登入。';
    slots.appendChild(line);
    consentBlock(slots, 'sa-mkt-new', false, null);
    sheet.appendChild(slots);
    var g = el('div', 'sa-g'); g.id = 'sa-google'; sheet.appendChild(g);
    var m = el('p', 'sa-msg'); m.id = 'sa-msg'; sheet.appendChild(m);
    var note = el('p', 'sa-soft sa-small'); note.id = 'sa-terms';
    var a1 = el('a', null, '服務條款'); a1.href = 'https://suising.com/terms'; a1.target = '_blank'; a1.rel = 'noopener';
    var a2 = el('a', null, '隱私權說明'); a2.href = '/privacy';
    note.appendChild(document.createTextNode('登入即表示同意')); note.appendChild(a1); note.appendChild(document.createTextNode('與')); note.appendChild(a2);
    note.appendChild(document.createTextNode('，包含收到我們的遊戲與活動消息；可以隨時在帳號面板關閉。'));
    sheet.appendChild(note);
    if (reason === 'home') sheet.appendChild(button('不用，直接回首頁', null, 'sa-home-go', goHome));
    sheet.appendChild(button(reason === 'remind' || reason === 'home' ? '先不要，繼續玩' : '先不要', null, 'sa-later', function () { lsSet(REMIND_KEY, String(Date.now())); close(); }));
    loadGoogle().then(function () {
      if (!st.gsi || !document.getElementById('sa-google')) { m.textContent = 'Google 登入按鈕載入失敗，重新整理頁面再試。'; return; }
      google.accounts.id.renderButton(g, { theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', locale: 'zh-TW' });
    });
  }
  function renderAccount(u) {
    var h = el('h2', null, '嗨，' + (u.name || '賴床的人')); h.id = 'sa-title'; sheet.appendChild(h);
    sheet.appendChild(el('p', null, '進度會自動保存，換手機用同一個 Google 帳號登入就拿得回來。'));
    var box = el('div', 'sa-box');
    box.appendChild(el('p', 'sa-soft', '登入信箱：' + u.email));
    var on = u.marketing !== 'off';
    var lab = el('label', 'sa-check'), cb = el('input'); cb.type = 'checkbox'; cb.id = 'sa-mkt'; cb.checked = on;
    lab.appendChild(cb); lab.appendChild(el('span', null, '接收遊戲與活動消息'));
    cb.addEventListener('change', function () {
      cb.disabled = true;
      if (cb.checked) setMarketing('explicit', '好，有新遊戲和好康會通知你。');
      else setMarketing('off', '好，不會再寄消息給你，信箱也不會用於廣告。');
    });
    box.appendChild(lab);
    var status = el('p', 'sa-soft sa-small', u.marketing === 'explicit' ? '你已勾選同意' : u.marketing === 'notice' ? '依登入說明接收，可隨時關閉' : '已關閉：不會寄消息給你，信箱也不會用於廣告。');
    status.id = 'sa-mkt-status'; box.appendChild(status);
    if (u.marketing === 'notice') consentBlock(box, 'sa-mkt-up', false, function (c) { c.disabled = true; setMarketing('explicit', '好，有新遊戲和好康會通知你。'); });
    else disclosure(box);
    if (REWARD) { var rw = el('p', 'sa-small', '這個遊戲的禮物：' + REWARD + (st.info && st.info.rewarded ? '（已經送出）' : u.marketing === 'explicit' ? '' : '（勾選「有新遊戲和好康時通知我」後送出）')); rw.id = 'sa-reward'; box.appendChild(rw); }
    sheet.appendChild(box);
    var msg = el('p', 'sa-msg'); msg.id = 'sa-msg'; sheet.appendChild(msg);
    if (engine && engine.state === 'broken') msg.textContent = '這台裝置無法同步（瀏覽器不讓網站存資料）。';
    if (engine && engine.state === 'toobig') msg.textContent = '存檔太大，無法同步。';
    var row = el('div', 'sa-row');
    row.appendChild(button('現在存一次', 'main', 'sa-save-now', function () {
      if (!engine) { msg.textContent = '進到遊戲裡才有進度可以存。'; return; }
      engine.resume();
      engine.sync('full').then(function () {
        var l = engine.last;
        msg.textContent = l === 'pushed' ? '存好了。' : l === 'noop' ? '已經是最新的了。' : l === 'adopted' ? '已載入帳號裡的進度。' : l === 'push-err:too_soon' ? '剛剛才存過，等幾秒再試。' : l === 'reload' || l === 'paused' ? '' : '沒存成功，晚點再試。';
        afterSync();
      });
    }));
    row.appendChild(button('登出', null, 'sa-logout', function () { req('/api/logout', {}).then(function () { st.user = null; changed(); close(); toast('已登出。進度還留在這台裝置上。'); }); }));
    row.appendChild(button('關閉', null, null, close));
    sheet.appendChild(row);
    // 還原上一份：本機備份（選了雲端時被換掉的）或伺服器上的上一份（選了這台裝置、或重置時被換掉的），取比較新的那個
    var bakAt = engine ? engine.backupAt() : 0, prevAt = st.info && st.info.save && st.info.save.hasPrev ? st.info.save.updatedAt || 1 : 0;
    if (engine && (bakAt || prevAt)) {
      var armedR = 0, rs = link('還原上一份進度', 'sa-restore', function () {
        if (Date.now() - armedR > 5000) { armedR = Date.now(); rs.textContent = '再按一次確認還原（現在這份會變成「上一份」）'; return; }
        if (bakAt >= prevAt) { if (!engine.restoreLocal()) msg.textContent = '沒有還原成功。'; else { close(); toast('已還原上一份進度。'); } return; }
        req('/api/save/' + GAME + '/restore', {}).then(function (r) {
          if (!r || !r.ok) { msg.textContent = '沒有還原成功。'; return; }
          st.info.save = r.save; close(); engine.resume();
          engine.sync('full', { ok: true, save: r.save }).then(afterSync);
        });
      });
      sheet.appendChild(rs);
    }
    var dl = el('a', 'sa-link', '下載我的資料'); dl.href = '/api/me/export'; dl.id = 'sa-export'; dl.setAttribute('download', ''); sheet.appendChild(dl);
    var armed = 0, del = link('刪除帳號和伺服器上的進度', 'sa-delete', function () {
      if (Date.now() - armed < 5000) { req('/api/delete', {}).then(function () { st.user = null; forgetAll(); changed(); refreshInfo(); close(); toast('帳號已刪除。這台裝置上的進度還在。'); }); }
      else { armed = Date.now(); del.textContent = '再按一次確認刪除（刪了就救不回來）'; }
    });
    sheet.appendChild(del);
  }
  function open(reason) { onDismiss = null; mount(); render(reason); show(); }

  /* ---------- 「首頁」按鈕：每個遊戲都有；按了先問要不要把進度存起來 ---------- */
  // 這一段不依賴伺服器：登入功能沒開、或連不上 /api 時，按鈕照樣在，按了就直接回首頁。
  function goHome() { location.href = '/'; }
  function flushGame() { try { if (G && typeof G.flush === 'function') G.flush(); } catch (e) {} }   // 一行接法的遊戲：離開頁面時它自己的 pagehide 會存
  function homeClick(e) {
    flushGame();
    if (!st.info || !st.info.clientId) return;                 // 沒有登入功能：讓連結照常回首頁
    e.preventDefault();
    if (!st.user) { openHomeSheet(); return; }
    if (!engine || engine.state !== 'idle') { goHome(); return; }
    // 已登入：先上傳一次（照一般規則比對 rev），最多等 3 秒
    var gone = false, leave = function (text, wait) { if (gone) return; gone = true; toast(text); setTimeout(goHome, wait); };
    setTimeout(function () { leave('進度先留在這台裝置，下次開遊戲會再同步。', 900); }, 3000);
    engine.sync('local-only').then(function () {
      if (engine.state === 'asking') { gone = true; return; }  // 兩邊進度不一樣，正在問玩家：先不離開
      var l = engine.last;
      if (l === 'pushed' || l === 'noop' || l === 'adopted' || l === 'reload') leave('存好了。', 600);
      else leave('進度先留在這台裝置，下次開遊戲會再同步。', 900);
    });
  }
  function openHomeSheet() {
    onDismiss = null; mount(); sheet.textContent = '';
    var t = el('h2', null, '要回首頁了，進度要存起來嗎？'); t.id = 'sa-title'; sheet.appendChild(t);
    sheet.appendChild(el('p', null, '現在的進度只存在這台裝置的瀏覽器裡。登入後會另外保存一份，換手機也拿得回來。'));
    var s = st.info;
    if (s.left > 0) sheet.appendChild(button('登入並保存', 'main', 'sa-home-login', function () { render('home'); homeAfterLogin = true; show(); }));
    else { var full = el('div', 'sa-box'); full.id = 'sa-home-full'; full.appendChild(el('div', 'sa-slots', '目前暫時只開放 ' + s.cap + ' 個名額，已經滿了。之前登入過的人仍然可以登入。'));
      full.appendChild(button('我之前登入過', null, 'sa-home-login', function () { render('home'); homeAfterLogin = true; show(); })); sheet.appendChild(full); }
    sheet.appendChild(button('不用，直接回首頁', null, 'sa-home-go', goHome));
    sheet.appendChild(button('繼續玩', null, 'sa-home-stay', close));
    show();
  }
  function mountHome() {
    if (!GAME) return;                                         // 只有遊戲頁才有；首頁、管理頁、隱私頁沒有
    var a = el('a', 'sa-home'); a.href = '/'; a.id = 'sa-home'; a.setAttribute('aria-label', '返回首頁');
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
    var path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); path.setAttribute('d', 'M4 11.5 12 4l8 7.5M6.5 10v9.5h11V10M10.5 19.5v-5h3v5'); svg.appendChild(path);
    a.appendChild(svg); a.appendChild(el('span', null, '首頁'));
    a.addEventListener('click', homeClick);
    ['pointerdown', 'touchstart', 'mousedown'].forEach(function (t) { a.addEventListener(t, function (e) { e.stopPropagation(); }); });
    var slot = document.querySelector('[data-sa-home]');
    if (!slot) { slot = floater(ds.home, 'top-left'); slot.style.maxWidth = 'none'; document.body.appendChild(slot); }
    slot.textContent = ''; slot.appendChild(a);
  }
  onReady(mountHome);

  // 兩邊都有進度、又沒有分數可以比：問玩家。沒被選到的那份會留著，可以還原。
  function askFork(info) {
    return new Promise(function (resolve) {
      onReady(function () {
        mount(); sheet.textContent = '';
        var done = function (v) { onDismiss = null; back.hidden = true; resolve(v); };
        var t = el('h2', null, '哪一份要留？'); t.id = 'sa-title'; sheet.appendChild(t);
        sheet.appendChild(el('p', null, info.kind === 'first' ? '你的帳號裡已經有一份進度，這台裝置上也有一份。' : '這台裝置和帳號裡的進度各自往前玩了，內容不一樣。'));
        var a = el('div', 'sa-box'); a.id = 'sa-fork-cloud';
        a.appendChild(el('h3', null, '帳號裡的進度')); a.appendChild(el('p', 'sa-soft', '上次遊玩：' + fmtWhen(info.cloud.playedAt || info.cloud.updatedAt) + '（別台裝置存的）'));
        a.appendChild(button('用帳號裡的進度', 'main', 'sa-pick-cloud', function () { done('cloud'); }));
        var b = el('div', 'sa-box'); b.id = 'sa-fork-local';
        b.appendChild(el('h3', null, '這台裝置的進度')); b.appendChild(el('p', 'sa-soft', '上次遊玩：' + (info.localPlayedAt ? fmtWhen(info.localPlayedAt) : '登入之前')));
        b.appendChild(button('用這台裝置的進度', 'main', 'sa-pick-local', function () { done('local'); }));
        sheet.appendChild(a); sheet.appendChild(b);
        sheet.appendChild(el('p', 'sa-soft sa-small', '沒被選到的那一份會先留著，之後可以在帳號面板按「還原上一份進度」換回來。'));
        sheet.appendChild(button('先不要決定', null, 'sa-pick-later', function () { done('later'); }));
        onDismiss = function () { resolve('later'); };
        show();
      });
    });
  }

  /* ---------- Google 登入 ---------- */
  function loadGoogle() {
    if (st.gsi !== null) return Promise.resolve();
    return new Promise(function (resolve) {
      if (!st.info || !st.info.clientId) { st.gsi = false; resolve(); return; }
      var sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true;
      sc.onload = function () {
        try { google.accounts.id.initialize({ client_id: st.info.clientId, callback: function (r) { onCredential(r.credential); } }); st.gsi = true; }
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
    return req('/api/login', { credential: credential, marketing: !!(cb && cb.checked && !back.hidden), ver: MKT_VER, game: GAME }).then(function (r) {
      st.busy = false;
      if (!r) { if (msg) msg.textContent = '連不上伺服器，晚點再試。'; return; }
      if (!r.ok) { if (msg) msg.textContent = r.message || '登入沒有成功。'; if (r.error === 'full') refreshInfo(); return; }
      var thenHome = homeAfterLogin;                             // 從「首頁」按鈕進來的：登入並存好之後就回首頁
      st.info = r; st.user = r.user; changed(); close();
      if (!engine) { toast('登入了。'); return; }
      engine.resume();
      return engine.sync('full', r).then(function () {
        var l = engine.last;
        if (l === 'reload') { try { ss.setItem('suising-toast', '登入了。已載入你之前保存的進度。'); } catch (e) {} }
        else if (engine.state === 'idle') toast(l === 'adopted' ? '登入了。已載入你之前保存的進度。' : l === 'pushed' ? '登入了。現在的進度已經保存。' : '登入了。');
        afterSync();
        if (thenHome && engine.state !== 'asking') setTimeout(goHome, 700);
      });
    });
  }

  /* ---------- 頁面上的按鈕和卡片 ---------- */
  function changed() {
    onReady(function () {
      if (!st.info || !st.info.clientId) return;   // 登入功能沒開：什麼都不顯示
      if (GAME && ds.chip !== 'none' && !document.querySelector('[data-sa-slot]')) {   // 遊戲沒有留位置：浮在角落
        var f = floater(ds.chip, 'top-right');
        f.appendChild(el('span')).setAttribute('data-sa-slot', ''); document.body.appendChild(f);
      }
      var bad = engine && st.user ? (engine.state === 'broken' ? '這台裝置無法同步' : engine.state === 'toobig' ? '存檔太大，無法同步' : '') : '';
      document.querySelectorAll('[data-sa-slot]').forEach(function (slot) {
        slot.textContent = '';
        var b = el('button', 'sa-chip' + (st.user ? ' in' : ''), bad || (st.user ? '已保存 · ' + (st.user.name || '帳號') : '登入保存進度'));
        b.type = 'button'; b.addEventListener('click', function (e) { e.stopPropagation(); open(); });
        ['pointerdown', 'touchstart', 'mousedown'].forEach(function (t) { b.addEventListener(t, function (e) { e.stopPropagation(); }); });
        slot.appendChild(b);
      });
      document.querySelectorAll('[data-sa-card]').forEach(function (card) {
        card.textContent = ''; card.className = 'sa-card';
        var d = el('div'), s = st.info;
        if (st.user) { d.appendChild(el('h3', null, '嗨，' + (st.user.name || '賴床的人'))); d.appendChild(el('p', null, '你的進度會自動保存。')); }
        else {
          d.appendChild(el('h3', null, '登入保存進度'));
          d.appendChild(el('p', null, s.left > 0 ? '不登入也能玩。目前暫時只開放 ' + s.cap + ' 個名額，還剩 ' + s.left + ' 個。' : '不登入也能玩。目前 ' + s.cap + ' 個名額已滿。'));
        }
        var b = el('button', 'sa-btn' + (st.user ? '' : ' main'), st.user ? '帳號' : '登入'); b.type = 'button'; b.addEventListener('click', function () { open(); });
        card.appendChild(d); card.appendChild(b);
      });
      listeners.forEach(function (f) { try { f(st.user); } catch (e) {} });
    });
  }
  function refreshInfo() { return req('/api/me').then(function (r) { if (r && r.ok && st.info) { st.info.left = r.left; st.info.cap = r.cap; changed(); } }); }
  function forgetAll() {   // 刪除帳號後：每個遊戲在這台裝置上的同步紀錄都歸零（進度本身不動）
    if (engine) engine.forget();
    try { for (var i = 0; i < LS.length; i++) { var k = LS.key(i); if (k && k.indexOf('suising-sync:') === 0 && !(engine && k === engine.K.meta)) { var m = JSON.parse(LS.getItem(k)); if (m) { m.uid = null; m.rev = 0; m.h = null; m.sent = null; m.legacy = true; rawSet.call(LS, k, JSON.stringify(m)); } } } } catch (e) {}
  }

  /* ---------- 禮物：勾選同意後，每個帳號每個遊戲一次（由伺服器把關） ---------- */
  // 一行接法的遊戲要寫了 data-reward（或呼叫過 onReward）才會去領，免得沒有禮物的遊戲白白用掉領取資格；
  // 進階接法（SuisingGame）的遊戲一律會領，遊戲自己聽 suising:reward 事件決定送什麼。
  function maybeReward() {
    if (!GAME || !st.user || st.user.marketing !== 'explicit' || !st.info || st.info.rewarded || rewardBusy) return;
    if (MODE !== 'api' && !REWARD && !rewardFns.length) return;
    if (engine && /^(reloading|asking|offer)$/.test(engine.state)) return;   // 進度還沒定下來：等下一次
    rewardBusy = true;
    req('/api/reward/' + GAME, {}).then(function (r) {
      rewardBusy = false;
      if (r && (r.ok || r.error === 'already_claimed')) st.info.rewarded = true;
      if (!r || !r.ok) return;
      onReady(function () {
        try { window.dispatchEvent(new CustomEvent('suising:reward', { detail: { game: GAME } })); } catch (e) {}
        rewardFns.forEach(function (f) { try { f({ game: GAME }); } catch (e) {} });
      });
    });
  }
  function afterSync() { changed(); maybeReward(); }

  /* ---------- 玩到一半的提醒 ---------- */
  var REMIND_KEY = 'suising-remind-at';
  var REMIND_AFTER_MS = 150 * 1000;        // 這次玩了多久之後提醒
  var REMIND_EVERY_MS = 20 * 3600 * 1000;  // 按過「先不要」後，多久內不再提醒
  function hasProgress() {
    if (!engine) return false;
    if (MODE === 'api' && apiAdapter.score) return apiAdapter.score(apiAdapter.read())[0] > 0;
    return engine.played() && mirror.read() != null;
  }
  function scheduleRemind() {
    if (!engine) return;
    var played = 0, t = setInterval(function () {
      if (document.hidden) return;
      played += 5000;
      if (st.user) { clearInterval(t); return; }
      if (played < REMIND_AFTER_MS || !back.hidden) return;
      if (!st.info || st.info.left <= 0) return;
      if (Date.now() - Number(lsGet(REMIND_KEY) || 0) < REMIND_EVERY_MS) { clearInterval(t); return; }
      if (!hasProgress()) return;
      clearInterval(t); lsSet(REMIND_KEY, String(Date.now())); open('remind');
    }, 5000);
  }

  /* ================= 5. 啟動與同步時機 ================= */
  if (engine) {
    ['pointerdown', 'keydown', 'touchstart'].forEach(function (t) {
      window.addEventListener(t, function () { engine.input(); lastInput = Date.now(); inputSinceUp = true; }, { capture: true, passive: true });
    });
    // 每 15 秒看一次內容；有人在玩每 2 分鐘上傳一次，沒人動（放置遊戲自己跑）每 10 分鐘一次
    setInterval(function () {
      engine.observe(); sinceUp += 15000;
      if ((inputSinceUp && sinceUp >= 120000) || sinceUp >= 600000) { sinceUp = 0; inputSinceUp = false; engine.sync('local-only').then(afterSync); }
    }, 15000);
    // 切到背景：馬上上傳（掛在 window 上，會排在遊戲自己的存檔動作之後）
    var hiddenAt = 0;
    window.addEventListener('visibilitychange', function () {
      if (document.hidden) { hiddenAt = Date.now(); engine.sync('local-only'); return; }
      if (hiddenAt && Date.now() - hiddenAt > 30000) setTimeout(function () { engine.sync('full').then(afterSync); }, 1000);   // 回來了：等 1 秒再看雲端有沒有更新
    });
    onReady(function () {
      window.addEventListener('pagehide', function () { engine.sync('local-only'); });
      setTimeout(function () { engine.observe(); }, 1000);   // 開頁面一秒後先看一次：遊戲載入時自己寫的存檔不算「有人在玩」，之後的才算
    });
    window.addEventListener('online', function () { engine.sync('local-only').then(afterSync); });
    if (MODE === 'mirror') window.addEventListener('storage', function (e) {
      if (e.key === engine.K.pend && e.newValue) { freeze(); location.reload(); }   // 同一個遊戲的另一個分頁載入了雲端進度：這個分頁也跟著重新整理
      else if (e.key === engine.K.meta) engine.reloadMeta();
    });
  }
  onReady(function () { var t = ss.getItem('suising-toast'); if (t) { try { ss.removeItem('suising-toast'); } catch (e) {} toast(t); } });

  var ready = req('/api/me?game=' + encodeURIComponent(GAME) + '&have=' + (engine ? engine.have() : -1)).then(function (me) {
    if (!me || !me.ok || !me.clientId) throw new Error('no api');   // 後端或 Google 用戶端 ID 還沒設定好，就不顯示登入
    st.info = me; st.user = me.user || null;
    if (me.gameUnknown && window.console) console.warn('[account.js] games.json 裡沒有「' + GAME + '」，這個遊戲不會同步。');
    changed();
    if (st.user && engine) engine.sync('load', me).then(afterSync);
    scheduleRemind();
    return true;
  }).catch(function () { return false; });   // 沒有後端（例如預覽頁）就當作沒這個功能

  window.SuisingAccount = {
    ready: ready, open: open, close: close,
    user: function () { return st.user; },
    onChange: function (f) { listeners.push(f); },
    onReward: function (f) { rewardFns.push(f); maybeReward(); },   // 領到禮物時呼叫 f({game})；也可以聽 window 的 suising:reward 事件
    sync: function () { return engine ? engine.sync('full').then(afterSync) : Promise.resolve(); },
    _onCredential: onCredential,
    _debug: function () { return engine ? { mode: MODE, state: engine.state, last: engine.last, meta: engine.meta } : { mode: MODE }; }
  };
})();
