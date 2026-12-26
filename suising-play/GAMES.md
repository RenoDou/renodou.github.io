# 在 play.suising.com 新增一個遊戲（第二版）

這份是給其他對話（市調、放貸站等）做遊戲時用的約定。

**最短版本：把遊戲放進 `public/<slug>/`、在 `games.json` 加一筆，就好了。** 伺服器會自動在每個遊戲頁的 `<head>` 插入兩行 script：

- `/account.js`：登入、雲端存檔、「回首頁會先問要不要存」（第 5 節）。
- `/start.js`：共用的開始畫面（第 8 節）。遊戲自己已經有「新手教學／直接開始玩」的卡片時，它會自動不出現。

遊戲作者什麼都不用加。遊戲只要做到：**開頁面時從 `localStorage` 讀存檔；進度有變就寫回 `localStorage`**。第 5 節後半和 `games.json` 的 `account` 欄位是「想調整才需要」的選項。

## 1. 放哪裡

- 一個遊戲一個資料夾：`public/<slug>/index.html`，網址是 `https://play.suising.com/<slug>`。
- `slug` 只能用小寫英文、數字、連字號，2 到 24 個字，例如 `duvet`、`duvet-coin`。它同時是網址、存檔代號。
- 單一 HTML 檔、不需要建置步驟最好。額外的檔案放在同一個資料夾裡，用絕對路徑引用（`/<slug>/xxx.js`），因為網址結尾沒有斜線。
- 不要動別的遊戲的資料夾，也不要動 `account.js`、`src/worker.js`、`wrangler.jsonc`、`_headers`。需要改這些請先跟使用者說。

## 2. 讓它出現在首頁（也是存檔的白名單）

在 `public/games.json` 的陣列最後加一筆。首頁讀這個檔畫圖示；**伺服器也只接受這個檔裡有的 slug 的存檔**，沒加就不會同步。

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

- `short`：首頁圖示下方的短名，2 到 4 個字（管理頁的欄位名稱也用它）。
- `hold`：`直式` 或 `橫式`，說明卡會提示玩家手機怎麼拿。
- `art`：彩色圖示，放在 `public/icons/<slug>.svg`，viewBox 120、圓角方形、約 1 KB。路徑必須是 `/icons/<slug>.svg` 這個格式。沒有 `art` 或圖讀不到時，首頁改用下面的 `icon` 線條圖示。
- `color`：圖示底色，`pink`、`yellow` 或 `cream`。
- `icon`：簡單線條圖示。一個陣列，每個元素是一段 SVG path 的 `d` 字串，畫在 64×64 的畫布上，留 8px 邊。只能用 path 指令和數字，最多 12 段。
- `tags` 最多 4 個。
- `rank`（選填）：**同類玩法**在排行榜上的位置（不是這個遊戲本身的名次），一小段字，顯示在首頁圖示短名下面的小膠囊裡（格子上只顯示這一個）。寫法：`"全球下載第3"`、`"台灣付費第12"`、`"日本11月下載第2"`（地區只用 全球／台灣／韓國／日本／美國，數字用半形），或 `"Reno 指定"`（會用粉紅色）。最多 16 個字，格子裝不下的部分顯示成「…」。
- `rankAll`（選填）：字串陣列，說明卡上「同類玩法的榜上位置（2026/12 調查）」那一行會全部列出來；第一筆要跟 `rank` 一樣。最多 12 筆、每筆 20 個字以內。
- `rankNote`（選填）：一句補充說明（最多 80 個字），只有替代版、縮減版才需要寫，會用小字顯示在說明卡的排行下面。
- 有寫 `rank` 的話，`tags` 裡跟 `rank` 一模一樣的那一個在說明卡上不會重複顯示。
- `account`（選填）：調整登入／存檔那一行的設定，見第 5 節。例如 `"account": { "score": "total", "reward": "500 枚金幣" }`。
- `start`（選填）：寫 `false` 表示這個遊戲不要自動加共用的開始畫面（第 8 節）。
- 改完 `games.json` 請跑一次 `node tools/home-tiles.mjs`：它會把首頁 HTML 裡的遊戲連結（給搜尋引擎看的）和內建清單更新成一樣的內容。沒跑也不會壞，頁面載入後會自己讀 `games.json` 重畫。

## 3. 視覺

整個遊樂場是同一個世界觀：奶油色的布上，所有東西都是針腳縫出來的。

- 顏色只用這幾個：布 `#F8EFDF`、補丁 `#FFF9EE`、深棕線 `#5A3A2E`、淡棕字 `#A08876`、棉被粉 `#F6A6B5`（深 `#E8869B`）、暖黃 `#F6CE6B`。
- **針腳（虛線）只留給角色和場景**：棉被怪、場景裡畫的東西（`stroke-dasharray: 7 6.5`，圓頭），以及每個畫面最多一圈的場景外框。卡片、按鈕、標籤、分頁、進度條**都不要再用虛線**，寫法見第 9 節（整段可以照抄）。不用漸層；影子只用一條平的底影（`0 3px 0`），不用模糊的陰影。
- 字型：`"Chiron GoRound TC","Noto Sans TC"`，數字用 `"Baloo 2"`（Google Fonts）。
- 造型圓、軟、可愛；文案是角色自己講話，長得可愛但嘴巴很壞，台灣口語。
- 可以直接參考 `public/duvet/index.html` 的 CSS 變數、`.stitch`、補丁卡片和臉的畫法。
- 水星計畫的深色頁尾只放在首頁，遊戲頁不要放。

## 4. 手機

- 直式單屏：`html,body{height:100%}`，頁面本身不捲動，左右留 16px。
- 輸入框字級至少 16px，否則 iOS 點進去會自動放大。
- 不要用 `alert/confirm/prompt`。`localStorage` 要包 try/catch。

### 擋掉 iPhone Safari 的放大（三層，整段照抄）

`user-scalable=no` 在 iOS 沒用。連點兩下的放大由 CSS 的 `touch-action` 關掉；兩隻拇指輪流快點會被當成「捏合放大」，所以還要擋掉兩指同時觸碰和捏合手勢。

CSS：

```css
*{touch-action:manipulation}                  /* 關掉連點兩下放大，也拿掉點擊的 300ms 延遲 */
html,body{height:100%;touch-action:none}      /* 整頁不捲動、不縮放 */
.play-area{touch-action:none}                 /* 遊玩區（換成你的 class） */
.panel,.panel *{touch-action:pan-y}           /* 會上下捲的清單、面板：把上下捲動加回來（換成你的 class） */
```

JavaScript（放在頁面的 script 最前面）：

```js
/* 1. 兩根手指同時碰到畫面一律擋掉（兩隻拇指輪流快點會被 iPhone 當成捏合放大） */
['touchstart','touchmove'].forEach(function(t){document.addEventListener(t,function(e){if(e.touches.length>1)e.preventDefault()},{passive:false})});
/* 2. 捏合手勢（Safari 專用事件）和連點兩下 */
['gesturestart','gesturechange','gestureend'].forEach(function(t){document.addEventListener(t,function(e){e.preventDefault()},{passive:false})});
document.addEventListener('dblclick',function(e){e.preventDefault()},{passive:false});
```

**舊版這裡還有第三段「350ms 內第二次 `touchend` 就 `preventDefault()`」，那一段有 bug，請刪掉。** 它會連那一下的 `click` 一起取消，所以玩家快速連點按鈕（連買、上一步、連戳）時只有第一下算數（實測：間隔 200ms 連點四下「上一步」只成功一次）。連點兩下放大已經由 `touch-action: manipulation` 關掉了，不需要那一段。

- 2026-12-27 抓的線上版裡，15 個遊戲的頁面都還有 `document` 上的 `touchend` 那一段：`d-agent`、`d-army`、`d-block`、`d-doku`、`d-flow`、`d-jam`、`d-ludo`、`d-maple`、`d-run`、`d-snooze`、`d-sort`、`duvet-alarm`、`duvet`（這份資料夾裡的 `duvet` 已經拿掉）是同一行的寫法；`d-war`、`duvet-coin` 是分成幾行的寫法，也請檢查。找法：在自己的 HTML 裡搜尋 `touchend`，把「記上一次時間、小於 350 就 `preventDefault`」那個監聽整段刪掉。
- 需要對很快的連點有反應的按鈕（遊玩區、連買、連戳），請聽 `pointerdown`（並在裡面 `e.preventDefault()`），不要聽 `click`：`pointerdown` 在手指一碰到就觸發，第二根手指還在畫面上時也照樣觸發。一般按鈕用 `click` 就可以，`touch-action: manipulation` 已經沒有 300ms 延遲。
- 首頁這種會上下捲的頁面，改用 `html,body{touch-action:pan-y}`。
- 這幾層在電腦版 Chromium 的觸控模擬測過（清單照樣能捲、120ms 間隔連點五下按鈕五下都算）；iPhone 實機請上線後自己點一輪確認。

## 5. 存檔、登入、回首頁：自動

**什麼都不用加。** 網址是 `/<slug>`、而且 `games.json` 裡有這個 slug 的頁面，伺服器送出時會在 `<head>` 開頭插入：

```html
<script src="/account.js" data-game="my-game" data-auto="1"></script>
```

（頁面裡已經出現 `/account.js` 的就不會再插，不會重複。）這一行會自動做到：

- **回首頁先問要不要存**：遊戲自己的「回遊樂場」連結（`<a href="/">`，之後才加進頁面的也算）會被接管。已登入：先上傳再回首頁；沒登入而且有進度：跳出「要回首頁了，進度要存起來嗎？」；沒有登入功能或還沒有進度：直接回首頁。**頁面裡完全沒有回首頁連結時**，才會自動加一顆浮動的「首頁」按鈕。所以每個遊戲都有一個、也只有一個回首頁的地方。
- **登入與雲端存檔，不用告訴它存檔的 key**：它會記下「這一頁寫過哪些 `localStorage` key」，之後就同步那些 key。登入後自動上傳（切到背景時、有人在玩每 2 分鐘、放置遊戲每 10 分鐘）；換裝置登入時自動載回，**必要時頁面會重新整理一次**。舊分頁蓋不掉新進度；重置會照樣同步，伺服器會留著重置前那一份。
- **帳號按鈕**（「登入保存進度」）：頁面沒有留位置時，自動找一個沒有被遊戲介面佔住的角落放；整個畫面都沒有空位就不放（登入仍可從回首頁的詢問和遊玩中的提醒進去）。
- **玩到一半的登入提醒、100 人名額、通知同意**：都由 `account.js` 處理。
- **橫式遊戲**：面板在又矮又寬的畫面會改成兩欄；遊戲把根節點轉 90 度（手機直拿時）的話，面板和按鈕會跟著放進那個根節點、跟遊戲同一個方向。

自動模式要知道的幾件事：

- 只認得「用 `localStorage.setItem()` 寫」的 key。用 `localStorage.foo = ...` 這種寫法寫的不會被記到。key 請用 `suising-<slug>-save-v1` 這種不會撞名的名字；不要把跟進度無關、每次開頁面都會變的東西（例如連線用的暫時代碼）放在 `localStorage`，放 `sessionStorage`。
- 玩家第一次開這個遊戲時還不知道 key，要等遊戲第一次存檔才開始同步（回首頁和登入不受影響）。換到新裝置登入時，會從帳號裡那一份知道 key，所以新裝置第一次來就拿得到進度。
- 新裝置上本來就有進度（以前沒登入玩的）而帳號裡也有：不會默默蓋掉，會問玩家「哪一份要留？」，沒被選的那份可以還原。
- 沒有「分數」可以比，所以兩台裝置各自玩出不同進度時會問玩家。想讓它自動選比較多的那份，在 `games.json` 加 `score`（見下面）。

不要自己呼叫 `/api/*`，不要改 `account.js`。

### 想調整的時候：`games.json` 的 `account` 欄位（或自己寫那一行）

兩種寫法效果一樣，擇一：

```json
{ "slug": "my-game", "…": "…", "account": { "keys": "suising-my-game-save-v1", "score": "total", "reward": "500 枚金幣" } }
```

```html
<script src="/account.js" data-game="my-game" data-keys="suising-my-game-save-v1" data-score="total"></script>
```

自己寫那一行的話，要放在 `<head>` 裡、遊戲的 script 之前，不要加 `async`／`defer`，也不要用程式動態插入（伺服器看到頁面已經有 `/account.js` 就不會再插）。

| `account` 欄位／屬性 | 說明 |
|---|---|
| `keys`／`data-keys` | 明確指定要同步的 localStorage key（逗號分隔，或 JSON 陣列）；結尾加 `*` 表示開頭相同的全部。合計 32 KB 以內。寫了就不再自動記 key。 |
| `score`／`data-score` | 存檔 JSON 裡「越大代表玩越多」的欄位，可以寫多個（前面的先比）：`total,drops`。欄位是物件時會把裡面的數字加起來（例如 `cleared` 是 `{關卡: 星星數}`）。巢狀用點：`stats.total`。兩台裝置各自玩出不同進度時用它決定留哪份（不問玩家）；管理頁也顯示第一個欄位。 |
| `home`／`data-home` | 浮動「首頁」按鈕的位置（只有頁面沒有自己的回首頁連結時才會出現）：`top-left`、`top-right`、`bottom-left`、`bottom-right`，後面可以加 `:數字` 再往畫面裡推幾 px，例如 `top-left:46`。沒寫會自動挑空的角落。 |
| `chip`／`data-chip` | 浮動帳號按鈕的位置，寫法同上；`none` 表示不要。沒寫會自動挑。 |
| `reward`／`data-reward` | 這個遊戲送給「勾選通知」的人什麼禮物（一句話，會顯示在帳號面板）。見下面「禮物」。 |
| `mount`／`data-mount` | 面板和浮動按鈕要放進哪個容器（CSS 選擇器），例如遊戲自己會縮放或旋轉的根節點 `#app`。也可以直接在那個元素上加 `data-sa-mount`。沒寫的話：一般放在 `<body>`；偵測到佔滿畫面、被轉了 90 度的根節點時會自動放進去。 |

想把按鈕放進自己的版面（不要浮動）：

- `<span data-sa-home></span>`：首頁按鈕會放進這裡（這時請拿掉自己原本的回首頁連結，不然會有兩個）。
- `<span data-sa-slot></span>`：帳號按鈕會放進這裡。

目前線上各遊戲的狀況（2026-12-27）：

| 遊戲 | 現在怎麼接的 | 建議 |
|---|---|---|
| `duvet` | 進階接法（`SuisingGame`），頂列有 `data-sa-home`、`data-sa-slot` | 不用改。 |
| `duvet-coin`、`d-war`、`duvet-alarm`、`d-agent`、`d-block`、`d-jam`、`d-flow` | 頁面裡已經有 `/account.js`（各自的寫法） | 不用改。它們自己的「回遊樂場」連結現在會自動被接管。 |
| `d-maple`、`d-sort`、`d-doku`、`d-run`、`d-army`、`d-ludo`、`d-snooze` | 沒有接 → 現在由伺服器自動插入 | 不用改。想自動解決衝突可以在 `games.json` 加 `account.score`：`d-sort` 用 `"cleared"`，`d-ludo` 用 `"stats.wins,stats.games"`；其他幾個請各自的作者挑一個只增不減的欄位。 |

- `d-maple`、`d-sort`、`d-ludo`、`d-snooze` 的線上版 HTML（一個字都沒改）已經在測試裡透過自動插入跑過：回首頁連結被接管、兩台裝置同步、剛好重新整理一次、帳號按鈕沒有蓋到遊戲的按鈕。
- `d-snooze` 的 `localStorage` 只有玩家名字（房間連線資料在 `sessionStorage`），所以同步的就是名字。

### 禮物（勾選「有新遊戲和好康時通知我」的獎勵）

登入面板的勾選框旁邊有「勾了送禮物」。玩家勾選（明確同意）之後，每個帳號、每個遊戲可以領一次，由伺服器把關。遊戲決定送什麼：

```html
<script src="/account.js" data-game="my-game" data-keys="..." data-reward="500 枚金幣"></script>
```

```js
window.addEventListener('suising:reward', function (e) {
  if (e.detail.game !== 'my-game') return;
  /* 把禮物加進進度、寫回 localStorage、跟玩家說一聲 */
});
```

- 事件只會來一次。收到後請馬上把禮物寫進存檔。
- 自動模式和一行接法的遊戲**要寫 `reward`（`games.json` 的 `account.reward` 或 `data-reward`）**，或呼叫 `SuisingAccount.onReward(fn)`，才會去領；沒寫就不會領，領取資格會留著，等遊戲之後加了禮物再領。
- 進階接法（`SuisingGame`）的遊戲一律會領；想在帳號面板顯示禮物內容就加 `SuisingGame.reward = '一小時的產量'`。
- 已定案的禮物：`duvet` 送一小時的產量（已實作）；`duvet-coin` 送 500 枚賴床幣（由重做推幣機的對話實作）。`d-war`、`duvet-alarm` 還沒有禮物。
- 取消同意不會收回禮物。

### 進階接法：`window.SuisingGame`（想要不重新整理就套用雲端進度時才用）

```js
window.SuisingGame = {
  game: 'my-game',                 // 跟 slug 一樣
  get: () => S,                    // 回傳目前的存檔物件（純 JSON，32 KB 以內）
  set: (data) => { /* 把 data 套用成目前進度、重畫、並寫回 localStorage */ },
  score: (data) => Number(data && data.total) || 0,   // 進度越多數字越大
  flush: () => save(),             // 選填：按「首頁」離開前會呼叫，讓你把記憶體裡的進度寫進 localStorage
  reward: '一小時的產量'            // 選填：禮物說明
};
const sc = document.createElement('script'); sc.src = '/account.js'; document.body.appendChild(sc);
```

- `SuisingGame` 要在載入 `account.js` **之前**就設定好；有它的時候 `data-keys` 會被忽略。（頁面沒有自己載入 `account.js`、靠伺服器自動插入時，只要在頁面讀完之前設定好 `window.SuisingGame`，也會改用進階接法，不會變成兩種接法並存。）
- `set` 裡面**不要**呼叫 `location.reload()`。需要重新整理才能套用的遊戲，請直接用自動模式或一行接法，它有完整的保護（不會重複重新整理、關頁時的舊存檔蓋不掉新進度）。
- 一定要給 `score`。沒有 `score` 的話，每台新裝置第一次登入都會被問「哪一份要留？」。
- `SuisingAccount.ready`（Promise，登入功能可用時是 `true`）、`SuisingAccount.user()`、`SuisingAccount.onChange(fn)`、`SuisingAccount.onReward(fn)`、`SuisingAccount.open()` 可以用。

## 6. 安全規則

- **不要從別的網站載入 script**（CDN 也不行）。函式庫請下載後放進自己的資料夾，用 `/<slug>/xxx.js` 引用。全站的 CSP（`public/_headers`）只放行本站、Google 登入，以及 `duvet-coin` 舊版用到的兩個固定版本的 jsDelivr 套件；其他網域的 script 和連線會被瀏覽器擋掉，遊戲會壞。
- 字型只能用 Google Fonts。圖片、音效放在自己的資料夾。
- 不要把玩家輸入的文字或網址參數用 `innerHTML` 塞進頁面，用 `textContent`。
- 不要讀寫別的遊戲的 `localStorage` key，也不要動 `suising-sync:`、`suising-pending:`、`suising-backup:` 開頭的 key（`account.js` 自己用的）和 `suising-start:` 開頭的 key（`start.js` 自己用的）。

## 7. 上線

把檔案放進 `public/` 後，由管 Cloudflare 的那個對話部署。上線後確認：

- `/<slug>` 回 200、首頁出現新圖示、console 沒有錯誤（特別是「Content Security Policy」開頭的）。
- 畫面上有「首頁」按鈕和帳號按鈕，沒有蓋到遊戲的操作。
- 用兩台裝置（或一般視窗加無痕視窗）登入同一個帳號，確認進度會跟著走，而且頁面不會一直重新整理。
- iPhone 上用兩隻拇指快速輪流點，確認畫面不會放大。

## 8. 開始畫面與新手教學：一行（`/start.js`）

**自動模式（什麼都不用加）**：伺服器會在每個遊戲頁的 `<head>` 插入

```html
<script src="/start.js" data-game="<slug>" data-title="<games.json 的 title>" data-tagline="<desc 的第一句>" data-icon="<art>" data-auto="1"></script>
```

- 頁面裡已經出現 `/start.js`（自己寫了下面那一行）就不會再插。
- **遊戲自己已經有「新手教學／直接開始玩」的卡片時，共用的開始畫面不會出現**（載入後 1.5 秒內看到畫面上有寫著「直接開始」或「新手教學」的按鈕就讓位），不會連續出現兩張。這時 `window.SuisingStart` 和 `suising:start` 事件（`mode:'play'`）照樣有，`SuisingStart.own` 是 `true`。
- 網址帶參數（邀請連結、指定房間）時也不出現。
- 自動模式沒有教學內容，所以只有「直接開始玩」（玩過的人是「繼續玩」）。想要「新手教學」按鈕，就自己寫下面那一行並提供教學。
- 完全不要：在 `games.json` 這個遊戲那一筆寫 `"start": false`。
- 2026-12-27 的線上版裡，沒有自己的開始卡片、所以會出現共用開始畫面的有：`duvet-coin`、`d-agent`、`d-snooze`（`duvet` 已經自己接了 `start.js`）。`d-snooze` 一進去就是開房／加入的畫面，如果覺得多一張開始畫面太囉嗦，請在 `games.json` 寫 `"start": false`。

想要完整功能（教學、提醒轉橫、邀請連結略過）就自己寫這一行：

每個遊戲進去都要先看到同一張開始畫面：圖示、名稱、一句話、**「新手教學」**和**「直接開始玩」**兩顆大按鈕、登入按鈕、「回首頁」。玩過的人看到的是**「繼續玩」**（主要）和「新手教學」（次要）。遊戲不用自己畫，在 `<head>` 裡、遊戲自己的 script 之前加一行（不要 `async`／`defer`）：

```html
<script src="/start.js" data-game="my-game" data-title="遊戲名稱" data-tagline="一句話" data-icon="/icons/my-game.svg" data-tutorial="#tutorial-data"></script>
```

| 屬性 | 必填 | 說明 |
|---|---|---|
| `data-game` | 是 | 跟 slug 一樣。 |
| `data-title` | 建議 | 開始畫面的大標題。沒寫用 `<title>`。 |
| `data-tagline` | 建議 | 一句話，角色的口氣，20 個字以內。 |
| `data-icon` | 建議 | `/icons/<slug>.svg`（只收本站路徑）。沒寫會畫一隻棉被怪。 |
| `data-tutorial` | 建議 | `#id`：步驟 JSON 所在的 `<script type="application/json">`（8.1）；`game`：遊戲自己帶教學關（8.2）。沒寫就沒有「新手教學」按鈕。 |
| `data-steps` | 否 | 直接把步驟 JSON 寫在屬性裡（很短的教學用）。 |
| `data-time` | 否 | 教學大概多久，會顯示在按鈕上：`30 秒`。 |
| `data-save` | 否 | 存檔的 localStorage key（逗號分隔，可用 `前綴*`）。有存檔就算「玩過」，上線前就在玩的人才不會被當成新手。沒寫會去讀 `account.js` 那一行的 `data-keys`；用進階接法（`SuisingGame`）的遊戲請寫。 |
| `data-hold` | 否 | `橫式`：玩家直拿時，開始畫面會提醒把手機轉橫。 |
| `data-skip-if` | 否 | 網址帶有這些參數時不顯示開始畫面、直接當作「開始玩」，例如多人遊戲的邀請連結：`room,join`。 |

開始畫面蓋著的時候，底下的遊戲收不到點擊和按鍵；Esc 沒有作用；`account.js` 的首頁按鈕會先藏起來，帳號面板會疊在開始畫面上面。這張畫面只擋自己身上的連點放大，不會在 `document` 上再掛一份，所以第 4 節那四層照舊由遊戲自己放。`start.js` 只寫自己的 key `suising-start:<slug>`，不碰遊戲存檔。網址加 `?start=play` 或 `?start=tutorial` 可以跳過開始畫面（測試用）。

**遊戲原本自己做的開始卡片（「新手教學／直接開始玩」那張）請拿掉，改聽下面的事件**，不然玩家要按兩次。

### 事件與 API

```js
document.addEventListener('suising:start', function (e) {
  // e.detail = { game:'my-game', mode:'tutorial' | 'play', first:true | false }
  // 這個事件是在玩家點按鈕的當下同步發出的，可以在這裡啟動音效（AudioContext.resume()）、開始計時。
  if (e.detail.mode === 'tutorial') startTutorialLevel(); else startGame();
});
document.addEventListener('suising:tutorial-end', function (e) {
  // e.detail = { game, completed:true（教完）| false（玩家按了「跳過教學」） }
});
```

- 事件發在 `document` 上並往上傳，掛在 `window` 也聽得到。
- `SuisingStart.mode`：還沒選是 `null`，選了之後是 `'tutorial'` 或 `'play'`。`SuisingStart.first`：這位玩家是不是第一次來。
- `SuisingStart.ready`：Promise，玩家選了之後得到 `{ game, mode, first }`。遊戲的 script 比按鈕晚準備好也不會漏接。
- `SuisingStart.show()`：再叫出開始畫面（例如結算畫面的「回標題」）。`SuisingStart.tutorial()`：直接重看教學（例如「怎麼玩」按鈕）。
- `SuisingStart.isOpen()`：開始畫面是不是還蓋著。會自己跑的遊戲（計時、掉落、放置）請在主迴圈開頭 `if (window.SuisingStart && SuisingStart.isOpen()) return;`。
- 沒有載到 `start.js`（例如在別的地方預覽）時 `window.SuisingStart` 不存在，遊戲要能照常玩：用到它的地方都先判斷。

### 8.1 不用寫程式的教學：步驟 JSON

```html
<script type="application/json" id="tutorial-data">
{ "steps": [
  { "text": "鬧鐘冒出來，在外圈跑完之前按掉。" },
  { "text": "右上角有數字的，要按那麼多下。", "target": "#clock-demo" },
  { "text": "按一下「開始」試試看。", "target": "#go", "action": "tap" },
  { "text": "貓只是來睡覺的，不要按牠。", "image": "/my-game/cat.png" }
] }
</script>
```

| 欄位 | 說明 |
|---|---|
| `text` | 必填。一步一句話，最多兩行（`\n` 換行），用角色的口氣。 |
| `target` | CSS 選擇器。有寫就把那個東西打亮，其他地方變暗、點不到。目標在會捲的清單裡會自動捲到看得見。 |
| `action` | 沒寫：玩家按「下一步」（打亮的東西只能看）。`"tap"`：玩家要**真的點那個東西**才往下，那一下遊戲照樣收得到。 |
| `image` | 本站路徑的圖，顯示在說明卡裡。沒有可以打亮的東西時用。 |
| `hint` | `"tap"` 時說明卡右下角的提示字，預設「點亮起來的地方」。 |
| `at` | 沒有 `target` 時說明卡放哪：`"top"`、`"bottom"`，預設正中間。 |

最多 12 步。找不到 `target`（選擇器寫錯、東西還沒畫出來）時會自動變成一般的「下一步」，玩家不會卡住。每一步都有「跳過教學」。最後一步的按鈕會變成「開始玩」。

### 8.2 遊戲自己帶教學關

寫 `data-tutorial="game"`，聽到 `mode:'tutorial'` 就跑自己的教學關，說明卡和打亮交給 `start.js` 畫：

```js
SuisingStart.say('戳我 5 下。', { target: '#scene', action: 'free', hint: '戳牠', step: 1, of: 5 });
// ……遊戲自己數到 5 下之後：
var r = await SuisingStart.say('左上角是賴床能量。', { target: '#energyBox', step: 2, of: 5 });   // 等玩家按「下一步」
if (r === 'skip') return;
// ……最後一張：
await SuisingStart.say('教完了。', { button: '開始玩', skip: false });
SuisingStart.done();     // 收起說明卡、記下「教過了」、發出 suising:tutorial-end { completed:true }
```

- `say(文字, 選項)` 回傳 Promise：`'next'`（按了下一步）、`'tap'`（點了目標）、`'skip'`（按了跳過）、`'replaced'`（被下一張卡取代）。
- `action`：`'next'`（預設）、`'tap'`（點到目標就往下）、`'free'`（目標可以隨便點，什麼時候往下由遊戲決定，再呼叫一次 `say` 或 `done`）。**要確認玩家真的做到某件事（買到了、擺對了）就用 `'free'`**，由遊戲在事情發生的地方接下一步。
- 其他選項：`step`／`of`（進度點）、`hint`、`button`（按鈕的字）、`skip:false`（這一張不顯示跳過）、`pad`（洞比目標大幾 px，預設 6）、`at`。
- 玩家按「跳過教學」時會收到 `suising:tutorial-end { completed:false }`：請把教學關收掉、回到一般玩法。
- 參考實作：`public/duvet/index.html` 的 `runTutorial()`（戳五下 → 看能量 → 買第一個道具 → 看進化 → 按貪睡鍵 → 結束，六張卡約 30 秒）。

### 教學怎麼設計

- **讓玩家做，不要讓玩家讀。** 能用 `tap`／`free` 就不要用純文字。4 到 6 步、45 秒以內，只教「不教就玩不下去」的核心操作；其他的等玩家遇到再說。
- 教學就在真的遊戲畫面上做，做出來的進度算數（不要教完又全部重來）。
- 一步一句，不超過兩行。不要在教學裡要求登入、評分或開通知。
- 開始畫面選「直接開始玩」的人完全不會看到教學：第一關本身要簡單到不教也能過。

### 各遊戲的開始畫面一句話

| 遊戲 | `data-tagline` 建議 | 教學做法 | 其他 |
|---|---|---|---|
| `duvet` | 戳牠。牠不會起床，但會長大。 | 已實作（`game`，六張卡） | `data-save="blanket-monster-save-v1"` |
| `duvet-coin` | 投幣、推幣。順便把睡著的人也推下去。 | `game`：點檯面投一枚 → 等它掉下去 → 開一次「升級」 | 目前沒有開始畫面 |
| `d-agent` | 你只管走。棉被會出手。 | `game`：拖著走 3 秒 → 撿一次經驗 → 選一次升級 | 目前直接進關卡表；開始畫面之後才顯示關卡表 |
| `d-snooze` | 賴越久分越多。媽媽隨時會進來。 | JSON 四步（打亮「再睡」「起床」兩顆按鈕） | 加 `data-skip-if="room"`；畫面上的標題還是「再睡五分鐘」，要照全站規則改掉 |
| `d-maple` | 起床大軍排到辦公室。一關一關打回去。 | `game`：走 → 跳 → 打一隻 | `data-hold="橫式"`；現有開始卡上「類型同《…》」那一行要拿掉（玩家看得到的字不點名原作） |
| `d-sort` | 襪子全塞錯抽屜。牠不整理，你整理。 | `game`（已有教學關，改接事件） | 拿掉自己的開始卡 |
| `d-doku` | 同一排不能有兩個枕頭。這是牠僅存的原則。 | JSON 三步（打亮一格 → 打亮數字列 `tap`） | 同上 |
| `d-run` | 媽媽來掀被子了。滾。 | `game`：左右換道各一次 → 跳 → 趴 | 同上；「升級」按鈕留在遊戲自己的畫面 |
| `d-army` | 挑數字好的門簾。醒來就輸了。 | `game`：拖過一道門 | 同上 |
| `d-ludo` | 半夜都起來上廁所了，誰先回被窩？ | JSON 四步（骰子 `tap` → 棋子 `tap`） | 同上 |
| `d-war` | 門外的鬧鐘想叫你起床。把門鎖回去。 | `game`（已有教學關） | `data-hold="橫式"`；拿掉自己的開始卡 |
| `duvet-alarm` | 牠想睡到中午。全世界都不同意。 | `game`：按掉一個鬧鐘 → 連按一個有數字的 → 放過貓 | 現在卡片上的三行規則搬進教學 |
| `d-block` | 棉被又破洞了。牠不縫，你縫。 | `game`：拖一塊 → 湊滿一排 | 拿掉自己的開始卡 |
| `d-jam` | 星期一。地板上全是不想出門的棉被。 | `game`（已有教學關） | 同上 |
| `d-flow` | 毛線團繞著被子轉。把整張圖拆乾淨。 | `game`（已有教學關） | 同上 |

## 9. 框線規則（虛線針腳收斂）

以前什麼都用虛線，畫面上一次有二十幾個虛線框，分不出哪個能按、哪個只是裝飾。現在的規則：

1. **針腳（深色虛線）只給「縫出來的東西」**：棉被怪、場景裡畫的東西、圖示本身，再加上**每個畫面最多一圈**場景／棋盤外框。
2. **會按的東西：2px 實線＋一條平的底影**（按下去往下沉 2–3px）。主要按鈕暖黃底、深色底影；次要按鈕補丁色底、淡色底影。一個畫面只有一顆主要按鈕。
3. **只是裝資訊的東西（卡片、清單列、面板）：不畫框**，補丁色底＋很淡的底影，靠底色和間距分開。
4. **標籤、狀態小字：淡色底、不畫框。** 分頁是一條軌道，選到的那格填滿。進度條不畫框。
5. **淡色虛線有一個意思：「還沒有」**（鎖住的、空的格子）。同一個畫面裡能少就少。
6. 36px 以下的小圖示不要用虛線描邊（糊成一團），用 2px 實線。

整段照抄（顏色變數是第 3 節那幾個）：

```css
/* 卡片、清單列：無框＋平的底影 */
.card,.row{background:var(--patch);border-radius:16px;padding:10px 12px;box-shadow:0 2px 0 rgba(90,58,46,.14)}
/* 鎖住的、還沒有的：淡色虛線，一個畫面最多一兩個 */
.locked{background:transparent;box-shadow:none;border:2px dashed rgba(160,136,118,.7);opacity:.75}
/* 主要按鈕（一個畫面一顆） */
.btn-main{min-height:48px;padding:8px 20px;border-radius:999px;font-weight:900;color:var(--ink);background:var(--yellow);border:2px solid var(--ink);box-shadow:0 4px 0 var(--ink)}
/* 次要按鈕 */
.btn{min-height:44px;padding:8px 18px;border-radius:999px;font-weight:900;color:var(--ink);background:var(--patch);border:2px solid var(--ink);box-shadow:0 3px 0 rgba(90,58,46,.22)}
.btn:active,.btn-main:active{transform:translateY(2px);box-shadow:0 1px 0 var(--ink)}
.btn:disabled,.btn-main:disabled{background:rgba(90,58,46,.07);color:var(--soft);border-color:transparent;box-shadow:none}
/* 有底影的按鈕下面要留 3–4px（放在會裁切的容器裡時加 margin-bottom） */
/* 標籤、狀態 */
.chip{font-size:12px;font-weight:900;border-radius:999px;padding:2px 10px;background:rgba(90,58,46,.1)}
.chip.hot{background:var(--yellow)}
/* 分頁：一條軌道 */
.tabs{display:flex;gap:4px;padding:4px;border-radius:999px;background:rgba(90,58,46,.1)}
.tabs button{flex:1;min-height:36px;border:0;border-radius:999px;font-weight:900;color:var(--ink);background:transparent}
.tabs button[aria-selected="true"]{background:var(--ink);color:var(--patch)}
/* 進度條 */
.bar{height:10px;border-radius:5px;overflow:hidden;background:rgba(90,58,46,.14)}
.bar i{display:block;height:100%;border-radius:5px;background:var(--pink-deep)}
/* 底部面板 */
.sheet{background:var(--cloth);border-radius:24px 24px 0 0;padding:18px 16px 22px;box-shadow:0 -4px 0 rgba(60,36,26,.12)}
/* 提示 */
.toast{background:var(--ink);color:var(--patch);font-weight:700;font-size:13px;padding:8px 16px;border-radius:999px;border:0}
/* 唯一保留的針腳外框：場景／棋盤，一個畫面一圈 */
.scene{background:var(--patch);border:2.5px dashed var(--ink);border-radius:22px}
```

### 各遊戲要改的虛線（對照線上版 2026-12-26 的畫面）

| 遊戲 | 現在看得到的虛線框 | 怎麼改 |
|---|---|---|
| 首頁 | 說明卡的標籤 ×3、返回／開始玩 ×2；帳號卡內圈 | 已改（`index.html`、`account.js`）：標籤淡色底、按鈕實線、帳號卡無框。 |
| `duvet` | 21 個：分頁 ×2、進度條、清單列 ×4、購買鈕 ×3、小圖示 ×8、貪睡鍵、場景、對話框 | 已改，只留場景外框和場景裡的針腳。 |
| `duvet-coin` | 12 個，開升級面板時 22 個：頂列三個資訊框、幸運洞框、提示泡泡、升級列 ×5、升級鈕 ×5、「升級／收藏冊」兩顆、關閉 | 頂列資訊框和升級列改無框卡片；升級鈕、升級／收藏冊、關閉改實線按鈕；提示泡泡改 2px 實線。推幣機本體就是場景，外面不用再包一圈。 |
| `d-agent` | 20 個：整頁外框、關卡列 ×13、武器格、底部三顆按鈕 | 關卡列改無框清單列，還沒開的用淡色底（不要十幾條虛線）；底部按鈕實線，只有「出發」一顆是主要；整頁外框拿掉。 |
| `d-snooze` | 大廳 6 個、對局 12 個：名字輸入框的外框和內框、代碼框、自己練習、底部六顆表情鈕、玩家標籤 | 輸入框只留一圈 2px 實線；按鈕都改實線；表情鈕改淡色底標籤；玩家標籤不畫框。 |
| `d-block` | 10 個：頂列七個小框（睡意、最佳、連縫、復原、換一組、選單、？）、開始卡、棋盤外框 | 頂列的數字（睡意、最佳、連縫）改成不畫框的標籤；復原、換一組、選單、？ 是按鈕，改 2px 實線；開始卡拿掉；棋盤外框保留。關卡選單的格子：開了的用補丁色底無框，只有「現在這一關」加 2px 實線。 |
| `d-maple` | 開始卡外框、遊戲裡的提示框 | 開始卡拿掉（改用 `start.js`）；提示框改 2px 實線。關卡畫面裡平台的虛線是場景，保留。 |
| `d-war` | 開始卡、關卡選擇卡的外框、「睡更沉」鈕 | 兩張卡的外框拿掉（無框卡片）；按鈕實線。 |
| `d-sort`、`d-doku`、`d-run`、`d-army`、`d-ludo`、`duvet-alarm` | 各 1–3 個：場景／棋盤外框＋開始卡外框 | 場景外框保留（這就是那「一圈」）；開始卡拿掉之後就剛好剩一個。這幾款的按鈕已經是實線＋底影，不用動。 |
| `d-jam`、`d-flow` | 0 個 | 不用改。關卡格太淡、看不出哪些能按：能按的格子請用補丁色底＋2px 實線。 |
