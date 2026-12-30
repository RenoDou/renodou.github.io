# coins8q: report

The final file is `q4.html`, identical to `index.html`: 842,687 bytes, sha256 `ade90d41e71d5cdf85aba6af35dd26359a842c3949fc8c3b376bc8864f3de549`. `base.html` was not edited. Each frozen file contains the ones before it, and each `.diff` is against the previous file (`q1.diff` is against `base.html`).

| file | part | bytes | sha256 starts with |
|---|---|---|---|
| q1.html | quality governor | 827,977 | 90a73c1b |
| q2.html | weather day | 828,365 | 42cabd6b |
| q3.html | three old combos | 840,712 | 7e0c31a5 |
| q4.html | start countdown | 842,687 | ade90d41 |

All four pass the syntax check and the forbidden-string scan, and the smoke run prints `"errs":[]`. Everything ran in headless Chromium with software graphics. No real phone was used, nor Safari or Firefox. Payouts and probabilities were not changed.

## Part 1: quality governor

The 省電模式 row, its handler and its CSS are gone. The mode is always automatic, and a stored `blanket-pusher-eco` is deleted on load. The last level, `PF.force`, `?fix` and the one-time hint stay.

**How a cap is recognised.** Frame intervals are now taken from every screen callback, including the ones level 3 skips, so level 3's own 30 fps limit no longer looks like slowness. A window is suspicious when at least 85% of intervals are within 1.7 ms of the median, at most 3% are faster than that, the median is 18.5–36 ms, and JS work is under 12 ms.

Intervals alone cannot settle it: a phone with a slow graphics chip can also sit at exactly 33.3 ms. So the governor then runs four frames that compute the game but do not draw it. If the interval does not shorten, the screen is capped. If it does, drawing is the slow part and the level goes down as before.

Once a session is marked capped, 33 ms counts as normal, level 3 steps up at once, and other levels step up after 30 s with low work. If a step down leaves the interval unchanged, the same check runs and the step is undone. If the cap is lifted, the mark is cleared.

**The cost:** those four frames hold the 3D picture still for about 130 ms at 30 fps. It happens at most once a minute, and only while a cap is suspected. The game keeps running underneath.

Results from the synthetic feed, `__pusher.PF.feed([interval, work] or function, seconds, startLevel)`:

| feed | start → end | highest level |
|---|---|---|
| 33.3 ms, 5 ms work | 0→0, 1→0, 2→0, 3→0 | the start level |
| intervals of 33 and 34 ms, 9 ms work | 0→0 | 0 |
| capped, 8% of frames at 50 ms | 1→0 | 1 |
| capped, only 70% in the cluster | 0→0 (one step down, undone 3 s later) | 1 |
| cap switched on, then off | 0→0 | 0 |
| noisy 30–55 ms, 20 ms work | 0→3 in about 10 s | 3 |
| slow CPU, 26 ms work | 0→3 | 3 |
| slow graphics, steady 33.3 ms, 5 ms work | 0→3 | 3 |
| slow graphics, irregular, somewhat faster at each level | 0→3 | 3 |
| 16.7 ms | 0→0, 3→0 | the start level |
| 8.3 ms | 0→0, 3→0 | the start level |
| 11.1 ms | 2→0 | 2 |
| 50 Hz display, 20 ms | 2→0 | 2 |

One live run with the page's animation callbacks held to 30 per second started from a stored level 3. It was marked capped at 9 s and rose to level 2, then to level 1 at 39 s.

**Limits:** real iOS Low Power Mode was not tried. A capped phone that also needs more than 12 ms of JS per frame is treated as slow unless it has already been marked capped.

## Part 2: weather day

The weather changes at 05:00 local, like the morning gift, and the popover says so. A new day is counted by the first coin dropped after 05:00. Before, a page left open could count the day without a drop. Each drop checks the date itself, so weather and gift change on the same drop.

A date stored under the old midnight rule can be one day ahead between midnight and 05:00. It is kept, so the same day is not counted again after 05:00. If the player had switched the weather off that night, it stays off until 05:00.

Tested with a shifted clock (Asia/Taipei): an old save opened at 02:00, a reload, drops at 04:59, 05:00:05 and 00:10 the next night, a page left open across 05:00, and a drop 3 s after 05:00. Each day was counted once. Daylight-saving changes and moving between time zones were not tested.

A player who updates between midnight and 05:00 will see the weather go back to the previous day's until 05:00.

## Part 3: the three old combos

漏電 has a big electric eel jumping out of the puddle, with small ones around it, bolts hitting the water and a puddle that flickers for 2 s. 火龍捲 has a fire dragon whose body winds around the tornado. 土石流 has a mud monster and two small ones pushing the slide, with flying rocks and mud that is easier to see.

The new code only reads the state of the combo and never touches coins or payouts. The pool is still 26 props. Five textures were added, uploaded at load, with the existing prop material and no new shader. New particle and companion counts go through `CCFG.q` (settings in `CCFG.old`). The main eel, the dragon's head and the three mud monsters always appear. The older particle bursts these combos already had are not scaled by `CCFG.q`, as before.

Offline sound peaks are 0.11 (漏電), 0.13 (火龍捲) and 0.12 (土石流). The twelve newer combos' sounds range from 0.05 to 0.14. The older water, thunder, wind and fire sounds still play underneath, and that mix was not measured.

`sheet-old3.png` shows before and after at 390×844. I also looked at 360×640, at levels 0 and 3. In the captured frames nothing covers the queue, purse, message band or buttons. The sleeper's speech bubble can cover part of a centrepiece. Before and after are separate random boards, so coin positions differ. The 360×640 shots predate a last fix to how the dragon and mud monster leave (they now take about half a second). That fix was checked separately, as was a new round in the middle of combos: no props were left behind.

The "after" frames on the sheet are from `q4.html`, except the last two 土石流 frames: the capture ran out of time there, so those two are from the build just before the last fix.

Not measured: drawing cost of the new props, and how the sounds seem to a person.

## Part 4: start countdown

**It could happen, and I reproduced it.** The buttons go live at most 3 s after the intro block appears, even if the page is still loading, and the countdown was armed at that same moment. With the site's real scripts, 360×560, an empty profile and font files delayed by 4 s, the countdown started 1.2 s *before* window load and the tutorial opened 4.0 s after it. That matches the tester's report of about 4.5 s.

The countdown now waits for window load and fonts, with a ceiling of 8 s after the card is shown. The buttons still go live as early as before. Tapping elsewhere on the card while waiting cancels the countdown, as it does during the countdown (tested). Tapping 直接開始玩 while waiting starts the game (tested).

Times in ms since navigation, full CPU speed. "Before" is `q3.html`.

| case | before: load / countdown starts / tutorial | after: load / armed / tutorial | armed by |
|---|---|---|---|
| no delay | 1235 / 3699 / 8732 | 1064 / 2781 / 8015 | loaded |
| fonts +2.5 s | 4797 / 5162 / 10263 | 6278 / 6647 / 11883 | loaded |
| fonts +4 s | 7151 / 5950 / 11131 | 7602 / 8266 / 13547 | loaded |
| fonts +6 s | 9121 / 5867 / 11340 | 9309 / 8698 / 14994 | ceiling |
| three.js +3 s, fonts +3 s | 9959 / 8870 / 14085 | 9905 / 10294 / 15510 | loaded |
| fonts +15 s | not loaded / 5810 / 10857 | not loaded / 8645 / 15388 | ceiling |

At 4× CPU slowdown all six cases reached the ceiling, so on a very slow phone the countdown can still start before loading ends. That is the ceiling you asked for; the number is `PSET.ceil`.

With `?debug`, the timestamps are in `__pusher.PSET.log`: card shown, scene ready, intro block seen, buttons live, countdown armed, countdown fired, window load, fonts ready. "Fonts ready" can appear very early when the browser has not yet asked for any font. The countdown does not rely on that entry: it checks the current font status when it arms.

## For the merge

Edits outside the PERF, WEATHER and STAGEC blocks:

- `renderSheet`: the `PF.sheet` line is removed.
- `frame`: `draw()` is skipped during the four check frames.
- `autoFrame`: one debug timestamp.
- `elemDraw`: the puddle opacity expression.

Test scripts and logs are in `t/`: `gov.mjs`, `caplive.mjs`, `wx.mjs`, `shot3.mjs`, `fn.mjs`, `snd.mjs`, `cold.mjs`, `tapwait.mjs`.
