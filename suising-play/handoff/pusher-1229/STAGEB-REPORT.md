# 棉被推幣機 stage B: nuke, UFO, black hole, moths, alarm

Result: `coins8b/index.html`, 502,204 bytes, sha256 `adec3c350df6f60a00a3c4890006ea0326ced336d8f26518e6215fd850028093`. Its STAGEB block is identical to the one in the live `public/duvet-coin/index.html`. Built from `base-merged.html` (untouched) by `stageb/build.py`, which inserts `stageb/types.js` and `stageb/stageb.js`; every replacement must match exactly once. An earlier build of the same byte size (sha256 `4106cc23…`) differs only in `ufo.toss` .6 and `hole.back` 6; it did not ship.

Numbers come from headless Chromium with software rendering. Nothing was played by hand, on a phone, or heard.

## 1. Mechanics

| | opens after | what happens | counter | reward | cap |
|---|---|---|---|---|---|
| 連環鬧鐘幣 `wakeup` | 6 sleepers | rings 10 s; then the sleeper wakes, a blanket roll drags the front rows back, no drops for 3 s (1.5 s the first time). Nothing destroyed | push it off in time | +4 | – |
| 蛀蟲幣 `moth` | 7 | 6 moths land on 6 coins; after 5 s those become 破洞幣 `holey`, worth 0 | shake the bed once | +3 | 6 coins |
| 黑洞幣 `hole` | 10 | 8 s, pulls coins in, swallows one per 0.4 s | big / hot-water / beanbag coin, a prize, or the sleeper moving over it | +4 | 15 % |
| 外星人幣 `alien` | 11 | calls the UFO | see `ufo` | – | – |
| 飛碟 `ufo` | also by itself from 14 | 1.4 s descent, 7 s beam, coins spiral up | 2 shakes, 5 taps on the saucer (62 px), or any thunder strike | every taken coin back ×2; +3 if none was taken yet | 25 % |
| 核彈幣 `nuke` | 12 | 8 s countdown, then 62–68 % of the table is destroyed, the rest thrown outward, sleeper blown off | push it off the front edge; each shake slides it about 0.8 forward | +25 | 70 % |

First meeting: half strength plus an explanation in the band (nuke 12 s and about 33 %; moths 3 coins, 7.5 s).
Nuke gates: not in a sleeper's first 40 drops, at least 250 drops apart, and all the stage A gates. A queued nuke turns back into a plain coin when a new sleeper arrives or the purse is low; one that lands during a frenzy is a plain coin.

### Decisions to check
- **Name**: 鬧鐘幣 already exists (id `alarm`), so the new one is 連環鬧鐘幣, id `wakeup`.
- **Blown sleeper**: counts as pushed off (progress, book, milestones), pays no coins, gift or buff, makes no share card.
- **川普 is not blown up.** He is a real person, so he sleeps through it. For the same behaviour as everyone else, remove the `s.def === GUEST_TRUMP` line in `bDetonate`.
- **Losses are partly given back, for the −0.15 limit**: 40 % of the nuked coins rain back 4.5 s later as 災害補助金; an uncountered UFO throws back 70 %; a hole that ate at least 8 returns 1 special coin plus 8 plain. For harsher play lower `nuke.relief`, `ufo.toss`, `hole.back`.

## 2. Tunables

`BCFG.q` scales particle counts (the low-power hook). It does not scale cloud puffs, rings or screen shake; those are `cap1`, `stem1`, `skirt1`, `rings`, `shakePx`. The puff counts are read when the page loads, so set them before `bBuild()`.

```js
const BCFG = {
  q: 1,                                         // 粒子數倍率（1＝全開；0.4 大概剩四成，最少還是會有一顆）
  voices: 12,                                   // 這一段同時最多幾個聲音
  nuke: { lv: 12, w: 1, dz: [1.5, 2.3], sec: 8, secFirst: 12, cap: .7, pct: [.62, .68], gap: 250, round: 40, reward: 25, slide: .6, slideSec: .34, hop: 3.4,
          throwH: [2.2, 5], throwV: [4, 8], throwMax: 9, slGo: 7.5, slUp: 10.5, relief: .4, reliefAt: 4.5, scorchSec: 20, scorchR: 2.6,
          cloudSec: 6, cloudH: 4.9, cap1: 26, stem1: 14, skirt1: 16, rings: 3, shakePx: 22, shakeSec: 1.7, coinsFx: 36, embers: 40, smoke: 14, dust: 18 },
          // sec 倒數幾秒（第一次 secFirst）｜pct 炸掉檯面的幾成（隨機取一個；cap 是框架的上限）｜gap 兩顆之間至少隔幾枚、round 每個人的頭幾枚不出｜
          // slide / slideSec / hop 搖一次床它往前滑多遠｜throw* 剩下的硬幣被掀飛的速度｜slGo / slUp 人飛出去的速度｜relief 炸掉的幾成在 reliefAt 秒後當「補助」灑回來｜
          // scorch* 焦痕幾秒、多大｜cloud* 蘑菇雲幾秒、多高、傘蓋／柱子／底下各幾團｜rings 衝擊圈幾圈
  alien: { lv: 11, w: 1.2 },
  ufo: { lv: 14, every: [[14, 900], [20, 720], [30, 600]], cap: .25, toss: .7, down: 1.4, beam: 7, leave: 1.8, crash: 1.7, y: 3.7, back: 2.1, tilt: -.42, R: 1.0, grab: .15, lift: 1.05, spin: 8,
          shakes: 2, taps: 5, tapPx: 62, tapCut: .7, zero: 3, rainEvery: .05, motes: 3, smoke: 2 },
          // every 自己來：[推下幾個人之後, 幾秒一次]｜toss 沒被打下來、飛走的時候丟回幾成｜down / beam / leave / crash 下降、吸、離開、墜毀各幾秒｜R 光束落在檯面的半徑｜grab 幾秒吸一枚、lift 一枚吸上去幾秒｜
          // back 飛碟在光點後面多遠（光束斜斜照下來才看得到）、tilt 往後仰多少（看得到駕駛的臉）｜shakes 搖幾次床、taps 點幾下打下來，每點一下少吸 tapCut 秒｜zero 一枚都還沒被吸走就打下來的獎金｜rainEvery 還硬幣時幾秒掉一枚
  hole: { lv: 10, w: 1.6, dz: [.9, 2.2], sec: 8, cap: .15, back: 8, R: 1.75, eat: 1, every: .4, sink: .7, pull: 2.1, spin: 2.6, max: 26, heavy: 3, reward: 4, gift: 8, motes: 2 },
          // R 吸得到的半徑、eat 進到多近被捲進去、every 幾秒捲一枚、sink 捲進去要幾秒、max 一格最多推幾枚｜heavy 多重的硬幣也塞得住｜gift 吞滿幾枚會吐一枚特殊幣，再加 back 枚賴床幣
  moth: { lv: 7, w: 1.8, dz: [.8, 2], n: 6, sec: 5, fly: .9, reach: 1.9, reward: 3, dust: 1 },
  wakeup: { lv: 6, w: 2, dz: [1.5, 2.4], sec: 10, pull: .85, pullV: 2.1, front: 1.7, block: 3, reward: 4 }
          // pull 棉被往回扯幾秒、pullV 多快、front 扯到檯面多後面（z）｜block 幾秒不給投幣
};
```

## 3. Nuke destruction share

24 full-strength detonations on full tables (two runs of 12; 118–125 coins). Every one was inside 62–68 %.

- run 1: .648 .669 .675 .628 .642 .645 .645 .645 .629 .631 .650 .667
- run 2: .642 .623 .629 .650 .626 .656 .658 .667 .667 .648 .680 .632

Three shakes, 70 ticks apart, defused all 10 test nukes in the final run. The purse never dropped at detonation.

## 4. Tick time

`t/btime.mjs`, 2 rounds, quiet machine (load about 5), about 135 coins at the start. tick = rules + physics, draw = JavaScript only (no GPU).

| | tick avg / p95 / max ms | draw avg / p95 ms | coins |
|---|---|---|---|
| idle | 9.10 / 12.8 / 18.2 | .73 / 1.6 | 135 |
| normal dropping | 10.93 / 17.0 / 22.6 | .86 / 2.0 | 145 |
| nuke countdown | 10.20 / 15.4 / 28.7 | .71 / 1.0 | 135 |
| nuke, first second after the blast | .71 / 1.8 / 8.3 | 1.10 / 2.5 | 45 |
| nuke, 1–6 s after | 1.86 / 3.1 / 14.1 | .57 / 1.0 | 39 |
| UFO descent + beam | 7.72 / 12.9 / 28.1 | .65 / 1.0 | 118 |
| UFO crash + rain | 8.56 / 11.9 / 18.9 | 1.02 / 1.5 | 134 |
| black hole | 9.02 / 14.2 / 21.4 | .59 / .9 | 128 |
| earthquake (already in the game) | 10.88 / 16.0 / 25.4 | .73 / 1.1 | 135 |

Averages stay near or below normal dropping. Single draw spikes: 40 ms in the countdown, 75 ms in UFO crash + rain; cause not investigated (the share-card screenshot and texture redraws run there). Shader programs linked mid-play: 0. Textures did not grow. Peak particles in this bench 118 of 640. GPU cost was not measured.

## 5. Economy (stopped on request)

Coins returned per drop, bot that ignores everything, 500 drops per run, missions included:

| stage | stage B | base |
|---|---|---|
| late, all upgrades | 5.62 (5.63, 5.86, 5.02, 5.98) | 5.73 (5.67, 5.61, 5.63, 6.01) |
| late0, value upgrade 0 | 2.66 (2.49, 2.47, 3.01, 2.69) | 2.73 (2.96, 2.77, 2.84, 2.34) |

Differences −.11 and −.06, but single runs spread by up to 1.0, so this does not prove the −.15 limit. A calculation from event frequency × coins lost (`t/sbcost.py`) gives −.17 and −.05. It assumes 110 coins on the table and about 70 drops per sleeper. By that model a nuke comes about once per 1,700 drops, an alien coin once per 600.

## 6. Tests

My test copy uses its own ports (+30000). Results from before that change are not counted. The machine was heavily overloaded for most of the day (load 25–59).

| suite | final build | base-merged |
|---|---|---|
| `t/stageb.mjs` (new) | 51 / 0. Two earlier runs 50 / 1 each: the test expected its share card on top, but a streak card had arrived later; check corrected. One more run cut off by my time limit with no failure up to there | – |
| `t/pen.mjs` | 50 / 0. An earlier run 48 / 2 (tax amount off by one coin; a sleeping coin did not fall) | not run |
| `t/qpop.mjs` | 177 / 0 on the last run; the run before failed 16 at load 55 | 177 / 0 |
| `t/title.mjs` | **no fully clean run**: 113 / 1 (auto-start 5.84 s after the hint), 3 runs aborted on timeouts | 114 / 0 (one run) |
| `t/verify.mjs`, only 390×844 | **layout 138 / 15, taps 19 / 2** | layout 138 / 17, taps 19 / 2 |
| `t/secbook.mjs`, new coin ids and `nkAt` added | 132 / 0, handler ran in 0 of 44 | not run |
| `t/num.mjs`, short list: `nkAt`, `coins`, `drops`, `pen.n`, `pen.lv` | 60 cases, 0 bad | – |
| `t/sec.mjs` | **277 / 43**; the same 43 checks fail on the base | 277 / 43 |
| `prev/layout` | 5/6 at load 50 (shake button, 390); that check ok on rerun | – |
| `prev/old_ui`, `eltest`, `old_fx`, `shaketest` | no failures, one run each | not run |
| `t/pstress.mjs`, 600 drops, forced nightmare every 8 | 0 NaN, cap never exceeded, nothing stuck, tick 4.7 / 8.2 ms | – |

Failures that were there before stage B:
- `sec`: 39 checks reject images without a `src` and 4 round-trip checks trip over DAILY fields.
- `verify`: missing or cut messages, title and sheet tap targets, and a queued coin swapped right after the first drop. Same kinds on both builds, but the exact list varies from run to run.

I did not investigate either set. `sec` first failed 39 more checks on my build because `nkAt` = −999 means "never"; I allowed that value in the test, as it already does for `newAt`.

**Not run on the final build:** `verify` at the other sizes and its msg and queue parts, `prev/stress` rapid and long, `guest`, the full `num` list.

Changed expectations: 39 → 45 coin types and 4 → 9 nightmare tags (`pen`, `eltest`); `old_fx` ignores the coins it never drops.

## 7. Edits outside the STAGEB blocks

| where | why |
|---|---|
| `TYPES` | small STAGEB block with 6 rows, before the element coins |
| `fresh()`, `cleanSave()` | `nkAt` (drop number of the last nuke): integer, −999 to `pen.n` |
| `initScene()` | `bBuild()` makes every model at load |
| `placeSleeper()` | `bRound()` removes a queued nuke |
| `sleeperPushed()` ×3 | blown sleeper: no reward, different text, no share card |
| `drop()` | `bBlock()`: no drops while the sleeper is angry |
| `penRoll()` ×2 | `bGate()`: extra nuke spacing |
| `strike()` | `bZap()`: thunder hits the UFO |
| `coinTint()` | `bTint()` |
| `penReset()`, `penDraw()`, `tick()` | `bReset()`, `bDraw()`, `bTick()` |
| debug object | `B: BDBG` |

## 8. Known issues
- The talk bubble of the sleeper stays visible over the white flash.
- An unplugged hole on a normal table almost always eats at least 8, so ignoring it nearly always returns the special coin.
- Coins returned by a shot-down UFO can set a streak record, whose card then sits above the UFO card.
- During the nuke the band is held by the countdown, so other messages wait.

## 9. Unverified
Feel and difficulty, all sounds by ear, loudness against the master ceiling, vibration, real phones and their GPU cost, Safari and Firefox, tapping the saucer with a finger, cloud save round trip. Muted: no audio context is created. Pressing mute halfway through a sound was not tested.

Sheets: `sheet-nuke.png`, `sheet-ufo.png` (360×640 and 390×844 with nav bar).
