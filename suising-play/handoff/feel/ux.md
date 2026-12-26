# 介面與開始畫面：研究、規則、盤點（UI/UX 組）

對應擁有者的第 3 個要求：「框線太多虛線這個要怎麼調整？」「需要登入畫面沒有登入畫面，讓大家可以選擇新手教學關卡或者是直接開始玩」。

- 做好的東西在 `/tmp/claude-0/s/265808703128/scratchpad/ux-build/`（沒有改 repo）：`public/start.js`（新）、`public/duvet/index.html`、`public/account.js`、`public/index.html`、`GAMES.md`（多了第 8、9 節）、`tests/`、`shots/`。
- 這份文件的圖在 `/tmp/claude-0/s/265808703128/scratchpad/feel/ux/`。

## 0. 結論（先講）

1. **虛線收斂成一條規則**：針腳只給「縫出來的東西」（棉被怪、場景裡的東西、圖示），外加每個畫面最多一圈場景外框。會按的東西一律 2px 實線＋平的底影；卡片不畫框；標籤用淡色底；淡色虛線只表示「還沒有」。棉被點點樂的遊玩畫面從 21 個虛線元件降到 1 圈外框＋場景裡的針腳（＋1 個淡色的鎖住列）。
2. **開始畫面做成共用的一行 `/start.js`**，跟 `account.js` 同一種接法。第一次來：「新手教學」（主要）＋「直接開始玩」；玩過的人：「繼續玩」（主要）＋「新手教學」。登入按鈕就在右上角。
3. **教學兩種**：不用寫程式的步驟 JSON（可以打亮畫面上的東西、可以要求玩家真的點下去），或遊戲自己帶教學關、說明卡交給 `start.js` 畫。棉被點點樂是後者的參考實作（六張卡，約 30 秒）。
4. 盤點時發現：線上 15 款裡有 11 款**已經各自做了**「新手教學／直接開始玩」的卡片，但長相、按鈕順序、哪一顆是主要按鈕都不一樣；4 款（`duvet`、`duvet-coin`、`d-agent`、`d-snooze`）完全沒有。所以需要的是統一，不只是補上。

## 1. 盤點：線上每一款的虛線數量

做法：用 Playwright（直式 390×780、橫式 844×390，觸控）開 https://play.suising.com/games.json 裡的每一款，各拍第一個畫面和按一次之後的畫面；用程式數「畫面上看得到、邊框或輪廓是 dashed 的 HTML 元素，以及有 stroke-dasharray 的 SVG 線條」，依大小和標籤分類。**畫在 canvas 裡的虛線數不到**（`d-maple`、`d-run`、`d-army`、`duvet-coin` 的檯面等），數字是下限。總覽圖：`ux/sheet-a.png`、`ux/sheet-b.png`。腳本：`ux-build/tests/audit.mjs`，原始數字：`ux/audit.json`。

| 遊戲 | 第一個畫面的虛線 | 第二個畫面的虛線 | 自己的開始卡 | 備註 | 截圖 |
|---|---|---|---|---|---|
| 首頁  | **3**（小圖示 3） | **8**（按鈕 2、標籤 3、小圖示 3） | — | 第二張是點圖示後的說明卡 | `ux/home-1-first.png` `ux/home-2-play.png` |
| duvet 棉被怪養成 | **21**（按鈕 4、分頁 2、標籤 1、進度條 1、卡片／列 4、小圖示 8、角色場景 1） | **21**（按鈕 4、分頁 2、標籤 1、進度條 1、卡片／列 4、小圖示 8、角色場景 1） | 沒有 |  | `ux/duvet-1-first.png` `ux/duvet-2-play.png` |
| duvet-coin 棉被推幣機 | **12**（按鈕 3、標籤 5、卡片／列 3、小圖示 1） | **22**（按鈕 8、標籤 5、卡片／列 7、外框／面板 1、小圖示 1） | 沒有 | 第二張是升級面板 | `ux/duvet-coin-1-first.png` `ux/duvet-coin-2-play.png` |
| d-agent 棉被特工 | **20**（按鈕 5、標籤 1、卡片／列 13、外框／面板 1） | — | 沒有（直接是關卡表） | 第二張沒拍到遊玩（腳本按到「回遊樂場」），只算第一張 | `ux/d-agent-1-first.png` `ux/d-agent-2-play.png` |
| d-snooze 棉被膽小鬼 | **6**（按鈕 1、標籤 1、卡片／列 3、小圖示 1） | **12**（按鈕 6、標籤 1、卡片／列 3、小圖示 2） | 沒有（直接是大廳） | 第二張是自己練習的對局 | `ux/d-snooze-1-first.png` `ux/d-snooze-2-play.png` |
| d-maple 棉被之谷 | **1**（卡片／列 1） | **0** | 有（新手教學／直接開始玩） | 遊玩畫面在 canvas 裡，平台虛線數不到 | `ux/d-maple-1-first.png` `ux/d-maple-2-play.png` |
| d-sort 棉被分類王 | **1**（外框／面板 1） | **2**（按鈕 1、外框／面板 1） | 有（新手教學／直接開始玩） |  | `ux/d-sort-1-first.png` `ux/d-sort-2-play.png` |
| d-doku 棉被數獨 | **2**（外框／面板 2） | **1**（外框／面板 1） | 有（新手教學／直接開始玩） |  | `ux/d-doku-1-first.png` `ux/d-doku-2-play.png` |
| d-run 棉被跑酷 | **1**（外框／面板 1） | **1**（外框／面板 1） | 有（新手教學／直接開始玩） |  | `ux/d-run-1-first.png` `ux/d-run-2-play.png` |
| d-army 棉被大軍 | **1**（外框／面板 1） | **1**（外框／面板 1） | 有（新手教學／直接開始玩） |  | `ux/d-army-1-first.png` `ux/d-army-2-play.png` |
| d-ludo 棉被飛行棋 | **3**（外框／面板 1、小圖示 1、角色場景 1） | **2**（小圖示 1、角色場景 1） | 有（新手教學／直接開始玩） |  | `ux/d-ludo-1-first.png` `ux/d-ludo-2-play.png` |
| d-war 棉被保衛戰 | **3**（按鈕 1、卡片／列 1、外框／面板 1） | **3**（按鈕 1、卡片／列 1、外框／面板 1） | 有（新手教學／直接開始玩） | 第二張是關卡選擇卡 | `ux/d-war-1-first.png` `ux/d-war-2-play.png` |
| duvet-alarm 棉被擋鬧鐘 | **3**（外框／面板 2、小圖示 1） | **4**（外框／面板 1、小圖示 3） | 有（新手教學／直接開始玩） |  | `ux/duvet-alarm-1-first.png` `ux/duvet-alarm-2-play.png` |
| d-block 棉被方塊 | **10**（標籤 7、外框／面板 2、小圖示 1） | **9**（標籤 7、外框／面板 2） | 有（新手教學／直接開始玩） | 第二張是關卡選單 | `ux/d-block-1-first.png` `ux/d-block-2-play.png` |
| d-jam 棉被塞車 | **0** | **0** | 有（新手教學／直接開始玩） | 第二張是關卡選單 | `ux/d-jam-1-first.png` `ux/d-jam-2-play.png` |
| d-flow 棉被輸送帶 | **0** | **0** | 有（新手教學／直接開始玩） | 第二張是關卡選單 | `ux/d-flow-1-first.png` `ux/d-flow-2-play.png` |

看得出來的事：

- **問題集中在四款**：`duvet`（21）、`duvet-coin`（12→22）、`d-agent`（20）、`d-snooze`（6→12）。這四款是最早的做法：每一張卡、每一顆按鈕、每一個標籤都是 2px 虛線。`d-block` 是頂列一排小虛線框。
- **後來做的幾款已經自己收斂了**：按鈕是實線＋底影，虛線只剩場景外框和開始卡外框。這次定的規則就是把這個已經出現的做法寫成條文，讓舊的四款跟上。
- 開始卡 11 款有、4 款沒有；有的那 11 款裡，「新手教學」有時是粉紅主要按鈕（`d-sort`、`d-war`、`duvet-alarm`、`d-ludo`、`d-flow`）、有時是黃色（`d-run`、`d-block`、`d-jam`）、有時反過來讓「直接開始玩」當主要（`d-doku`、`d-army`、`d-maple`）。沒有一款有「玩過的人」的版本，也沒有一款在開始卡上放登入。
- 順便看到兩個違反全站規則的地方（不是這一組的範圍，記在這裡）：`d-snooze` 畫面上的標題還是「再睡五分鐘」；`d-maple` 開始卡上寫著「玩法類型同《…》」點名了原作。

## 2. 研究：框線

**有來源的：**

- 「需要分開兩個東西時，先不要急著畫框線」，改用底影、不同的底色、或多留一點間距。出處：Refactoring UI 的 "Use fewer borders"（https://refactoringui.com/ 、https://medium.com/refactoring-ui/7-practical-tips-for-cheating-at-design-40c736799886 ）。
- 容器的框線和底色如果太搶眼，會把注意力從內容搶走、讓畫面變亂。出處：Shopify Polaris, Creating depth（https://polaris.shopify.com/design/depth/creating-depth ）。
- 在介面慣例裡，**虛線代表「還沒完成／可以放東西進來」**：空位、拖放區、佔位。出處：Adobe 設計部落格 "Different Strokes"（https://blog.adobe.com/en/publish/2018/08/07/different-strokes-best-practices-for-designing-dashed-and-dotted-lines ）；Zendesk Garden 的拖放規範（https://garden.zendesk.com/patterns/drag-and-drop ）。所以按鈕用虛線，其實是在跟玩家說「這裡是空的」。這一點（按鈕不該用虛線）是我從上面的慣例推出來的，沒有找到直接這樣寫的來源。
- 手機畫面小，多餘的元素很快就會讓人不知道看哪裡；最重要的資訊要先被看到。出處：Roblox 的 UI/UX 設計指南（https://create.roblox.com/docs/production/game-design/ui-ux-design ）。
- 遊戲裡的輪廓線是有功能的（標出可以互動的東西），不是裝飾。出處：UX Collective, "5 videogame UI staples"（https://uxdesign.cc/5-videogame-ui-staples-and-how-to-use-them-2646ab3f9d09 ）。
- 毛線／手作風的遊戲把材質做在**角色和世界**上。出處：Iwata Asks《毛線卡比》訪談談的是「用毛線的質感做出柔軟溫暖的角色」（https://iwataasks.nintendo.com/interviews/wii/kirbysepicyarn/0/1/ ）。**沒有找到**談選單、按鈕怎麼處理針腳的訪談。

**憑既有知識、沒有來源的：**

- 一個裝飾主題同時用在三種以上的角色（外框、按鈕、標籤、圖示……）就不再是「特色」，而是底噪；常見的做法是把它限制在一到兩個角色上。
- 休閒手遊的按鈕普遍是「實心底色＋下緣一條較深的邊」，按下去往下沉，這是「可以按」最便宜也最清楚的訊號。
- 2px、7 對 6.5 的虛線，在 36px 以下的圖示和 10px 高的進度條上只剩三四段，看起來像壞掉的線。

**所以這樣定：**

| 元件 | 以前 | 現在 |
|---|---|---|
| 棉被怪、場景裡的東西、首頁圖示 | 針腳 | **不變**（這才是針腳該在的地方） |
| 場景／棋盤外框 | 2.5px 虛線 | **保留，每個畫面最多一圈** |
| 主要按鈕 | 黃底 2px 虛線 | 黃底、2px 實線、`0 4px 0` 深色底影；一個畫面一顆 |
| 次要按鈕 | 補丁底 2px 虛線 | 補丁底、2px 實線、`0 3px 0` 淡色底影 |
| 卡片、清單列、面板裡的區塊 | 2px 虛線 | 不畫框，補丁底＋`0 2px 0` 很淡的底影 |
| 標籤、狀態 | 2px 虛線膠囊 | 淡色底（或暖黃底），不畫框 |
| 分頁 | 三顆虛線膠囊 | 一條淡色軌道，選到的填滿深色 |
| 進度條 | 虛線框 | 不畫框，淡色軌道＋深粉紅 |
| 底部面板 | 布色、裡面的區塊是虛線 | 布色、頂緣一條淡底影，裡面照上面的規則 |
| 提示（toast） | 深色底，可點的加黃色虛線 | 深色底，可點的加黃色實線 |
| 鎖住的、還沒有的 | 整塊半透明 | **淡色虛線**（唯一還用虛線表示意思的地方），一個畫面一兩個 |
| 36px 以下的小圖示 | 虛線描邊 | 2px 實線描邊 |

可以照抄的 CSS 在 `ux-build/GAMES.md` 第 9 節。

**前後對照：**

- 元件對照（自己畫的對照頁，`ux-build/shots/components.html`）：`ux/before-after-components.png`
- 實際畫面對照（棉被點點樂遊玩／圖鑑、帳號面板、首頁說明卡；左邊是 repo 現在的版本，右邊是改過的）：`ux/before-after-screens.png`

改完之後用同一支程式數：棉被點點樂遊玩畫面的 HTML 虛線框從 **12 個降到 1 個**（場景外框），小圖示的虛線 8 個降到 0；另外有 1 個淡色的鎖住列。首頁、首頁說明卡、帳號面板降到 **0**。

## 3. 研究：開始畫面與新手教學

**有來源的：**

- Apple《Onboarding for Games》（https://developer.apple.com/app-store/onboarding-for-games/ ）：一次教一步、用短而清楚的指示；讓玩家有事做、盡快自己玩；可以給「跳過」；用**問的**而不是強迫（舉的例子是一開始問要不要解說規則，一顆開始教學、一顆晚點再說）；要有之後能重看的地方；跟眼前目標無關的事（評分、通知）等教完再說；多個短教學放在需要的時候，比開頭一次講完好。它也提醒新玩家一打開不要先看到一堆 splash、選單、條款。
- Nielsen Norman Group 對 70 位使用者的研究（https://www.nngroup.com/articles/mobile-tutorials/ ）：看了教學的人完成率（91%）沒有比跳過的人（94%）高，反而覺得比較難（4.92 對 5.49，滿分 7）；很多人第一次就跳過教學。建議：簡單的東西不要做教學，要做就做在情境裡。（這是工具類 App 的研究，不是遊戲。）
- 互動式教學（做過一次）比文字說明記得住。出處：Smashing Magazine "Rethinking Mobile Tutorials"（https://www.smashingmagazine.com/2014/04/rethinking-mobile-tutorials-which-patterns-really-work/ ）、PocketGamer.biz 的 FTUE 文章（https://www.pocketgamer.biz/first-impressions-count-creating-the-ultimate-first-time-user-experience ）。

**憑既有知識：** 休閒手遊的標題畫面通常就是標誌、一顆很大的開始按鈕、角落的帳號／設定；回來的玩家看到的是「繼續」。超休閒遊戲常常連標題畫面都沒有，第一關就是教學。

**跟擁有者要求之間的取捨：** Apple 說不要讓選單擋在遊戲前面，擁有者明確要一張可以選「新手教學／直接開始玩」的畫面。兩邊都顧到的做法：

- 開始畫面**只有一下**就進遊戲，沒有載入、沒有動畫要等，遊戲在底下已經準備好。
- 教學是**問的**：第一次來的人「新手教學」是主要按鈕、標明大約幾秒，「直接開始玩」一樣大、就在下面。
- 玩過的人（有旗標，或瀏覽器裡已經有這款的存檔）主要按鈕變成「繼續玩」，「新手教學」縮成次要，之後隨時能重看。
- 登入放在右上角一顆小按鈕，不擋路、不強迫（名額有限、不登入也能玩，所以不該是一道門）。
- 邀請連結（多人遊戲的房號）可以設定成不顯示開始畫面。

**教學本身的規定：** 4 到 6 步、45 秒以內；能讓玩家動手就不要只給字；一步一句、最多兩行；每一步都能跳過；在真的遊戲畫面上做、做出來的進度算數；選「直接開始玩」的人完全不會被教學打擾，所以第一關本身要簡單。

## 4. 做了什麼

### `public/start.js`（約 33 KB，沒有相依，自己插入 CSS）

一行接上：`<script src="/start.js" data-game="slug" data-title="…" data-tagline="…" data-icon="/icons/slug.svg" data-tutorial="#tutorial-data"></script>`。完整的屬性、事件、JSON 格式寫在 `ux-build/GAMES.md` 第 8 節。重點：

- 開始畫面：回首頁、登入按鈕（讀 `SuisingAccount`，account.js 晚載入也等得到）、圖示、名稱、一句話、兩顆按鈕、一行小字。直式 360–430、橫式 667–932 都排得下，左右 16px。
- 選了之後發 `suising:start`，`detail` 是 `{game, mode:'tutorial'|'play', first}`；`window.SuisingStart = { mode, first, ready, show(), tutorial(), say(), done(), isOpen(), inTutorial() }`。
- 蓋著的時候：底下收不到點擊和按鍵（畫面本身蓋住，另外在 window 的 capture 階段再擋一層）、Tab 只在畫面裡繞、Esc 沒作用；`#sa-home` 和 `.sa-float` 先藏起來；z-index 45，在帳號面板（50）下面、浮動按鈕（40）上面。
- 防放大只掛在自己身上（多指、350ms 連點、dblclick），不在 `document` 上重複；另外把自己身上的 `touchend` 攔下來，免得遊戲那層「350ms 內第二下就擋掉」把按鈕的點擊吃掉。
- 教學層：四塊透明擋板圍出一個洞，洞外點不到；洞的位置每一格重新量（遊戲重畫、清單捲動都跟得上，被清單裁掉的部分不開洞）；說明卡自動放在洞的下面、上面或旁邊；找不到目標時退回一般的「下一步」。
- 只寫 `suising-start:<slug>` 這個 key。

### 棉被點點樂（`public/duvet/index.html`）

- 接上 `start.js`（`data-tutorial="game"`、`data-save="blanket-monster-save-v1"`）。
- 互動教學 `runTutorial()`：①戳 5 下（卡片會倒數）②看賴床能量 ③買第一個「打哈欠」④看進化進度 ⑤按貪睡鍵 ⑥結束。真的新手戳 5 下只有 5 點、買不起 15 點的打哈欠，差額由棉被怪「先墊」（只限還沒買過、累積不到 200 的存檔，重看教學不會再拿）。教學中不跳隨機事件。
- 開始畫面蓋著時主迴圈暫停；「你不在的時候我長了多少」那句話等進遊戲才講。
- 整個介面照新規則改過（分頁、進度條、清單列、購買鈕、圖鑑和成就卡、事件卡、對話框、貪睡鍵、小圖示）。
- **沒有動**：存檔 key 和格式、`SuisingGame` 的接法、禮物、數值、文案。

### `account.js`、首頁

- `account.js`：帳號按鈕、首頁按鈕、面板裡的區塊和按鈕、首頁帳號卡、可點的提示，全部照新規則；另外把 `suising-start:` 加進「自己的 key，不當成遊戲存檔」的清單（免得 `data-keys="suising-*"` 這種寫法把它同步上去）。同步邏輯一行沒動。
- 首頁：說明卡的標籤改淡色底，「返回／開始玩」改實線＋底影。

## 5. 測試

`cd ux-build && node --no-warnings tests/start.test.mjs`（用 repo 的 `devserver.mjs` 跑同一支 worker，Playwright 觸控模擬）。**19 項全過**，結果在 `ux-build/tests/last-run.txt`，截圖在 `ux-build/shots/`（狀態總覽：`ux/start-states.png`）：

- 第一次進來：開始畫面在最上面、新手教學是主要按鈕；點底下場景的位置遊戲收不到；Esc 沒作用；Tab 繞不出去；首頁按鈕藏著；還沒發事件。
- 「直接開始玩」發 `{mode:'play', first:true}`；重新整理後變「繼續玩」、`first:false`；只有舊存檔沒有旗標的人也算玩過，存檔欄位沒變。
- 棉被點點樂互動教學六步走完（自動操作約 6 秒；人來做估 25–35 秒）、中途跳過、之後再叫一次。
- 投影片教學：純文字、只看的打亮、要求點擊的打亮（`pointerdown` 型和 `click` 型各一），洞外點不到。
- 遊戲的 350ms 防放大吃不掉開始畫面的按鈕；鍵盤不會漏到遊戲；`?start=`、`data-skip-if`、`SuisingStart.show()`。
- 和 `account.js`：登入按鈕出現、面板疊在開始畫面上、Esc 只關面板、用假憑證登入後按鈕變「已保存 · 名字」、進遊戲後首頁按鈕回來。
- 六種尺寸（360×640、390×780、430×932、667×375、844×390、932×430）的開始畫面（第一次／玩過）和教學卡都不溢出、頁面不能捲、左右至少 16px、按鈕至少 48px 高；棉被點點樂的購買鈕和貪睡鍵在每個直式尺寸都沒被說明卡蓋住。
- 框線：棉被點點樂遊玩畫面 HTML 虛線框剩 1；首頁、說明卡、帳號面板 0。

repo 原本的測試（`test.sh`）沒有拿改過的 `account.js` 去跑：見第 6 節。

## 6. 沒驗證的、要注意的

- **iPhone Safari 實機沒測過**（這裡只有 Chromium 的觸控模擬）。要上線前在實機確認：開始畫面上連點不會放大；教學的洞裡點得到東西；`100vh`／安全區在有瀏海的機型上沒有被切到；`200vmax` 的暗幕陰影在舊機型上不會卡。
- repo 的 `test.sh`（API、同步引擎、e2e）沒有對改過的 `account.js` 重跑；我只改了 CSS 字串和一個正規表達式（`OWN_KEYS` 多了 `start`），但合併前應該跑一次。e2e 裡如果有檢查 `.sa-card` 的虛線或按鈕尺寸的斷言，可能要跟著改。
- `start.js` 要放在 `public/` 根目錄，屬於「共用檔案」：依 `GAMES.md` 第 1 節，這種檔案要由管網站的那個對話放上去。CSP 不用改（同源 script、行內 style 已經允許）。
- 其他 14 款還沒接：每一款要（a）加那一行，（b）把自己的開始卡拿掉、改聽 `suising:start`，（c）照第 9 節改虛線。每款的一句話和要改的框列在 `GAMES.md` 第 8、9 節的表裡。那兩張表是看截圖寫的，沒有讀那些遊戲的原始碼（`feel/src/` 只有 5 款）。
- 線上的 `duvet` 現在叫「棉被怪養成」，repo 裡是「棉被點點樂」。我照 repo 和任務指定的名稱；上線時 `data-title` 要跟最後定的名字一致。
- 首頁在我的複本裡有 9 款的圖示是線條版（repo 的 `public/icons/` 只有 6 個彩色圖示，線上有 15 個），跟這次的修改無關。
- 教學時間「約 30 秒」是估的，沒有找真人測。
- 棉被點點樂原本的提示（toast，「成就解鎖：…」）出現在畫面最上方，會蓋住能量數字和首頁按鈕約 3 秒；教學第 2 步剛好會碰到。這是原本就有的行為，我沒有動它的位置；建議之後移到場景上緣。
- 盤點的虛線數量是程式數的下限（canvas 裡的數不到），`d-agent` 的遊玩畫面沒拍到。
