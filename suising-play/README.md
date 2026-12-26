# suising-play

play.suising.com 的內容：首頁、兩個遊戲、Google 登入與雲端存檔、管理頁。

- `public/`：靜態檔。`/`、`/duvet`、`/duvet-coin`、`/admin`、`/privacy`、`/account.js`
- `src/worker.js`：`/api/*`（登入、存檔、管理名單），資料存在 KV
- `wrangler.jsonc`：部署設定。部署前要填三個值：KV namespace id、`GOOGLE_CLIENT_ID`、`ADMIN_EMAILS`

`GOOGLE_CLIENT_ID` 沒填時，登入功能不會顯示，遊戲照常可玩。

`public/privacy/index.html` 裡的 `__CONTACT_EMAIL__` 和 `__OPERATOR_NAME__` 上線前要換成實際內容。
