# 在 play.suising.com 新增一個遊戲（第二版）

這份是給其他對話（市調、放貸站等）做遊戲時用的約定。

**最短版本：把遊戲放進 `public/<slug>/`、在 `games.json` 加一筆，就好了。** 伺服器會自動在每個遊戲頁的 `<head>` 最前面依序插入最多五行 script（第 0 節）：

| 順序 | 檔案 | 做什麼 | 詳細 |
|---|---|---|---|
| 1 | `/nav.js` | 上方導覽列：‹ 首頁｜遊戲短名｜喇叭｜登入。佔位置、不蓋遊戲。順便擋掉整頁的捏合放大。 | 第 10 節 |
| 2 | `/sound.js` | 背景音樂、音效、音量設定；管得到遊戲自己的 AudioContext。 | 第 11 節 |
| 3 | `/account.js` | 登入、雲端存檔、「回首頁會先問要不要存」。 | 第 5 節 |
| 4 | `/start.js` | 共用的開始畫面（`games.json` 寫了 `"start": false` 就不插）。 | 第 8 節 |
| 5 | `/intro.js` | 開始畫面上的介紹（標籤、說明、排行、拿法）和「五秒沒選就自動開始」。 | 第 12 節 |

順序說明：`nav.js` 一定最先、`sound.js` 第二；`account.js` 和 `start.js` 誰先誰後不保證（頁面自己已經接了其中一支時，伺服器只插另一支，實際順序會跟表格不同），兩支都不依賴對方先載入。

遊戲作者什麼都不用加。遊戲只要做到：**開頁面時從 `localStorage` 讀存檔；進度有變就寫回 `localStorage`**。其餘都是「想調整才需要」的選項。

## 0. 自動加上的五支共用程式

網址剛好是 `/<slug>`、`games.json` 裡有這個 slug、而且回來的是 HTML，伺服器（`src/worker.js` 的 `serveWithAccount`）就在 `<head…>` 標籤的正後面插入：

```html
<script src="/nav.js" data-game="my-game" data-title="短名"></script>
<script src="/sound.js" data-game="my-game" data-music="auto"></script>
<script src="/account.js" data-game="my-game" data-auto="1"></script>
<script src="/start.js" data-game="my-game" data-title="…" data-tagline="…" data-icon="…" data-auto="1"></script>
<script src="/intro.js" data-game="my-game" data-info="{…標籤、說明、排行…}" data-cfg="{…intro 欄位…}"></script>
```

- `data-title` 來自 `games.json` 的 `short`；`hold` 是 `橫式` 時 `nav.js` 那一行會多一個 `data-nav="side"`（直條放在玩家右手邊，第 10 節）。
- **每一支各自判斷要不要插**：頁面裡已經有真的 `<script … src="/那一支.js">` 標籤、或有程式動態載入它（`x.src = '/那一支.js'`、`setAttribute('src', '/那一支.js')`）就不插那一支。只出現在註解裡的字（`<!-- … -->`、`// …`、`/* … */`）不算。五支程式自己也擋得住被載入第二次。
- 首頁、`/privacy`、`/admin`、`/downloads` 不是遊戲頁，伺服器只插 `account.js` 一支（`<script src="/account.js"></script>`，沒有 `data-game`：不同步任何存檔，只有右上角的圓形帳號按鈕和面板）；頁面已經自己接了（線上首頁最下面那一行）就原樣送出。`/<slug>/其他檔案` 和其他路徑都不會被插入。
- 自己寫其中一行的話：放在 `<head>` 裡、遊戲的 script 之前，不要加 `async`／`defer`。`nav.js` 一定要是第一支。

### `games.json` 裡跟這五支有關的欄位（都選填）

| 欄位 | 值 | 效果 |
|---|---|---|
| `short` | 2～4 個字 | 導覽列中間的名稱（也是首頁圖示下面的短名）。 |
| `hold` | `直式`／`橫式` | `橫式` → 導覽列改成玩家右手邊的直條（`data-nav="side"`）。 |
| `nav` | `false` | 這款不要導覽列（也就沒有共用的防放大；「首頁」和圓形帳號按鈕回到 `account.js` 自己挑角落浮著的舊做法）。 |
| `nav` | `{ "mode": "top"\|"side"\|"left"\|"off", "height": 28～72, "links": "keep", "topbar": "keep", "zoom": "keep", "title": "…" }` | 見第 10 節的屬性表（`data-nav`、`data-nav-height`、`data-nav-links`、`data-nav-topbar`、`data-nav-zoom`、`data-title`）。 |
| `sound` | `false` | 這款不要 `sound.js`（沒有共用音樂、音效、喇叭）。 |
| `sound` | `{ "music": false\|"calm"\|"puzzle"\|"bouncy"\|"action"\|"party"\|"auto", "intensity": 0～1, "autoUi": "on"\|"off", "adopt": false, "button": "none"\|"top-right:44"…, "idle": "snore:20", "muteKey": "…"\|false, "sfxMap": { "選擇器": "音效" } }` | 見第 11 節的屬性表。**自己有音樂的遊戲請寫 `"sound": { "music": false }`**。 |
| `account` | `{ "keys", "score", "home", "chip", "reward", "mount" }` | 見第 5 節。有導覽列時 `home`、`chip` 用不到。 |
| `start` | `false` | 不要共用的開始畫面。目前線上除了 `duvet` 之外每一款都是 `false`（遊戲自己有開始卡片）；新遊戲預設也是 `false`。 |
| `intro` | `false` | 開始畫面上不要介紹、也不要倒數。 |
| `intro` | `{ "before": "選擇器", "icon": true, "countdown": false, "save": "存檔 key" }` | 見第 12 節。大部分遊戲不用寫。 |

不認得的值一律忽略（當作沒寫）。改了 `games.json` 不用改遊戲的 HTML；伺服器約 5 分鐘內讀到新設定，回應的 ETag 會跟著變。

目前線上需要寫的只有這幾筆：

```json
{ "slug": "d-beat",  "sound": { "music": false } }
{ "slug": "d-dash",  "sound": { "music": false } }
{ "slug": "d-guess", "nav": { "mode": "top" } }
{ "slug": "duvet",   "sound": { "idle": "snore:18" } }
```

（`d-beat`、`d-dash` 是節奏遊戲，自己的音樂和玩法綁在一起；這兩款 `sound.js` 裡也內建了，`games.json` 那一筆是讓設定看得見。`d-guess` 雖然是橫式，但選單畫面直拿時不轉向，所以用上面一條。）

### 新遊戲「不要再自己做」的東西

| 不要做 | 因為 | 遊戲要做的 |
|---|---|---|
| 自己的頂列（‹ 首頁｜名稱｜喇叭） | 導覽列已經有了。只有這三樣的 `<header id="topbar">` 會被整排收掉（第 10 節）。 | 頂端直接放遊戲的 HUD。需要別的按鈕（暫停、規則）就放在自己的 HUD 裡。 |
| 自己的「回首頁」連結或按鈕 | 導覽列的「首頁」會先問要不要存進度。 | 結算卡上的「回遊樂場」`<a href="/">` 可以留（會被接管）。 |
| 自己的靜音鈕、自己的音量設定 | 喇叭在導覽列，設定全站共用。兩顆喇叭玩家會搞混。 | 自己合成音效沒關係（照常接 `AudioContext.destination`，共用的開關和音量管得到）。更好的做法是不要自己建 AudioContext，直接發 `suising:sfx` 事件（第 11 節）。 |
| 自己的背景音樂（除非音樂就是玩法） | `sound.js` 會依類型配一首。 | 節奏遊戲這種：`games.json` 寫 `"sound": { "music": false }`。 |
| `document` 上的防放大程式（兩指、`gesturestart`、`dblclick`，還有舊的 350ms `touchend`） | `nav.js` 在整頁做了。 | 只留 CSS 的 `touch-action`（第 4 節）。 |
| 自己的開始卡片上的「登入」「回首頁」 | 導覽列在每個畫面都看得到。 | — |
| `data-sa-home`、`data-sa-slot`、`data-sound-slot` 這些位置 | 有導覽列時會被收掉。 | — |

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

- `short`：首頁圖示下方的短名，2 到 4 個字（管理頁的欄位名稱、遊戲頁導覽列中間的名稱也用它）。
- `hold`：`直式` 或 `橫式`，開始畫面上的介紹會提示玩家手機怎麼拿；`橫式` 的遊戲導覽列會變成右手邊的直條（第 10 節）。
- `art`：彩色圖示，放在 `public/icons/<slug>.svg`，viewBox 120、圓角方形、約 1 KB。路徑必須是 `/icons/<slug>.svg` 這個格式。沒有 `art` 或圖讀不到時，首頁改用下面的 `icon` 線條圖示。
- `color`：圖示底色，`pink`、`yellow` 或 `cream`。
- `icon`：簡單線條圖示。一個陣列，每個元素是一段 SVG path 的 `d` 字串，畫在 64×64 的畫布上，留 8px 邊。只能用 path 指令和數字，最多 12 段。
- `tags` 最多 4 個。
- `rank`（選填）：**同類玩法**在排行榜上的位置（不是這個遊戲本身的名次），一小段字，顯示在首頁圖示短名下面的小膠囊裡（格子上只顯示這一個）。寫法：`"全球下載第3"`、`"台灣付費第12"`、`"日本11月下載第2"`（地區只用 全球／台灣／韓國／日本／美國，數字用半形），或 `"Reno 指定"`（會用粉紅色）。最多 16 個字，格子裝不下的部分顯示成「…」。
- `rankAll`（選填）：字串陣列，開始畫面的介紹裡「同類玩法的榜上位置（2026/12 調查）」那一行會全部列出來；第一筆要跟 `rank` 一樣。最多 12 筆、每筆 20 個字以內。
- `rankNote`（選填）：一句補充說明（最多 80 個字），只有替代版、縮減版才需要寫，會用小字顯示在開始畫面介紹的排行下面。
- 有寫 `rank` 的話，`tags` 裡跟 `rank` 一模一樣的那一個在介紹裡不會重複顯示。
- `account`（選填）：調整登入／存檔那一行的設定，見第 5 節。例如 `"account": { "score": "total", "reward": "500 枚金幣" }`。
- `start`（選填）：寫 `false` 表示這個遊戲不要自動加共用的開始畫面（第 8 節）。部署的人對新遊戲預設就會寫 `false`。
- `nav`、`sound`（選填）：調整或關掉導覽列、聲音，見第 0 節的表。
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

- 直式單屏：`html,body{height:100%}`，頁面本身不捲動，左右留 16px。最上面 44px（主畫面 App 模式再加瀏海高度）是共用的導覽列，遊戲排在它下面；版面請用 `height:100%` 往下撐，不要假設自己從螢幕的 (0,0) 開始（第 10 節）。
- 輸入框字級至少 16px，否則 iOS 點進去會自動放大。
- 不要用 `alert/confirm/prompt`。`localStorage` 要包 try/catch。

### 擋掉 iPhone Safari 的放大：遊戲只要寫 CSS

`user-scalable=no` 在 iOS 沒用。分兩層：

1. **CSS 的 `touch-action`（遊戲自己寫，整段照抄）**：關掉連點兩下放大、拿掉點擊的 300ms 延遲。

```css
*{touch-action:manipulation}                  /* 關掉連點兩下放大，也拿掉點擊的 300ms 延遲 */
html,body{height:100%;touch-action:none}      /* 整頁不捲動、不縮放 */
.play-area{touch-action:none}                 /* 遊玩區（換成你的 class） */
.panel,.panel *{touch-action:pan-y}           /* 會上下捲的清單、面板：把上下捲動加回來（換成你的 class） */
```

2. **兩指觸碰、捏合手勢、連點兩下（`nav.js` 在整頁做，遊戲不用寫）**：兩隻拇指輪流快點會被 iPhone 當成「捏合放大」，所以 `nav.js` 在 `document` 上擋掉「同時兩根手指」的 `touchstart`／`touchmove`、Safari 的 `gesturestart`／`gesturechange`／`gestureend` 和 `dblclick`。舊遊戲自己還留著同樣的幾行沒關係。真的需要兩指手勢的遊戲在 `games.json` 寫 `"nav": { "zoom": "keep" }`；`"nav": false` 的遊戲要自己加回這幾行。

**不要再寫「350ms 內第二次 `touchend` 就 `preventDefault()`」那一段。** 它會連那一下的 `click` 一起取消，所以玩家快速連點按鈕（連買、上一步、連戳）時只有第一下算數。`nav.js` 也沒有擋任何 `touchend`。還留著那一段的舊遊戲（在自己的 HTML 裡搜尋 `touchend`）請整段刪掉。

- 需要對很快的連點有反應的按鈕（遊玩區、連買、連戳），請聽 `pointerdown`（並在裡面 `e.preventDefault()`），不要聽 `click`：`pointerdown` 在手指一碰到就觸發，第二根手指還在畫面上時也照樣觸發（第二根手指的 `click` 會被上面第 2 層取消，這是預期的）。一般按鈕用 `click` 就可以。
- 首頁這種會上下捲的頁面，用 `html,body{touch-action:pan-y}`。
- 這幾層在電腦版 Chromium 的觸控模擬測過（清單照樣能捲、90ms 間隔連點五下購買鈕五下都算）；iPhone 實機請上線後自己點一輪確認。

## 5. 存檔、登入、回首頁：自動

**什麼都不用加。** 網址是 `/<slug>`、而且 `games.json` 裡有這個 slug 的頁面，伺服器送出時會在 `<head>` 開頭插入（四行裡的第三行，見第 0 節）：

```html
<script src="/account.js" data-game="my-game" data-auto="1"></script>
```

（頁面裡已經有真的 `/account.js` 標籤或動態載入的就不會再插，不會重複。）

**有導覽列（預設）時，「首頁」和帳號按鈕都在導覽列上**：每一款、每一個畫面位置都一樣，不會浮在遊戲上面。下面寫到「浮動」「挑角落」的地方，只發生在 `"nav": false` 或 `data-nav="off"` 的頁面。

這一行會自動做到：

- **回首頁先問要不要存**：導覽列的「首頁」和遊戲自己的「回遊樂場」連結（`<a href="/">`，之後才加進頁面的也算）都會被接管。已登入：先上傳再回首頁；沒登入而且有進度：跳出「要回首頁了，進度要存起來嗎？」；沒有登入功能或還沒有進度：直接回首頁。（沒有導覽列的頁面：頁面裡完全沒有回首頁連結時，才會自動加一顆浮動的「首頁」按鈕。）
- **登入與雲端存檔，不用告訴它存檔的 key**：它會記下「這一頁寫過哪些 `localStorage` key」，之後就同步那些 key。登入後自動上傳（切到背景時、有人在玩每 2 分鐘、放置遊戲每 10 分鐘）；換裝置登入時自動載回，**必要時頁面會重新整理一次**。舊分頁蓋不掉新進度；重置會照樣同步，伺服器會留著重置前那一份。
- **帳號按鈕**（圓形，和喇叭一樣大）：在導覽列最右邊，每一款、每一頁都有，一載入就出現（不等伺服器）。細節見下面「帳號按鈕」。（沒有導覽列的遊戲頁：頁面沒有留位置時，自動找一個沒有被遊戲介面佔住的角落放；整個畫面都沒有空位就先不放，每 2.5 秒再找一次。）
- **沒有網路時不吵**：`navigator.onLine` 是 `false` 時完全不對伺服器發請求（離線版在玩的時候主控台不會一排紅字），「首頁」和帳號按鈕照樣在（按了是「進度存在這台裝置，現在沒有網路」的說明）；回到線上（`online` 事件）才問伺服器、才能登入、該上傳的才上傳。
- **玩到一半的登入提醒、100 人名額、通知同意**：都由 `account.js` 處理。
- **橫式遊戲**：面板在又矮又寬的畫面會改成兩欄；遊戲把根節點轉 90 度（手機直拿時）的話，面板和按鈕會跟著放進那個根節點、跟遊戲同一個方向。

自動模式要知道的幾件事：

- **這些 key 永遠不會被當成存檔**（不會學進清單、不會同步）：`suising-sync:`／`suising-pending:`／`suising-backup:`／`suising-rl:`／`suising-keys:`／`suising-start:` 開頭的、`suising-avatar`（帳號按鈕上的大頭貼網址）、`suising-sound-v1`（全站聲音設定）、`suising-nav…`、`suising-offline…`／`suising-sw…`（離線版）、以及 `suising-<slug>-mute`（各款自己的靜音鍵：是這台裝置的偏好，不是進度）。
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

自己寫那一行的話，要放在 `<head>` 裡、遊戲的 script 之前，不要加 `async`／`defer`（伺服器看到頁面已經有 `/account.js` 的標籤就不會再插）。用程式動態插入（`duvet`、`duvet-coin` 目前的做法）也認得、也能運作：按鈕會在它載入後出現在導覽列裡。

| `account` 欄位／屬性 | 說明 |
|---|---|
| `keys`／`data-keys` | 明確指定要同步的 localStorage key（逗號分隔，或 JSON 陣列）；結尾加 `*` 表示開頭相同的全部。合計 32 KB 以內。寫了就不再自動記 key。 |
| `score`／`data-score` | 存檔 JSON 裡「越大代表玩越多」的欄位，可以寫多個（前面的先比）：`total,drops`。欄位是物件時會把裡面的數字加起來（例如 `cleared` 是 `{關卡: 星星數}`）。巢狀用點：`stats.total`。兩台裝置各自玩出不同進度時用它決定留哪份（不問玩家）；管理頁也顯示第一個欄位。 |
| `home`／`data-home` | （只有沒有導覽列的頁面用得到）浮動「首頁」按鈕的位置（只有頁面沒有自己的回首頁連結時才會出現）：`top-left`、`top-right`、`bottom-left`、`bottom-right`，後面可以加 `:數字` 再往畫面裡推幾 px，例如 `top-left:46`。沒寫會自動挑空的角落。 |
| `chip`／`data-chip` | （只有沒有導覽列的頁面用得到）浮動帳號按鈕的位置，寫法同上；`none` 表示不要。沒寫會自動挑。不是遊戲的頁面（首頁、隱私頁…）另外認得 `fixed`：按鈕固定在螢幕右上角（預設是放在頁面最上面、跟著頁面捲走）。 |
| `reward`／`data-reward` | 這個遊戲送給「勾選通知」的人什麼禮物（一句話，會顯示在帳號面板）。見下面「禮物」。 |
| `mount`／`data-mount` | 面板和浮動按鈕要放進哪個容器（CSS 選擇器），例如遊戲自己會縮放或旋轉的根節點 `#app`。也可以直接在那個元素上加 `data-sa-mount`。沒寫的話：一般放在 `<body>`；偵測到佔滿畫面、被轉了 90 度的根節點時會自動放進去。 |

想把按鈕放進自己的版面：只有關掉導覽列（`"nav": false`）的頁面才有意義，寫法見第 10 節最後「不要共用的導覽列」。有導覽列時，遊戲版面裡的 `<span data-sa-home>`、`<span data-sa-slot>` 會被收掉。

目前線上各遊戲怎麼接 `account.js`（2026-12-27，48 款）：**每一款都已經自己接了**，所以伺服器目前不會替任何一款插入 `account.js`（`nav.js` 和 `sound.js` 則是 48 款都由伺服器插入）。31 款是 `<head>` 裡自己寫的那一行（多半帶 `data-keys` 和 `data-score`）；17 款是程式動態載入（`duvet`、`duvet-coin`、`d-reel`、`d-lane`、`d-maker`、`d-zone`、`d-agent`、`d-war`、`duvet-alarm`、`d-hunt`、`d-duel`、`d-kick`、`d-tower`、`d-conquer`、`d-jam`、`d-flow`、`d-block`），這 17 款的「首頁」在 `account.js` 載入前是導覽列自己的普通連結（長得一樣，只是不會問要不要存），載入後換成會問的那顆。都不用改。新遊戲什麼都不寫就是自動模式。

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
- `SuisingAccount.ready`（Promise，登入功能可用時是 `true`）、`SuisingAccount.user()`、`SuisingAccount.onChange(fn)`、`SuisingAccount.onReward(fn)`、`SuisingAccount.open()` 可以用。`open()` 和按帳號按鈕一樣：已登入開帳號面板、可以登入開登入面板、其他情況開「進度存在這台裝置」的說明。

### 帳號按鈕（圓形，每一頁都有）

`account.js` 在每一頁放一顆圓形按鈕：`<button class="sa-acct" data-state="…">`。**遊戲不用做任何事，也不要自己再做登入按鈕。**

| 狀況（`data-state`） | 長相 | 按了之後 |
|---|---|---|
| `loading`（還在問伺服器）、`off`（伺服器沒有設定 Google 用戶端 ID）、`error`（伺服器沒回應）、`offline`（沒有網路） | 奶油色底、人形圖示 | 一張說明：「進度會自動存在這台裝置」，加上現在為什麼不能登入（`off`：功能還沒開放；`error`：有「再試一次」）。沒有 Google 按鈕、不載入 Google 的程式。問到伺服器之後說明會自動換成對的面板。 |
| `on`（可以登入、還沒登入） | 黃色底、人形圖示（class 多一個 `can`） | 登入面板（Google 按鈕、名額、通知勾選）。 |
| `in`（已登入） | Google 大頭貼；沒有就用名字的第一個字（粉紅／黃色底）。右下角一顆狀態點（`data-save`）：`ok` 綠＝已保存、`busy` 黃色會跳＝保存中、`bad` 粉紅驚嘆號＝有狀況（無法同步、存檔太大、上次沒存成功、要選哪一份）。說明文字在 `aria-label`。 | 帳號面板（名字、通知開關、現在存一次、登出、還原、下載資料、刪除帳號）。 |

- **位置**：有導覽列（`nav.js`）→ 導覽列的 `[data-sa-slot]`，在喇叭右邊，和喇叭一樣大（30px；橫拿的細列 26px；橫式遊戲的直條裡也是 30px），點擊範圍 44px。沒有導覽列 → 頁面自己的 `[data-sa-slot]`；都沒有 → 遊戲頁挑空的角落浮著（36px），其他頁面（首頁、隱私頁、下載頁）放在頁面最上面的右上角、跟著頁面捲走；如果會壓到頁面最上面的字或圖（360px 寬的首頁標題），`account.js` 會把整頁往下推幾 px 到剛好不壓到。
- 管理頁（`/admin`）在頁首留了 `<span data-sa-slot></span>`。那一頁有自己的 Google 登入（管理者用），所以帳號按鈕在那一頁**不會**出現第二顆 Google 按鈕、也不碰 Google 登入元件：還沒在遊樂場登入時按了只有一段說明；已經登入時是帳號面板。
- **大頭貼**：登入當下從 Google 的憑證裡讀出 `picture`（只接受 `https://lh3.googleusercontent.com/…`），記在這台裝置的 `localStorage`（`suising-avatar`，登出或刪除帳號時清掉）。伺服器不保存、`/api/me` 也不回傳。CSP 的 `img-src` 因此多了 `https://lh3.googleusercontent.com`（`public/_headers` 和 `src/worker.js` 兩處要一樣）；管理頁的 CSP 不開，那一頁用名字的第一個字。圖載不到（沒有網路、網址過期）就改用第一個字。
- 面板（`.sa-back`）的 `z-index` 是 2147483100：帳號按鈕在導覽列上隨時按得到，面板要蓋在遊戲自己的開始卡片、暫停卡片上面。遊戲不要做比這個更高的東西。
- 樣式全部在 `account.js` 裡（包含在導覽列裡的大小）；選擇器是 `button.sa-acct` 加 `!important`，遊戲對整頁 `button` 下的樣式影響不到它。遊戲請不要針對 `.sa-acct` 寫樣式。舊的文字按鈕 `.sa-chip`（「登入保存進度」／「已保存 · 名字」）已經沒有了。

## 6. 安全規則

- **不要從別的網站載入 script**（CDN 也不行）。函式庫請下載後放進自己的資料夾，用 `/<slug>/xxx.js` 引用。全站的 CSP（`public/_headers`）只放行本站、Google 登入，以及 `duvet-coin` 舊版用到的兩個固定版本的 jsDelivr 套件；其他網域的 script 和連線會被瀏覽器擋掉，遊戲會壞。
- 字型只能用 Google Fonts。圖片、音效放在自己的資料夾。
- 不要把玩家輸入的文字或網址參數用 `innerHTML` 塞進頁面，用 `textContent`。
- 不要讀寫別的遊戲的 `localStorage` key，也不要動 `suising-sync:`、`suising-pending:`、`suising-backup:` 開頭的 key（`account.js` 自己用的）、`suising-start:` 開頭的 key（`start.js` 自己用的）和 `suising-sound-v1`（`sound.js` 的設定：可以讀，不要寫，要改請呼叫 `SuisingSound.setXxx()`）。
- CSP 另外放行了 `https://static.cloudflareinsights.com`（script）和 `https://cloudflareinsights.com`（連線）：那是 Cloudflare 自動加進每一頁的流量統計，不是給遊戲用的。

## 7. 上線

把檔案放進 `public/` 後，由管 Cloudflare 的那個對話部署。上線後確認：

- `/<slug>` 回 200、首頁出現新圖示、console 沒有錯誤（特別是「Content Security Policy」開頭的）。
- 最上面有一條導覽列（橫式遊戲是右手邊的直條）：首頁、短名、喇叭、登入各一個；畫面上沒有第二顆首頁、第二顆喇叭，也沒有任何浮動的按鈕；遊戲最下面那排按鈕還在畫面裡。
- 第一次點畫面之後有聲音；按喇叭 →「全部靜音」之後遊戲自己的音效也沒聲音。
- 用兩台裝置（或一般視窗加無痕視窗）登入同一個帳號，確認進度會跟著走，而且頁面不會一直重新整理。
- iPhone 上用兩隻拇指快速輪流點，確認畫面不會放大。

## 8. 開始畫面與新手教學：一行（`/start.js`）

**自動模式（什麼都不用加）**：伺服器會在每個遊戲頁的 `<head>` 插入

```html
<script src="/start.js" data-game="<slug>" data-title="<games.json 的 title>" data-tagline="<desc 的第一句>" data-icon="<art>" data-auto="1"></script>
```

- 頁面裡已經有 `/start.js` 的標籤（自己寫了下面那一行）就不會再插。
- **目前線上只有 `duvet` 用共用的開始畫面**（它自己寫了那一行）；其餘每一款 `games.json` 都是 `"start": false`，新遊戲預設也是。
- **遊戲自己已經有「新手教學／直接開始玩」的卡片時，共用的開始畫面不會出現**（載入後 1.5 秒內看到畫面上有寫著「直接開始」或「新手教學」的按鈕就讓位），不會連續出現兩張。這時 `window.SuisingStart` 和 `suising:start` 事件（`mode:'play'`）照樣有，`SuisingStart.own` 是 `true`。
- 網址帶參數（邀請連結、指定房間）時也不出現。
- 自動模式沒有教學內容，所以只有「直接開始玩」（玩過的人是「繼續玩」）。想要「新手教學」按鈕，就自己寫下面那一行並提供教學。
- 完全不要：在 `games.json` 這個遊戲那一筆寫 `"start": false`。
想要完整功能（教學、提醒轉橫、邀請連結略過）就自己寫這一行：

開始畫面有：圖示、名稱、一句話、**「新手教學」**和**「直接開始玩」**兩顆大按鈕。「回首頁」和登入按鈕在導覽列上（開始畫面開著時導覽列照樣看得到、按得到）；沒有導覽列的頁面，開始畫面自己會在最上面放這兩顆。玩過的人看到的是**「繼續玩」**（主要）和「新手教學」（次要）。遊戲不用自己畫，在 `<head>` 裡、遊戲自己的 script 之前加一行（不要 `async`／`defer`）：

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

開始畫面蓋著的時候，底下的遊戲收不到點擊和按鍵；Esc 不會關掉開始畫面（帳號面板或聲音面板開著時，Esc 只關那個面板）；Tab 的順序是導覽列（首頁 → 喇叭 → 登入）→ 開始畫面的按鈕，不會跑到底下的遊戲。帳號面板和聲音面板會疊在開始畫面上面。沒有導覽列的頁面，`account.js` 浮動的首頁按鈕會先藏起來。`start.js` 只寫自己的 key `suising-start:<slug>`，不碰遊戲存檔。網址加 `?start=play` 或 `?start=tutorial` 可以跳過開始畫面（測試用）。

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

## 10. 上方導覽列：`/nav.js`

每個遊戲頁最上面有一條共用的導覽列：左邊「‹ 首頁」、中間遊戲短名、右邊喇叭和圓形的帳號按鈕（兩顆一樣大）。它**佔位置**（遊戲整個排在它下面），不會浮在遊戲上面蓋到東西。首頁、`/admin`、`/privacy`、`/downloads` 沒有導覽列（這幾頁的帳號按鈕由 `account.js` 自己放在右上角，見第 5 節）。

### 一行（伺服器會自動加，遊戲作者通常什麼都不用做）

```html
<script src="/nav.js" data-game="my-game" data-title="短名"></script>
```

- 放在 `<head>` **最前面**：在 `account.js`、`start.js`、`sound.js` 和遊戲自己的 `<style>`、`<script>` 之前。不要加 `async`、`defer`，不要用程式動態插入。
- 它一執行就把位置留好（寫在 `<html>` 上），所以第一次畫面出來時遊戲已經在對的位置，不會跳。
- 伺服器自動加的那一行已經帶了 `data-title`（`games.json` 的 `short`）和橫式遊戲的 `data-nav="side"`。自己寫的話只有 `data-game` 也可以：短名會從 `/games.json` 的 `short` 查（查過一次這個分頁就記著；查不到就用 `<title>` 的第一段）。不需要網路才能運作。

| 屬性 | 說明 |
|---|---|
| `data-game` | slug。沒寫就用網址第一段。 |
| `data-title` | 中間顯示的名稱。太長會自己縮成「…」。 |
| `data-nav` | `top`（預設）：上面一條。`side`：**橫式遊戲用**，直條放在玩家的右手邊（見下面）。`left`：橫著拿時直條放左邊（直著拿還是上面一條）。`off`：不要導覽列，一切照舊。 |
| `data-nav-height` | 厚度（px，28～72）。預設：直拿 44、橫拿 36、直條 44。另外會自動加上安全區。 |
| `data-nav-links` | `keep`＝不要收掉遊戲自己的「回遊樂場」連結。 |
| `data-nav-topbar` | `keep`＝不要收掉遊戲自己的 `<header id="topbar">`（見下面第 3 點）。 |
| `data-nav-zoom` | `keep`＝不要在整頁擋兩指觸碰／捏合／連點兩下（真的需要兩指手勢的遊戲才用，見第 4 節）。 |

這些屬性在 `games.json` 的寫法：`"nav": { "mode": "top", "height": 40, "links": "keep", "topbar": "keep", "zoom": "keep", "title": "…" }`；`"nav": false` 是完全不插 `nav.js`。

### 導覽列裡的四個位置

| 位置 | 誰放東西進來 |
|---|---|
| `[data-sa-home]` | `account.js` 的「首頁」按鈕（會先問要不要存進度）。`account.js` 還沒載入、或這一頁沒有它時，這裡是一條普通的回首頁連結，長得一樣。 |
| `[data-nav-extra]` | 其他共用程式的小按鈕（例如之後的「下載離線版」）。平常是空的、不佔寬度。規則：每顆最寬 44px、最高 44px，自己帶 `aria-label`；直接 `document.querySelector('[data-nav-extra]').appendChild(按鈕)`（也可以用 `SuisingNav.extra`）。放了東西之後中間的名稱會自動變窄、縮成「…」；整格最多 96px，超過會被切掉，所以最多放兩顆。 |
| `[data-sound-slot]` | `sound.js` 的喇叭按鈕。永遠住在這裡（開始畫面開著時也是），不會浮在遊戲上。 |
| `[data-sa-slot]` | `account.js` 的圓形帳號按鈕（`button.sa-acct`，見第 5 節「帳號按鈕」）。一載入就有，所以這一格不會是空的。 |

這四個位置在 `nav.js` 執行的當下就建好，而且排在 `<body>` 前面，所以其他程式不管什麼時候用 `document.querySelector('[data-sa-home]')` 找，第一個找到的都是導覽列。萬一順序放錯（`account.js` 先跑、已經做出浮動按鈕），`nav.js` 會把它們搬進來，不會有兩顆。

### 加了之後，遊戲頁會有這些變化

1. **遊戲自己版面裡的 `<span data-sa-home>`、`<span data-sa-slot>`、`<span data-sound-slot>` 會被收掉**（屬性拿掉、整個隱藏，改標 `data-sn-was`）。「首頁」和登入只會出現在導覽列。
2. 遊戲自己的回首頁連結會隱藏：`<a class="home" href="/">回遊樂場</a>` 這種備援連結，和文字就是「首頁」「‹ 首頁」「回首頁」的 `<a href="/">`（`d-paint`、`d-city`、`d-drop`、`d-patrol` 頂列的那種）。其他回首頁的連結（例如結算卡上的「回遊樂場」按鈕）不動，`account.js` 本來就會攔下來先問存檔。不想被收掉就加 `data-nav-links="keep"`。
3. **遊戲自己的頂列 `<header id="topbar">` 會被整排收掉**——條件是裡面只有這三樣：回首頁的連結、一段名稱（14 個字以內、沒有數字）、靜音鈕（`id`／`class`／`aria-label` 裡有 mute、靜音、聲音、sound、snd 的按鈕）。靜音由導覽列的喇叭接手（第 11 節「遊戲自己的靜音鍵」）。目前被收掉的有 12 款：`d-paint`、`d-city`、`d-drop`、`d-patrol`、`d-pinball`、`d-smash`、`d-beat`、`d-dungeon`、`d-guess`、`d-farm`、`d-dig`、`d-dash`。頂列裡只要多一顆別的按鈕（暫停、規則、設定）或別的內容，整排就留著，只收掉首頁連結、跟導覽列一樣的名稱和靜音鈕（那一格留白）。頁面沒有 `sound.js` 時，有靜音鈕的頂列不會被收。
4. **整頁的防放大**：`nav.js` 在 `document` 上擋掉同時兩根手指的 `touchstart`／`touchmove`、`gesturestart`／`gesturechange`／`gestureend`、`dblclick`（輸入框裡的連點兩下不擋）。不擋任何 `touchend`。
5. **可用的高度變小**：直拿少 44px（主畫面 App 模式再加瀏海高度）。`html,body{height:100%}` 的版面自己會變矮，不用改。
6. 下面這些「以為自己佔滿整個螢幕」的寫法，`nav.js` 會自動修正，不用改遊戲：
   - `<style>` 和 `style=""` 裡的 `100vh`、`100dvh`、`50vh`、`100vw`…… → 變成扣掉導覽列之後的大小。
   - `position:fixed` 而且寫了 `top`／`inset` 的元素（滿版的面板、頂端的提示）→ 從導覽列下緣算起。
   - `window.innerHeight`、`window.innerWidth` → 回傳扣掉導覽列之後的大小（用來算畫布大小的遊戲不用改）。
   - 導覽列那一邊的 `env(safe-area-inset-*)` → 變成 0（導覽列已經把瀏海那一段吃掉，遊戲不用再留一次）。

### 寫新遊戲時請注意（做得到就不會出事）

- **指標座標一律用 `getBoundingClientRect()` 換算**：`x = e.clientX - rect.left`。不要假設畫布的左上角就是螢幕的 (0,0)——有導覽列之後它在 (0,44)。
- 跟著手指走的東西（拖曳中的方塊、教學的手指）可以用 `position:fixed; left:0; top:0` 加 `transform: translate(clientX, clientY)`：`nav.js` 認得這種寫法，不會去動它。但**不要**寫成 `position:fixed; top:0; left:10px` 再用 transform——`top:0` 會被當成「貼在遊戲區上緣」往下推。
- 用 JS 直接設定 `element.style.top = '0px'` 的 fixed 元素不會被修正（只修樣式表和 HTML 裡寫好的）。要貼在遊戲區上緣請用 `top: var(--sn-t, 0px)`。
- 不要用 `document.documentElement.clientHeight`、`screen.height`、`visualViewport.height` 算版面：這些還是整個螢幕的高度。用 `window.innerHeight`，或直接量自己容器的 `clientHeight`。
- 不要自己再放 `data-sa-home`／`data-sa-slot`／`data-sound-slot`，也不要再做自己的頂列（‹ 首頁｜名稱｜喇叭）。想知道導覽列在不在：`document.documentElement.classList.contains('sn-on')`。
- 遊戲自己如果有一排只放標題的頂列，有導覽列時可以藏起來省空間：`html.sn-on .my-title-row{display:none}`。
- 滿版的時刻（魔王登場、過關卡片）用 `position:fixed; inset:0` 或 `position:absolute; inset:0` 都可以，會蓋滿遊戲區；導覽列留在上面，玩家隨時能回首頁。

給程式用的：

```js
SuisingNav.mode      // 'top' | 'side' | 'left' | 'off'
SuisingNav.edge      // 現在在螢幕的哪一邊：'top' | 'right' | 'bottom' | 'left'
SuisingNav.insets()  // { top, right, bottom, left }，px，含安全區
SuisingNav.extra     // [data-nav-extra] 那個元素
SuisingNav.refresh() // 動態加了 <style> 或自己改了版面之後，想馬上重新整理一次
document.addEventListener('suising:nav-ready', e => …)   // 列好了（DOMContentLoaded 時）
document.addEventListener('suising:nav-change', e => …)  // 轉向、厚度變了；e.detail 同 insets()
```

CSS 變數（在 `<html>` 上）：`--sn-t`、`--sn-r`、`--sn-b`、`--sn-l`（四邊各佔多少）、`--sn-y`（上下合計）、`--sn-x`（左右合計）。class：`sn-on`、`sn-top`／`sn-right`／`sn-bottom`／`sn-left`。

### 橫式遊戲：`data-nav="side"`

橫式遊戲的高度最珍貴（844×390 的螢幕，上面再切 36px，可玩高度少 9.2%，而且這幾款的畫面縮放是看高度的）。所以橫式遊戲的導覽列是**玩家右手邊的一條直條**（寬 44px，少的是寬度 5.2%，縮放不變）：

- 手機橫著拿：直條在螢幕右邊，字直排。
- 手機直著拿、遊戲自己轉 90 度（`translateX(w) rotate(90deg)`，我們四款橫式遊戲都是這樣）：直條在螢幕**下面**、內容跟著轉 90 度——從玩家的角度看，還是右手邊的直條。
- 兩種情況畫面的原點 (0,0) 都不動，只有 `innerWidth`（或 `innerHeight`）變小。所以「直接拿 `clientX/Y` 換算」的遊戲（`d-war`、`d-lane`、`d-maker` 的 `mapPoint`）不用改。

`games.json` 的 `hold` 是 `橫式` 的遊戲，伺服器注入時會加上 `data-nav="side"`。（`nav.js` 裡另外內建了 `d-maple`、`d-war`、`d-lane`、`d-maker` 四款，給自己寫那一行、又沒寫 `data-nav` 的情況用。）

- 直條上的字是直排的。少數字型沒有直排的資料（量到直排的字高度是 0），`nav.js` 會自動改成「一個字一行往下疊」，樣子幾乎一樣。
- **選單畫面直拿時不轉向的橫式遊戲**（目前只有 `d-guess`：選單是直的，只有遊玩畫面轉 90 度）不適合直條：在 `games.json` 寫 `"nav": { "mode": "top" }` 用上面一條。這種遊戲的座標要用 `getBoundingClientRect()` 換算（`d-guess` 是）。

### 想把按鈕留在自己的頂列（不要共用的導覽列）

遊戲的頂列本身已經是一條完整的導覽列（有「首頁」、有標題）時，可以關掉共用的那一條，把位置放在自己的頂列裡。**這樣做的遊戲要自己保證按鈕不會蓋到東西、也不會被教學泡泡蓋住。**

```html
<script src="/nav.js" data-game="my-game" data-nav="off"></script>
```

```html
<header class="my-bar">
  <span data-sa-home></span>                 <!-- 「首頁」：左邊 -->
  <h1>遊戲名</h1>
  <span data-nav-extra></span>               <!-- 選填：其他共用小按鈕 -->
  <span data-sound-slot></span>              <!-- 喇叭 -->
  <span data-sa-slot></span>                 <!-- 圓形帳號按鈕（36px） -->
</header>
```

```css
.my-bar{display:flex;align-items:center;gap:8px;min-height:44px;padding-top:env(safe-area-inset-top,0px)}
.my-bar h1{flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;text-align:center}
```

- 這幾個位置要在 HTML 裡寫好（不要用 JS 之後才加），而且每一個畫面（開始卡、關卡表、遊玩中、暫停）都看得到同一條。
- 目前沒有任何一款需要這樣做；建議全部用共用的導覽列，48 款長得才會一樣。`d-ludo`（棉被飛行棋｜勝｜規則｜設定）、`d-snooze`（棉被膽小鬼｜喇叭）這種「標題＋自己的按鈕」的頂列會留著（只收掉首頁）；想省空間可以用 `html.sn-on …{display:none}` 把重複的標題藏掉。

### 和其他共用程式的關係

- **`account.js`**：「首頁」和圓形帳號按鈕只放在導覽列的 `[data-sa-home]`、`[data-sa-slot]` 裡，不浮動、不用挑角落。帳號按鈕的樣式（含在導覽列裡的大小）由 `account.js` 自己帶，所以新舊版本的 `nav.js`／`account.js` 混著（快取還沒換）也不會壞。`account.js` 還沒載入（17 款是動態載入的）或這一頁沒有它時，「首頁」是導覽列自己的普通連結；載入後換成會先問存檔的那顆。面板（登入、要不要存進度、哪一份要留）排在導覽列下面；橫拿（又矮又寬）時改兩欄、不壓直條；橫式遊戲直拿時面板放進轉過的遊戲根節點、蓋滿它。
- **`start.js`**：開始畫面蓋滿遊戲區，導覽列留在上面、照樣能按。有導覽列時開始畫面不放自己那一排「回首頁／登入」。Tab：導覽列 → 開始畫面的按鈕。
- **`sound.js`**：喇叭永遠在導覽列的 `[data-sound-slot]` 裡（上列 30×30、橫拿的上列 26×26）。聲音面板排在導覽列下面；橫式遊戲直拿時放進轉過的根節點。Esc 關面板（開始畫面開著時也是，而且不會關掉開始畫面）。
- **離線版**：`[data-nav-extra]` 留給「離線版」之類的小按鈕（`/offline.js` 會用）。

### 各款的設定和例外（2026-12-27，線上 48 款全部量過）

每款在 390×844（模擬主畫面 App：上 47、下 34 的安全區）和 360×640 各看第一個畫面和遊玩畫面，橫式遊戲多看 844×390：導覽列、首頁、喇叭、登入各一、都不浮動；導覽列和遊戲的任何元素不相交；每顆遊戲按鈕的中心點得到；原本完整在畫面裡的按鈕還在；頁面不捲。

| 遊戲 | 設定 | 說明 |
|---|---|---|
| `d-maple`、`d-war`、`d-lane`、`d-maker`、`d-dig`、`d-dash` | `data-nav="side"`（伺服器依 `hold` 自動加） | 橫式。直條在玩家右手邊；原點不動，直接用 `clientX/Y` 換算座標的幾款不受影響。 |
| `d-guess` | `"nav": { "mode": "top" }` | 橫式，但選單直拿時不轉向：用上面一條。 |
| `d-rent`、`d-spread` | 預設 | **360×640 時**遊戲自己的「回開始畫面」鈕（48px）比它的頂列（44px）高，原本就超出上緣 1～2px；現在這 1～2px 壓在導覽列下緣底下。按鈕點得到。要修的話是遊戲把 `.peekbtn` 改成 44px。 |
| `duvet` | 預設 | **360×640 時**場景比沒有導覽列時矮 19px（250 對 269），兩行字的事件卡會蓋到第一型態棉被怪的頭頂約 24px（沒有導覽列時是 5px）。戳得到、不影響操作；390×844 沒有這個情況。要修的話是遊戲在矮螢幕把事件卡縮成一行或把棉被怪往下放。 |
| `d-block` | 預設 | 直式。**橫著拿**時遊戲原本就排不下，頂列和教學的「跳過」會壓到導覽列底下。直著拿正常。 |
| 其他 37 款 | 預設（`top`） | 不用改任何東西。 |

## 11. 聲音：`/sound.js`

每一款遊戲的背景音樂、共用音效、音量設定都由 `/sound.js` 提供，伺服器會自動幫每個遊戲頁加上（第 0 節）。**新遊戲不需要自己建立 AudioContext、不需要自己做靜音鈕、不需要放任何音檔。** 喇叭按鈕在導覽列上，設定全站共用。

全部聲音是瀏覽器現場合成的（Web Audio），沒有音檔、沒有外部函式庫；`sound.js` 是沒有壓過的原始碼，約 70 KB（gzip 後約 26 KB）。

### 11.1 一行（伺服器自動加）

自己寫的話，放在 `<head>` 裡、`nav.js` 之後、遊戲自己的 script 之前（不要 `async`／`defer`）：

```html
<script src="/sound.js" data-game="my-game" data-music="auto"></script>
```

（伺服器已經自動幫每一頁插入這一行。想調下面的屬性，寫在 `games.json` 的 `sound` 欄位最省事；也可以自己在頁面裡寫這一行，伺服器看到就不會再插。）

加了之後自動有：

- **背景音樂**：玩家第一次點畫面之後開始（瀏覽器規定），切到背景會停、回來會接著播。
- **按鈕聲**（遊戲有自己的 AudioContext 時不加；遊戲自己為那一下發了聲音時也不重複，見 11.4、11.5）：`button`、連結、`role=button`／`tab`／`switch`、勾選框……按下去有一聲短的；停用的按鈕是比較悶的一聲；主要按鈕（`type=submit`、`.primary`、`.main`、`[data-primary]`）是兩個音。
- **面板開關聲**：`role=dialog`／`alertdialog`、`<dialog open>`、class 是 `.sheet`／`.modal` 的東西出現或消失（包含用 transform 滑進滑出的）。
- **提示聲**：`.toast`、`role=alert` 出現。
- **站上事件的短樂句**：`suising:start`（開始）、`suising:reward`（禮物）、`suising:tutorial-end`（教學完成）。
- **喇叭按鈕和設定面板**：音效開關＋音量、音樂開關＋音量、全部靜音。設定存在瀏覽器裡，全站每一款共用。

#### 屬性（`games.json` 的 `sound` 欄位用括號裡的名字）

| 屬性 | 說明 |
|---|---|
| `data-game` | slug。沒寫就用網址的第一段。 |
| `data-music`（`music`） | `calm`（放置、點擊）、`puzzle`（解謎）、`bouncy`（街機、反應）、`action`（動作、跑酷、射擊）、`party`（多人、棋類）、`auto`（預設：照 `sound.js` 裡的 slug 表；表裡沒有就讀 `games.json` 的 tags 猜；**自己有音樂的遊戲不播**，見 11.5）、`off`（`games.json` 寫 `"music": false` 也是它）。 |
| `data-intensity`（`intensity`） | 0 到 1，這款平常的音樂強度（越高越亮、層越多）。沒寫用該首的預設。 |
| `data-auto-ui`（`autoUi`） | `off`：不要自動的按鈕／面板／提示聲。`on`：就算遊戲有自己的 AudioContext 也照加。沒寫：遊戲沒有自己的 AudioContext 時才加。 |
| `data-sfx-map`（`sfxMap`，寫成 JSON 物件） | 選擇器 → 音效的對照表，見第 3 節。 |
| `data-sound-button`（`button`） | **只有沒有導覽列的頁面用得到**（有導覽列時喇叭一定在導覽列裡；`none` 例外，永遠有效）。喇叭按鈕浮在哪：`top-right`、`top-left`、`bottom-right`、`bottom-left`、`mid-right`、`mid-left`，後面可加 `:數字` 往裡推幾 px（`top-right:46`）；`none` 不要按鈕（那就要自己放 `renderControls`）。沒寫時自動選：優先貼在「首頁」按鈕旁邊，不行就挑沒有蓋到按鈕和文字的角落；畫面換了之後壓到東西會自己搬。**畫在 canvas 裡的 HUD 它看不到**，那種遊戲請自己指定。 |
| `data-idle`（`idle`） | `snore:20`：玩家 20 秒沒碰畫面就播 `snore`（之後每 7 秒一次，最多 4 次，碰一下重算）。 |
| `data-adopt`（`"adopt": false`） | `off`：不要接管遊戲自己的 AudioContext（見 11.5）。 |
| `data-mute-key`（`muteKey`） | 遊戲自己的靜音 `localStorage` key。預設 `suising-<slug>-mute`；`off`（`"muteKey": false`）＝不要對照（見 11.5）。 |

喇叭按鈕在導覽列的 `[data-sound-slot]` 裡，開始畫面開著時也在那裡。按一下打開聲音面板（音效開關＋音量、音樂開關＋音量、全部靜音），Esc 或「好了」關掉。沒有導覽列的頁面（`"nav": false`）：頁面上有 `<span data-sound-slot></span>` 就放進去，沒有就挑一個沒蓋到東西的角落浮著。

### 11.2 音效名稱

`SuisingSound.names` 是完整清單；`/sound-test.html` 可以逐一試聽。

| 類別 | 名稱 |
|---|---|
| 介面（10） | `tap` `tick` `toggle` `open` `close` `error` `deny`（停用、不行，比 error 軟） `success` `confirm` `toast` |
| 遊戲（28） | `coin` `coins`（一把） `pop` `thud` `squish` `bounce` `swoosh` `hit` `crit` `explode` `magnet` `freeze` `laser` `shoot`（丟枕頭） `jump` `land` `slide` `pickup` `powerup` `levelup` `dice` `card` `drop`（放下一塊） `heal` `countdown` `clock`（滴、答） |
| 連擊（8） | `combo1` … `combo8`（沿五聲音階往上；也可以 `play('combo',{step:n})`） |
| 臥室（10） | `alarm` `rooster` `phone-buzz` `snore` `yawn` `zipper` `blanket-rustle` `pillow-thump` `door` `mom-footsteps` |
| 短樂句（7，播的時候音樂會自動壓低） | `start` `win` `lose` `boss-appear` `boss-down` `reward` `evolve` |

別名：`click`→`tap`、`buy`→`coin`、`fanfare`→`win`、`fail`→`lose`、`ding`→`success`。不認得的名字會被安靜地忽略。

每個音效自己有：隨機的一點點音高變化、同時最多幾個（1–4）、最短間隔。同一格連叫 50 次 `coin` 只會響 4 個（排成一小串），不會破音，所以**遊戲不用自己限流**。

### 11.3 不寫程式：選擇器對照表

```html
<script src="/sound.js" data-game="my-game"
  data-sfx-map='{".buy":"coin", "#undo":"swoosh", "#win":"appear:win", ".cell":"off"}'></script>
```

- `"選擇器":"音效"`：點到符合的元素（或它裡面）時播這個音效，取代自動的 `tap`。
- `"選擇器":"appear:音效"`：符合的元素**出現**（加進頁面、`hidden` 拿掉、從畫面外滑進來、透明度變成看得見）時播。
- `"選擇器":"off"`：點它不要有自動的聲音（遊戲自己在程式裡播更合適的）。`"appear:off"` 同理。
- 寫在前面的先比對。也可以直接在元素上寫 `data-sfx="coin"`、`data-sfx-appear="win"`。

### 11.4 寫程式：事件和 API

```js
SuisingSound.play('coin');                       // 回傳 true／false（靜音、還沒解鎖、被限流都是 false）
SuisingSound.play('squish', { pitch: 5 });       // 高 5 個半音
SuisingSound.play('hit', { volume: .6, delay: .1 });
SuisingSound.play('combo', { step: 4 });         // 等於 combo4；step 超過 8 當 8

SuisingSound.music('action');                    // 換一首（會交叉淡入淡出）；null 停掉
SuisingSound.intensity(.9);                      // 0..1：魔王、最後十秒、連擊中就往上推；回到平常就設回去
SuisingSound.boss(true);  SuisingSound.boss(false);   // 進魔王段落／回到原本那首

SuisingSound.settings();      // {sfx, sfxVol, music, musicVol, mute, sfxGain, musicGain, key}
SuisingSound.setSfx(bool); SuisingSound.setMusic(bool); SuisingSound.setSfxVolume(0..1); SuisingSound.setMusicVolume(0..1); SuisingSound.setMute(bool);
SuisingSound.onChange(fn);    // 設定變了就呼叫 fn(settings)；回傳取消用的函式
SuisingSound.openSettings();  // 打開設定面板
SuisingSound.renderControls(container, { mute: true });   // 把「音效／音樂」兩列（和「全部靜音」）畫進你的版面
SuisingSound.ready;           // Promise：第一次解鎖時給 true；瀏覽器沒有 Web Audio 給 false
```

**建議的做法是發事件**（不依賴 `SuisingSound` 在不在，沒有 `sound.js` 的地方也不會壞；`duvet` 就是這樣做的）：

```js
window.dispatchEvent(new CustomEvent('suising:sfx',   { detail: { name: 'coin', pitch: 2 } }));
window.dispatchEvent(new CustomEvent('suising:music', { detail: { track: 'boss', intensity: 1 } }));
```

在遊戲裡包一層：

```js
function sfx(name, opt) { try { window.dispatchEvent(new CustomEvent('suising:sfx', { detail: Object.assign({ name: name }, opt) })); } catch (e) {} }
sfx('coin'); sfx('squish', { pitch: 5 });
```

自動的按鈕聲和遊戲自己發的聲音不會疊在同一下：自動的按鈕聲會晚一個 tick 才播，這一下點擊（`pointerdown`）裡遊戲自己已經發了聲音，自動的就不播，而且記住那顆按鈕。遊戲是在 `click` 才發聲音的按鈕，第一次會兩聲都響，之後只剩遊戲的那一聲（想連第一次都不要，在 `sfxMap` 把它設成 `off`）。遊戲剛發過聲音的 0.4 秒內出現的面板和提示，也不會再加自動的 `open`／`toast`。`duvet` 用到的 13 個名字（`tap` `squish` `coin` `buy` `toggle` `error` `hit` `reward` `evolve` `win` `lose` `boss-appear` `boss-down`）全部對得到聲音。

注意：

- 不用等「解鎖」。玩家第一次點擊之前呼叫 `play()` 不會出聲也不會丟錯。
- 遊玩區如果自己是 `role="button"`（像棉被點點樂的場景），記得在對照表把它設成 `off`，然後在程式裡播專屬的聲音，不然會多一聲 `tap`。
- 同一個時間點不要疊太多短樂句：`win` 的時候就不要再播 `levelup`。
- 文案規則照舊：聲音相關的字不要出現「再五分鐘」。

### 11.5 已經自己做了音效的遊戲（目前 48 款裡有 46 款）

線上幾乎每一款都有自己的 AudioContext 和自己的靜音開關。加上 `sound.js` 之後的規則只有一套：

**導覽列的喇叭是總開關。** 共用的「音效」開關和音量管所有聲音（共用的音效＋遊戲自己合成的音效），「音樂」管共用的背景音樂，「全部靜音」全部關掉。

- **管得到遊戲自己的聲音**：遊戲的節點接到 `AudioContext.destination` 之前會先經過一個我們的增益（`sound.js` 包了 `AudioNode.prototype.connect`）。共用的「音效」關掉或全部靜音 → 0；音量滑桿 → 以預設值 0.7 為 1 倍等比例縮放（最多 1.5 倍）。遊戲的程式完全不用改。`data-adopt="off"` 可以關掉這件事。
- **不會重複發聲**：遊戲有自己的 AudioContext 就不自動加按鈕／面板／提示聲。用 `suising:sfx`／`SuisingSound.play()` 的遊戲，同一下點擊裡遊戲自己發了聲音就不再加自動的（11.4）。
- **共用的背景音樂在底下播**，音量是低的預設值（0.5 的平方）。**自己有音樂的遊戲不播**：
  - 明寫：`games.json` 的 `"sound": { "music": false }`（等於 `data-music="off"`）。
  - 內建名單：`d-beat`、`d-dash`（節奏遊戲）。
  - 保險：`data-music="auto"` 時，如果遊戲的 AudioContext 連續 8 秒左右一直在「提前排音」（每 2 秒 6 個以上、排在 0.08 秒之後才響的音），就當作它有自己的音樂，把共用的收掉。這只是保險（大約要 8～13 秒才會發現），確定有自己音樂的遊戲請明寫。遊戲自己呼叫 `SuisingSound.music()` 之後這個判斷就不再插手。
- **遊戲自己的靜音鍵 `suising-<slug>-mute`**（`'1'`＝靜音；12 款有：`d-paint`、`d-city`、`d-drop`、`d-patrol`、`d-pinball`、`d-smash`、`d-beat`、`d-dungeon`、`d-guess`、`d-farm`、`d-dig`、`d-dash`，這 12 款自己的頂列和靜音鈕已經被導覽列收掉）：
  1. `sound.js` 在遊戲的 script 之前執行。那時候鍵如果是 `'1'`（玩家以前在這款按過靜音）：把共用設定改成「全部靜音」，再把鍵寫回 `'0'`。所以遊戲自己一律從「有聲音」開始，開關交給喇叭。
  2. 遊戲之後自己把鍵寫成 `'1'`（玩家按了遊戲裡還看得到的靜音開關，例如 `d-guess` 暫停選單的「聲音：關」）→ 共用設定變成全部靜音；寫回 `'0'` → 取消靜音並打開音效。
  3. 反過來，玩家用喇叭把聲音開回來、而遊戲自己這時還在靜音 → `sound.js` 替玩家按一下遊戲的靜音鈕（對 `#muteBtn`／`#mute` 發 `pointerdown`，不行再 `click()`），讓它也開回來。
  - 這個鍵不會被 `account.js` 當成存檔同步。key 名字不一樣的遊戲可以用 `"sound": { "muteKey": "…" }` 指定；`false` 關掉對照。
- **還看得到自己聲音開關的舊遊戲**（把靜音記在存檔裡、沒有獨立的鍵；量到第一個畫面或遊玩畫面上還有的至少 27 款：開始卡上的「聲音：開」、HUD 裡的喇叭，例如 `duvet-alarm`、`d-snooze`、`d-sort` 那一系列、`d-jam`、`d-block`、`d-word`）：那顆開關還在、還有效，但只管那一款自己的音效；喇叭仍然是總開關（兩邊都開才有那款的音效）。**請各款作者把自己的開關拿掉**（或改成 `suising-<slug>-mute` 這個鍵、放在會被收掉的 `#topbar` 裡），畫面上才不會有兩個聲音開關。
- 想自己管、但跟著共用設定：

```js
function soundOn() {                      // 讀共用設定（sound.js 沒載入時也能用）
  try { var s = JSON.parse(localStorage.getItem('suising-sound-v1') || '{}'); return s.sfx !== false && !s.mute; } catch (e) { return true; }
}
window.addEventListener('suising:sound-settings', function (e) {
  myMasterGain.gain.value = e.detail.sfxGain;          // 0..1，已經算好開關和靜音；音樂用 e.detail.musicGain
});
```

`localStorage` 的 key 是 `suising-sound-v1`，內容 `{"v":1,"sfx":true,"sfxVol":0.7,"music":true,"musicVol":0.5,"mute":false}`。**只讀不寫**；要改請呼叫 `SuisingSound.setXxx()`。`account.js` 不會同步它。

### 11.6 每一款：音樂和建議掛聲音的地方（建議，除了 `duvet` 都還沒實作）

沒有列在 `sound.js` 內建表裡的遊戲（目前 33 款）音樂用 `games.json` 的 tags 猜（多人／擲骰 → `party`；射擊／魔王／對戰／跑酷 → `action`；反應／拉霸／街機 → `bouncy`；解謎／益智／數獨／分類／方塊／消除 → `puzzle`；其餘 `calm`）。猜得不對就在 `games.json` 寫 `"sound": { "music": "puzzle" }`。

下面是聲音組對最早 15 款的建議。「怎麼掛」欄裡，`map` 表示寫進 `sfxMap` 就好，其餘是在那個函式裡加一行 `sfx('…')`。函式名稱和 id 是從 12/26 線上版的原始碼讀的；**這些都還沒有實作，也沒有逐一驗證選擇器**，接手的人請對著自己的原始碼確認。

#### `duvet` 棉被點點樂 — `calm`（已實作）

遊戲自己用 `suising:sfx` 發 13 種聲音（戳 `tap`、爆擊 `squish`、買 `buy`、買不起 `error`、切分頁／貪睡鍵／魔王登場卡 `toggle`、事件 `coin`／`reward`／`error`、魔王 `boss-appear`／`hit`／`boss-down`／`lose`、進化 `win`→`evolve`→`reward`）。`games.json`：`"sound": { "idle": "snore:18" }`（18 秒沒碰就打呼）。

#### `duvet-coin` 棉被推幣機 — `bouncy`（強度 0.35）

喇叭按鈕：頂列和底列都滿了，slug 表預設 `top-right:140`（檯面右上角）。新版如果頂列有空位，放 `<span data-sound-slot></span>`。

| 時刻 | 聲音 | 怎麼掛 |
|---|---|---|
| 點檯面投幣 | `drop` | `drop()` |
| 幣落在幣堆上 | `coin`，`volume` 照撞擊速度（物理引擎的 collide 事件，速度太小不播） | `spawnCoin()` 的碰撞回呼 |
| 幣掉進洞 | `pickup`；一次很多個用 `coins` | `collectCoin()` |
| 獎品掉下來 | `powerup` | `collectPrize()` |
| 拉霸開始轉／每停一格／中獎 | `slide`／`tick`／`win`（小獎 `success`） | `spin()`、`finishSpin()` |
| 搖檯 | `thud` 加 `blanket-rustle` | `shakeBoard()` |
| 把睡著的人推下去 | `pillow-thump` 接 `yawn` | `tipSleeper()` |
| 爆炸道具 | `explode` | `explode()` |
| 升級、收藏冊面板 | `open`／`close` | 自動（`.sheet`） |
| 大獎畫面 | `reward` | map：`".win":"appear:reward"` |

#### `d-snooze` 棉被膽小鬼 — `party`（0.45）

| 時刻 | 聲音 | 怎麼掛 |
|---|---|---|
| 開房、加入、準備 | `confirm` | 自動（建議把 `#bNew`、`#bJoin` 加 `data-primary`） |
| 有人進房 | `pop` | `applyLobby()` 人數變多時 |
| 倒數每一秒 | `countdown`，最後一秒 `pitch:12` | `tick()` |
| 選「再睡」／「起床」 | `blanket-rustle`／`zipper` | `pick(stay)` |
| 揭曉 | `card` | `onReveal()` |
| 媽媽越來越近 | `mom-footsteps`，並 `intensity(0.45 + 風險×0.5)` | `onReveal()` 裡依回合風險 |
| 被媽媽抓到 | `door` 接 `lose` | `onReveal()` 的被抓分支 |
| 安全起床拿到分數 | `coins` | `onRoundEnd()` |
| 整場結束 | 自己贏 `win`、其他 `success` | `onGameEnd()` |

#### `d-maple` 棉被之谷 — `action`（0.5），橫式

喇叭按鈕：slug 表預設 `top-right:44`（「暫停」正下方）；HUD 在 canvas 裡，自動選位看不到。

| 時刻 | 聲音 | 怎麼掛 |
|---|---|---|
| 跳／落地 | `jump`／`land` | `move()` 起跳和著地的地方 |
| 打 | `swoosh`，打中 `hit`（爆擊 `crit`） | `swing()`、`hitMob()` |
| 丟枕頭 | `shoot`，命中 `pillow-thump` | `throwPillow()`、`hitMob()` |
| 滾滾被 | `slide` | `roll()` |
| 喝奶 | `heal` | `drinkMilk()` |
| 怪倒下 | `pop`；連殺用 `combo`（step = 2 秒內第幾隻） | `killMob()` |
| 撿到東西 | `pickup` | `collect()` |
| 自己受傷 | `thud` | `hurt()` |
| 魔王關 | 進場 `boss-appear` 並 `boss(true)`；倒下 `boss-down` 並 `boss(false)` | `startStage()`（`.st.boss` 那幾關）、`killMob()` |
| 過關／失敗 | `win`／`lose` | `win()`、`lose()` |

#### `d-sort` 棉被分類王 — `puzzle`（0.35）

| 時刻 | 聲音 | 怎麼掛 |
|---|---|---|
| 點抽屜拿起一疊 | `pop` | `tap()` 選取時；map 先把 `.dr` 設 `off` |
| 放下 | `drop`，`pitch` = 這一疊幾隻 | `move()` |
| 放不下去 | `deny` | `shakeAt()` |
| 湊滿一格 | `success`；同一關第 n 格用 `combo`（step = n） | `move()` 裡檢查完成的地方 |
| 上一步／重來 | `swoosh` | map：`"#undoBtn":"swoosh","#resetBtn":"swoosh"` |
| 加抽屜 | `powerup` | map：`"#addBtn":"powerup"` |
| 過關 | `win` | `win()` |

#### `d-doku` 棉被數獨 — `puzzle`（0.25）

| 時刻 | 聲音 | 怎麼掛 |
|---|---|---|
| 選格子 | `tick` | `tap()`；棋盤格不是 button 的話寫在程式裡 |
| 填數字（對） | `drop` | `place()` |
| 填錯 | `error` | `shake()` |
| 筆記、擦掉 | `tick`／`swoosh` | map：`"#tNote":"tick","#tErase":"swoosh","#tUndo":"swoosh"` |
| 提示 | `magnet` | `hint()` |
| 完成一排／一列／一區 | `combo`（step = 這一步完成幾條 + 已完成的條數，封頂 8） | `finishCheck()` |
| 完成整題 | `win` | `showWin()` |
| 想太久 | `clock`（60 秒沒動一次就好） | 自己的計時器；或 `data-idle="clock:60"` |

#### `d-run` 棉被跑酷 — `action`（0.6）

| 時刻 | 聲音 | 怎麼掛 |
|---|---|---|
| 換道 | `swoosh`（`volume:.6`） | `cmd()` 左右 |
| 跳／趴 | `jump`／`slide` | `cmd()` 上下 |
| 撿到東西 | `pickup`；連續撿用 `combo` | `handleEvents()` |
| 擦過障礙 | `tick` | `handleEvents()` |
| 撞到 | `thud` | `collide()` |
| 媽媽的手逼近 | `mom-footsteps`，`intensity` 隨距離升到 1 | `step()` 裡追逐狀態改變時 |
| 被抓到 | `lose` | `finish()` |
| 速度升一級 | `intensity(0.6 + 級數×0.08)` | `speedAt()` 改變時 |
| 新紀錄 | `win` | `showEnd()` |
| 買升級 | `coin`／買不起 `deny` | `renderShop()` 的按鈕；`deny` 自動 |

#### `d-army` 棉被大軍 — `action`（0.55）

| 時刻 | 聲音 | 怎麼掛 |
|---|---|---|
| 穿過加人的門 | `powerup`，`pitch` 照加的人數 | `applyGate()` 好門 |
| 穿過扣人的門 | `error` | `applyGate()` 壞門 |
| 射擊 | `shoot`（`volume:.5`，內建限流） | `moveBullets()` 發射處 |
| 敵人倒下 | `pop` | `enemyLeft()`／擊殺處 |
| 魔王出現 | `boss-appear`，`boss(true)` | `bossParams()` 開打時 |
| 魔王扣血 | `hit`，最後一段血 `crit` | `bossDamage()` |
| 魔王倒下 | `boss-down`，`boss(false)` | `win()` |
| 全滅 | `lose` | `showEnd()` |
| 買升級 | `coin` | `onBuy()` |

#### `d-ludo` 棉被飛行棋 — `party`（0.5）

| 時刻 | 聲音 | 怎麼掛 |
|---|---|---|
| 擲骰 | `dice`；map 把 `#dice` 設 `off` | `doRoll()` |
| 擲到六 | `success` | `doRoll()` |
| 棋子走一格 | `drop`，`pitch` 每格 +1（封頂 +7） | `hop()` |
| 出門 | `zipper` | `execMove()` 從床位出來 |
| 踩到別人 | `pillow-thump` 接 `yawn`（被送回去的那隻） | `execMove()` |
| 回到被窩 | `levelup` | `execMove()` 進終點 |
| 輪到真人 | `toast` | `endTurn()` → 下一個是人的時候 |
| 贏／輸 | `win`／`lose` | `showEnd()` |

#### `d-war` 棉被保衛戰 — `action`（0.45），橫式，**已有自己的音效**

現在：自己的 `play('spawn'|'hit'|'pop'|'thud'|'whoosh'|'deep')` 加「聲音：開」。加上那一行就有音樂、設定、共存。之後收斂時：

| 自己的 | 換成 | 另外建議加 |
|---|---|---|
| `spawn` | `pop` | 睡意不夠 `deny` |
| `hit` | `hit` | 兵倒下 `thud`（已有） |
| `pop` | `pickup` | 「再睡 9 分」大招：`yawn` 接 `explode` |
| `thud` | `pillow-thump` | 門被打：`door` |
| `whoosh` | `swoosh` | 魔王：`boss-appear`＋`boss(true)`／`boss-down`＋`boss(false)` |
| `deep`（睡更沉） | `powerup` | 過關 `win`、床被掀 `lose`；最後 20% 血 `intensity(1)` |

#### `duvet-alarm` 棉被擋鬧鐘 — `bouncy`（0.55），**已有自己的音效**

現在：`blip('tapOne'|'miss'|'quiet'|'wake'|'noon'|'meow')` 加右上的靜音鈕（收斂時請拿掉，改放 `data-sound-slot`）。

| 自己的 | 換成 | 另外建議加 |
|---|---|---|
| `tapOne`（按掉） | `combo`（step = 連擊數） | 鬧鐘出現 `alarm`、公雞 `rooster`、手機 `phone-buzz`（`volume:.6`，同時最多一個） |
| `miss` | `error` | 清醒度超過七成 `intensity(1)` |
| `quiet` | `success` | 撐到中午 `win` |
| `wake`（牠醒了） | `lose` | 一局開始 `yawn` |
| `meow` | 留著（貓） | |

#### `d-block` 棉被方塊 — `puzzle`（0.4），**已有自己的音效**

| 自己的 | 換成 | 另外建議加 |
|---|---|---|
| `place` | `drop` | 拿起 `pop` |
| `clear` | `combo`（step = 這一下消幾排 + 連續第幾手） | 一次三排以上再加 `zipper`（「縫好」） |
| `err` | `deny` | 沒地方放 `lose`；關卡過了 `win` |
| `item`（復原、換一組） | `swoosh` | 無盡模式 `intensity` 隨睡意條升 |

#### `d-jam` 棉被塞車 — `puzzle`（0.4），**已有自己的音效**

| 自己的 | 換成 | 另外建議加 |
|---|---|---|
| `tap`（點一隻走出去） | `bounce` | 坐上板凳 `drop` |
| `err`（被擋住） | `deny` | 板凳剩一格 `clock`、`intensity(.8)` |
| `go`（三隻開走） | `combo`（step = 這關第幾台車）接 `slide` | 用道具 `powerup` |
| `win`／`fail` | `win`／`lose`（「全體睡回去」可以再加 `snore`） | |

#### `d-flow` 棉被輸送帶 — `puzzle`（0.35），**已有自己的音效**

| 自己的 | 換成 | 另外建議加 |
|---|---|---|
| `tap`（送上輸送帶） | `pop` | 每拆一格 `tick`，`pitch` 隨這顆線團已拆的格數上升 |
| `unpick` | `zipper`（`volume:.6`） | 一顆線團拆完 `success` |
| `tray`（進托盤） | `drop` | 托盤剩一格 `clock`、`intensity(.8)` |
| `err` | `deny` | 過關 `win`、托盤滿 `lose` |

#### `d-agent` 棉被特工 — `action`（0.6）

| 時刻 | 聲音 | 怎麼掛 |
|---|---|---|
| 自動攻擊 | `shoot`（丟枕頭）、`swoosh`（甩拖鞋），`volume:.4`；內建限流，照叫就好 | 模擬裡各武器發射處 |
| 敵人倒下 | `pop`（`volume:.6`） | 擊殺處 |
| 撿經驗 | `pickup`，`pitch` 隨連撿數上升（封頂 +12） | 撿拾處 |
| 升級三選一 | 出現 `levelup`；選了 `confirm` | `showChoices()`、`choose()` |
| 菁英怪 | `alarm` | `eliteAlive()` 由 false 變 true |
| 魔王 | `boss-appear`＋`boss(true)`／`boss-down`＋`boss(false)` | 波次表的魔王波 |
| 受傷 | `thud`，並 `navigator.vibrate` 照舊 | 扣血處 |
| 磁鐵、冰凍、炸彈道具 | `magnet`／`freeze`／`explode` | 道具生效處 |
| 過關／倒下 | `win`／`lose` | `finish()` |
| 波數 | `intensity(0.5 + 進度×0.4)` | `updateHud()` |

### 11.7 上線前自己檢查

1. 開 `/sound-test.html`，每個音效、每首音樂聽一次（這一步要人來，做這套系統的 AI 聽不到）。
2. 第一次點畫面之後才有聲音；切到別的 App 再回來，音樂會接著播。
3. 設定面板：關音效、關音樂、全部靜音各試一次；換一款遊戲設定還在。
4. 畫面上只有導覽列那一顆喇叭；按「全部靜音」之後遊戲自己的音效也沒聲音。
5. iPhone 實機：靜音鍵打開時應該沒聲音（這是故意的）。

## 12. 開始畫面上的介紹和五秒倒數：`/intro.js`

首頁的圖示點下去**直接進遊戲**，不再跳出說明卡。說明卡原本的內容改放在每一款自己的開始畫面上，由 `/intro.js` 畫，伺服器自動插入，**遊戲作者不用改任何東西**。

### 遊戲要做到的（新遊戲照做就會自動有）

開始畫面上同時有兩顆真的按鈕（`<button>`、`<a>` 或 `role="button"`，不是畫在 canvas 裡的）：

- 一顆的字裡有「**新手教學**」；
- 一顆的字以「**直接開始**」「**繼續**」「**接著**」「**開始新的一輪**」或「**無盡滾**」開頭（玩過的人請寫「繼續玩」，程式靠這個認出老玩家）。

兩顆都看得到、按得到，就會被當成開始畫面。頁面打開 6 秒內找不到這兩顆，`intro.js` 什麼都不做（不畫、不倒數、不報錯）。

### 介紹

- 內容來自 `games.json`：`tags`（和 `rank` 一樣的不重複）、`desc`、`rankAll`、`rankNote`、`hold`。伺服器寫在標籤的 `data-info` 裡，頁面不用再抓檔案，離線版也看得到。改了 `games.json` 約 5 分鐘內生效，ETag 會跟著變。
- 位置：那組按鈕的正上方。想換地方：`"intro": { "before": "#某個元素" }`（插在它前面）。
- 開始畫面自己沒有插圖的遊戲寫 `"icon": true`，介紹裡會放遊戲圖示。
- **不會把遊戲的東西擠掉**：先量好沒有介紹時畫面上看得到的按鈕、標題、文字、插圖，再從「全部寫出來」試起；有任何一樣超出畫面、被壓扁、被蓋住或讓容器變成要捲，就收短一級（補充和拿法 → 排行 → 說明剩一行 → 只剩標籤 → 只剩一行字）。收起來的都在「更多」裡，打開後兩顆大按鈕仍然按得到。
- 橫式遊戲把根節點轉 90 度也可以。

### 倒數

- 開始畫面出現後五秒沒有人碰，就替玩家按下去：第一次來的人按「新手教學」，玩過的人按「繼續玩／直接開始玩」。按鈕右邊有倒數的數字，底色慢慢流掉。
- 「玩過」：這台裝置的旗標 `suising-start:<slug>`（和 `start.js` 同一個 key），或按鈕已經寫成「繼續…」，或存檔裡有進度。存檔 key 用 `account.js` 那一行的 `data-keys`；沒有的話用 `suising-<slug>-save-v1`；名字不一樣的寫 `"save": "你的 key"`。
- 碰了別的地方、按鍵盤、滾輪、有面板蓋上來 → 取消，這一頁不會再倒數。分頁在背景時暫停。帶著網址參數或 `#…` 進來的（邀請連結、分享碼）不倒數。
- 自動按的那一下會依序送 `pointerdown`、`pointerup`、`click`，和真的手指一樣，所以聽哪一種都可以。**那一下不是使用者手勢**：聲音、全螢幕、動作感應的權限要等玩家真的碰一下才拿得到。聲音 `intro.js` 會在玩家第一次碰畫面時幫忙叫醒；教學的時間請不要只靠 `AudioContext.currentTime`（被擋的時候它會停在 0）。
- 不要倒數：`"intro": { "countdown": false }`。**遊戲自己已經有倒數**：在開始卡片的根元素加 `data-autostart="own"`，`intro.js` 只放介紹、不倒數。

目前線上寫了 `intro` 的：`d-army`、`d-run`、`d-zone`、`d-lane`、`d-maker`、`d-maple`、`d-kick`、`d-ludo`（`icon`）、`duvet-alarm`、`d-war`（`icon`＋`save`）、`duvet-coin`、`d-snooze`（`save`）。
