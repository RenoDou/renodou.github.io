# 棉被推幣機 — penalties ("惡夢"), economy, queue help, new sleeper (coins8a, stage A)

Result: `coins8a/index.html`, 379,448 bytes, sha256 `5f5d9223994f714727e46bf6d5ff809f7e0c05beca27a4be1abb059f95cb8503`. Built from `orig.html` by `build.py` (every replacement asserted to match exactly once) + `pen.js` (the penalty section) + `econ.py` (economy) + `extra.py` (owner additions A, B, C) + `harden.py` (save sanitising). To change something: edit those, run `python3 build.py`.

All balance numbers come from a headless bot. Nothing was played by hand, on a real phone, or heard.

## 1. The penalties (in the game: tier 惡夢, "nightmare")

| | opens after | what happens | how to counter | reward | limit |
|---|---|---|---|---|---|
| 口香糖幣 gum | 3 sleepers | lands mid-table, pins up to 10 coins within 1.15 for 11 s (pulled back to their spot, sticky material, pink strands) | shake the bed: all free at once. A coin that catches fire also comes loose | +3 | destroys nothing |
| 假幣 fake | 4 | looks like 金幣, pays 0; no streak / frenzy / lucky-hole credit | notice it: greener, star missing a corner, small crack, queue label 「金幣？」 | – | that one coin |
| 小偷幣 thief | 5 | mouse pops out (1 s), runs to the most valuable coin, carries it to the nearer side in 4.5 s (9 s the first time) | tap the mouse (48 px radius); shaking also scares it, without reward | +5 | 1 coin |
| 翻身 sleeper turns | 6 | 1.8 s warning (wobble, "!", band message), then 0.9 s roll that sweeps coins beside / in front of them backwards | shake during the warning | +3 | destroys nothing |
| 電毯幣 fire | 8 | 4 coins catch fire, one more every 1.5 s for 14 s; each burns 7 s, then is grey ash worth 0 | water: any puddle or splash puts it out; each shake puts out ~35 % (at least one); burning coins pushed off pay in full | +1 per coin saved by water (max 12), +5 if none burned | 20 % of the table; in practice ≤ 13 coins |
| 稅單幣 tax | 9 | falls off the front → takes 10 % of the purse, max 30, never below 15 | keep it on for 40 more drops (countdown on the coin) → becomes a plain coin | +5 | 30 |

Common rules (`penAllowed`, `penRoll`): none for the first sleepers; ≥ 25 drops between two; average one per 60 / 52 / 44 / 36 drops at level 3 / 5 / 8 / 12+; none in a sleeper's first 15 drops, during frenzy, with < 15 coins in the purse, in the tutorial, or while recent losses exceed 40 % of recent income. With < 15 coins, queued nightmares visibly turn back into plain coins. The first time you meet each one it is half strength (`firstK`). Panels pause thief, fire, turn and gum clocks. Table events are never saved (the table never was), so a reload cannot duplicate or half-steal a coin.

Level (`S.pen.lv`) equals sleepers pushed for new saves. Old saves start at 3 and climb 3 → 5 → 8 → 12 → actual count, one step per sleeper (DESIGN.md 2.1), so a veteran sees burning fire after two more sleepers.

Where I departed from the brief or DESIGN.md:
- Tax coin: "expires after N pushes" is counted in **coins dropped** (40), not pusher strokes; strokes would reward waiting. 15 was my first value and no tax coin ever fell in simulation: a coin takes a median 60–95 drops to cross the table. So it now also lands further forward (z 1.2–2.2).
- Every coin always lands at the same depth; a tap only chooses left/right. "Aim it at the back" is therefore not possible. The real choice is which lane it goes in, and not feeding that lane.
- Warnings: thief 1 s before it moves and turn 1.8 s, as you specified; DESIGN.md asks for 3 s.
- Tax returns nothing extra when pushed off (DESIGN.md had that as the counter; your brief had the opposite).
- Fire below level 8, or when the spacing rules forbid a penalty, is the old harmless hopping fire. The queue marks the burning kind with a red frame and 「會起火！」.

## 2. Config (all tunables)

```js
const PCFG = {
  /* --- 節奏 --- */
  minGap: 25,                                   // 兩個惡夢之間至少隔幾枚（投出去的）
  every: [[3, 60], [5, 52], [8, 44], [12, 36]], // [推下幾個人之後, 平均每幾枚來一個]；越後面越密，最後一格就是上限
  roundGrace: 15,                               // 每個人掉下來之後的頭幾枚不出惡夢
  firstK: .5,                                   // 每一種第一次遇到是減半版
  steps: [3, 5, 8, 12],                         // 老存檔更新後從第一階開始，每推下一個人往上一階，不會一次全倒出來
  /* --- 保護 --- */
  lowPurse: 15,                                 // 口袋少於這麼多：不出新的惡夢、佇列裡的換回賴床幣；稅也只能扣到剩這麼多
  capPct: .2,                                   // 一次最多毀掉檯面的幾成（每一種可以自己改）
  freezeShare: .4, freezeWin: 60, freezeMin: 8, // 最近約 60 枚裡，被拿走的超過收入的四成（而且超過 8 枚）：先停
  /* --- 各種惡夢 ---（dz：這種硬幣落在前後的哪一段，不寫就跟一般硬幣一樣落在被角上） */
  fire:  { lv: 8, w: 2, dz: [.2, 1.4], start: 4, radius: 1.35, every: 1.5, spreadSec: 14, reach: .95, burnSec: 7, shakeP: .35, perSave: 1, saveMax: 12, allBonus: 5, waterP: .6 },
         // start 一開始點著幾枚｜every 每幾秒多燒一枚、燒 spreadSec 秒就不再蔓延｜burnSec 一枚燒多久變成灰｜shakeP 搖床每枚熄掉的機會｜
         // perSave 水救回一枚給多少（最多 saveMax）、一枚都沒燒掉再加 allBonus｜waterP 燒起來之後接著排一枚漏水幣的機會
  thief: { lv: 5, w: 2.5, peek: 1, run: 3.2, carry: 4.5, tapPx: 48, reward: 5 },
         // peek 先探頭幾秒｜run 跑去叼的速度｜carry 叼著走幾秒到床邊（第一次加倍）｜tapPx 點得到的半徑（CSS px）
  turn:  { lv: 6, every: [[6, 150], [9, 115], [14, 90], [20, 70]], warn: 1.8, roll: .9, side: 1.0, front: 1.7, push: 2.6, reward: 3, maxZ: 3 },
         // every [推下幾個人之後, 幾秒翻一次]｜warn 預告幾秒｜side / front 掃到他旁邊、前面多遠｜maxZ 他已經快掉下去就不翻了
  tax:   { lv: 9, w: 2, dz: [1.2, 2.2], pct: .1, max: 30, drops: 40, reward: 5 },
         // pct 掉下去時收口袋的幾成、最多 max 枚｜drops 再投幾枚就過期
  fake:  { lv: 4, w: 2 },
  gum:   { lv: 3, w: 3, dz: [1.1, 2], radius: 1.15, max: 10, sec: 11, slack: .12, reward: 3 }
         // 黏住半徑 radius 內最多 max 枚、sec 秒｜slack 被硬推時黏的地方才會跟著挪
};
```

## 3. Economy

Bot: one drop every 0.5 s, aimed near the sleeper, 500 drops per run, 2 runs per cell. It never counters anything and claims missions. Format: **without missions** (each run, missions included) / average with missions. The old 3.28–3.37 figure was measured without missions, so compare the bold numbers.

| stage | original | new, nightmares off | new, nightmares on |
|---|---|---|---|
| early (new save, first 500 drops) | **3.11** (3.29, 2.92) / 3.11 | **1.69** (1.90, 1.67) / 1.78 | **1.63** (1.78, 1.64) / 1.71 |
| mid, 硬幣加厚 0 (8 sleepers done, no upgrades) | **2.74** (2.96, 2.52) / 2.74 | **1.66** (1.81, 1.68) / 1.75 | **1.55** (1.61, 1.72) / 1.67 |
| mid, all upgrades Lv 3 | **5.92** (6.35, 5.49) / 5.92 | **2.91** (3.15, 2.83) / 2.99 | **2.66** (2.96, 2.57) / 2.76 |
| late, 硬幣加厚 0, other upgrades Lv 8 (25 sleepers done) | **5.23** (6.06) / 6.06 | **2.61** (2.75, 2.77) / 2.76 | **2.43** (2.41, 2.66) / 2.53 |
| late, all upgrades Lv 8 | **12.00** (11.37, 12.63) / 12.00 | **5.09** (5.20, 5.20) / 5.20 | **5.13** (5.07, 5.42) / 5.24 |

mid / no upgrades with a bot that does counter (taps the mouse, shakes on a turn or on 4+ burning coins): 1.71 without missions, 1.79 with.

Where it came from (coins returned per drop):

| | coins | overflow | prizes | sleepers | streaks | new-coin bonus | missions | counters |
|---|---|---|---|---|---|---|---|---|
| orig mid / no upgrades | 1.74 | 0.12 | 0.48 | 0.35 | 0.02 | 0.00 | 0.00 | 0.00 |
| new, nightmares off | 1.28 | 0.00 | 0.17 | 0.15 | 0.06 | 0.00 | 0.09 | 0.00 |
| new, nightmares on | 1.14 | 0.01 | 0.21 | 0.15 | 0.03 | 0.00 | 0.12 | 0.03 |

A plain coin comes back about once whatever you do, so the original's surplus was all extras. I cut those and left the pusher, table density, slot odds and 硬幣加厚 alone:

```js
const ECON = {
  prizeEvery: 90,                               // 推下幾枚硬幣縫一個獎品（原 30）
  slot7: 10, slot3: 5, slot2: 2,                // 拉霸灑幾枚：七七七、三個一樣、兩個一樣（原 20／12／4，中獎機率不變）
  frenzyShower: 5, nap: 5, lampMax: 1,          // 狂熱開場灑幾枚（原 8）、補眠幣讓幾枚兩倍（原 10）、夜燈最多每枚加幾枚（原 2）
  dex: 2, strip: 5                              // 圖鑑新增的獎金（原 5）、收走大魔王棉被（原 10）
};
const FZ_NEED = 240, FZ_SEC = 8;                // 狂熱：集滿幾枚（原 80）、幾秒（原 10）
const COMBO_BONUS = { 3: 1, 5: 1, 8: 2, 12: 3, 16: 5, 20: 8, 30: 12 };      // 原 1／2／3／5／8／12／20
```

Also: 大硬幣 5→3, 熱水袋 3→2, 夜燈 3→2, 口水 8→4, 懶骨頭 15→6, 金幣 4→2, 撲滿 max 20→8, 星期一 pays 10→5 and steals max 6→3; prize rewards ×0.5; sleeper rewards ×0.4; mission rewards ×0.25; prize / streak frenzy credit 5→3 / 2→1. All texts updated. Existing purses, upgrades and progress are untouched.

Nightmares met in those runs (met/countered; the bot does not try, so a "countered" tax simply expired):

| stage | met | destroyed | tax paid |
|---|---|---|---|
| early | gum 3, fake 1 | 0 coins (worth 0) | 0 |
| early | gum 3, thief 1 | 1 coins (worth 8) | 0 |
| mid00 | gum 2, fake 2, thief 4, tax 2/1, turn 1, fire 2/1 | 9 coins (worth 22) | 14 |
| mid00 | gum 2, fire 3/1, thief 1, fake 4, turn 2 | 20 coins (worth 26) | 0 |
| mid | gum 2, fire 1/1, tax 2, thief 3, turn 2 | 3 coins (worth 24) | 44 |
| mid | thief 2, fire 3/1, tax 3/2, turn 2, gum 2 | 40 coins (worth 98) | 29 |
| late0 | gum 6, turn 3, thief 2, fake 1, tax 1, fire 1/1 | 2 coins (worth 13) | 15 |
| late0 | gum 4, thief 3, turn 2, tax 2, fire 1/1, fake 1 | 3 coins (worth 20) | 14 |
| late | tax 5/2, gum 4, turn 3, thief 1, fire 1 | 7 coins (worth 59) | 74 |
| late | gum 7, turn 2, fire 3, fake 2, tax 1 | 30 coins (worth 99) | 15 |

## 4. Owner addition A — plain-bonus coins appear less

`PLAIN_W` next to `rollTier()`: the share of the old chance each plain coin keeps. When one is rejected: common / uncommon become half plain 賴床幣, half an effect coin of the same tier; rare / epic / curse always become an effect coin of that tier, so the pity guarantees still hold. Guaranteed first appearances for the collection book are unchanged. Measured per 1,000 drops (200,000 rolls, everything unlocked, nightmares off):

| type | class | weight | per 1,000 | reason |
|---|---|---|---|---|
| 大硬幣 big | plain | 1 → .4 | 20.5 → 8.3 | just worth more |
| 絲綢幣 silk | plain | 1 → .4 | 20.7 → 8.3 | slides, but nothing to see; worth 2 |
| 口水幣 drool | plain | 1 → .4 | 7.6 → 3.1 | sticky, worth more |
| 補眠幣 nap | plain | 1 → .35 | 7.8 → 2.6 | multiplier |
| 好夢幣 sweet | plain | 1 → .35 | 7.9 → 2.6 | fills the lucky counter |
| 夜燈幣 lamp | plain | 1 → .35 | 7.5 → 2.6 | +1 per coin |
| 撲滿幣 piggy | plain | 1 → .5 | 3.5 → 1.6 | value grows; it does swell slightly |
| 七七幣 seven | plain | 1 → .5 | 5.8 → 2.8 | a slot spin, only visible in the band |
| 貪睡幣 snooze | plain | 1 → .4 | 5.6 → 2.1 | literally "a few more coins" |
| 星期一幣 monday | plain | 1 → .5 | 11.3 → 5.8 | only a number changes |
| 賴床幣 normal | – | – | 700.4 → 721.7 | takes part of the freed share |
| 彈簧床 spring | effect | 1 | 21.0 → 23.3 | bounces |
| 踢被子 kick | effect | 1 | 20.9 → 23.4 | kicks a lane |
| 羽絨 down | effect | 1 | 20.9 → 23.5 | bursts into feathers |
| 咖啡 coffee | effect | 1 | 20.9 → 23.8 | pusher visibly faster |
| 熱水袋 hotwater | effect | 1 | 20.8 → 23.4 | thud, shoves neighbours |
| 炸彈 bomb | effect | 1 | 7.9 → 9.7 | explodes |
| 磁鐵 magnet | effect | 1 | 7.6 → 9.5 | pulls coins, arrows |
| 鬧鐘 alarm | effect | 1 | 7.8 → 9.4 | whole table jumps |
| 冷氣 aircon | effect | 1 | 7.8 → 10.0 | freeze, then a big stretch |
| 翻身幣 turnover | effect | 1 | 7.6 → 9.7 | table funnels inward |
| 包裹 parcel | effect | 1 | 6.1 → 7.3 | opens into a prize |
| 癢癢 tickle | effect | 1 | 5.6 → 6.8 | sleeper wriggles |
| 起床氣 grumpy | effect | 1 | 6.0 → 7.8 | monster wakes, pushes hard |
| 懶骨頭 beanbag | effect | 1 | 5.6 → 7.3 | huge thud |
| 發財夢 dream | effect | 1 | 3.5 → 5.3 | gilds neighbours |
| 媽媽幣 mom | effect | 1 | 10.9 → 17.3 | coins shrink back (takes monday's freed half) |
| 五種元素幣 | effect | 1 | water 4.3 → 3.9, fire 3.8 → 4.3, earth 4.3 → 4.1, wind 4.3 → 4.2, thunder 4.1 → 4.3 | full effects |
| 惡夢幣 (4) | effect | own system | section 1 | fake has no effect by design |
| 小羽毛、金幣、灰燼 | child | never rolled | – | made by other coins |

## 5. Owner addition B — tap a queued coin for help

`qOpen(i)` / `qClose()` / `qTip(id)`, short texts in `QTIP` (falls back to the book text). Three real buttons with `aria-expanded`, each ≥ 44 × 44 effective without overlapping. The box sits under the coin with an arrow, over the message band; it does not reach the table or the face at any tested size. It closes on: same coin, another place, Escape, 4 s, or any queue change (I chose close, not update). While it is open, a tap on the table only closes it and does **not** drop a coin.

Fake coin: the box shows 金幣 with gold's tag and text. The tell stays on the queue itself: label 「金幣？」 when it is next, greener colour, missing star corner. Two things still name it: the one-time band explanation the first time one reaches the front, and the collection book. Weakness: a real 金幣 never appears in the queue (it is only made by 發財夢幣), so an attentive player can learn that any gold coin there is fake.

## 6. Owner addition C — 川普

7th sleeper, then in the normal rotation (9 regular sleepers + 2 bosses, book total 11). Swept blond hair, long red tie, blue blanket. Mumbles "Tremendous sleep…" and similar; says "Make America Great Again!" as he falls, with a four-note synth fanfare. No voice, nothing beyond the slogan and sleep-talk. Mechanically ordinary (mass 9, 8 coins + 5 showered).

**To swap him out:** in the block marked `[guest]` right after `CAST`, change `const GUEST = GUEST_TRUMP;` to `const GUEST = GUEST_PLAIN;` (a generic 主持人). Same id, so book counts carry over. That variant was loaded and one push played: no errors.

Because the regular roster went from 8 to 9 while a lap is still 10 people, who appears at which number shifts from the 7th person on.

## 7. Hooks for stages B and C

The comment block above `PCFG` in the file is the reference. In short:

- **New penalty**: `addPenalty('nuke', { kind: 'coin'|'event', lv, w, cap: .6, msg, start, tick, shake, tap, water, end, every, ready, single, bg })`. `cap` is the per-event share of the table; default `PCFG.capPct` (.2). `ev.max` can also be raised in `start`.
- **Destroying a coin**: `penDestroy(ev, o, keep)`. Returns false at the cap; does the accounting; `keep` leaves the body (used for ash). Remove coins only through this.
- **Countered / finished**: `penBeat(ev, reward, title, text, x)`, `penPay(n, x, label)`, `penEnd(ev, why)`.
- **Starting**: `penStart(id, coin)`; coins use `fire: penLand`. `penAllowed(at, roundDrops)` is the pacing gate.
- **Queries**: `isBurning(o)`, `hotCoins()` (the ones that will become ash), `isPinned(o)`, `isHeld(o)`, `penOn(id)`, `penOpen(id)`, `PEN.act`.
- **Elements**: `douse(o, byWater)` puts out one coin; `penWater(x, z, r)` tells every active penalty about water (elWater calls it); `unpin(o)`; `hotLight(ev, o)` ignites within the cap; `coinMat(o)` picks the physics material (extend it for ice).
- **New coin type**: a row in `TYPES` (tier `bad` for penalties; put it **before** the element coins, tests expect those last), art in `COIN_ART`, family in `SMAT`, help text in `QTIP`. The atlas is now 7×7: 39 used, 10 free. Flags: `dud` (pays nothing, no credit), `keep` (overflow helper leaves it alone), `sly` + `alias` (disguised in the queue). A plain-bonus type also goes in `PLAIN_W`. Book totals derive from `TYPES`; `eltest.mjs` hard-codes 39.
- **Save**: `S.pen = { lv, n, at, hot, met, beat, lost, lostV, tax }`, sanitised by `penLoad`; other new save fields need a line in `cleanSave()`, see section 8. Ids not registered in `PENALTIES` are dropped from `met`/`beat` on load.
- **Tests**: `?debug` → `__pusher.forcePenalty(id, x)`, `.PEN.off = true` stops random ones, `.PENALTIES[id].clock`, `.mouseXY`.
- For equipment later: `PCFG` values are read at use, so a multiplier can be applied where each is read; `penBeat` is the single place rewards are paid.

## 8. Save hardening

**The hole (base file):** `load()` kept whatever values a save had in `col`, `sdex`, `cdex`; opening the collection book pasted them into `innerHTML`, so markup in a save ran as script. Reproduced on `orig.html`, see the test below.

**Fix:** every save now goes through `cleanSave(d)`, which starts from `fresh()` and copies known fields one by one.
- Tables are built from the definition tables' ids (`cleanMap`), never by walking the save's keys, so `__proto__`, `constructor`, `toString` cannot enter. Id checks use `own()` (hasOwnProperty), not `in`.
- Counts become integers 0 … 1e9. Only real numbers are accepted; strings, objects, null and Infinity fall back to the default, negatives go to the field's minimum, 1e308 is clamped. `coins` / `total` / `lostV` keep fractions (max 1e15).
- `next`, `q`, `gq` must be own, non-child coin ids; `q` ≤ 3, `gq` ≤ 6, missions ≤ 3 with valid distinct indexes. `lab` must be exactly `true`.
- Ranges per field: `wins`, `drops`, `spins`, `jack`, `sincePrize`, `dry`, `rdry`, `edry`, `fzN`, `best`, `msN`, `shakes`, `breaks` integer 0 … 1e9; `lucky` integer 0 … 4 (loop); `pet` 0 … 2; `fz` 0 … 240; `eg` −1 … 8; `newAt` −99 … `drops`; `bed` 0 … 100; `broke` 0 … 24; `up.*` integer 0 … 10; `ms[].i` own index, `p` 0 … target; `sseen` / `shint` 0 or 1; `pen.lv` ≤ `wins`, `pen.at` ≤ `pen.n` + 4.
- Unknown top-level **objects/arrays** pass through untouched for other teams (`S.goals`, `S.daily`, `S.share`, …): **their owners must validate them.** Unknown top-level strings and numbers are dropped. A new scalar field must be added to both `fresh()` and `cleanSave()`.

**Entry points covered:** localStorage and hot-reload data (both via `load()`), `SuisingGame.set()` (cloud), the debug `load`. Reset uses `fresh()`. There is no separate migrate path; old saves go through `load()`. A restore-from-backup feature should call `SuisingGame.set(obj)` or `cleanSave(obj)`. `SuisingGame.get()` returns the live, already clean save.

**Every `innerHTML` site** (no `insertAdjacentHTML`, `outerHTML` or `document.write` in the file):

| site | interpolates | why it is safe |
|---|---|---|
| `msgRender` | title, tag, text, icon; optional `html` | title/tag/text through `esc()`; icon is a canvas data URL or constant SVG; `html` has one caller, below |
| `explainFront` → `html` | coin name, description | constants, also `esc()` |
| `showQueue` | names, tier, icons for `S.q` | `S.q` ids validated; everything printed comes from `TYPES` constants |
| `qOpen` (popover) | name, tag, text | constants, `esc()` |
| `comboHit` | streak length | runtime counter, never loaded |
| `spin` ×2, `start` reels | slot symbols | constant SVG table |
| `updateHud` purse | `S.coins` | `fmt()` now converts to Number first |
| `updateHud` lucky dots | loop count only | no text from the save |
| `updateHud` who | person number, name, bio | `S.wins` is a clean integer; text is constant |
| `updateHud` effect tags | seconds and counts | runtime numbers |
| `renderSheet` upgrades | names, texts | constants; levels are written with `textContent` |
| `renderSheet` missions | text, `S.msN` | index validated; `count()` |
| `renderSheet` collection book | `S.col`, `S.sdex`, `S.cdex` counts, all statistics | each through `count()` or `fmt()` at the point of use, besides the clean load |
| `updateMsButtons`, `updateUpButtons` | reward, price | constants / `fmt()` |
| `muteIcon`, `titleArt` | – | constant SVG |
| tutorial step | step number, text | constants |

REVIEW2.md was used as a checklist. Its three claims were confirmed by running the base file: `lucky: 1e308` hangs, `wins: 0.5` / `-5` never starts, `lucky: -5` stays negative. `coins: -1e308` was in my long value list only for the new build.

### Merging with GOALS / DAILY / share

Their `change.diff.txt` was applied to this build with `patch`: all 12 hunks succeed, and the merged page ran 20 drops and opened every sheet without errors, with `S.goals` and `S.daily` kept. `goals`, `daily`, `share` pass through `cleanSave()` even if `fresh()` later defines them.

Lines changed in or next to the shared spots (everything else there is original):
- `#who`, `.lab-row`: untouched. `bump()`: untouched.
- `fresh()`: two added lines (comment + `pen: penFresh(),`) above `dex: {}, …`.
- `load()`: `S = Object.assign(fresh(), d || {});` became `if (!isObj(d)) d = null;` and `S = cleanSave(d);`. The rest, including the tail, is original.
- `drop()`: `const dz = penDz(type), o = …`; added `penDrop(type);` above `discover(type)`.
- `advanceQueue()`: added the low-purse line before `explainFront();`.
- `tick()`: added `penTick(sdt);` after the `boardEffects()` line; prize line uses `ECON.prizeEvery`.
- `renderSheet()` missions: `count(S.msN)`. Collection: `count()` on the `col`, `sdex`, `cdex` numbers, one extra case in the "undiscovered" hint, `count()` on the statistics, and one new line with two statistics before the closing `</div>` of the stats grid (still the element before `.lab-row`).

To watch when merging: frenzy now needs 240 coins (was 80), so the goal 「進入 2 次賴床狂熱」 takes about 480 collected coins and will usually hit their 400-drop `stuckDrops` swap; 「一次狂熱裡收 15 枚」 now has 8 s instead of 10. Their rewards were sized for the old economy.

## 9. Tests

Final file, own ports. "Original" is the untouched base in the same harness.

| suite | this build | original |
|---|---|---|
| `t/pen.mjs` penalties, pacing, save, tutorial, infinite mode | 50 / 0 failed | – |
| `t/qpop.mjs` queue help, 4 sizes × nav bar on/off + tutorial | 177 / 0 | – |
| `t/guest.mjs` 川普 | 4 / 0 | – |
| `t/sec.mjs` 19 bad saves (markup, prototype keys, NaN/Infinity/1e308/negative/nested, 1 MB strings) by up to 3 routes + round trip | 277 / 0 | not run |
| `t/secbook.mjs` marked strings in every table × 4 entry routes, every sheet opened | 40 cases, handler ran in 0; 120 / 0 | **handler ran in 12 of 40** (`col`, `sdex`, `cdex` × all 4 routes); 24 of 120 failed |
| `t/num.mjs` every numeric field × bad values, with a time limit | 480 cases, 0 bad | 99 cases, **4 bad** (1 hang, 2 never start, 1 negative counter) |
| `t/verify.mjs all` | 611 / 0, 0 errors | 611 / 0 in coins7 |
| `t/title.mjs` | 114 / 0 | 114 / 0 in coins7 |
| `prev/layout`, `old_ui`, `eltest` | 6/6, 8/8, 18/18 | 6/6, 6/8 under heavy load, 18/18 |
| `prev/old_fx` | 35 ok / 0 fail, 35 ok / 0 fail | 33 ok / 2 fail (dexAll), 34 ok / 1 fail (dexAll) |
| `prev/shaketest` | 23 ok / 1 fail (shakeMoves), 24 ok / 0 fail | 24 ok / 0 fail, 23 ok / 1 fail (shakeMoves) |
| `prev/old_endless` (10 sleepers, one run each) | nothing bad, RTP **1.72** | 2 "board reset?" notes, RTP **3.50** |
| `t/sheet.mjs` 48 screenshots (run before the save hardening; rendering unchanged since): message off the table and face, not clipped, no extra DOM on the stage | 48 / 0 | – |

Page errors: 0 in all runs of this build.

Changed expectations in my copies of old tests: coin values and bonuses that the economy changed (`old_fx`, `shaketest` total), 34 → 39 coin types (`eltest`), 「惡夢．」 accepted beside 「新硬幣．」 and the fake coin's alias (`verify`). `old_fx` `dexAll` now ignores the ten coins it never drops; it failed on the original for the elements.

Failures seen on the way, none in the final list above: `title` had 1–4 timing failures while the machine was overloaded (another job plus mine), then 0 when quiet. `old_fx` had one-off misses (`coffee`, `dream+gold`, `monday`) in different runs; each is another coin or the dog's bark landing in the measured moment. `shakeMoves` fails at random on both builds.

### Stress

| run | build | NaN | out of bounds | tick avg / p95 ms |
|---|---|---|---|---|
| 600 drops, a forced penalty every 8 (elements, shakes) | this build | 0 | 0 | 5.8 / 9.2 |
| same drops, no penalties | original | 0 | 0 | 7.51 / 11.9 |
| `stress rapid` | this build | 0 | 0 | 2.7 / 5.2 |
| `stress rapid` | original | 0 | 0 | 2.36 / 4.5 |
| `stress long` (3 minutes, 200 coins) | this build | 0 | 0 | – |
| `stress long` | original | 0 | 0 | – |

71 forced penalties: loss cap exceeded 0 times, no coin left held, pinned or burning. Fixed pools: one mouse, one gum blob, 33 strand segments, 3 countdown tags. `penStart` and fire ignition allocate small arrays; the per-tick code does not, apart from the occasional spread check.

## 10. Known weaknesses and what is unverified

- **The 1.2–1.5 target is missed: slightly without upgrades, clearly with them.** With nightmares on: 1.63 early, 1.55 mid without upgrades. Late with every upgrade except 硬幣加厚 it is 2.4; with all upgrades 2.7 mid and 5.1 late (was 5.9 and 12.0). Most of the late figure is the value upgrade you said not to touch; the rest is the other upgrades (more special coins, faster pusher). Two runs per cell, spread about ±0.15.
- **Nightmares cost little.** For a bot that ignores them, on/off differ by less than the noise. The drop from 3.3 comes from the extras, not from penalties. If it still feels too easy, raise `PCFG.every`, `fire.spreadSec` or `tax.pct` first.
- Net gain per drop early on fell from about 2.1 to 0.6 coins, so upgrades take roughly three to four times as many drops. Prices were not changed.
- The 500-drop runs include the free starting table (about 0.1–0.15 per drop), so long sessions sit slightly lower.
- Fake coins are easy to spot for anyone who learns that gold never appears in the queue (section 5).
- Fire stops at about 13 coins because of the 14 s spread time; the 20 % cap is only reached on small tables or with a fire tornado.
- `fire` appears in the queue as an element, so a fire penalty also helps the player reach 火龍捲.
- A nightmare's band message can be replaced by an elemental one (both priority 4), for example "火滅了" by 漏水幣.
- 川普: a real person in a public game. Kept to the slogan and sleep-talk; whether to ship him is the owner's call.

**Unverified:** how any of it feels or how hard it is, all sounds by ear (including the new coins, mouse squeak and fanfare), real phones, Safari and Firefox, the mouse's tap target with a real finger, the live cloud-save round trip (`SuisingGame.set` was called directly), and the combined GOALS / DAILY build beyond the smoke run above.
