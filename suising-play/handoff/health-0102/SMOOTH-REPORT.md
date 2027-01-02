# Smoothness and robustness pass — report

Final file: `hc-smooth/s4.html`, 882,458 bytes, sha256 `0861c910c0b346a922adedf4f84837425def947229b1118b86de9a043882b5b1`. Start: `hc-smooth/base.html`, 864,723 bytes. Milestones `s1.html` … `s4.html`, each with a `.diff` against the one before. Against base the final file adds 243 lines and changes 38; every edit carries `/* HC */`. Nothing was removed, renamed or moved.

Everything was measured in headless Chromium with software GL on a shared 4-core machine that ran at a load of 15–25 from other jobs the whole time. **No phone and no GPU were used.** Counters are exact. Times are minima over repeats of one thing measured alone; the long session's own frame times were unusable and are not quoted. `HITCHES.md` has the method and every hitch source in detail.

## Short version

- One block throwing an exception used to freeze the picture for good. Now that block's event is ended, the rest keeps running.
- Mid-play texture uploads fell from 575 million pixels to 8 million over the same 15-minute session; shader compiles after start from 2 to 0.
- Forced layouts fell from 0.71 to 0.11 per frame. One `drop()` went from 2.2 ms to 0.9 ms at 1× and from 15.0 ms to 1.1 ms at 6×.
- A new sleeper no longer costs a 10.8 ms tick at 1× (65.6 ms at 6×); it is built ahead: 1.8 ms (8.2 ms at 6×).
- Garbage per frame at 116 coins: 620 KB → 330 KB, with identical physics.
- What I could not make smooth: the physics step itself when everything wakes (nuke blast about 17 ms at 1×), and the share screenshot, which reads the 3D canvas back synchronously. The second one is the first thing to look at on a real phone.
- The proof tools inherited from the PERF pass were not testing what they claimed (details below). They are fixed; PERF's physics patches were re-proved with them and hold.

## Milestones

| file | bytes | what |
|---|---|---|
| s1 | 868,522 | Main-loop isolation |
| s2 | 876,078 | Warm queue (icons, faces, prizes, next sleeper's blanket), 19th program, face cache 3 → 5/6, forced layouts (talk bubble, queue, streak badge, pay counter, buff strip), late fonts through a queue, governor skips verdicts in big moments, hold-to-drop stops in background, three security patches |
| s3 | 882,294 | Garbage cuts in the physics copies, prize pool, next sleeper prebuilt |
| s4 | 882,458 | Streak screenshots at most every 1.5 s (was 0.6 s) |

## Hitch sources, before → after

Minimum over repeats at 1× / 4× / 6× CPU (`t/micro.mjs`). "GL" = a synchronous GPU operation whose duration here is the software rasteriser's and means nothing for a phone.

| source | base | after |
|---|---|---|
| One `drop()` call | 2.2 / 3.4 / 15.0 ms | 0.9 / 1.0 / 1.1 ms |
| Layout + style work per drop | 5.4 / 18.5 / 32.2 ms, 11.1 layouts | 2.1 / 6.7 / 9.6 ms, 0.9 layouts |
| 25 s of idle play (talk bubble, idle hint): layout + style | 92 / 369 / 662 ms, 248 layouts | 10 / 47 / 49 ms, 14 layouts |
| First sight of a coin type in the queue (icon + PNG encode) | 1.0 / 4.6 / 9.0 ms | 0.2 / 0.1 / 0.2 ms |
| Tick in which a new sleeper appears | 10.8 / 47.3 / 65.6 ms | 1.8 / 8.3 / 8.2 ms |
| Prize spawn: warmer, clock, pillow | 1.8, 0.9, 1.2 / 5.8, 3.2, 4.3 / 8.5, 6.9, 8.4 ms | ≤ 0.2 / ≤ 0.2 / ≤ 0.7 ms |
| Prize spawn: cat, dog | 4.0, 3.6 / 16.2, 17.4 / 25.7, 25.2 ms | unchanged |
| Face redraw on a cache miss (canvas part) | 0.4 / 0.5 / 3.6 ms, 1,084 times in the session, each followed by a 1024×512 upload (GL) | same cost, 3 times |
| Shader compile + link (first clock prize) | once, GL | none |
| All textures redrawn when fonts arrive | 14.7 / 23.7 / 73.5 ms in one task + one frame uploading 11 M pixels (GL) | under the title card: unchanged and hidden by the card. During play: one texture per frame; the atlas alone is 7 / 10 / 45 ms |
| Share screenshot (`drawImage` of the GL canvas) | GL: 0.7 s here, every 0.6 s during a record streak | GL: same per shot; during a streak at most every 1.5 s |
| New round | 9.2 / 51.9 / 58.0 ms | 8.1 / 29.9 / 45.8 ms |
| Worst tick in plain play, 108 coins, 1× | 8.7 ms | 5.9 ms (single run) |
| Worst tick in a nuke / UFO / 暴風雪 / frenzy, 1× | 17.8 / 12.1 / 18.2 / 12.1 ms | 16.6 / 10.3 / 11.8 / 8.6 ms (single runs, ±30 %; the physics is unchanged) |

## Counters, before → after

Same scripted session: 54,060 frames = 15 simulated minutes, 77 scenes, level 0; counted over the 53,760 frames after the first 5 s. "After" is s2 for this table (the 80-minute run was not repeated for s3 and s4, which change no counter in it except screenshots and garbage).

| counter | base | after |
|---|---|---|
| shader compiles after start | 2 (+1 link) | 0 |
| texture uploads after start | 2,548 calls, 575.5 M pixels | 364 calls, 8.0 M pixels |
| forced layouts | 0.707 per frame | 0.111 per frame |
| style recalcs | 0.724 per frame | 0.125 per frame |
| DOM writes | 4.24 per frame, of which 2.76 rewrite the same value | 4.29 per frame, 2.80 the same value |
| `innerHTML` writes | 0.348 per frame | 0.339 per frame |
| 2D-canvas calls | 16,881 | 5,034 |
| canvases created | 218 | 126 |
| audio nodes created | 2.16 per frame | 2.21 per frame |
| garbage per frame, steady 116 coins | 620 KB | 330 KB (s3) |
| long tasks | not measurable here (see HITCHES.md, targets) | |

Real clock, 85 s after the title card went (`t/rt.mjs`): compiles 2 → 0; 1024×512 uploads 27 → 2; icon canvases with PNG encode 30 → 0; the warm queue (383 jobs) was empty when the card was dismissed after 4 s.

DOM writes did not fall. Most are `updateHud()` rewriting unchanged text and classes five times a second and on each drop. In Chromium those cause no layout; I left them rather than touch thirty lines of another team's function.

## Robustness

### Main-loop isolation (seam 3)

Before: `frame()` re-arms itself first, so the loop survives an exception, but `draw()` is only reached if `tick()` returns. Any throw in any block therefore stopped the picture, every frame, for as long as the bad state lasted.

`t/fault.mjs` injects a fault into each block for 2.5 s in the real frame loop:

| fault in | base: frames drawn during / after | s3: frames drawn during / after | s3: what happened |
|---|---|---|---|
| nightmare list (PEN) | 1 / 0 | 80 / 52 | caught once, event list reset |
| STAGEB tick | 0 / 0 | 84 / 47 | caught each frame, rest of the group ran |
| STAGEC tick | 0 / 0 | 71 / 51 | caught once, combos reset |
| CHESS tick | 0 / 0 | 75 / 46 | caught each frame |
| EQUIP (top of tick) | 0 / 0 | 87 / 51 | frame-level catch; picture kept drawing |
| WEATHER (top of tick) | 0 / 0 | 88 / 45 | same |
| JUICE (`J.tick()`, first line of tick) | 0 / 0 | 78 / 52 | same; the simulation stood still while the fault lasted |
| one coin type's `tick` | 0 / 0 | 74 / 41 | that coin removed after three failing frames |
| message queue | 0 / 0 | 74 / 46 | caught once, queue cleared |

Base logged 2,178 uncaught errors in that run; s3 none (s4 differs from s3 by one constant in SHARE). Cost when nothing throws: three `try` blocks and twelve integer assignments per frame.

### Concurrency matrix (seam 2)

`t/matrix.mjs`: 26 overlaps. Each: fresh table, the events, 25 s of play with a drop every 0.5 s, 30 more seconds of plain play, then checks: exceptions; caught by the loop guard; nightmare still active; chess actor left; coin still held, gummed or abducted; a drop refused; round state; gravity; simulation speed; physics bodies other than coins and prizes; scene children; DOM nodes; pending timers; popovers.

| overlap | s2 | s3 |
|---|---|---|
| nuke countdown + UFO | ok | ok |
| nuke blast + UFO beam | ok | ok |
| chess actor mid-move + new round | ok | ok |
| two chess actors + new round | ok | ok |
| tower debris + bed collapse | ok | ok |
| tower debris + second tower hit | ok | ok |
| element combo + nuke | ok | ok |
| three combos at once + nuke | ok | one extra body at the end (see below) |
| ribbon + nightmare message + weather popover + queue popover | ok (weather popover stays open, by design) | same |
| sleeper falling + king face-off | ok | ok |
| sleeper falling + nuke | ok | ok |
| sleeper falling + new round | ok | ok |
| black hole + coin-stack scatter | ok | ok |
| black hole + UFO | ok | ok |
| black hole + new round | ok | ok |
| UFO + new round | ok | ok |
| nuke + new round before the blast | ok | ok |
| nuke + new round just after the blast | ok | ok |
| thief + gum + fire + two shakes | ok | ok |
| moth + wakeup + turn | ok | ok |
| frenzy + two slot spins + top celebration | ok | ok |
| all 12 newer combos within 2 s + two celebrations | ok | ok |
| six celebrations on the nuke's blast frame | ok | ok |
| five chess actors requested + a coin stack | ok: two slots; the other three spawns return −1 and nothing else happens | same |
| collection sheet opened during nuke + UFO, closed 5 s later | ok (its ~1,100 nodes stay in the DOM while hidden) | same |
| a new round every 0.5 s during nuke, 暴風雪, chess, UFO, black hole, stack | ok | ok |

No exception, nothing caught by the loop guard, no stuck nightmare, actor, coin flag or input in any case, on either build. Pools: particles, decals, props and actor slots ran dry in the flood cases without any error.

Things the checks flagged that I looked into:
- Simulation speed read 0.76–0.88 in three cases on s2. A later win had started a short slow motion at the instant of measurement. Re-run with the speed sampled every second for a minute: 1.00 for 40 consecutive seconds after the events.
- "One extra body" after three combos + nuke on s3 and not on s2. I did not chase it down. 岩漿 leaves a rock on the table for a set time by design, which fits, but that is a guess.
- The matrix was not run on base.

### New round, restart, hidden tab, back/forward cache (seam 4)

| situation | what the code does | checked how |
|---|---|---|
| New round / restart | `clearBoard()` ends nightmares (`penReset` → `bReset`), effects, elements (`elemReset` → `cReset`), chess (`xcReset`), sprites | The six "+ new round" rows and the restart storm above |
| Tab hidden | `frame()` returns before tick and draw; audio suspended (PERF); DAILY banks the away time; save on hide | Read; PERF's own probe covered time and audio |
| Finger held while the tab goes to the background | **Bug.** The 150 ms hold-to-drop timer kept running when no `pointercancel` came. `t/hold.mjs`: base dropped 20 coins in 3 s of hidden time, spent from the purse and stacked in the air because physics is paused. s4: 0 | Fixed: the hold stops on hidden, blur and pagehide |
| Back/forward cache | `pageshow` resumes audio (PERF). Added: `persisted` resets the frame clock and the hold | Not driven in a browser |
| Timers | 13 `setTimeout` and 3 `setInterval` sites read. None runs a game effect on wall time while the simulation is paused, apart from the hold timer above and the slot reel, which finishes harmlessly | Read |

### Seams where several teams multiplied in a factor (seam 1)

Read against each team's report; nothing driven.

| line | what it computes | verdict |
|---|---|---|
| `addFrenzy`: `n *= WX.k('fz')`, threshold `eqFzNeed()` | 大晴天 fills the meter 1.5× as fast; 午睡枕 needs 0.75×, 抱枕 1.2× of 240 | As both reports say. The HUD shows `S.fz / eqFzNeed()`, so the two stay consistent |
| `startFrenzy`: `eqFzSec()` | 8 s, × 0.7 with 午睡枕; no weather factor | As the EQUIP report says |
| `tick`: `S.sincePrize >= eqPrizeEvery() * WX.k('prize')` | 90, × 4/3 with 狗骨頭 and a dog on the table, × 2/3 in fog | Correct. With both, the interval is 80 while the fog text says 「60 枚一個」. Text only |
| fire nightmare: `C.every * eqSpreadK() * WX.k('fire')` | 電熱毯 ÷ 1.25, 加濕器 ÷ 0.7, 悶熱 × 0.5 | Correct. Element fire (`ignite`) takes the weather factor only, which matches the item texts ("火的惡夢") |
| `comboHit`: `COMBO_BONUS[comboN] * eqComboK()` | 彈簧床墊 × 2, 幸運襪 × 0.5 | Correct. With 幸運襪 the 1-coin steps pay 0.5; the purse keeps fractions and shows whole coins, and the pop-up reads 「+0.5」 |
| slot two alike: `eqSlot2()` | round(2 × 1.5) = 3 with 幸運襪 | As the EQUIP report says |
| DAILY rest: `slotMax * eqRestK()`, `restMax * eqRestK()` | 記憶枕 doubles both caps | Correct. `S.daily.aw` (minutes away, shown in the gift text) is still capped at the undoubled length. Suspected cosmetic, not changed |
| `xcPay`: `round(n * valueMult())` | chess bonuses scale with the value upgrade and 眼罩; not with frenzy or 「接下來幾枚兩倍」 | Consistent across all seven call sites; I did not find a statement in the CHESS report to hold it against |
| `penBeat`: `eqBeatN` | 平安符 × 2 on the nuke reward, 晴天娃娃 × 1.5 rounded | Correct |

### The small yellow ring (seam 5)

Not a bug. It is JUICE's idle hint: `idleTick()` draws a yellow ring and falling twinkles on the blanket at the best column, every 0.85 s once six seconds pass without a drop. Screenshot runs that do not drop always show it.

### Goal row (asked during the pass)

`#gRow` is visible in normal play at 360×560, 360×640, 390×844 and 430×932 with the site's scripts: for a returning player from the first probe, for a new player within 0.7 s of the tutorial ending, with a message showing and during frenzy; no overlap with the stage, weather chip, frenzy bar or 暗袋 button. It is hidden during the tutorial by design. The deployer's "covered by the game area" comes from `elementFromPoint`: the band has `pointer-events:none`, so that call returns `#app` even when the row is plainly on screen. Screenshots: `out/grow-live/`. (An overlap of the site's sound button with 跳過 that I reported first was my harness serving the page at `/`, where nav.js switches itself off.)

## The proof tools were broken

Found partly by the other agent, partly while fixing that:

1. In hold mode the click on 直接開始玩 was dropped by the title card's tap gate. `difftest.mjs` and `pixdiff.mjs` ran with the card up: no nightmare ticked and `shakeBed()` returned at once.
2. Both scripts called `XC.spawn('ju')` and `XC.spawn('ma')`. Those are kind names; the coin ids are `xjR`, `xmR`. No chess actor ever ran in either tool.
3. The forced nuke was knocked off the bed by an earlier combo within half a second; nothing detonated.
4. All of `Math.random` was on one seeded stream, and three.js draws four numbers for every object it creates. A texture created a frame earlier shifted every later game roll, so two builds with the same physics played different games.
5. The title-card-first boot consumes seeded numbers in a different order than the old boot, so `?noperf` and the shipped URL started from different tables.

Now (`bench/lib.mjs`, `difftest.mjs`, `pixdiff.mjs`): the library dismisses the card and throws if it is still up; only game code is seeded; difftest reseeds and rebuilds queue and table at frame 0; it runs a nuke that is kept on the bed until it blows, a UFO that is tapped down, and a black hole; it exits with "INVALID RUN" unless the card is gone and drops, a shake, nightmares, a combo, a chess actor, the detonation, the abduction, the shoot-down and the hole's meal all happened.

Results with the fixed tools, 7,200 frames, 48 checkpoints each (coin count, position and rotation checksum, payout, contact count):

| comparison | result |
|---|---|
| base `?noperf` (stock cannon) vs base `?noperf=gfx` (PERF physics on) | identical |
| base `?noperf` vs base as shipped | identical |
| base vs s1, s2, s3, s4 | identical, each |
| s3 `?noperf` vs s3 as shipped (my inlined solver and clipping against stock cannon) | identical |

Each run: 366 drops, 2 shakes, 5 nightmare kinds, 2–4 combos, 2 chess kinds, a nuke blast, a UFO that held coins and was shot down, a hole that ate 17. The s1 run was made before the three set pieces were added (368 drops, 3 shakes, 5 nightmare kinds, 3 combos, 2 chess kinds) and was not repeated; s2 contains all of s1.

`pixdiff.mjs`, level 0, 814,000 pixels at 12 frames: base vs s1, s2, s3, s4: 0 pixels differ, largest channel difference 0. Base `?noperf` vs base as shipped: 0 pixels over the 8/255 threshold, but a largest difference of 1/255 at two of the twelve frames, so PERF's level 0 is not strictly bit-equal to the unpatched picture.

Limits of this proof: it is one seeded session sampled every 150 frames. It shows these builds agree on it; it does not enumerate contact configurations.

## Bugs and findings

| # | finding | status |
|---|---|---|
| 1 | Any exception in a block's tick or draw froze the picture permanently | Fixed (s1) |
| 2 | Face cache: 9 expressions in 3 slots; a 1024×512 redraw + upload about every 2.3 s of ordinary play. PERF's report says "no upload after the first use of an expression"; that held only for three of them | Fixed (s2) |
| 3 | The 19th shader program: the alarm-clock prize's top material, compiled on first spawn | Fixed (s2) |
| 4 | Hold-to-drop keeps dropping and spending in a hidden tab | Fixed (s2), reproduced before and after |
| 5 | Coin icons: canvas + synchronous PNG encode on first sight, mid-play; cache emptied again when fonts arrive | Fixed (s2): pre-rendered, and re-queued after a font redraw |
| 6 | Per-drop and per-frame forced layouts (queue, talk bubble, streak badge, pay counter, buff strip) | Fixed (s2) |
| 7 | Fonts arriving during play redraw every texture in one task and leave hidden effects to upload at their first big moment | Changed (s2); real-time path not exercised |
| 8 | Sleeper and prize models built on the frame they appear, disposed afterwards | Fixed for sleepers and five prize kinds (s3); cat and dog left |
| 9 | Physics copies still allocated 290 KB per frame through boxed numbers and `length = 0` | Fixed (s3) |
| 10 | `?seg=20000000` crashes the tab, `?iters=2000000000` hangs it (security review P-3) | Fixed (s2): integers 3–32 and 0–40; `?bp` whitelisted |
| 11 | `esc()` did not escape quotes (P-2) | Fixed (s2); sheet DOM and a quoted message are string-identical to base (`t/domeq.mjs`) |
| 12 | Share-record strings from a save relied on one `esc()` (P-1) | Fixed (s2): `< > & " ' \`` backslash and control characters stripped on load |
| 13 | Proof tools: five flaws above | Fixed; PERF's claims re-proved |
| 14 | `bench/taptest.mjs` serves at `/`, where nav.js turns itself off: PERF's 48-run tap sweep ran without the real nav bar | Not fixed (not my tool); reported |
| 15 | Share screenshot reads the GL canvas back synchronously, up to every 0.6 s in a streak | Reduced (s2, s4); the read-back remains |
| 16 | Governor could resize the canvas or start its 4-frame probe inside a big moment | Changed (s2); not driven |
| 17 | Fog text says 60 coins per prize; with 狗骨頭 and a dog it is 80 | Not fixed: text, and touching it is balance territory |
| 18 | `S.daily.aw` cap ignores 記憶枕's doubling | Suspected, cosmetic, not fixed |
| 19 | Collection sheet keeps about 1,100 hidden nodes after closing | Not fixed: replaced on next open, costs nothing while hidden |
| 20 | `save()` writes localStorage synchronously inside the frame every 5 s and on events | Not fixed: 2–4.5 ms seen twice on a loaded machine; deferring it changes when progress is safe |
| 21 | Cat and dog prizes cost 3.6–4.0 ms to build at 1× (25 ms at 6×) | Not fixed: their animated parts would need a reset I could not verify by pixels |
| 22 | One extra physics body 30 s after three combos + nuke on s3 | Suspected harmless (lava rock), not confirmed |
| 23 | Yellow ring on the blanket | Not a bug: idle hint |
| 24 | Goal row "covered" | Not a bug: hit-test artefact |

## Every edit

Outside the HC block:

| where | change | why |
|---|---|---|
| `<style>`, before `</style>` | HC CSS block: `@keyframes jellyB`, `.combo.bumpB`, `.pay.bumpB` | Second copy of the bump animation so it can restart without a layout read |
| `esc()` | escapes `"` and `'` | Security P-2 |
| `OPT` + `hcInt()` | `?seg`, `?iters` clamped integers, `?bp` whitelist | Security P-3 |
| `spawnPrize()` | `prizeMesh(id)` → `hcPrizeGet(id)` | Prize pool |
| `removePrize()` | `disposeGroup` → `hcPrizeBack(o)` | Prize pool |
| `placeSleeper()` | `buildSleeper(k)` → `hcSleeper(k)`; `hcNextSleeper()` after `eqSleeper()` | Use the prebuilt sleeper; queue the next one |
| `showQueue()` | dropped `void el.offsetWidth` | The buttons are rebuilt just above; their animations restart anyway |
| `comboHit()` | `hcBump(el)` | No forced layout per streak step |
| `FEEL.frame()` | `hcBump(el)` | No forced layout per pay-counter step |
| `updateHud()` | `be.clientWidth` → `hcBuffW(be)` | Width from a ResizeObserver instead of a read after writes |
| `tick()` | `try { HC.at = n … } catch → hcFail(0)` around penTick, bTick, cTick, xcTick, eqTick, WX.tick | Isolation |
| `draw()` | two groups the same way; talk bubble through `hcTalk()` and written only on change; `hcPump()` after `SHARE.frame()` | Isolation; no layout read per frame; warm queue |
| `frame()` | `try` around `tick(dt)` and around `draw()` → `hcLoop()` | A throw in one never stops the other |
| `start()` | font handler → `hcRedrawAll()`; `hcWarmQueue()` after the warm-up timer; `HC` in `__pusher` | Late fonts through the queue; start the warm queue |
| SHARE `cleanD()` | strips markup and control characters from kept strings | Security P-1 |
| SHARE `grab(re)` | reuses a canvas passed in | Streak shot no longer allocates 1.7 MB each time |
| SHARE `frame()` | streak shot passes its canvas; interval 600 → 1500 ms | Fewer read-backs in a streak |
| CHESS `xcBuild()` font handler | → `hcRedrawAll()` | Same as `start()` |
| PERF `PF.meter()` | skips `judge()` while `hcBusy()`, at most three windows | No resize or probe inside a big moment |
| PERF `clipAgainstHull`, `clipFaceAgainstHull` copies | count `hcLN` / `nIn` instead of `length = 0` + push; call `hcClip()` | Lists keep their storage |
| PERF `hcClip()` (new, beside `clipFaceAgainstPlane`) | counted version, dot and lerp written out | Same arithmetic, no allocation |
| PERF `clipFaceAgainstPlane` copy | dot and lerp written out; locals start as numbers | Same arithmetic |
| PERF `calculateWorldAABB` copy | extremes start as 0, "unset" is `i === 0` | No boxing |
| PERF `solve` copy | `computeGWlambda` and `addToWlambda` inline when they are the stock methods | No boxed number per equation per iteration |

Inside the HC block (after the PERF block):

| name | purpose |
|---|---|
| `HC`, `HC_G`, `hcLog`, `hcFail`, `hcLoop` | Isolation: state, the three group tables with each block's reset, logging once per distinct error, continue-the-group, frame-level recovery with coin quarantine |
| `HCW`, `hcJob`, `hcPump`, `hcRnd` | Warm queue: up to 9 ms per frame while the title card is up, one job per calm frame during play, on its own random stream |
| `hcTex`, `hcFace`, `hcIcons`, `hcPrizeWarm`, `hcWarmQueue` | What is warmed: texture upload, four faces, 66 icons, one of each prize (and its shader), prize / head / pet faces; sets the face cache size |
| `hcNextSleeper`, `HCS`, `hcSleeper`, `hcSleeperDrop` | Next sleeper's blanket texture and the whole model ahead of time |
| `HCP`, `hcPrizeGet`, `hcPrizeBack` | Prize pool, two per kind, not for pets |
| `hcRedrawAll` | Late fonts: at the card as before plus queued uploads; in play one texture per frame |
| `hcBump`, `HCB`, `hcBuffW`, `HCD`, `hcTalk` | Layout-free animation restart, cached buff-strip width, cached talk-bubble sizes |
| `hcBusy` | "Big moment" test for the governor |
| four listeners | Hold-to-drop stops on hidden, blur, pagehide; `pageshow` persisted resets the frame clock |

## Not verified

- **No real device.** Upload, compile and read-back costs are GPU-side and were only counted. Whether a phone actually stutters less is not shown by anything here.
- **Times are minima on a busy machine**, mostly from 4–40 repeats; the big-moment row is single runs. The 4× and 6× big-moment rows did not finish.
- **The 80-minute session was run on base and on s2 only.** s3 and s4 were checked by the proof suite, the matrix (s3), the isolated measurements (s3) and the real-time run (s3).
- **Late fonts during play**: the queued path ran only in the stepped harness, where fonts arrive before play. Mixed old-font and new-font textures for about a second are expected and not looked at.
- **Governor**: the skip is logic only. Neither the skip nor the step-up path was driven.
- **Prebuilt sleeper with the weather switched off between build and use**: the rebuild path exists and was not driven.
- **Prize pool by eye**: pixel-equal in the proof frames; no long look at a reused prize after many spawns.
- **Garbage numbers are desktop V8.** JavaScriptCore boxes differently; the saving on iPhone may be smaller or larger.
- **Safari and Firefox**: nothing was run there. `ResizeObserver` is used with a fallback; alternating animation names restart an animation in every engine I know of, untested.
- **Back/forward cache** and a truly hidden tab were simulated by overriding `document.hidden`, not by a browser.
- **Matrix on base** was not run; "extra body" on s3 not explained.
- **Seams** were read, not driven.
- **Memory**: the face cache is 5 slots (6 on ≥ 4 GB) of about 4.7 MB each instead of 3; one spare sleeper and up to ten spare prize models are kept. Not measured on a low-memory device.

### What to check first on a real low-end Android

1. Push a sleeper off and start a long streak: does the picture hitch about a third of a second after the sleeper tips and again every second or two during the streak? That is the share screenshot. If it does, it is now the largest remaining hitch and needs a different way of taking the picture.
2. Hold a finger down for fast drops on a full table. Compare with the live version: the per-drop layout work was the biggest JavaScript saving here.
3. Drop a nuke right after starting and again a minute later; push a sleeper off; wait for the first alarm-clock prize. None of these should hitch on first occurrence now.
4. Load on a throttled connection (fonts late) and start playing at once: textures should change font one by one over a second or two without a freeze.
5. Watch memory: if the tab reloads under pressure, note the device's RAM. At ≤ 2 GB the face cache stays at 3; the prize and sleeper spares are not gated.
6. With `?debug`: `__pusher.HC.log` should be empty; `__pusher.HC.W.q.length` should reach 0 within a second or two of the title card.

### And on an older iPhone

1. Same screenshot check as above; Safari's read-back path differs from Chrome's.
2. Rare faces (cry, cross, flat, drool): does the first one hitch? Those are the face uploads that remain.
3. Hold a finger on the table, swipe to the home screen, come back after ten seconds: the purse must not have gone down and no column of coins may be standing in the air.
4. The ×N 連掉 badge and the +N counter must still bounce on every step (they now alternate between two animation names).
5. Low Power Mode: the known issue from the PERF report (a 30 fps display walks the governor down) is unchanged.
6. A long session: Safari's collector behaves differently with 330 KB per frame than V8; watch for a periodic pause every few seconds.
