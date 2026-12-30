/* 棉被怪遊樂場：登入與雲端存檔（第二版；首頁和每個遊戲共用）。
   不登入也能玩，進度存在瀏覽器裡；用 Google 登入後，進度會另外保存到伺服器，換裝置也拿得回來。

   遊戲怎麼接（詳見 GAMES.md）：
   A. 一行就好：在 <head> 裡、遊戲自己的 script 之前放
        <script src="/account.js" data-game="slug" data-keys="localStorage 的 key" data-score="欄位"></script>
      這支程式會自己看管那些 localStorage key：登入後上傳、換裝置時載回（必要時重新整理頁面一次）。
   0. 什麼都不做也可以：伺服器會自動在每個遊戲頁的 <head> 插入 <script src="/account.js" data-game="slug" data-auto="1">。
      自動模式沒有 data-keys：這支程式會記下「這一頁寫過哪些 localStorage key」（存在 suising-keys:<slug>），下次開頁面就照這份清單同步。
   B. 進階：載入前先設定 window.SuisingGame = { game, get, set, score }，雲端進度會直接套用、不用重新整理。
   帳號按鈕（圓形，每一頁都有）：有導覽列（nav.js）就放在導覽列的 [data-sa-slot]；沒有導覽列的頁面放進頁面自己的 [data-sa-slot]；
   都沒有時自己放：遊戲頁挑一個空的角落浮著，其他頁面（首頁、隱私頁、管理頁…）放在頁面最上面的右上角（跟著頁面捲走，不蓋內容）。
   按鈕一載入就出現，不等伺服器：還沒登入＝人形圖示；登入後＝Google 大頭貼（沒有就用名字第一個字）加一顆狀態點（已保存／保存中／有狀況）。
   登入功能沒開、連不上伺服器、沒有網路時按鈕照樣在，按了會說明「進度已經自動存在這台裝置」。
   [data-sa-card] 會放進首頁用的帳號卡片。

   行銷同意的文字版本（MKT_VER）。畫面上的字只要改了就加一版，舊版留在這裡當紀錄：
     1、2（沒有上線過）：只寄信的版本；單一勾選框加長說明的版本。
     3（沒有上線過）：說明裡有「信箱加密後提供給廣告平台」那一句的版本。
     4：勾選框「有新遊戲和好康時通知我」＋下面 disclosureText() 那段說明＝明確同意（explicit）。沒有提到廣告平台。
        伺服器的 MARKETING_MODE 決定沒勾的人怎麼算：notice（預設）＝依登入說明可以寄遊戲消息、可隨時關閉；optin＝不聯絡（none）。
        年齡：預設只寫一行「登入限 13 歲以上。未滿 18 歲請不要勾選通知。」；伺服器 AGE_GATE=on 時改成登入前先選出生年。 */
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
  // 分數直接讀自存檔的欄位，遊戲擋不住怪值，所以一律在這裡把關：不是數字、無限大、負的、大得離譜（超過 1e60）都當 0。
  // 上限不能再小：放置類遊戲的累積量正常就會到 1e24 以上。
  var SCORE_MAX = 1e60;
  function cleanScore(n) { return typeof n === 'number' && n >= 0 && n <= SCORE_MAX ? n : 0; }
  function cmpScore(a, b) {  // 分數是一串數字，從前面比起；沒有分數算最小
    if (!Array.isArray(a)) a = null; if (!Array.isArray(b)) b = null;
    if (!a || !b) return a ? 1 : b ? -1 : 0;
    for (var i = 0; i < Math.max(a.length, b.length); i++) { var x = cleanScore(a[i]), y = cleanScore(b[i]); if (x !== y) return x > y ? 1 : -1; }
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
    // 雲端那份自從這台上次同步之後沒有人玩過（只是別台裝置開著頁面、遊戲自己重寫了存檔），而這台有人玩：直接以這台為準，不用問
    if (meta.bp != null && (cloud.playedAt || 0) <= meta.bp && (meta.playedAt || 0) > meta.bp) return { act: 'push', base: cloud.rev, keep: true };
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
      } else if (ok) { meta = { uid: p.uid, rev: p.rev, h: H(p.snap), seenH: H(p.snap), playedAt: p.playedAt || 0, bp: p.playedAt || 0, unsyncedMs: 0, sent: null, sc: adapter.score ? adapter.score(p.snap) : null }; saveMeta(); }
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
        meta = { uid: uid, rev: cloud.rev, h: h, seenH: h, playedAt: cloud.playedAt || 0, bp: cloud.playedAt || 0, unsyncedMs: 0, sent: null, sc: adapter.score ? adapter.score(adapter.read()) : null };
        saveMeta(); last = 'adopted'; return;
      }
      var n = get(env.ss, K.rl) || { rev: -1, n: 0 }, count = n.rev === cloud.rev ? n.n : 0;   // 同一份雲端進度、同一個分頁最多重新整理 2 次
      if (count >= 2) { state = 'broken'; last = 'guard'; return; }
      put(env.ss, K.rl, { rev: cloud.rev, n: count + 1 });
      if (!put(env.ls, K.pend, { uid: uid, rev: cloud.rev, playedAt: cloud.playedAt || 0, snap: cloud.data })) { state = 'broken'; last = 'guard'; return; }
      adapter.apply(cloud.data);
      state = 'reloading'; last = 'reload'; env.reload();
    }
    function push(base, force, depth, keepPrev) {
      var c = observe(), uid = env.uid(), snap = c.snap, keep = !!keepPrev;
      if (!c.has) {                                                    // key 被刪掉＝玩家按了重置：已同步過的裝置才把「空的」傳上去
        if (!adapter.empty || !(meta.uid === uid && meta.rev > 0)) { last = 'noop'; return Promise.resolve(); }
        snap = adapter.empty; keep = true;
      }
      var sc = adapter.score && c.has ? adapter.score(c.snap) : null;
      if (sc && meta.sc && cmpScore(sc, meta.sc) < 0) keep = true;     // 分數變少也當作重置：伺服器留著上一份
      if (env.tooBig && env.tooBig(snap)) { state = 'toobig'; last = 'toobig'; return Promise.resolve(); }
      meta.sent = { base: base, h: c.h }; saveMeta();
      var sentPlayed = meta.playedAt || 0;
      return env.net.push(g, { base: base, force: !!force, keep: keep, h: c.h, playedAt: sentPlayed, score: sc ? cleanScore(sc[0]) : null, data: snap }).then(function (r) {
        if (!r) { last = 'push-lost'; return; }                        // 斷線或頁面正在關：留著 sent，下次靠它認出是自己傳的
        if (r.ok) { meta.uid = uid; meta.rev = r.rev; meta.h = c.h; meta.sc = sc; meta.bp = sentPlayed; meta.unsyncedMs = 0; meta.sent = null; saveMeta(); last = 'pushed'; return; }
        meta.sent = null; saveMeta(); last = 'push-err:' + r.error;
        if (r.error === 'conflict') return resolve(r.save || null, (depth || 0) + 1);
        if (r.error === 'too_soon' && env.retry) env.retry(r.retryAfter || 5);
        if (r.error === 'not_signed_in' && env.signedOut) env.signedOut();
        if (r.error === 'bad_game') state = 'off';
      });
    }
    function resolve(cloud, depth) {
      if (!meta) meta = blank(false);
      // 自動模式：先從雲端那份認得有哪些 key；如果這台裝置上本來就有同名的存檔，那是「以前玩的進度」，不能默默蓋掉
      if (cloud && adapter.prepare && adapter.prepare(cloud.data)) { meta.legacy = true; saveMeta(); }
      var c = observe(), uid = env.uid();
      var d = decide({ cloud: cloud, meta: meta, localH: c.h, hasLocal: c.has, uid: uid });
      if (d.act === 'noop') { last = 'noop'; return Promise.resolve(); }
      if (d.act === 'fastfwd') {
        meta = { uid: uid, rev: cloud.rev, h: cloud.h === c.h ? c.h : meta.sent.h, seenH: c.h, playedAt: Math.max(meta.playedAt || 0, cloud.playedAt || 0), bp: Math.max(meta.playedAt || 0, cloud.playedAt || 0), unsyncedMs: 0, sent: null, sc: adapter.score && c.has ? adapter.score(c.snap) : null, legacy: meta.legacy };
        saveMeta(); last = 'noop'; return Promise.resolve();
      }
      if (d.act === 'push') {
        if (d.acked) { meta.rev = cloud.rev; meta.h = meta.sent.h; meta.sent = null; saveMeta(); }
        return depth > 2 ? Promise.resolve() : push(d.base, false, depth, d.keep);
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
      markLegacy: function () { if (!meta) meta = blank(true); meta.legacy = true; saveMeta(); },
      get state() { return state; }, get meta() { return meta; }, get last() { return last; }
    };
  }

  if (typeof window === 'undefined' || typeof document === 'undefined') {   // Node 測試只要上面的引擎
    if (typeof module !== 'undefined') module.exports = { createSync: createSync, decide: decide, hash: hash, canon: canon, cmpScore: cmpScore, cleanScore: cleanScore };
    return;
  }
  if (window.SuisingAccount) return;

  /* ================= 2. 這一頁是哪個遊戲、存檔在哪裡 ================= */
  var tag = document.currentScript, ds = (tag && tag.dataset) || {};
  var G = window.SuisingGame || null;                         // 有 SuisingGame 就用進階接法，data-keys 會被忽略
  var GAME = String((G && G.game) || ds.game || '');
  var KEYS = String(ds.keys || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  // 自動模式（伺服器插入的標籤）：沒有 data-keys，靠「記下這一頁寫過哪些 key」。有 data-keys 或 SuisingGame 時以它們為準。
  var AUTO = !G && !!GAME && !KEYS.length && ds.auto != null;
  var MODE = G ? 'api' : GAME && (KEYS.length || AUTO) ? 'mirror' : 'none';
  var REWARD = String((G && typeof G.reward === 'string' && G.reward) || ds.reward || '');   // 這個遊戲送什麼禮物（給面板顯示）
  var MKT_VER = '4';
  var MAX_SAVE_BYTES = 32 * 1024;
  // 這支程式自己和其他共用程式（start.js、sound.js、nav.js、離線版）的 key，永遠不當成遊戲存檔、自動模式也不會學進清單：
  //   suising-sound-v1（全站共用的聲音設定）、suising-nav-*（導覽列）、suising-offline*／suising-sw*（離線版）、
  //   suising-<slug>-mute（各款遊戲自己的靜音鍵：是這台裝置的偏好，不是進度；sound.js 會改寫它）
  var OWN_KEYS = /^suising-(sync|pending|backup|rl|keys|start):|^suising-(remind-at|age-wait|toast|avatar)$|^suising-(sound|nav|offline|sw)(-|$)|^suising-[a-z0-9-]+-mute(-v\d+)?$/;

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

  /* ---- 自動模式：學這一頁用了哪些 key ---- */
  var KEYLIST = 'suising-keys:' + GAME, claimed = {}, learnT = 0, MAX_LEARNED = 12;
  if (AUTO) {
    try {
      var known = JSON.parse(lsGet(KEYLIST) || '[]');
      if (Array.isArray(known)) KEYS = known.filter(function (k) { return typeof k === 'string' && !OWN_KEYS.test(k); }).slice(0, MAX_LEARNED);
      for (var i0 = 0; i0 < LS.length; i0++) {   // 別的遊戲已經認領的 key 不算這個遊戲的
        var kk = LS.key(i0);
        if (kk && kk.indexOf('suising-keys:') === 0 && kk !== KEYLIST) (JSON.parse(LS.getItem(kk)) || []).forEach(function (x) { claimed[x] = 1; });
      }
    } catch (e) {}
  }
  function learn(k) {   // 回傳 true 表示新學到一個 key
    if (!AUTO || KEYS.length >= MAX_LEARNED || k.length > 120 || OWN_KEYS.test(k) || claimed[k] === 1 || KEYS.indexOf(k) >= 0) return false;
    KEYS.push(k);
    try { rawSet.call(LS, KEYLIST, JSON.stringify(KEYS)); } catch (e) {}
    return true;
  }
  function onGameWrite(key) {   // 遊戲寫了一個還不認得的 key
    var had = false; try { had = LS.getItem(key) != null; } catch (e) {}
    if (!learn(key)) return;
    if (had && engine) engine.markLegacy();                    // 這個 key 在這支程式認得它之前就有內容：是以前玩的進度
    clearTimeout(learnT);
    learnT = setTimeout(function () { if (engine) engine.sync('local-only').then(afterSync); }, 1500);   // 第一次認得存檔：登入中的話馬上同步一次
  }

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
    return { key: key, path: (key ? s.slice(i + 1) : s).split('.') };   // 沒寫 key 就用第一個 key
  });
  function mirrorScore(snap) {
    if (!snap || !snap.ls) return null;
    return SCORE.map(function (sp) {
      try {
        var o = JSON.parse(snap.ls[sp.key || KEYS[0]]);
        sp.path.forEach(function (p) { o = o == null ? o : o[p]; });
        if (o && typeof o === 'object') { var sum = 0; Object.keys(o).forEach(function (k) { sum += cleanScore(o[k]); }); return cleanScore(sum); }
        return cleanScore(o);
      } catch (e) {}
      return 0;
    });
  }
  var mirror = {
    game: GAME, live: false, empty: { ls: {} },
    isEmpty: function (s) { return !s || !s.ls || !Object.keys(s.ls).length; },
    read: function () { var o = {}, n = 0; presentKeys().forEach(function (k) { var v = lsGet(k); if (v != null) { o[k] = v; n++; } }); return n ? { ls: o } : null; },
    // 自動模式：雲端那份（別台裝置學到的）裡有哪些 key，這台也跟著認得。
    // 只學「這台還沒有內容」的 key：這台已經有內容、但這一頁從來沒寫過的 key 可能是別款遊戲的存檔，不能因為雲端那份提到它就接管、蓋掉。
    // 那種 key 要等這一頁的遊戲自己寫它（onGameWrite）才算這款的，到時候照「以前玩的進度」處理。
    prepare: function (snap) {
      if (AUTO && snap && snap.ls) Object.keys(snap.ls).forEach(function (k) { if (typeof k === 'string' && lsGet(k) == null) learn(k); });
      return false;
    },
    apply: function (snap) {   // 只會寫宣告過（或學到）的 key；雲端資料裡多出來的 key 一律忽略
      var want = (snap && snap.ls) || {};
      this.prepare(snap);
      try {
        presentKeys().forEach(function (k) { if (!(k in want)) rawRemove.call(LS, k); });
        Object.keys(want).forEach(function (k) { if (isSaveKey(k) && typeof want[k] === 'string') rawSet.call(LS, k, want[k]); });   // 正常的快照一定是字串；不是字串的不寫，才不會把存檔蓋成 [object Object]
      } catch (e) {}
    },
    score: SCORE.length ? mirrorScore : null
  };
  /* ---- 進階接法：window.SuisingGame ---- */
  function makeApi(G) {
    return {
      game: GAME, live: true,
      read: function () { try { var s = G.get(); return s && typeof s === 'object' ? s : null; } catch (e) { return null; } },
      apply: function (d) { try { G.set(d); } catch (e) {} },
      score: typeof G.score === 'function' ? function (s) { var n = 0; try { n = cleanScore(Number(G.score(s))); } catch (e) {} return [n]; } : null,
      legacy: function () { var s = this.read(); return this.score ? this.score(s)[0] > 0 : s != null; }
    };
  }
  var apiAdapter = G && makeApi(G);

  // 寫入凍結：把雲端進度寫進 localStorage 之後、重新整理之前，擋掉遊戲對這些 key 的寫入（遊戲關頁時會把舊進度存回去）
  // 同一組包裝也負責自動模式的「記下遊戲寫了哪些 key」。
  var frozen = false, patched = false;
  function patch() {
    if (patched) return; patched = true;
    Storage.prototype.setItem = function (k) {
      if (this === LS) {
        var key = String(k);
        if (frozen && isSaveKey(key)) return;
        if (AUTO && KEYS.indexOf(key) < 0) onGameWrite(key);
      }
      return rawSet.apply(this, arguments);
    };
    Storage.prototype.removeItem = function (k) { if (frozen && this === LS && isSaveKey(String(k))) return; return rawRemove.apply(this, arguments); };
    Storage.prototype.clear = function () { if (frozen && this === LS) return; return rawClear.apply(this, arguments); };
  }
  function freeze() { frozen = true; patch(); }
  if (AUTO) patch();

  /* ================= 3. 和伺服器說話 ================= */
  var st = { info: null, user: null, gsi: null, busy: false };
  // 登入功能現在的狀況：loading 還在問伺服器｜on 可以登入｜off 伺服器沒有設定 Google 用戶端 ID｜error 伺服器沒有回應｜offline 沒有網路
  var phase = 'loading', netBusy = 0;
  var ADMIN = /^\/admin(\/|$)/.test(location.pathname);     // 管理頁有自己的 Google 登入：這支程式在那一頁不載入 Google 登入元件、不出現第二顆登入按鈕
  var clockOffset = 0, lastInput = 0, inputSinceUp = false, sinceUp = 0, listeners = [], rewardFns = [], rewardBusy = false;
  function offline() { try { return navigator.onLine === false; } catch (e) { return false; } }
  function req(path, body) {
    var opt = body === undefined ? { credentials: 'same-origin' } :
      { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
    var p;
    if (offline()) return Promise.resolve(null);              // 沒有網路：不送（離線版在玩的時候不要一直對伺服器發請求、主控台也不會一排紅字）；回來時由 online 事件接手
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
  function track(p) {   // 正在和伺服器同步的時候，帳號按鈕的狀態點顯示「保存中」（至少亮 0.6 秒，才看得到）
    var done = function () { setTimeout(function () { netBusy--; paintAll(); }, 600); };
    netBusy++; paintAll(); p.then(done, done); return p;
  }
  var env = {
    ls: ls, ss: ss,
    now: function () { return Date.now() + clockOffset; },    // 用伺服器的時鐘，不同裝置才比得準
    uid: function () { return st.user ? st.user.uid : null; },
    net: {
      pull: function (g, have) { return track(req('/api/save/' + g + '?have=' + have)); },
      push: function (g, body) { return track(req('/api/save/' + g, body)); }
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
  // 雲端那份如果壞到算不出內容（例如巢狀幾千層），boot 會丟例外：丟掉等著套用的那份，免得這一頁的帳號按鈕從此都出不來
  function bootEngine() { try { engine.boot(); } catch (e) { ls.removeItem(engine.K.pend); } }
  if (engine) bootEngine();   // 一行接法放在 <head>：這一步會早於遊戲讀存檔
  // 自動標籤先跑、遊戲後來才設定 SuisingGame：改用進階接法，只留一種接法（不再記 key）
  if (AUTO) onReady(function () {
    if (G || !window.SuisingGame) return;
    G = window.SuisingGame; AUTO = false; MODE = 'api'; apiAdapter = makeApi(G);
    if (typeof G.reward === 'string' && G.reward) REWARD = G.reward;
    engine = createSync(env, apiAdapter); bootEngine();
  });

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
    /* 帳號按鈕：一顆圓的（2px 實線＋平的底影），和導覽列的喇叭同一個樣子。樣式全部寫在這裡（導覽列裡的大小也是），
       寫得比較重（button.sa-acct、!important）是因為有些遊戲對整頁的 button 下了樣式。點擊範圍用 ::after 撐到 44px 以上（::after 的位置從邊框內側算起，所以要多寫 2px）。 */
    'button.sa-acct{position:relative!important;left:auto!important;top:auto!important;right:auto!important;bottom:auto!important;float:none!important;display:inline-flex!important;align-items:center;justify-content:center;flex:0 0 auto!important;box-sizing:border-box!important;width:36px!important;height:36px!important;min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important;margin:0 0 2px!important;padding:0!important;border:2px solid #5A3A2E!important;border-radius:50%!important;background:#FFF9EE!important;color:#5A3A2E!important;box-shadow:0 2px 0 rgba(90,58,46,.28)!important;font:900 15px/1 "Chiron GoRound TC","Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif!important;letter-spacing:0!important;text-shadow:none!important;text-transform:none!important;cursor:pointer;overflow:visible!important;opacity:1!important;visibility:visible!important;transform:none;-webkit-appearance:none;appearance:none;-webkit-tap-highlight-color:transparent;touch-action:manipulation;-webkit-user-select:none;user-select:none;transition:transform .08s,box-shadow .08s;vertical-align:middle;pointer-events:auto!important}',
    'button.sa-acct::before{content:none!important}',
    'button.sa-acct::after{content:""!important;position:absolute!important;top:-7px;right:-7px;bottom:-9px;left:-7px;border:0!important;background:none!important;border-radius:0!important;width:auto!important;height:auto!important;transform:none!important;opacity:1!important}',
    'button.sa-acct.can{background:#F6CE6B!important;box-shadow:0 2px 0 #5A3A2E!important}',          /* 可以登入、還沒登入：黃色，請你按 */
    'button.sa-acct:active{transform:translateY(2px);box-shadow:0 0 0 #5A3A2E!important}',
    'button.sa-acct:focus-visible,.sa-btn:focus-visible,.sa-link:focus-visible{outline:3px solid #5A3A2E;outline-offset:2px}',
    '.sa-acct .sa-av{position:absolute;top:0;right:0;bottom:0;left:0;border-radius:50%;overflow:hidden;display:flex;align-items:center;justify-content:center;pointer-events:none;margin:0;padding:0;border:0;background:none}',
    '.sa-acct .sa-av svg{display:block;width:64%;height:64%;fill:none;stroke:#5A3A2E;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}',
    '.sa-acct .sa-av img{display:block;width:100%;height:100%;max-width:none;object-fit:cover;border:0;border-radius:0;margin:0;padding:0}',
    '.sa-acct .sa-av b{display:block;font:inherit;font-weight:900;line-height:1;color:#5A3A2E;margin:0;padding:0;writing-mode:horizontal-tb;-webkit-writing-mode:horizontal-tb}',
    '.sa-acct .sa-av.c0{background:#F6A6B5}.sa-acct .sa-av.c1{background:#F6CE6B}.sa-acct .sa-av.c2{background:#E8869B}',
    /* 狀態點：綠＝已保存、黃（會跳）＝保存中、粉紅加驚嘆號＝有狀況 */
    '.sa-acct .sa-dot{position:absolute;right:-4px;bottom:-4px;width:12px;height:12px;box-sizing:border-box;border:2px solid #5A3A2E;border-radius:50%;background:#3E8E6B;pointer-events:none;margin:0;padding:0;display:flex;align-items:center;justify-content:center;font:900 8px/1 system-ui,sans-serif;color:#5A3A2E}',
    '.sa-acct .sa-dot.busy{background:#F6CE6B;animation:sa-pulse .8s ease-in-out infinite}',
    '.sa-acct .sa-dot.bad{background:#E8869B;width:14px;height:14px;right:-5px;bottom:-5px}',
    '.sa-acct .sa-dot.bad::before{content:"!"}',
    '@keyframes sa-pulse{50%{transform:scale(1.4)}}',
    /* 在導覽列裡：和喇叭一樣大（30px；橫拿的細列 26px），兩顆是一對。直條（橫式遊戲）時底影在右邊，和喇叭一樣 */
    '#sn-bar button.sa-acct{width:30px!important;height:30px!important;margin:0 0 2px 2px!important;font-size:13px!important}',
    '#sn-bar button.sa-acct::after{top:-10px;bottom:-12px;left:-8px;right:-10px}',
    '#sn-bar .sa-acct .sa-dot{width:11px;height:11px;right:-3px;bottom:-3px}',
    '#sn-bar .sa-acct .sa-dot.bad{width:13px;height:13px;right:-4px;bottom:-4px}',
    'html.sn-thin #sn-bar button.sa-acct{width:26px!important;height:26px!important;margin-left:6px!important;font-size:12px!important}',
    'html.sn-thin #sn-bar button.sa-acct::after{left:-12px}',
    'html.sn-col #sn-bar button.sa-acct{width:30px!important;height:30px!important;margin:2px 2px 0 0!important;box-shadow:2px 0 0 rgba(90,58,46,.28)!important}',
    'html.sn-col #sn-bar button.sa-acct.can{box-shadow:2px 0 0 #5A3A2E!important}',
    'html.sn-col #sn-bar button.sa-acct::after{top:-8px;bottom:-10px;left:-10px;right:-12px}',
    'html.sn-col #sn-bar button.sa-acct:active{transform:translateX(2px);box-shadow:0 0 0 #5A3A2E!important}',
    '.sa-float{position:fixed;z-index:40;max-width:60%;font-family:"Chiron GoRound TC","Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif}',
    '.sa-float.top-right{top:calc(6px + env(safe-area-inset-top,0px));right:calc(8px + env(safe-area-inset-right,0px))}',
    '.sa-float.top-left{top:calc(6px + env(safe-area-inset-top,0px));left:calc(8px + env(safe-area-inset-left,0px))}',
    '.sa-float.bottom-right{bottom:calc(6px + env(safe-area-inset-bottom,0px));right:calc(8px + env(safe-area-inset-right,0px))}',
    '.sa-float.bottom-left{bottom:calc(6px + env(safe-area-inset-bottom,0px));left:calc(8px + env(safe-area-inset-left,0px))}',
    /* 沒有導覽列、也不是遊戲的頁面（首頁、隱私頁、管理頁…）：放在「頁面」的右上角，跟著頁面捲走，不會蓋住捲上來的內容。
       z-index 比首頁的說明卡（20）低。想要固定在螢幕右上角：<script src="/account.js" data-chip="fixed">。 */
    '.sa-float.sa-page{position:absolute;z-index:5;max-width:none;line-height:0;top:calc(8px + env(safe-area-inset-top,0px));right:calc(10px + env(safe-area-inset-right,0px))}',
    '.sa-float.sa-page.sa-fixed{position:fixed;z-index:19}',
    '.sa-float [data-sa-slot]{display:inline-flex}',
    '.sa-home{display:inline-flex;align-items:center;gap:5px;min-height:40px;padding:0 13px 0 10px;border-radius:999px;border:2px solid #5A3A2E;background:rgba(255,249,238,.92);color:#5A3A2E;font:inherit;font-weight:900;font-size:13px;line-height:1;text-decoration:none;cursor:pointer;white-space:nowrap;-webkit-tap-highlight-color:transparent}',
    '.sa-home svg{width:18px;height:18px;flex:0 0 18px;fill:none;stroke:#5A3A2E;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}',
    '.sa-home:focus-visible{outline:3px solid #5A3A2E;outline-offset:2px}',
    '.sa-back{position:fixed;inset:0;z-index:2147483100;background:rgba(60,36,26,.45);display:flex;flex-direction:column;justify-content:flex-end;font-family:"Chiron GoRound TC","Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif;color:#5A3A2E;line-height:1.55;text-align:left}',
    '.sa-back[hidden]{display:none}',   // z-index：面板是玩家自己按出來的，要在遊戲自己的開始卡片、暫停卡片（線上最高 990）上面；帳號按鈕在導覽列上隨時按得到
    '.sa-back,.sa-back *,.sa-float,.sa-float *,.sa-toast{box-sizing:border-box}',   // 有些遊戲沒有設 border-box：面板自己管好，不然會比螢幕寬
    // 面板：高度不超過畫面（含瀏海、底部橫條）；上半部（說明）自己捲，下半部（按鈕）永遠看得到
    '.sa-sheet{background:#F8EFDF;border-radius:24px 24px 0 0;width:100%;max-width:520px;margin:0 auto;padding:18px 16px calc(16px + env(safe-area-inset-bottom,0px));max-height:88%;max-height:min(88dvh,calc(100% - env(safe-area-inset-top,0px) - 8px));overflow:hidden;display:flex;flex-direction:column;gap:12px;animation:sa-up .22s ease-out;outline:none}',
    '.sa-main{display:flex;flex-direction:column;gap:12px;flex:1 1 auto;min-height:0;overflow-y:auto;touch-action:pan-y;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}',
    '.sa-actions{display:flex;flex-direction:column;gap:8px;flex:0 0 auto;max-height:70%;overflow-y:auto;touch-action:pan-y;padding-bottom:1px}',
    '.sa-sheet *{touch-action:pan-y}',
    '.sa-actions>.sa-btn,.sa-actions>.sa-box{flex:0 0 auto}',
    '@keyframes sa-up{from{transform:translateY(40px);opacity:0}}',
    // 橫的、又矮的畫面（橫式遊戲）：改成置中的兩欄卡片，左邊說明、右邊按鈕，不用捲就按得到
    '.sa-back.sa-wide{justify-content:center;align-items:center;padding:8px calc(8px + env(safe-area-inset-right,0px)) 8px calc(8px + env(safe-area-inset-left,0px))}',
    '.sa-wide .sa-sheet{flex-direction:row;align-items:stretch;gap:16px;max-width:780px;max-height:100%;border-radius:22px;padding:14px 16px}',
    '.sa-wide .sa-main{flex:1.3 1 0;gap:8px}',
    '.sa-wide .sa-actions{flex:1 1 0;max-height:none;justify-content:center}',
    '.sa-wide .sa-sheet h2{font-size:17px}',
    '.sa-wide .sa-sheet p{font-size:13px}',
    // 放進遊戲指定的容器、或被遊戲轉了 90 度的根節點裡：跟著容器走，不再貼著瀏覽器視窗
    '.sa-in.sa-back,.sa-in.sa-float,.sa-in.sa-toast{position:absolute}',
    '.sa-in.sa-back{top:0;right:0;bottom:0;left:0}',          // 放進轉過的遊戲根節點時蓋滿它（導覽列對 position:fixed 做的位移在這裡不適用）
    '.sa-in.sa-float{z-index:2147483000}.sa-in.sa-back{z-index:2147483100}.sa-in.sa-toast{z-index:2147483200}',
    '.sa-age{font:inherit;font-size:16px;font-weight:700;min-height:44px;padding:6px 12px;border-radius:14px;border:2px solid #5A3A2E;background:#FFF9EE;color:#5A3A2E;width:100%}',
    '.sa-sheet h2{font-size:19px;font-weight:900;margin:0}',
    '.sa-sheet h3{font-size:15px;font-weight:900;margin:0}',
    '.sa-sheet p{font-size:14px;margin:0}',
    '.sa-soft{color:#A08876}',
    '.sa-small{font-size:12px!important}',
    '.sa-small a,.sa-soft a{color:inherit}',
    '.sa-box{background:#FFF9EE;border-radius:16px;padding:12px 14px;display:flex;flex-direction:column;gap:8px;box-shadow:0 2px 0 rgba(90,58,46,.14)}',
    '.sa-slots{font-weight:900;font-size:14px}',
    '.sa-slots b{font-family:"Baloo 2","Chiron GoRound TC",sans-serif;font-size:20px}',
    '.sa-check{display:flex;gap:10px;align-items:flex-start;font-size:14px;font-weight:700;cursor:pointer;flex-wrap:wrap}',
    '.sa-check input{width:20px;height:20px;flex:0 0 20px;margin:1px 0 0;accent-color:#5A3A2E}',
    '.sa-check span{flex:1 1 auto;min-width:0}',
    '.sa-tag{flex:0 0 auto!important;font-size:11px;font-weight:900;background:#F6CE6B;border:2px solid #5A3A2E;border-radius:999px;padding:0 8px;white-space:nowrap}',
    '.sa-g{min-height:44px;display:flex;justify-content:center}',
    '.sa-row{display:flex;gap:8px;flex-wrap:wrap}',
    '.sa-btn{font:inherit;font-weight:900;font-size:14px;min-height:44px;padding:8px 16px;margin-bottom:3px;border-radius:999px;border:2px solid #5A3A2E;background:#FFF9EE;color:#5A3A2E;cursor:pointer;flex:1 1 auto;box-shadow:0 3px 0 rgba(90,58,46,.22)}',
    '.sa-btn.main{background:#F6CE6B;box-shadow:0 3px 0 #5A3A2E}',
    '.sa-btn:active{transform:translateY(2px);box-shadow:0 1px 0 #5A3A2E}',
    '.sa-link{font:inherit;font-size:12px;color:#A08876;text-decoration:underline;background:none;border:0;padding:4px 0;cursor:pointer;text-align:left;align-self:flex-start}',
    '.sa-msg{font-size:13px;font-weight:700;min-height:1.2em}',
    '.sa-card{display:flex;align-items:center;gap:14px;background:#FFF9EE;border-radius:22px;padding:14px 16px;position:relative;box-shadow:0 3px 0 rgba(90,58,46,.14)}',
    '.sa-card>div{flex:1;min-width:0;position:relative;z-index:1}',
    '.sa-card h3{font-size:16px;font-weight:900;margin:0}',
    '.sa-card p{font-size:13px;color:#A08876;margin:2px 0 0}',
    '.sa-card .sa-btn{flex:0 0 auto;position:relative;z-index:1}',
    '.sa-toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:2147483200;background:#5A3A2E;color:#FFF9EE;font-weight:700;font-size:13px;padding:8px 16px;border-radius:999px;border:0;max-width:calc(100% - 32px);text-align:center;pointer-events:none;font-family:"Chiron GoRound TC","Noto Sans TC",system-ui,sans-serif}',
    '.sa-toast.act{pointer-events:auto;cursor:pointer;text-decoration:underline;border:2px solid #F6CE6B}',
    '.sa-toast[hidden]{display:none}',
    '@media not all{.sa-sheet{animation:none}}'
  ].join('\n');
  (document.head || document.documentElement).appendChild(css);

  /* ---------- 放在哪個容器裡 ---------- */
  // 一般是 <body>。橫式遊戲在手機直拿時會把自己的根節點轉 90 度：面板和按鈕要放進那個根節點，才會跟遊戲同一個方向。
  // 遊戲也可以自己指定：script 標籤的 data-mount="#選擇器"，或在某個元素上加 data-sa-mount。
  function rotatedRoot() {
    var kids = document.body ? document.body.children : [], w = window.innerWidth, h = window.innerHeight;
    for (var i = 0; i < kids.length; i++) {
      var e = kids[i]; if (/^sa-/.test(e.className || '') || e.id === 'ss-screen') continue;
      var m = /^matrix\(([^)]+)\)/.exec(getComputedStyle(e).transform || ''); if (!m) continue;
      var v = m[1].split(',').map(Number);
      if (Math.abs(v[0]) > 0.02 || Math.abs(v[3]) > 0.02 || Math.abs(Math.abs(v[1]) - 1) > 0.02 || Math.abs(Math.abs(v[2]) - 1) > 0.02) continue;   // 不是轉 ±90 度
      var r = e.getBoundingClientRect();
      if (r.width >= w * 0.9 && r.height >= h * 0.9) return e;
    }
    return null;
  }
  function mountEl() {
    var e = null;
    try { e = ds.mount ? document.querySelector(ds.mount) : null; } catch (x) {}
    return e || document.querySelector('[data-sa-mount]') || rotatedRoot() || document.body;
  }
  function place(node) {   // 把我們的元件放進（或搬到）目前該在的容器
    var m = mountEl();
    if (node.parentNode !== m) m.appendChild(node);
    node.classList.toggle('sa-in', m !== document.body);
    if (m !== document.body && getComputedStyle(m).position === 'static') m.style.position = 'relative';
    return m;
  }
  function replaceAll() {  // 畫面轉向、遊戲重新排版之後：浮動按鈕、面板、提示都搬到對的容器，面板重新判斷要不要用兩欄
    var list = document.querySelectorAll('.sa-float,.sa-toast');
    for (var i = 0; i < list.length; i++) place(list[i]);
    if (back.parentNode) fitSheet();
    avoidContent();
  }
  var replaceT = 0;
  ['resize', 'orientationchange'].forEach(function (t) { window.addEventListener(t, function () { clearTimeout(replaceT); replaceT = setTimeout(replaceAll, 400); }); });

  var toastT;
  function toast(text, action) {   // action：點了要做的事（這時不會自動消失）
    onReady(function () {
      var old = document.querySelector('.sa-toast'); if (old) old.remove();
      var t = el(action ? 'button' : 'div', 'sa-toast' + (action ? ' act' : ''), text); place(t);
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
  function mount() { fitSheet(); }
  // 面板的內容分兩塊：.sa-main（說明，太長時自己捲）和 .sa-actions（按鈕，永遠看得到）。建立時用 act() 標記哪些是按鈕那一塊。
  function act(node) { node.classList.add('sa-act'); return node; }
  function arrange() {
    if (sheet.firstElementChild && sheet.firstElementChild.classList.contains('sa-main')) return;
    var main = el('div', 'sa-main'), acts = el('div', 'sa-actions');
    Array.prototype.slice.call(sheet.children).forEach(function (c) { (c.classList.contains('sa-act') ? acts : main).appendChild(c); });
    sheet.appendChild(main); if (acts.firstChild) sheet.appendChild(acts);
  }
  function fitSheet() {   // 放進對的容器，並依容器的形狀決定用直排還是兩欄
    var m = place(back), w = m === document.body ? window.innerWidth : m.clientWidth, h = m === document.body ? window.innerHeight : m.clientHeight;
    back.classList.toggle('sa-wide', h <= 520 && w >= h * 1.25);
  }
  function show() {   // 打開面板：記住原本的焦點，把焦點移進面板；Esc 可以關
    arrange(); fitSheet();
    if (back.hidden) lastFocus = document.activeElement;
    back.hidden = false; sheet.tabIndex = -1;
    var main = sheet.querySelector('.sa-main'); if (main) main.scrollTop = 0;
    try { sheet.focus({ preventScroll: true }); } catch (e) {}
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !back.hidden) { e.stopPropagation(); close(); } }, true);
  function link(text, id, fn) { var b = el('button', 'sa-link', text); b.type = 'button'; if (id) b.id = id; b.addEventListener('click', fn); return b; }
  function button(text, cls, id, fn) { var b = el('button', 'sa-btn' + (cls ? ' ' + cls : ''), text); b.type = 'button'; if (id) b.id = id; b.addEventListener('click', fn); return b; }

  function mode() { return st.info && st.info.marketingMode === 'optin' ? 'optin' : 'notice'; }
  function disclosureText() {
    return mode() === 'optin' ? '勾選代表你明確同意收到新遊戲與活動通知。沒勾也能登入和存檔，你隨時可以在帳號面板關閉。'
      : '勾選代表你明確同意收到新遊戲與活動通知。沒勾也能登入和存檔；我們仍可能偶爾寄遊戲消息給你，你隨時可以在帳號面板關閉。';
  }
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
    var text = el('p', 'sa-soft sa-small sa-disc', disclosureText()); text.hidden = true;
    box.appendChild(more); box.appendChild(text);
  }
  /* ---- 年齡（伺服器 AGE_GATE=on 時才有這一步）：只問出生年，不暗示任何門檻；出生年不送出也不保存 ---- */
  var AGE_WAIT_KEY = 'suising-age-wait', ageBand = null, ageYear = '';
  function ageBlocked() { return Date.now() - Number(lsGet(AGE_WAIT_KEY) || 0) < 24 * 3600 * 1000; }
  function bandOf(year) {   // 只有年份，所以取保守的一邊：今年滿 18 的人可能還是 17 歲，算 13–17 那一組
    var d = new Date().getFullYear() - year;
    return d < 13 ? 'child' : d <= 18 ? 'teen' : 'adult';
  }
  function setMarketing(state, okText) {
    return req('/api/marketing', { state: state, ver: MKT_VER, source: 'account_panel' }).then(function (r) {
      if (!r || !r.ok) { toast('沒有改成功，晚點再試。'); render(); return; }
      st.user.marketing = r.marketing; toast(okText); render(); show(); maybeReward();
    });
  }

  function render(reason) {
    sheet.textContent = '';
    var s = st.info, u = st.user;
    if (u) { renderAccount(u); return; }
    // ---- 登入面板：標題、一句話、名額、（出生年）、同意區塊 ｜ Google 按鈕、條款、先不要 ----
    var gate = !!(s && s.ageGate), later = reason === 'remind' || reason === 'home' ? '先不要，繼續玩' : '先不要';
    var t = el('h2', null, reason === 'remind' ? '玩到這裡了，要不要把進度存起來？' : reason === 'home' ? '登入並保存' : '登入保存進度'); t.id = 'sa-title'; sheet.appendChild(t);
    if (gate && (ageBand === 'child' || ageBlocked())) {   // 未滿 13：不出現登入按鈕，24 小時內再打開也一樣，不重問
      var no = el('p', null, '你可以不登入繼續玩，進度會留在這台裝置上。'); no.id = 'sa-age-no'; sheet.appendChild(no);
      if (reason === 'home') sheet.appendChild(act(button('直接回首頁', null, 'sa-home-go', goHome)));
      sheet.appendChild(act(button('好', 'main', 'sa-later', close)));
      arrange(); return;
    }
    sheet.appendChild(el('p', null, '不登入也能玩，但進度只存在這台裝置；用 Google 登入後，換手機也拿得回來。'));
    var slots = el('div', 'sa-box');
    var line = el('div', 'sa-slots'); line.id = 'sa-slots';
    if (s && s.left > 0) { line.appendChild(document.createTextNode('目前暫時只開放 ' + s.cap + ' 個名額，還剩 ')); line.appendChild(el('b', null, String(s.left))); line.appendChild(document.createTextNode(' 個。')); }
    else line.textContent = '目前暫時只開放 ' + (s ? s.cap : 100) + ' 個名額，已經滿了。之前登入過的人仍然可以登入。';
    slots.appendChild(line);
    if (gate) {
      var lab = el('label', 'sa-check'); lab.style.flexDirection = 'column'; lab.style.gap = '6px'; lab.appendChild(el('span', null, '你是哪一年出生的？'));
      var sel = el('select', 'sa-age'); sel.id = 'sa-age';
      sel.appendChild(el('option', null, '請選擇')).value = '';
      for (var y = new Date().getFullYear(), n = 0; n <= 100; n++) sel.appendChild(el('option', null, String(y - n))).value = String(y - n);
      sel.value = ageYear;
      sel.addEventListener('change', function () {
        ageYear = sel.value; ageBand = ageYear ? bandOf(Number(ageYear)) : null;
        if (ageBand === 'child') { lsSet(AGE_WAIT_KEY, String(Date.now())); ageYear = ''; }
        render(reason); show();
      });
      lab.appendChild(sel); slots.appendChild(lab);
    }
    var ready = !gate || ageBand === 'teen' || ageBand === 'adult';
    if (ready && ageBand !== 'teen') {
      consentBlock(slots, 'sa-mkt-new', false, null);
      if (!gate) { var age = el('p', 'sa-soft sa-small', '登入限 13 歲以上。未滿 18 歲請不要勾選通知。'); age.id = 'sa-age-note'; slots.appendChild(age); }
    }
    sheet.appendChild(slots);
    if (ready) {
      var g = act(el('div', 'sa-g')); g.id = 'sa-google'; sheet.appendChild(g);
      var m = act(el('p', 'sa-msg')); m.id = 'sa-msg'; sheet.appendChild(m);
      var note = act(el('p', 'sa-soft sa-small')); note.id = 'sa-terms';
      var a2 = el('a', null, '隱私權說明與使用規則'); a2.href = '/privacy';
      note.appendChild(document.createTextNode('登入即表示同意')); note.appendChild(a2);
      note.appendChild(document.createTextNode(mode() === 'optin' ? '。' : '，包含收到我們的遊戲與活動消息；可以隨時在帳號面板關閉。'));
      sheet.appendChild(note);
      loadGoogle().then(function () {
        if (!st.gsi || !document.getElementById('sa-google')) { m.textContent = 'Google 登入按鈕載入失敗，重新整理頁面再試。'; return; }
        google.accounts.id.renderButton(g, { theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', locale: 'zh-TW' });
      });
    }
    if (reason === 'home') sheet.appendChild(act(button('不用，直接回首頁', null, 'sa-home-go', goHome)));
    sheet.appendChild(act(button(later, null, 'sa-later', function () { lsSet(REMIND_KEY, String(Date.now())); close(); })));
    arrange();
  }
  function renderAccount(u) {
    var h = el('h2', null, '嗨，' + (u.name || '賴床的人')); h.id = 'sa-title'; sheet.appendChild(h);
    sheet.appendChild(el('p', null, '進度會自動保存，換手機用同一個 Google 帳號登入就拿得回來。'));
    var box = el('div', 'sa-box');
    box.appendChild(el('p', 'sa-soft', '登入信箱：' + u.email));
    if (u.teen) { var tn = el('p', 'sa-soft sa-small', '這個帳號不會收到遊戲與活動消息。'); tn.id = 'sa-mkt-status'; box.appendChild(tn); }
    else {
      // 開關：明確同意、未拒絕＝開；未同意、已拒絕＝關。關掉＝已拒絕；打開＝明確同意（是使用者自己選的）。
      var on = u.marketing === 'explicit' || u.marketing === 'notice';
      var lab = el('label', 'sa-check'), cb = el('input'); cb.type = 'checkbox'; cb.id = 'sa-mkt'; cb.checked = on;
      lab.appendChild(cb); lab.appendChild(el('span', null, '接收遊戲與活動消息'));
      if (!on) lab.appendChild(el('span', 'sa-tag', '勾了送禮物'));
      cb.addEventListener('change', function () {
        cb.disabled = true;
        if (cb.checked) setMarketing('explicit', '好，有新遊戲和好康會通知你。');
        else setMarketing('off', '好，不會再寄消息給你。');
      });
      box.appendChild(lab);
      var status = el('p', 'sa-soft sa-small', u.marketing === 'explicit' ? '你已勾選同意' : u.marketing === 'notice' ? '依登入說明接收，可隨時關閉' : u.marketing === 'off' ? '已關閉：不會寄消息給你。' : '沒有開啟：不會寄消息給你。');
      status.id = 'sa-mkt-status'; box.appendChild(status);
      if (u.marketing === 'notice') consentBlock(box, 'sa-mkt-up', false, function (c) { c.disabled = true; setMarketing('explicit', '好，有新遊戲和好康會通知你。'); });
      else disclosure(box);
      if (REWARD) { var rw = el('p', 'sa-small', '這個遊戲的禮物：' + REWARD + (st.info && st.info.rewarded ? '（已經送出）' : u.marketing === 'explicit' ? '' : '（勾選通知後送出）')); rw.id = 'sa-reward'; box.appendChild(rw); }
    }
    sheet.appendChild(box);
    var msg = act(el('p', 'sa-msg')); msg.id = 'sa-msg'; sheet.appendChild(msg);
    if (engine && engine.state === 'broken') msg.textContent = '這台裝置無法同步（瀏覽器不讓網站存資料）。';
    if (engine && engine.state === 'toobig') msg.textContent = '存檔太大，無法同步。';
    var row = act(el('div', 'sa-row'));
    row.appendChild(button('現在存一次', 'main', 'sa-save-now', function () {
      if (!engine) { msg.textContent = '進到遊戲裡才有進度可以存。'; return; }
      engine.resume();
      engine.sync('full').then(function () {
        var l = engine.last;
        msg.textContent = l === 'pushed' ? '存好了。' : l === 'noop' ? '已經是最新的了。' : l === 'adopted' ? '已載入帳號裡的進度。' : l === 'push-err:too_soon' ? '剛剛才存過，等幾秒再試。' : l === 'reload' || l === 'paused' ? '' : '沒存成功，晚點再試。';
        afterSync();
      });
    }));
    row.appendChild(button('登出', null, 'sa-logout', function () { req('/api/logout', {}).then(function () { st.user = null; setAvatar(null); changed(); close(); toast('已登出。進度還留在這台裝置上。'); }); }));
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
      if (Date.now() - armed < 5000) { req('/api/delete', {}).then(function () { st.user = null; setAvatar(null); forgetAll(); changed(); refreshInfo(); close(); toast('帳號已刪除。這台裝置上的進度還在。'); }); }
      else { armed = Date.now(); del.textContent = '再按一次確認刪除（刪了就救不回來）'; }
    });
    sheet.appendChild(del);
  }
  /* ---- 不能登入時的面板：登入功能沒開、還在問伺服器、伺服器沒回應、沒有網路；管理頁上還沒登入時也用這張（不放第二顆 Google 按鈕） ---- */
  function renderLocal() {
    sheet.textContent = '';
    var kind = localKind();
    var t = el('h2', null, kind === 'admin' ? '這顆是遊樂場的玩家帳號' : '進度會自動存在這台裝置'); t.id = 'sa-title'; sheet.appendChild(t);
    var p1 = el('p', null, kind === 'admin' ? '管理頁的登入是分開的：請用這一頁中間的 Google 按鈕登入管理頁。' : '不用登入就能玩。遊戲進度會自動存在這台裝置的這個瀏覽器裡，下次打開可以接著玩。'); p1.id = 'sa-local'; p1.setAttribute('data-kind', kind); sheet.appendChild(p1);
    var box = el('div', 'sa-box'), note = el('p', null,
      kind === 'admin' ? '想把遊戲進度保存到帳號，請回遊樂場首頁，按右上角的圓形按鈕登入。' :
      kind === 'off' ? '用 Google 登入、換裝置也能接著玩的功能還沒開放。開放之後，按這顆圓形按鈕就能登入。' :
      kind === 'offline' ? '現在沒有網路，暫時不能登入。連上網路之後再按一次這顆按鈕。' :
      kind === 'error' ? '現在連不上帳號服務，暫時不能登入。等一下再試。' : '正在確認登入功能有沒有開放……');
    note.id = 'sa-local-note'; box.appendChild(note);
    if (kind !== 'admin') box.appendChild(el('p', 'sa-soft sa-small', '清除瀏覽資料、換瀏覽器或用無痕模式，進度不會跟著過去。'));
    sheet.appendChild(box);
    if (kind === 'error') sheet.appendChild(act(button('再試一次', 'main', 'sa-retry', function () { phase = 'loading'; changed(); loadMe(); })));
    if (kind === 'admin') sheet.appendChild(act(button('回遊樂場首頁', null, 'sa-local-home', goHome)));
    sheet.appendChild(act(button('知道了', kind === 'error' ? null : 'main', 'sa-local-close', close)));
    arrange();
  }
  function localKind() { return ADMIN && phase === 'on' ? 'admin' : phase; }
  function localOpen() { return !back.hidden && !!document.getElementById('sa-local'); }
  // 按帳號按鈕（或遊戲呼叫 SuisingAccount.open()）：已登入＝帳號面板；可以登入＝登入面板；其他＝上面那張說明
  function open(reason) {
    onDismiss = null; mount();
    if (st.user || (phase === 'on' && !ADMIN)) render(reason); else renderLocal();
    show();
  }

  /* ---------- 「首頁」按鈕：每個遊戲都有；按了先問要不要把進度存起來 ---------- */
  // 這一段不依賴伺服器：登入功能沒開、或連不上 /api 時，按鈕照樣在，按了就直接回首頁。
  function goHome() { location.href = '/'; }
  function flushGame() { try { if (G && typeof G.flush === 'function') G.flush(); } catch (e) {} }   // 一行接法的遊戲：離開頁面時它自己的 pagehide 會存
  function homeClick(e) {
    flushGame();
    if (!st.info || !st.info.clientId) return;                 // 沒有登入功能：讓連結照常回首頁
    if (!st.user) {
      if (engine) engine.observe();
      if (!hasProgress()) return;                              // 還沒有任何進度：不用問，直接回首頁
      e.preventDefault(); openHomeSheet(); return;
    }
    e.preventDefault();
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
    if (s.left > 0) sheet.appendChild(act(button('登入並保存', 'main', 'sa-home-login', function () { render('home'); homeAfterLogin = true; show(); })));
    else { var full = act(el('div', 'sa-box')); full.id = 'sa-home-full'; full.appendChild(el('div', 'sa-slots', '目前暫時只開放 ' + s.cap + ' 個名額，已經滿了。之前登入過的人仍然可以登入。'));
      full.appendChild(button('我之前登入過', null, 'sa-home-login', function () { render('home'); homeAfterLogin = true; show(); })); sheet.appendChild(full); }
    sheet.appendChild(act(button('不用，直接回首頁', null, 'sa-home-go', goHome)));
    sheet.appendChild(act(button('繼續玩', null, 'sa-home-stay', close)));
    show();
  }
  // 遊戲自己的「回首頁」連結（href="/" 或 https://play.suising.com/）：不另外加按鈕，直接攔下來走同一套流程。
  // 用 document 的捕獲階段監聽，遊戲之後才加進頁面的連結也算。
  function isHomeLink(a) {
    try {
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return false;
      var u = new URL(a.getAttribute('href'), location.href);
      return (u.origin === location.origin || u.hostname === 'play.suising.com') && u.pathname === '/' && !u.search;
    } catch (e) { return false; }
  }
  if (GAME) document.addEventListener('click', function (e) {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest && e.target.closest('a[href]');
    if (a && isHomeLink(a)) homeClick(e);
  }, true);
  function hasHomeLink() {
    var as = document.querySelectorAll('a[href]');
    for (var i = 0; i < as.length; i++) if (as[i].id !== 'sa-home' && !as[i].closest('.ss-screen') && isHomeLink(as[i])) return true;   // 開始畫面上的「回首頁」不算，那張畫面會收起來
    return false;
  }
  // 浮動按鈕放哪個角落：沒有指定時，看四個角落哪個沒有被遊戲的畫面元件佔住（滿版的背景、畫布不算）。
  var CORNER = /^(top|bottom)-(left|right)(?::\d{1,3})?$/;
  // 做法：把畫面上「看得到的小元件」（文字、按鈕、圖）的位置量一遍，看按鈕要放的那一塊有沒有疊到。
  // 不用 elementsFromPoint：遊戲開著說明卡時，底下的介面常被設成點不到，會被誤判成空的。
  function visibleBoxes() {
    var out = [], w = window.innerWidth, h = window.innerHeight, all = document.body.querySelectorAll('*');
    for (var i = 0; i < all.length && i < 3000; i++) {
      var e = all[i], leaf = !e.firstElementChild || /^(A|BUTTON|INPUT|SELECT|TEXTAREA|CANVAS|IMG|svg|VIDEO)$/.test(e.tagName);
      if (!leaf) { for (var n = e.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.nodeValue.trim()) { leaf = true; break; } }
      if (!leaf || /^(SCRIPT|STYLE|TEMPLATE)$/.test(e.tagName) || e.closest('.ss-screen,.ss-tut,.sa-back,.sa-probe')) continue;
      var r = e.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.width * r.height >= 0.35 * w * h) continue;      // 看不到的、或滿版的背景和畫布
      if (r.bottom < 0 || r.right < 0 || r.top > h || r.left > w) continue;
      var cs = getComputedStyle(e);
      if (cs.visibility === 'hidden' || cs.opacity === '0') continue;
      out.push(r);
    }
    return out;
  }
  // 先試四個角落；都被佔住就沿著邊往畫面裡面推（每次 52px，最多推到畫面高度的四成）。都不行回傳 null。
  function pickCorner(order, pw, ph) {
    var probe = null;
    try {
      var boxes = visibleBoxes(), m = mountEl(), w = window.innerWidth, h = window.innerHeight;
      var mh = m === document.body ? h : m.clientHeight;
      // 用一顆看不見的假按鈕實際擺上去量位置：容器被轉了 90 度時，角落對應到螢幕上的哪裡也跟著對
      probe = floater('top-left', 'top-left'); probe.className += ' sa-probe'; probe.style.cssText = 'visibility:hidden;width:' + (pw || 100) + 'px;height:' + (ph || 48) + 'px;max-width:none'; place(probe);
      for (var off = 0; off <= mh * 0.4; off += 52) {
        for (var i = 0; i < order.length; i++) {
          var c = order[i], top = c.indexOf('top') === 0;
          probe.className = 'sa-float sa-probe ' + c + (m !== document.body ? ' sa-in' : ''); probe.style.marginTop = top ? off + 'px' : ''; probe.style.marginBottom = top ? '' : off + 'px';
          var p = probe.getBoundingClientRect(), free = p.left >= 0 && p.top >= 0 && p.right <= w && p.bottom <= h;
          for (var j = 0; j < boxes.length && free; j++) { var r = boxes[j]; if (r.left < p.right && r.right > p.left && r.top < p.bottom && r.bottom > p.top) free = false; }
          if (free) { probe.remove(); return c + (off ? ':' + off : ''); }
        }
      }
    } catch (e) {}
    if (probe) probe.remove();
    return null;
  }
  var placeDone, placed = new Promise(function (r) { placeDone = r; });
  // 有上方導覽列（nav.js 的 #sn-bar）時，「首頁」和帳號按鈕只放在導覽列的位置裡；遊戲版面裡自己留的位置不用（nav.js 會把它們收掉），也不浮在角落。
  function slots(attr) {
    var bar = document.getElementById('sn-bar'), list = bar ? bar.querySelectorAll('[' + attr + ']') : null;
    return list && list.length ? list : document.querySelectorAll('[' + attr + ']');
  }
  function mountHome() {
    if (!GAME) { placeDone(); return; }                        // 只有遊戲頁才有；首頁、管理頁、隱私頁沒有
    var slot = slots('data-sa-home')[0] || null;
    if (!slot && hasHomeLink()) { placeDone(); return; }       // 遊戲已經有自己的回首頁連結：只攔截，不加第二顆
    var a = el('a', 'sa-home'); a.href = '/'; a.id = 'sa-home'; a.setAttribute('aria-label', '返回首頁');
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
    var path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); path.setAttribute('d', 'M4 11.5 12 4l8 7.5M6.5 10v9.5h11V10M10.5 19.5v-5h3v5'); svg.appendChild(path);
    a.appendChild(svg); a.appendChild(el('span', null, '首頁'));
    ['pointerdown', 'touchstart', 'mousedown'].forEach(function (t) { a.addEventListener(t, function (e) { e.stopPropagation(); }); });
    if (!slot) {
      slot = floater(CORNER.test(ds.home || '') ? ds.home : pickCorner(['top-left', 'top-right', 'bottom-left', 'bottom-right']), 'top-left');
      slot.style.maxWidth = 'none'; place(slot);
    }
    slot.textContent = ''; slot.appendChild(a);
    placeDone();
  }
  // 有指定位置就馬上放；沒指定就等畫面出來（遊戲通常在載入時才把介面畫好）再挑角落
  onReady(function () { if (!GAME || document.querySelector('[data-sa-home]') || CORNER.test(ds.home || '')) mountHome(); else setTimeout(mountHome, 350); });
  // nav.js 比這支晚到（順序放錯、或遊戲自己晚一點才載入 nav.js）：導覽列出現後把按鈕搬過去
  document.addEventListener('suising:nav-ready', function () { placed.then(function () { var h = document.getElementById('sa-home'), s = slots('data-sa-home')[0]; if (h && s && !s.contains(h) && s.closest('#sn-bar')) { s.textContent = ''; s.appendChild(h); } changed(); }); });

  // 兩邊都有進度、又沒有分數可以比：問玩家。沒被選到的那份會留著，可以還原。
  function askFork(info) {
    return new Promise(function (resolve) {
      onReady(function () {
        mount(); sheet.textContent = '';
        var done = function (v) { onDismiss = null; back.hidden = true; resolve(v); };
        var t = el('h2', null, '哪一份要留？'); t.id = 'sa-title'; sheet.appendChild(t);
        sheet.appendChild(el('p', null, info.kind === 'first' ? '你的帳號裡已經有一份進度，這台裝置上也有一份。' : '這台裝置和帳號裡的進度各自往前玩了，內容不一樣。'));
        var a = act(el('div', 'sa-box')); a.id = 'sa-fork-cloud';
        a.appendChild(el('h3', null, '帳號裡的進度')); a.appendChild(el('p', 'sa-soft', '上次遊玩：' + fmtWhen(info.cloud.playedAt || info.cloud.updatedAt) + '（別台裝置存的）'));
        a.appendChild(button('用帳號裡的進度', 'main', 'sa-pick-cloud', function () { done('cloud'); }));
        var b = act(el('div', 'sa-box')); b.id = 'sa-fork-local';
        b.appendChild(el('h3', null, '這台裝置的進度')); b.appendChild(el('p', 'sa-soft', '上次遊玩：' + (info.localPlayedAt ? fmtWhen(info.localPlayedAt) : '登入之前')));
        b.appendChild(button('用這台裝置的進度', 'main', 'sa-pick-local', function () { done('local'); }));
        sheet.appendChild(a); sheet.appendChild(b);
        sheet.appendChild(el('p', 'sa-soft sa-small', '沒被選到的那一份會先留著，之後可以在帳號面板按「還原上一份進度」換回來。'));
        sheet.appendChild(act(button('先不要決定', null, 'sa-pick-later', function () { done('later'); })));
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
    var pic = pictureOf(credential);
    var body = { credential: credential, marketing: !!(cb && cb.checked && !back.hidden), ver: MKT_VER, game: GAME };
    if (st.info && st.info.ageGate && (ageBand === 'teen' || ageBand === 'adult')) body.ageBand = ageBand;   // 只送分類，不送出生年
    return req('/api/login', body).then(function (r) {
      st.busy = false;
      if (!r) { if (msg) msg.textContent = '連不上伺服器，晚點再試。'; return; }
      if (!r.ok) { if (msg) msg.textContent = r.message || '登入沒有成功。'; if (r.error === 'full') refreshInfo(); return; }
      var thenHome = homeAfterLogin;                             // 從「首頁」按鈕進來的：登入並存好之後就回首頁
      st.info = r; st.user = r.user; phase = 'on'; setAvatar(r.user && r.user.uid, pic); changed(); close();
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
  var acctBtns = [], AVATAR_KEY = 'suising-avatar';
  function svgIcon(d) {
    var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); path.setAttribute('d', d); svg.appendChild(path); return svg;
  }
  // Google 大頭貼的網址：登入當下從 Google 給的憑證裡讀出來，只記在這台裝置（localStorage），伺服器不保存。只接受 lh3.googleusercontent.com（CSP 的 img-src 也只開這一個）。
  function pictureOf(credential) {
    try {
      var b = String(credential).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '=';
      var pic = JSON.parse(decodeURIComponent(escape(atob(b)))).picture;
      return typeof pic === 'string' && pic.length < 600 && /^https:\/\/lh3\.googleusercontent\.com\/[^\s"'<>\\]+$/.test(pic) ? pic : '';
    } catch (e) { return ''; }
  }
  function setAvatar(uid, pic) { try { if (uid && pic) ls.setItem(AVATAR_KEY, JSON.stringify({ u: uid, p: pic })); else ls.removeItem(AVATAR_KEY); } catch (e) {} }
  function avatarUrl() {
    if (!st.user || ADMIN) return '';                          // 管理頁的 CSP 不開外面的圖：那一頁用名字的第一個字
    try { var a = JSON.parse(lsGet(AVATAR_KEY) || 'null'); return a && a.u === st.user.uid && /^https:\/\/lh3\.googleusercontent\.com\//.test(a.p) ? a.p : ''; } catch (e) { return ''; }
  }
  // 狀態點：[種類, 說明]。ok 已保存｜busy 保存中｜bad 有狀況
  function saveStatus() {
    if (!engine) return ['ok', '已登入'];
    var s = engine.state, l = engine.last || '';
    if (s === 'broken') return ['bad', '這台裝置無法同步'];
    if (s === 'toobig') return ['bad', '存檔太大，無法同步'];
    if (s === 'off') return ['bad', '這個遊戲不會同步'];
    if (s === 'asking' || s === 'paused') return ['bad', '要選哪一份進度要留'];
    if (s === 'offer') return ['bad', '帳號裡有比較新的進度'];
    if (netBusy > 0 || s === 'reloading') return ['busy', '保存中'];
    if (l === 'push-lost' || l === 'pull-err' || l === 'error' || (l.indexOf('push-err:') === 0 && l !== 'push-err:too_soon' && l !== 'push-err:conflict')) return ['bad', offline() ? '沒有網路，進度先留在這台裝置' : '上次沒有存成功，會再試'];
    return ['ok', '已保存'];
  }
  function initialOf(name) { var m = /[^\s]/.exec(String(name || '')); try { return m ? Array.from(String(name).trim())[0].toUpperCase() : '被'; } catch (e) { return m ? m[0] : '被'; } }
  // 把一顆按鈕畫成現在的狀態（只在真的變了的時候動 DOM：同步時每幾秒會叫一次）
  function paint(b) {
    var u = st.user, can = !u && phase === 'on' && !ADMIN, pic = avatarUrl(), stt = u ? saveStatus() : null;
    var look = u ? 'in|' + (b.__noPic === pic ? '' : pic) + '|' + (u.name || '') : 'out';
    if (b.__look !== look) {
      b.__look = look;
      var av = el('span', 'sa-av');
      if (!u) av.appendChild(svgIcon('M12 12.2a4.1 4.1 0 1 0 0-8.2 4.1 4.1 0 0 0 0 8.2ZM4.6 20.2c.7-3.5 3.6-5.6 7.4-5.6s6.7 2.1 7.4 5.6'));
      else {
        var ini = function () { var n = u.name || u.email || '', h = 0; for (var i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0; av.textContent = ''; av.className = 'sa-av c' + (h % 3); av.appendChild(el('b', null, initialOf(u.name || u.email))); };
        if (pic && b.__noPic !== pic) {
          var im = el('img'); im.alt = ''; im.decoding = 'async'; im.referrerPolicy = 'no-referrer'; im.draggable = false;
          im.onerror = function () { b.__noPic = pic; ini(); };         // 圖載不到（沒有網路、網址過期）：改用名字的第一個字
          im.src = pic; av.appendChild(im);
        } else ini();
      }
      var old = b.querySelector('.sa-av'); if (old) b.replaceChild(av, old); else b.insertBefore(av, b.firstChild);
    }
    var dot = b.querySelector('.sa-dot');
    if (stt) { if (!dot) { dot = el('i', 'sa-dot'); dot.setAttribute('aria-hidden', 'true'); b.appendChild(dot); } var dc = 'sa-dot ' + stt[0]; if (dot.className !== dc) dot.className = dc; }
    else if (dot) dot.remove();
    var cls = 'sa-acct' + (u ? ' in' : can ? ' can' : ''); if (b.className !== cls) b.className = cls;
    var label = u ? '帳號：' + (u.name || '已登入') + '（' + stt[1] + '）' : can ? '登入保存進度' : '帳號與進度';
    if (b.getAttribute('aria-label') !== label) { b.setAttribute('aria-label', label); b.title = label; }
    var state = u ? 'in' : phase; if (b.getAttribute('data-state') !== state) b.setAttribute('data-state', state);
    var sv = stt ? stt[0] : ''; if ((b.getAttribute('data-save') || '') !== sv) { if (sv) b.setAttribute('data-save', sv); else b.removeAttribute('data-save'); }
  }
  function paintAll() { if (acctBtns) for (var i = 0; i < acctBtns.length; i++) paint(acctBtns[i]); }
  function makeBtn() {
    var b = el('button', 'sa-acct'); b.type = 'button'; b.setAttribute('aria-haspopup', 'dialog');
    b.addEventListener('click', function (e) { e.stopPropagation(); open(); });
    ['pointerdown', 'touchstart', 'mousedown'].forEach(function (t) { b.addEventListener(t, function (e) { e.stopPropagation(); }); });
    paint(b); return b;
  }
  // 每個位置放一顆（已經有就只更新樣子）。回傳畫面上有沒有位置。
  function drawButtons() {
    var list = slots('data-sa-slot'), keep = [];
    for (var i = 0; i < list.length; i++) {
      var slot = list[i], b = slot.querySelector('button.sa-acct');
      if (!b || slot.children.length !== 1) { slot.textContent = ''; b = makeBtn(); slot.appendChild(b); } else paint(b);
      keep.push(b);
    }
    acctBtns = keep;
    var bar = document.getElementById('sn-bar');
    if (bar && !bar.__saEdge) { bar.__saEdge = 1; bar.addEventListener('click', barEdgeTap); }
    return keep.length > 0;
  }
  // 導覽列內側只有 42px 高（下緣有一條 2px 的線）：按在那條線上、或瀏海旁邊的留白上，只要緊鄰帳號按鈕也算按到，點擊範圍才有完整的 44px
  function barEdgeTap(e) {
    var bar = e.currentTarget, b = e.target === bar ? bar.querySelector('button.sa-acct') : null; if (!b) return;
    var r = b.getBoundingClientRect();
    if (e.clientX >= r.left - 9 && e.clientX <= r.right + 9 && e.clientY >= r.top - 12 && e.clientY <= r.bottom + 12) { e.stopPropagation(); open(); }
  }
  // 頁面沒有留位置：自己放。有導覽列的頁面不會走到這裡（導覽列一定有位置）。
  var selfPlaced = false, placeTries = 0;
  function selfPlace() {
    if (selfPlaced || ds.chip === 'none' || !document.body || document.querySelector('[data-sa-slot]')) return;
    var f;
    if (GAME) {                                                // 沒有導覽列的遊戲頁：挑一個沒有被遊戲介面佔住的角落浮著
      var spot = CORNER.test(ds.chip || '') ? ds.chip : pickCorner(['top-right', 'top-left', 'bottom-right', 'bottom-left'], 48, 50);
      if (!spot) {                                             // 整個畫面都沒有空位（例如遊戲的開始卡片佔滿了）：不硬蓋在遊戲的按鈕上，等一下再找（最多一分鐘）
        if (placeTries++ < 24) setTimeout(function () { selfPlace(); drawButtons(); }, 2500);
        return;
      }
      f = floater(spot, 'top-right'); f.style.maxWidth = 'none';
      f.appendChild(el('span')).setAttribute('data-sa-slot', ''); place(f);
    } else {                                                   // 首頁、隱私頁、管理頁…：頁面最上面的右上角
      f = el('div', 'sa-float sa-page' + (ds.chip === 'fixed' ? ' sa-fixed' : ''));
      f.appendChild(el('span')).setAttribute('data-sa-slot', ''); document.body.appendChild(f);
      pageFloat = f; avoidContent();
      window.addEventListener('load', avoidContent);
      try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(avoidContent); } catch (e) {}   // 網頁字型到了，標題可能換行
    }
    selfPlaced = true;
  }
  // 頁面右上角那顆如果壓到頁面最上面的字或圖（例如 360px 寬的首頁標題），把整頁往下推到剛好不壓到；沒壓到就什麼都不動。
  var pageFloat = null, pushed = 0, basePad = null;
  function avoidContent() {
    var f = pageFloat, body = document.body;
    if (!f || !body || f.classList.contains('sa-fixed')) return;
    try {
      var b = (f.querySelector('button') || f).getBoundingClientRect(), need = 0, n, count = 0, rg = document.createRange(), i, list;
      var hit = function (r) {   // r 是現在的位置；原本的位置要扣掉已經推下去的量
        var top = r.top - pushed, bottom = r.bottom - pushed;
        if (r.width > 1 && r.height > 1 && r.left < b.right + 6 && r.right > b.left - 6 && top < b.bottom + 4 && bottom > b.top) need = Math.max(need, b.bottom + 6 - top);
      };
      var tw = document.createTreeWalker(body, 5, null);       // 5＝元素＋文字
      while ((n = tw.nextNode()) && count++ < 2000) {
        var e = n.nodeType === 3 ? n.parentElement : n;
        if (!e || f.contains(e) || (e.closest && e.closest('.sa-back,.sa-toast,script,style,noscript,template'))) continue;
        if (n.nodeType === 3) {
          if (!n.nodeValue.trim()) continue;
          rg.selectNodeContents(n); list = rg.getClientRects();
          for (i = 0; i < list.length; i++) hit(list[i]);
        } else if (/^(IMG|svg|CANVAS|VIDEO|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(n.tagName)) hit(n.getBoundingClientRect());
      }
      need = Math.ceil(Math.min(need, 80));
      if (need === pushed) return;
      if (basePad == null) basePad = parseFloat(getComputedStyle(body).paddingTop) || 0;
      pushed = need; body.style.paddingTop = need ? (basePad + need) + 'px' : '';
    } catch (x) {}
  }
  function changed() {
    drawButtons();                                             // 位置已經在（導覽列、頁面自己留的）：馬上畫，不等別的
    placed.then(function () {
      selfPlace(); drawButtons();
      if (localOpen() && (st.user || localKind() !== document.getElementById('sa-local').getAttribute('data-kind'))) open();   // 說明那張面板開著的時候狀況變了（例如問到伺服器了）：換成對的內容
      if (!st.info || !st.info.clientId) return;               // 登入功能沒開：首頁的帳號卡片不顯示，也不通知遊戲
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
    if (!GAME || !st.user || st.user.teen || st.user.marketing !== 'explicit' || !st.info || st.info.rewarded || rewardBusy) return;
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
      if (Date.now() - Number(lsGet(REMIND_KEY) || 0) < REMIND_EVERY_MS || (st.info.ageGate && ageBlocked())) { clearInterval(t); return; }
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

  // 帳號按鈕一載入就出現（導覽列的位置這時已經在了；其他頁面等 <body> 出來），不等伺服器
  if (offline()) phase = 'offline';
  changed(); onReady(changed);
  // 問伺服器：登入功能有沒有開、現在是誰。可以再問一次（連不上之後按「再試一次」、或網路回來時）。
  var booted = false, asking = null;
  function loadMe() {
    if (asking) return asking;                                 // 已經在問了：等同一次的結果
    return asking = req('/api/me?game=' + encodeURIComponent(GAME) + '&have=' + (engine ? engine.have() : -1)).then(function (me) {
      asking = null;
      if (!me || !me.ok) { phase = offline() ? 'offline' : 'error'; changed(); return false; }   // 後端沒有回應（例如預覽頁沒有後端）
      if (!me.clientId) { phase = 'off'; changed(); return false; }                              // Google 用戶端 ID 還沒設定：登入功能沒開
      st.info = me; st.user = me.user || null; phase = 'on';
      if (me.gameUnknown && window.console) console.warn('[account.js] games.json 裡沒有「' + GAME + '」，這個遊戲不會同步。');
      changed();
      if (!booted) {
        booted = true;
        onReady(function () { if (st.user && engine) engine.sync('load', me).then(afterSync); });   // 等頁面讀完：自動模式要先確定遊戲有沒有設定 SuisingGame
        scheduleRemind();
      }
      return true;
    });
  }
  // 開頁面時沒有網路：先不問伺服器（按鈕照常出現、遊戲照常玩），等 online 事件再問第一次
  var online = offline() ? new Promise(function (res) { window.addEventListener('online', function on() { window.removeEventListener('online', on); res(); }); }) : Promise.resolve();
  var ready = online.then(function () { if (phase === 'offline') { phase = 'loading'; changed(); } return loadMe(); }).catch(function () { return false; });   // 沒有後端就當作沒這個功能（resolve false）
  window.addEventListener('online', function () { if (phase === 'error' || phase === 'offline') { phase = 'loading'; changed(); loadMe(); } });
  window.addEventListener('offline', function () { if (phase === 'error') { phase = 'offline'; changed(); } });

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
