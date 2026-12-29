# 首頁直接進遊戲＋開始畫面介紹＋五秒倒數

## 做法
- 首頁拿掉說明卡，圖示就是普通連結。
- 新的共用程式 `/intro.js`，伺服器插在每個遊戲頁 `<head>` 的最後一支。**48 款遊戲檔都不用改。**
- 介紹的內容由伺服器寫在標籤的 `data-info` 屬性裡（不用 fetch、沒有行內 script、CSP 不用動、離線版會跟著 HTML 一起存；標籤已經算進 ETag）。
- 開始畫面用按鈕的字認（「新手教學」＋「直接開始／繼續／接著／開始新的一輪／無盡滾」），兩顆都看得到、按得到才算；認不得就什麼都不做。d-beat、d-dash、d-drop、d-guess、d-pinball 玩過之後同一個 id 的按鈕會換意思，所以不能用 id 認。

## 決定
1. 第一次來 → 新手教學；玩過的 → 繼續玩／直接開始玩（老玩家不用每次被拉進教學）。這是需求方之外的決定，請讓業主知道。
2. 「玩過」＝裝置旗標（沿用 start.js 的 `suising-start:<slug>`，account.js 本來就不同步它）、或按鈕寫成「繼續…」、或存檔裡有進度。只開過頁面、存檔是空的，仍算第一次來。自動開始之後完全沒碰過畫面的人也不算玩過。
3. 每次載入頁面只倒數一次。取消後那句話換成「不急，慢慢選。」，版面不動。
4. 網址帶參數或 #（邀請、分享碼）不倒數；utm_、fbclid 等廣告參數除外。
5. 放不下就收短（0 全部 → 5 只剩「更多」一行），標準是遊戲原本的按鈕、字、插圖一樣都不能少。直式遊戲橫著拿、連一行都放不下時介紹自己收掉（48 款裡 34 款），倒數照樣有。
6. 自動按下去不算使用者手勢，瀏覽器不准出聲。模擬這個限制時，12 款在自動開始後碰兩下，自己的音效還沒醒；其中 d-doku、d-maple、d-run、d-ludo 的程式完全沒有叫醒聲音的寫法，會整場沒有自己的音效；所以 intro.js 在玩家第一次碰畫面時幫忙叫醒，48 款都驗過。

## 每款對照表
級數＝360×640／390×844／430×932／844×390 時的收短級數（橫式才有最後一個）。t1 第一次來（內容、按鈕、自動開始教學）；t2 兩秒時點一下／按鍵取消；t3 真的玩一下再回來；t5 只有舊存檔＋秒數；t6 舊存檔在各尺寸的版面。

| # | 遊戲 | 開始畫面 | 教學鈕 | 開始鈕 | 介紹插在 | 按鈕聽 | 有進度時的開始鈕 | 級數 | t1 | t2 | t3 | t5 | t6 | 設定／備註 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | duvet | #ss-screen | #ss-tutorial | #ss-play | #ss-acts 之前 | click | 繼續玩 | 0／0／0／— | 過 | 過 | 過 | 過 | 過 | 唯一用 start.js 開始畫面的 |
| 2 | duvet-coin | #title | #goTut | #goPlay | #goTut 之前 | click | 直接開始玩 | 1／0／0／— | 過 | 過 | 過 | 過 | 過 | `{"save":"blanket-pusher-save-v1"}`；新版有 data-autostart="own"，只放介紹 |
| 3 | d-snooze | #sHome | #bTut | #bPlay | #bTut 之前 | click | 直接開始玩 | 2／1／0／— | 過 | 過 | 過 | 過 | 過 | `{"save":"suising-d-snooze-tut-v1"}`；按「直接開始玩」本來就是先到開房／加入／自己練習的畫面，自動按之後也停在那裡 |
| 4 | d-sort | #start | #tutBtn | #playBtn | #startBtns 之前 | click | 接著整理 第 6 關 | 0／0／0／— | 過 | 過 | 過 | 過 | 過 | 玩過的按鈕寫「接著整理」 |
| 5 | d-doku | #scrStart | #sTut | #sPlay | .startbtns 之前 | click | 繼續玩第 1 房・第 1 題 | 3／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 6 | d-cook | #start | #tutBtn | #playBtn | #startBtns 之前 | click | 直接開始玩 | 1／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 7 | d-tidy | #start | #tutBtn | #playBtn | #startBtns 之前 | click | 直接開始玩 | 1／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 8 | d-army | #startCard | #tutBtn | #startBtn | #tutBtn 之前 | click | 直接開始玩 | 2／0／0／— | 過 | 過 | 過 | 過 | 過 | `{"icon":true}` |
| 9 | d-reel | #startView | #goTut | #goPlay | #goTut 之前 | click | 直接開始玩 | 0／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 10 | d-maple | #intro | #iTut | #iGo | .acts2 之前 | click | 直接開始玩 | 3／2／2／2 | 過 | 過 | 過 | 過 | 過 | `{"icon":true}` |
| 11 | d-lane | #introCard | #introTut | #introGo | .introBtns 之前 | click | 直接開始玩 | 5／3／2／3 | 過 | 過 | 過 | 過 | 過 | `{"icon":true}` |
| 12 | d-run | #startCard | #tutBtn | #startBtn | #tutBtn 之前 | click | 繼續玩 | 2／0／0／— | 過 | 過 | 過 | 過 | 過 | `{"icon":true}` |
| 13 | d-dice | #start | #tutBtn | #playBtn | #startBtns 之前 | click | 直接開始玩 | 0／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 14 | d-merge | #start | #tutBtn | #playBtn | #startBtns 之前 | click | 繼續 | 1／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 15 | d-paint | #menu | [data-act=tut] | [data-act=start] | #menuBtns 之前 | pointerdown | 繼續玩（第 1 關） | 4／1／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 16 | d-maker | #introCard | #introTut | #introGo | .introBtns 之前 | click | 直接開始玩 | 2／2／2／2 | 過 | 過 | 過 | 過 | 過 | `{"icon":true}` |
| 17 | d-zone | #menu | #tutBtn | #goBtn | #tutBtn 之前 | click | 直接開始玩 | 1／0／0／— | 過 | 過 | 過 | 過 | 過 | `{"icon":true}` |
| 18 | d-agent | #startCard | #goTut | #goPlay | #goTut 之前 | click | 繼續：05:00 天還沒亮 | 3／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 19 | d-war | #introCard | #introTut | #introGo | .introBtns 之前 | click | 繼續玩（第 2 關） | 3／2／1／2 | 過 | 過 | 過 | 過 | 過 | `{"save":"duvet_defense_v1","icon":true}` |
| 20 | duvet-alarm | #startCard | #tutBtn | #startBtn | .btns 之前 | click | 直接開始玩 | 2／0／0／— | 過 | 過 | 過 | 過 | 過 | `{"save":"blanket-alarm-save-v1","icon":true}` |
| 21 | d-train | #start | #tutBtn | #playBtn | #startBtns 之前 | click | 直接開始玩 | 0／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 22 | d-patrol | #start | #btnTut | #btnPlay | #startBtns 之前 | pointerdown | 繼續玩 | 1／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 23 | d-hunt | #introOv | #tutBtn | #playBtn | #tutBtn 之前 | click | 直接開始玩 | 0／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 24 | d-city | #start | [data-act=start] | [data-act=start] | .btns 之前 | pointerdown | 直接開始玩 | 0／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 25 | d-duel | #startView | #goTut | #goPlay | #goTut 之前 | click | 直接開始玩 | 0／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 26 | d-kick | #introCard | #introTut | #introGo | .introBtns 之前 | click | 繼續聯賽（已贏 1 場） | 0／0／0／— | 過 | 過 | 過 | 過 | 過 | `{"icon":true}` |
| 27 | d-orb | #start | #tutBtn | #playBtn | #startBtns 之前 | click | 直接開始玩 | 0／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 28 | d-drop | #start | #btnMain | #btnB | .btns 之前 | click | 繼續玩 | 1／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 29 | d-tower | #intro | #tutBtn | #goBtn | #tutBtn 之前 | click | 直接開始玩 | 0／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 30 | d-rent | #start | #tutBtn | #playBtn | #startBtns 之前 | click | 直接開始玩 | 0／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 31 | d-match | #start | #tutBtn | #playBtn | #startBtns 之前 | click | 直接開始玩 | 0／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 32 | d-hand | #start | #tutBtn | #playBtn | #startBtns 之前 | click | 直接開始玩 | 1／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 33 | d-pinball | #start | #btnA | #btnB | .btns 之前 | pointerdown | 直接開始玩 | 0／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 34 | d-word | #start | #tutBtn | #playBtn | .btns 之前 | click | 直接開始玩 | 0／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 35 | d-conquer | #startView | #goTut | #goPlay | #goTut 之前 | pointerdown | 直接開始玩 | 0／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 36 | d-spread | #start | #tutBtn | #playBtn | .btns 之前 | click | 直接開始玩 | 0／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 37 | d-jam | #startView | #goTut | #goPlay | #goPlay 之前 | click | 直接開始玩 | 2／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 38 | d-flow | #start | #sTut | #sGo | #sGo 之前 | click | 直接開始玩 | 4／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 39 | d-clue | #start | #tutBtn | #playBtn | #startBtns 之前 | click | 直接開始玩 | 0／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 40 | d-block | #menu | #tutBtn | #goBtn | #goBtn 之前 | click | 直接開始玩 | 5／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 41 | d-ludo | #introCard | #tutBtn | #goBtn | #tutBtn 之前 | click | 直接開始玩 | 0／0／0／— | 過 | 過 | 過 | 過 | 過 | `{"icon":true}` |
| 42 | d-smash | #scrStart | #sTut | #sGo | #startBtns 之前 | pointerdown | 繼續玩 | 4／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 43 | d-beat | #s-start | #btnA | #btnB | .btns 之前 | pointerdown | 直接開始玩 | 1／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 44 | d-dungeon | #menu | #btnTut | #btnPlay | #menuBtns 之前 | pointerdown | 繼續玩 | 1／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 45 | d-guess | #scStart | #btnA | #btnB | .btns 之前 | click | 直接開始玩 | 0／0／0／1 | 過 | 過 | 過 | 過 | 過 | 橫式但用上面一條導覽列 |
| 46 | d-farm | #start | #btnTut | #btnPlay | #startBtns 之前 | pointerdown | 直接開始玩 | 1／0／0／— | 過 | 過 | 過 | 過 | 過 |  |
| 47 | d-dig | #menu | [data-go=tut] | [data-go=play] | #menuBtns 之前 | pointerdown | 直接開始玩 | 4／3／2／3 | 過 | 過 | 過 | 過 | 過 |  |
| 48 | d-dash | #start | #btnMain | #btnB | .btns 之前 | click | 繼續玩 | 3／2／1／1 | 過 | 過 | 過 | 過 | 過 | 玩過的人教學在 #btnC |

## 測試結果（最後一版，搭配 repo 目前的 account.js／nav.js）
| 項目 | 結果 |
|---|---|
| t1 48 款 × 3 尺寸＋7 款橫式 | 151/151 |
| t2 點一下、按鍵各一次 × 48 | 96/96 |
| t3 真的玩過再回來 × 48 | 48/48 |
| t4 背景暫停（duvet、d-doku、d-run、d-war、d-beat、d-dungeon） | 6/6 |
| t5 舊存檔 × 48、實際秒數 | 48/48 |
| t6 舊存檔的版面 | 151/151 |
| 聲音叫醒 | 48/48 |
| 直式遊戲橫著拿不弄壞原本的按鈕 | 48/48 |
| 首頁 360／390／1280：點、Enter、上一頁、Ctrl 點 | 75/75 |
| repo tests/api | 前 28/28 → 後 29/29（新增 1） |
| repo tests/engine | 前 24/24 → 後 24/24 |
| repo tests/start | 前 19/19 → 後 19/19（改過斷言） |
| repo e2e.mjs | 前 25/25 → 後 25/25 |

級數分布：`{"430x932":{"0":42,"1":2,"2":4},"360x640":{"0":20,"1":11,"2":6,"3":5,"4":4,"5":2},"390x844":{"0":40,"1":2,"2":4,"3":2},"844x390":{"1":2,"2":3,"3":2}}`（尺寸 → 級數 → 款數）

改過的測試：api.test 五個假遊戲加 `intro:false`（那幾條是逐字比對標籤），另加一組 intro.js 的測試；start.test 讀按鈕文字的四處去掉倒數數字、量按鈕大小那一處排除「更多」。

## 測試當中抓到並修掉的
- d-sort 有進度時按鈕是「接著整理 第 N 關」，第一版認不得。
- 直式遊戲橫著拿、圖和按鈕左右並排時，介紹把圖擠出畫面。
- 收起來的「更多」讓 start.js 的 Tab 卡在導覽列。

## 需要改遊戲檔的
沒有。

## 已知的事和沒驗證的
- 沒有在真的 iPhone Safari 上看過。聲音限制是用程式模擬的。
- 背景暫停是把 document.hidden 改掉來模擬的，不是真的切分頁。
- t5／t6 的舊存檔是照各款格式手寫的最小存檔，不是真的玩家存檔。
- d-snooze：老玩家自動按的是「直接開始玩」，會停在開房／加入／自己練習的選擇畫面。沒看過教學、只連線玩過的舊玩家，第一次會被當成新手。
- 360×640 時 d-block、d-lane 只剩「更多」＋倒數那一行，標籤要點開才看得到。
- 遊戲自己的一句話和介紹內容有些重複（例如 d-guess、d-pinball），都照原文保留。
