# 推幣機平行開發規則

推幣機是單一檔案 `public/duvet-coin/index.html`，多組同時改會互相蓋掉。平行開發照這幾條：

1. **基準版**：一律從 commit `7dfe197` 的 `public/duvet-coin/index.html`（sha256 `1e74d4b9…`，322,492 bytes）開始，不要從線上更新的版本開始。
2. **交付方式**：交一份對基準版的 unified diff（`git diff --no-index` 即可）加上改完的完整檔，不要直接部署推幣機。由「遊戲」對話用三方合併把各組的修改併在一起、重跑全部測試後再送部署。
3. **新程式集中放**：新功能的 CSS、HTML、JS 各放在一個有明顯起訖註解的區塊（例如 `/* ==== GOALS begin ==== */ … /* ==== GOALS end ==== */`），盡量放在既有程式的最後面。
4. **少碰共用位置**：存檔預設值、載入修復、每幀更新、投幣與收穫的進入點這些地方，每處只加一行呼叫（例如 `GOALS.onCollect(n, type)`），並在報告列出你碰了哪幾行。不要重排、不要改名、不要順手整理別人的程式。
5. **存檔**：鍵 `blanket-pusher-save-v1` 不變；新欄位放在自己的一個物件底下（例如 `S.goals`、`S.daily`），有預設值，舊存檔讀得進來，壞資料回預設。
6. **畫面**：所有訊息走既有的 `notify()` 訊息帶；不得蓋住檯面、睡著的人或棉被的臉；見 `LAYOUT-PLAN.md`。
7. **聲音**：用既有的材質與主匯流排，見 `SOUND-REPORT.md`。
8. **禁用字串**（註解也算）：fetch( XMLHttpRequest WebSocket sendBeacon eval( new Function document.cookie <iframe import( alert( confirm( prompt( prefers-reduced。外部網域不變。動畫一律播放。玩家文字不提其他遊戲，不出現「再五分鐘／再睡5分鐘」。
9. **報告**：改了什麼、碰到的共用位置、新存檔欄位、測試與結果、已知問題、沒驗證的項目。
