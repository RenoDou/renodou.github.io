# Stage C: elements

Final build: `coins8c/fix1.html` (identical to `index.html`), 561,735 bytes (base 502,204), sha256 `4730bc77f0e26bc426fcdf404e36d5c1ff8756f98ed6ad57c5609b88dd502e83`. Phase 1 is frozen as `phase1.html`; `fix1.diff` is the difference. Source: `src/main.js` + `src/build.py`, which applies every edit to `base.html` and stops if an anchor does not match exactly once. Contact sheet: `sheet-elements.png`.

## Combos

The second element coin must land within 1.1 units left or right of a mark. A new combo replaces that coin's own effect.

| pair | name | effect | reward beyond the coins it pushes |
|---|---|---|---|
| 水+火 | 蒸氣 | lifts light coins and carries them forward, puts out fires | none |
| 水+風 | 暴風雨 | rain band sweeps the bed, pushes coins forward, puts out fires | none |
| 火+雷 | 電線走火 | short fuse, then a blast throwing coins outward | none |
| 火+地 | 岩漿 | lava carries one lane forward, cools into a rock | rock +2 when it falls off |
| 地+風 | 沙塵暴 | hides part of the table, shuffles coins sideways | none |
| 地+雷 | 地裂 | up to 7 coins fall into a crack and pop out at the front | none |
| 風+雷 | 乾打雷 | drifting cloud, up to 5 strikes | +1 per strike |
| 冰+火 | 融雪 | wave from back to front, puts out fires, leaves a water mark | none |
| 冰+地 | 碎冰 | up to 5 frozen plain coins become 2 shards each | about +1 per coin |
| 冰+水 | 溜冰場 | front strip freezes and slides | none |
| 冰+風 | 暴風雪 | freezes up to 26 coins and drifts them | none |
| 冰+雷 | 冰裂連鎖 | up to 7 frozen coins crack in a chain | +1 per coin |
| 水+雷, 火+風, 地+水 | 漏電, 火龍捲, 土石流 | existing, rules and art unchanged | none |

First find +5 each; +30 when all ten without ice are found; +50 when all 15 are. Finds from before this update get no back pay. Direct +1s ignore the coin-value upgrade.

## Choices that differ from the brief

- 冷氣幣 already existed as an uncommon coin. It became the ice element and keeps its old freeze-then-stretch. A second coin with the same name would have been confusing. It appears less often than before.
- The brief listed 水+雷 as a new combo, but it existed as 漏電, so it stayed. The pay-per-hit idea went to 風+雷, which the brief did not list.
- An element that did not form a combo picks its follow-up from all five partners, not only the old one or two, with a 60 % chance of preferring an undiscovered one. The follow-up rate (40 %) is unchanged.
- A coin always lands at the back, so a mark works as a lane. The three old combos still trigger by time alone, anywhere on the bed.
- A burning 電毯幣 that triggers a combo still starts its fire.
- One new coin type, 碎冰幣: 46 types. No new save fields.

## Tunables

```js
const CCFG = {
  q: 1, liveMax: 540,                                              // 粒子倍率、場上粒子超過這麼多就先不放新的
  vol: { ice: 1.4, steam: 1.1, storm: 1.5, fuse: 4, lava: 1.3, sand: 1.5, rift: 2.4, spit: 3, dry: 3.5, crack: 1.8, melt: 2.2, shatter: 1.4, rink: 2.4, blizzard: 3.2, chink: 3.2 },      // 各種聲音的音量（照離線量到的峰值拉齊）
  props: 26, slots: 3,                                                        // 同時最多幾場連鎖
  mark: { n: 3, sec: 12, fade: 3, r: 1.1, reach: 3.2, z: -.95 },   // 印子：幾塊、幾秒、最後幾秒開始閃、左右多遠算踩到、前後多遠算踩到、畫在哪
  newBias: .6,                                                     // 後續那枚元素幣，有幾成機會挑還沒找到的連鎖
  pay: { first: 5, all10: 30, all15: 50 },                         // 第一次找到、五行十種全滿、十五種全滿
  ice: { fr: .00015, sec: 8, r: 1.9, max: 22, z: .5, mouse: 2.5, sparks: 26 },
  steam: { sec: 2.6, r: 1.35, max: 14, go: 1.15, vz: 1.1, lift: 1, mass: 1.2, puffs: 3 },
  storm: { sec: 2.4, w: .75, vz: 1.5, drops: 12 },
  blast: { fuse: .45, sec: 1.4, r: 2.1, v: 4.2, up: 4.2, max: 30, embers: 34, smoke: 12 },
  lava: { sec: 3.2, w: .62, vz: .85, z1: 2.8, rockSec: 90, rockPay: 2, flames: 3 },
  sand: { sec: 3, r: 1.9, vx: 1.7, vz: .45, puffs: 5 },
  rift: { sec: 3, w: .42, max: 7, every: .22, sink: .36, rocks: 18 },
  dryzap: { sec: 2.8, n: 5, every: .45, pay: 1, smoke: 3 },
  melt: { sec: 2, w: 1.7, band: .6, vz: 1.8, foam: 11 },
  shards: { at: .55, sec: 1.4, max: 5, bits: 5 },
  rink: { sec: 1.8, z: 2.9, vz: 1.4, ice: 4, sparks: 4 },
  blizzard: { sec: 3, max: 26, vz: .6, vx: .8, flakes: 7 },
  icechain: { hop: 1.3, gap: .13, max: 7, pay: 1, r: .85, sec: 2 }
};
```

## Edits outside STAGEC blocks

One existing line changed: `coinMat` (frozen coins use their own material). Everything else is an added line:

| where | why |
|---|---|
| `elemReset` | clear marks, combos, rock, props |
| `comboFound` | first-find rewards |
| `elemDraw` | falling trail of the ice coin |
| `coinTint` | ice colour |
| thief `tick` | mouse stands still while frozen |
| `tick`, `draw`, `initScene` | per-tick, per-frame and one-time setup calls |
| `updateHud` | effect tags |
| `renderSheet` | element page replaces the old combo list |
| `window.__pusher` | debug access |

Added at run time from the STAGEC block: the `fire` hook of all six element coins, `TYPES.aircon`, `QTIP.aircon`, `ESFX.cue`. Small STAGEC blocks also sit in the CSS, `TYPES`, and after `ELEM`, `COMBOS` and `PARTNER`.

## Bugs found in phase 2

- **Frozen coins did not slide (this is in phase1.html).** The engine applies its friction limit per tick, so even the `ice` value of .01 stops a coin almost at once. Frozen coins now use .00015 and slide 0.99 units in a second after a 2 unit/s push; a plain coin moves 0. By the same reasoning the existing silk coin and puddle probably do not glide either. I did not test or change them.
- Most new combo sounds were far quieter than the old elements. Raised using offline measurements.
- The ice chain hit neighbouring coins only, so it stayed in one spot. It now jumps about 1.3 units.

## Tests

| check | file | result |
|---|---|---|
| syntax, 14 forbidden strings | fix1 | pass, 0 found |
| smoke: 12 penalties, 15 combos | fix1, 1 run | pass; only the known toy-server error |
| `t/test.mjs` | fix1, 1 run | 50 passed, 1 failed |
| same suite, 3 rounds of both orders | earlier build | only the slide check failed (the bug above) |

The suite covers both orders of all 15 pairs, mark expiry and limit, rewards, bad save values, fire put out by steam/storm/meltwater, frozen mouse, UFO shot down by the four new thunder combos, a new round in the middle of each new combo, and the element page.

The failure is "rock leaves": the test waits 45 s on a sparse table and the rock now lasts 90 s. In 5 separate runs at normal density (one drop a second near the middle) the rock was pushed off within 15 to 45 s every time. On a sparse table it can sit until it crumbles at 90 s. I left the test failing.

## Speed

CPU time of the page's main thread per `tick`, about 150 coins, 3 repeats, idle and combo measured back to back. Other jobs were loading the machine, so only the comparison means anything.

- All 12 new combos: 10.9 to 15.3 ms during, 11.5 to 14.1 ms just before. Heaviest: 碎冰, 15.3 against 14.0. No combo stands out from noise.
- Existing earthquake: 11.7 ms here, 11.3 ms in the base.

An earlier wall-clock measurement was thrown out: idle took 42 ms because the machine was overloaded. Drawing cost, including the 26 large transparent props, was **not** measured.

## Economy: not settled

Random bot, half a second per drop, mid-game save, 500 drops per run. Stopped early on the owner's instruction.

| build | runs | mean |
|---|---|---|
| base | 1.662, 1.354, 1.966, 1.508, 1.654 | 1.63 |
| near phase 1 (narrower rink) | 1.622, 1.785, 1.804, 1.888 | 1.78 |

The requested 2x500 comparison gave 1.51 and 1.70. The rise is about +0.15 to +0.2, above the +0.1 limit, but single runs differ by up to 0.6, so it is neither confirmed nor ruled out. **fix1 was never measured**, and coins that really slide probably return more. To lower it, start with `ice.max`, `rink.z`, `blizzard.max` and `rift.max`.

## Known issues

- The large props briefly cover many coins, most of all in 沙塵暴, 電線走火 and 地裂.
- Players who already own 冷氣幣 get no "new coin" message about its new effect.
- The three old combos look plainer than the new ones.
- Tests that hard-code 45 coin types need 46.

## Unverified

How anything sounds to a person; real phones; frame rate with drawing; Safari and Firefox; cloud save; the build merged with other agents' work; `CCFG.q` below 1 (it scales particles, not the props). The contact sheet mixes shots from fix1 and the two builds just before it; the art is the same apart from the ice chain and small spacing changes.
