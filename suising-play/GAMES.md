# 在 play.suising.com 新增一個遊戲

這份是給其他對話（市調、放貸站等）做遊戲時用的約定。照著做，新遊戲就會出現在首頁，並且能用同一套登入和雲端存檔。

## 1. 放哪裡

- 一個遊戲一個資料夾：`public/<slug>/index.html`，網址是 `https://play.suising.com/<slug>`。
- `slug` 只能用小寫英文、數字、連字號，2 到 24 個字，例如 `duvet`、`duvet-coin`。它同時是網址、存檔代號。
- 單一 HTML 檔、不需要建置步驟最好。額外的檔案放在同一個資料夾裡，用絕對路徑引用（`/<slug>/xxx.js`），因為網址結尾沒有斜線。
- 不要動別的遊戲的資料夾，也不要動 `account.js`、`src/worker.js`、`wrangler.jsonc`。需要改這些請先跟使用者說。

## 2. 讓它出現在首頁

在 `public/games.json` 的陣列最後加一筆（首頁會自動讀這個檔）：

```json
{
  "slug": "my-game",
  "title": "遊戲名稱",
  "desc": "一句話說明，一行半以內。",
  "tags": ["類型", "特色"],
  "short": "短名",
  "hold": "直式",
  "art": "/icons/my-game.svg",
  "color": "pink",
  "icon": ["M11 50C6 50 ...Z", "M20 36q4 4 8 0"]
}
```

- `short`：首頁圖示下方的短名，2 到 4 個字。
- `hold`：`直式` 或 `橫式`，說明卡會提示玩家手機怎麼拿。
- `art`：彩色圖示，放在 `public/icons/<slug>.svg`，viewBox 120、圓角方形、約 1 KB。路徑必須是 `/icons/<slug>.svg` 這個格式。沒有 `art` 或圖讀不到時，首頁改用下面的 `icon` 線條圖示。

- `color`：圖示底色，`pink`、`yellow` 或 `cream`。
- `icon`：簡單線條圖示。一個陣列，每個元素是一段 SVG path 的 `d` 字串，畫在 64×64 的畫布上，留 8px 邊。首頁會用同一個粗細（2.6）、深棕色、圓頭的線去描，不填色。只能用 path 指令和數字，最多 12 段。保持簡單：三到五筆畫，一眼看得出是什麼。
- `tags` 最多 4 個。

## 3. 視覺

整個遊樂場是同一個世界觀：奶油色的布上，所有東西都是針腳縫出來的。

- 顏色只用這幾個：布 `#F8EFDF`、補丁 `#FFF9EE`、深棕線 `#5A3A2E`、淡棕字 `#A08876`、棉被粉 `#F6A6B5`（深 `#E8869B`）、暖黃 `#F6CE6B`。
- 線條是同一個粗細的虛線針腳（`stroke-dasharray: 7 6.5`，圓頭）。卡片和按鈕是「補丁」：補丁色底、2px 虛線邊框、大圓角。不用漸層和陰影。
- 字型：`"Chiron GoRound TC","Noto Sans TC"`，數字用 `"Baloo 2"`（Google Fonts）。
- 造型圓、軟、可愛；文案是角色自己講話，長得可愛但嘴巴很壞，台灣口語。
- 可以直接參考 `public/duvet/index.html` 的 CSS 變數、`.stitch`、補丁卡片和臉的畫法。

## 4. 手機

- 直式單屏：`html,body{height:100%}`，頁面本身不捲動，左右留 16px。
- 擋掉 iPhone Safari 的連點放大（`user-scalable=no` 在 iOS 沒用，要三層一起做）：
  1. CSS 全站 `*{touch-action:manipulation}`，遊玩區再設 `touch-action:none`。
  2. 遊玩區的 `pointerdown` 裡呼叫 `e.preventDefault()`。
  3. 在 `document` 上攔 `dblclick`、`gesturestart/gesturechange/gestureend`，以及 350ms 內的第二次 `touchend`（都要 `{passive:false}` 並 `preventDefault()`；可捲動的清單和連結除外）。可以直接抄 `public/duvet/index.html` 裡那一段。
- 輸入框字級至少 16px，否則 iOS 點進去會自動放大。
- 不要用 `alert/confirm/prompt`。`localStorage` 要包 try/catch。

## 5. 存檔與登入

- 本機存檔用 `localStorage`，key 用 `suising-<slug>-save-v1` 這種不會撞名的名字。
- 要接雲端存檔，在頁面的 script 裡加：

```js
window.SuisingGame = {
  game: 'my-game',                 // 跟 slug 一樣
  get: () => S,                    // 回傳目前的存檔物件（純 JSON，8 KB 以內）
  set: (data) => { /* 把 data 套用成目前進度並重畫 */ },
  score: (data) => Number(data && data.total) || 0   // 進度越多數字越大；兩邊不同時用大的那份
};
const sc = document.createElement('script'); sc.src = '/account.js'; document.body.appendChild(sc);
```

- 頁面上放一個 `<span data-sa-slot></span>`，`account.js` 會在裡面放一顆「登入保存進度」的按鈕。
- 其他都不用管：提醒登入、上傳時機、100 人上限、行銷同意，`account.js` 會處理。
- 存檔物件裡如果有 `total`（累積分數）和 `wins`（勝場），管理頁會顯示。

## 6. 上線

把檔案放進 `~/suising-play/public/` 後，由管 Cloudflare 的那個對話部署。上線後確認 `/<slug>` 回 200、首頁出現新卡片、console 沒有錯誤。
