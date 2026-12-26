# 在 play.suising.com 新增一個遊戲（第二版）

這份是給其他對話（市調、放貸站等）做遊戲時用的約定。照著做，新遊戲就會出現在首頁，並且自動有登入、雲端存檔、「首頁」按鈕。

**最短版本：遊戲照常把進度存在 `localStorage`，然後在 `<head>` 加一行 script（第 5 節）。其他都不用寫。**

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

## 3. 視覺

整個遊樂場是同一個世界觀：奶油色的布上，所有東西都是針腳縫出來的。

- 顏色只用這幾個：布 `#F8EFDF`、補丁 `#FFF9EE`、深棕線 `#5A3A2E`、淡棕字 `#A08876`、棉被粉 `#F6A6B5`（深 `#E8869B`）、暖黃 `#F6CE6B`。
- 線條是同一個粗細的虛線針腳（`stroke-dasharray: 7 6.5`，圓頭）。卡片和按鈕是「補丁」：補丁色底、2px 虛線邊框、大圓角。不用漸層和陰影。
- 字型：`"Chiron GoRound TC","Noto Sans TC"`，數字用 `"Baloo 2"`（Google Fonts）。
- 造型圓、軟、可愛；文案是角色自己講話，長得可愛但嘴巴很壞，台灣口語。
- 可以直接參考 `public/duvet/index.html` 的 CSS 變數、`.stitch`、補丁卡片和臉的畫法。
- 水星計畫的深色頁尾只放在首頁，遊戲頁不要放。

## 4. 手機

- 直式單屏：`html,body{height:100%}`，頁面本身不捲動，左右留 16px。
- 輸入框字級至少 16px，否則 iOS 點進去會自動放大。
- 不要用 `alert/confirm/prompt`。`localStorage` 要包 try/catch。

### 擋掉 iPhone Safari 的放大（四層都要，整段照抄）

`user-scalable=no` 在 iOS 沒用。兩隻拇指輪流快點會被當成「捏合放大」，所以除了連點兩下，還要擋掉兩指同時觸碰。

CSS：

```css
*{touch-action:manipulation}
html,body{height:100%;touch-action:none}      /* 整頁不捲動、不縮放 */
.play-area{touch-action:none}                 /* 遊玩區（換成你的 class） */
.panel,.panel *{touch-action:pan-y}           /* 會上下捲的清單、面板：把上下捲動加回來（換成你的 class） */
```

JavaScript（放在頁面的 script 最前面）：

```js
/* 1. 兩根手指同時碰到畫面一律擋掉（兩隻拇指輪流快點會被 iPhone 當成捏合放大） */
['touchstart','touchmove'].forEach(function(t){document.addEventListener(t,function(e){if(e.touches.length>1)e.preventDefault()},{passive:false})});
/* 2. 連點兩下、捏合手勢 */
document.addEventListener('dblclick',function(e){e.preventDefault()},{passive:false});
['gesturestart','gesturechange','gestureend'].forEach(function(t){document.addEventListener(t,function(e){e.preventDefault()},{passive:false})});
/* 3. 350ms 內的第二次 touchend（可捲動的清單、連結、輸入框、帳號面板除外，換成你的 class） */
var lastEnd=0;document.addEventListener('touchend',function(e){var n=Date.now();if(n-lastEnd<350&&!(e.target.closest&&e.target.closest('.panel,.sa-sheet,a,input,textarea,select')))e.preventDefault();lastEnd=n},{passive:false});
```

- 遊玩區的點擊請用 `pointerdown`（並在裡面 `e.preventDefault()`），不要用 `click`：第二根手指還在畫面上時，`click` 不會觸發。
- 首頁這種會上下捲的頁面，改用 `html,body{touch-action:pan-y}`，而且不要加第 3 段（會吃掉連結的點擊）。
- 這幾層在電腦版 Chromium 的觸控模擬測過（清單照樣能捲、連點照樣算數）；iPhone 實機請上線後自己點一輪確認。

## 5. 存檔、登入、首頁按鈕：一行

遊戲只要做到兩件事：**開頁面時從 `localStorage` 讀存檔；進度有變就寫回 `localStorage`**。key 用 `suising-<slug>-save-v1` 這種不會撞名的名字。

然後在 `<head>` 裡、遊戲自己的 script **之前**加一行（不要加 `async` 或 `defer`，也不要用程式動態插入）：

```html
<script src="/account.js" data-game="my-game" data-keys="suising-my-game-save-v1" data-score="total"></script>
```

| 屬性 | 必填 | 說明 |
|---|---|---|
| `data-game` | 是 | 跟 slug 一樣（要先加進 `games.json`）。 |
| `data-keys` | 是 | 要同步的 localStorage key，多個用逗號分隔；結尾加 `*` 表示開頭相同的全部（`mygame-*`）。合計 32 KB 以內。 |
| `data-score` | 建議 | 存檔 JSON 裡「越大代表玩越多」的欄位，可以寫多個（前面的先比）：`total,drops`。欄位是物件時會把裡面的數字加起來（例如 `cleared` 是 `{關卡: 星星數}`）。巢狀用點：`stats.total`。有多個 key 時可以寫 `key:欄位`。只有在兩台裝置各自玩出不同進度時才用它決定留哪份；沒寫的話會問玩家「哪一份要留？」。管理頁也顯示第一個欄位。 |
| `data-home` | 否 | 「首頁」按鈕浮在哪個角落：`top-left`（預設）、`top-right`、`bottom-left`、`bottom-right`。後面可以加 `:數字` 再往畫面裡推幾 px，例如 `top-left:46`，用來避開自己的 HUD。 |
| `data-chip` | 否 | 帳號按鈕（「登入保存進度」）浮在哪個角落，寫法同上，預設 `top-right`；`none` 表示不要浮動按鈕。 |
| `data-reward` | 否 | 這個遊戲送給「勾選通知」的人什麼禮物（一句話，會顯示在帳號面板）。見下面「禮物」。 |

加了這一行之後自動有：

- **登入與雲端存檔**：登入後自動上傳（切到背景時、有人在玩每 2 分鐘、放置遊戲每 10 分鐘）；換裝置登入時自動載回，**必要時頁面會重新整理一次**。舊分頁蓋不掉新進度，重置（把 key 刪掉或分數歸零）會照樣同步、而且伺服器會留著重置前那一份。
- **「首頁」按鈕**（每個遊戲都要有）：按了會先問要不要把進度存起來；已登入會先上傳再回首頁；沒有登入功能時直接回首頁。
- **帳號按鈕、玩到一半的登入提醒、100 人名額、行銷同意**：都由 `account.js` 處理。

想把按鈕放進自己的版面（不要浮動）：

- `<span data-sa-home></span>`：首頁按鈕會放進這裡。**遊戲自己原本的「回遊樂場」連結請拿掉，改放這個**，不然會有兩顆。
- `<span data-sa-slot></span>`：帳號按鈕會放進這裡。

不要自己呼叫 `/api/*`，不要改 `account.js`。

### 目前四個遊戲各自要加的那一行

| 遊戲 | 那一行 | 按鈕位置的理由 |
|---|---|---|
| `duvet`（棉被怪養成） | 已經接好（用下面的進階接法，頂列有 `data-sa-home` 和 `data-sa-slot`），**不用改**。如果之後想改成一行：`<script src="/account.js" data-game="duvet" data-keys="blanket-monster-save-v1" data-score="total"></script>`，並拿掉 `window.SuisingGame` 和動態載入 `account.js` 的那兩行。兩種接法存在伺服器上的格式不同，上線有人登入之後就不要再換。 | 左上是能量數字，浮動按鈕會蓋到，所以放在頂列右邊。 |
| `duvet-coin`（棉被怪推幣機） | `<script src="/account.js" data-game="duvet-coin" data-keys="blanket-pusher-save-v1" data-score="total,drops" data-home="top-left:150" data-chip="top-right:150"></script>`（舊版檔案已經加了。重做的新版自己用進階接法，見下面的注意事項。） | 頂列和底列都滿了，往下推 150px 放在檯面的上緣兩角。新版建議在頂列放 `data-sa-home`。 |
| `d-war`（棉被保衛戰） | `<script src="/account.js" data-game="d-war" data-keys="duvet_defense_v1" data-score="cleared,fluff" data-home="top-left:46" data-chip="top-right:46"></script>` | 橫式。四個角落都有 HUD：上面是兩條血條，下面是「睡更沉」和「再五分鐘」按鈕（不能蓋）。所以往下推 46px，放在戰場的上緣兩角。更好的做法：把頂列中間原本的 `<a class="home" href="/">回遊樂場</a>` 換成 `<span data-sa-home></span>`，那一行的 `data-home` 就可以拿掉。 |
| `duvet-alarm`（棉被怪擋鬧鐘） | `<script src="/account.js" data-game="duvet-alarm" data-keys="blanket-alarm-save-v1" data-score="best" data-home="bottom-left" data-chip="bottom-right"></script>` | 左上是時鐘、右上是最佳紀錄；鬧鐘只會出現在場地上面三分之二，所以放下面兩角。同樣建議把原本的 `<a class="home" href="/">回遊樂場</a>` 換成 `<span data-sa-home></span>`。 |

- 這幾行放在 `<head>` 裡任何位置都可以（例如 `</title>` 的下一行），只要在遊戲的 script 之前。
- `d-war` 之後如果開始「花掉」`fluff`，分數仍然先看 `cleared`，不用改。
- d-war 和 duvet-alarm 的這兩行，已經用它們線上版的 HTML 加上這一行在測試裡跑過（兩台裝置同步、剛好重新整理一次）。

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
- 一行接法的遊戲**要寫 `data-reward`**（或呼叫 `SuisingAccount.onReward(fn)`）才會去領；沒寫就不會領，領取資格會留著，等遊戲之後加了禮物再領。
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

- `SuisingGame` 要在載入 `account.js` **之前**就設定好；有它的時候 `data-keys` 會被忽略。
- `set` 裡面**不要**呼叫 `location.reload()`。需要重新整理才能套用的遊戲，請直接用一行接法，它有完整的保護（不會重複重新整理、關頁時的舊存檔蓋不掉新進度）。
- 一定要給 `score`。沒有 `score` 的話，每台新裝置第一次登入都會被問「哪一份要留？」。
- `SuisingAccount.ready`（Promise，登入功能可用時是 `true`）、`SuisingAccount.user()`、`SuisingAccount.onChange(fn)`、`SuisingAccount.onReward(fn)`、`SuisingAccount.open()` 可以用。

## 6. 安全規則

- **不要從別的網站載入 script**（CDN 也不行）。函式庫請下載後放進自己的資料夾，用 `/<slug>/xxx.js` 引用。全站的 CSP（`public/_headers`）只放行本站、Google 登入，以及 `duvet-coin` 舊版用到的兩個固定版本的 jsDelivr 套件；其他網域的 script 和連線會被瀏覽器擋掉，遊戲會壞。
- 字型只能用 Google Fonts。圖片、音效放在自己的資料夾。
- 不要把玩家輸入的文字或網址參數用 `innerHTML` 塞進頁面，用 `textContent`。
- 不要讀寫別的遊戲的 `localStorage` key，也不要動 `suising-sync:`、`suising-pending:`、`suising-backup:` 開頭的 key（`account.js` 自己用的）。

## 7. 上線

把檔案放進 `public/` 後，由管 Cloudflare 的那個對話部署。上線後確認：

- `/<slug>` 回 200、首頁出現新圖示、console 沒有錯誤（特別是「Content Security Policy」開頭的）。
- 畫面上有「首頁」按鈕和帳號按鈕，沒有蓋到遊戲的操作。
- 用兩台裝置（或一般視窗加無痕視窗）登入同一個帳號，確認進度會跟著走，而且頁面不會一直重新整理。
- iPhone 上用兩隻拇指快速輪流點，確認畫面不會放大。
