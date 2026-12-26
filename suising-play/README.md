# suising-play

play.suising.com 的共用部分：首頁、Google 登入與雲端存檔、管理頁、隱私權補充頁，以及棉被點點樂（duvet）。
其他遊戲由各自的對話維護；這個 repo 裡的 `public/games.json` 只是推送當下線上清單的快照，部署時以 M1 上的為準。

## 這一版（帳號系統 v2）

- `src/account-api.js`：帳號與存檔的後端（和 `src/worker.js` 內容相同）。已經有自己 worker 的站請用具名匯出掛進去：

  ```js
  import { handleAccount } from './account-api.js';
  // 在既有的 fetch(request, env) 最前面：
  const r = await handleAccount(request, env); if (r) return r;   // 只處理 /api/*，其他回傳 null
  ```

  它需要兩個 binding：`DB`（D1）和 `ASSETS`（靜態資產，讀 /games.json 當遊戲代號白名單）。
- `migrations/0001_init.sql`：D1 資料表。
- `wrangler.jsonc`：只有帳號系統時的完整設定，當作範本；既有設定請把 `d1_databases` 和 `vars` 併進去，不要整個取代。
- `public/_headers`：安全標頭（CSP）。已放行 Google 登入、Google Fonts、duvet-coin 用到的 jsDelivr 套件，以及同網域的 WebSocket。
- `public/account.js`：共用前端。登入面板、玩到一半的提醒、同步、返回首頁按鈕、禮物。
- `public/admin/`：管理頁。不認遊樂場的登入 cookie，每次要在這一頁用管理者的 Google 帳號確認。
- `public/privacy/`：隱私權補充頁（主要政策連到 suising.com）。
- `GAMES.md`：給做遊戲的對話看的約定，含每個遊戲要加的那一行。

## 設定步驟

1. `npx wrangler d1 create suising-play --location apac`，把 `database_id` 填進設定的 `d1_databases`（binding 名稱 `DB`）。
2. `npx wrangler d1 migrations apply suising-play --remote`
3. `vars`：`GOOGLE_CLIENT_ID`（留空＝登入不開放，遊戲照常可玩）、`ADMIN_EMAILS`（管理者的 Google 信箱，不要寫進 repo）、`USER_CAP`（`"100"`）。
4. Google Cloud Console 的 OAuth 用戶端，「已授權的 JavaScript 來源」加 `https://play.suising.com`。
5. 部署後檢查：`/privacy` 回 200；`/`、`/duvet`、`/duvet-coin`、`/d-snooze`、`/admin` 的 console 沒有 Content Security Policy 錯誤；`/api/status` 回 JSON；`/ws/*` 照常運作。

## 測試

`./test.sh`（Node 22，不需要網路）：後端 19 項、同步引擎 23 項、瀏覽器 12 項。
沒有在真實 D1、真實 Google 登入、iPhone Safari 上驗證過。
