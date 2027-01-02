# Hitch sources — coin pusher

Base = `base.html` (864,723 bytes). After = `s4.html`. Everything was measured in headless Chromium with software GL on a shared 4-core machine whose load stayed between 15 and 25 from other jobs. No phone, no GPU.

## How it was measured

| tool | what it does |
|---|---|
| `bench/hitch.mjs` + `bench/hcinst.js` | One scripted session of 54,060 frames (15 simulated minutes, 77 scenes) stepped on a virtual clock: `tick(1/60)` every frame, `draw()` every third frame and on every frame with a scripted event. Per frame it records tick ms, draw-preparation ms (draw minus `renderer.render`), GL submission ms, and counters: `compileShader`, `linkProgram`, `texImage2D` / `texSubImage2D` with size and stack, `createVertexArray`, `createBuffer`, canvases created and resized, 2D-canvas calls, `toDataURL` / `toBlob`, DOM writes (and how many wrote the value already there), `innerHTML` writes, layout-property reads and whether a write preceded them, audio nodes created, timers set. Per scene: CDP `LayoutCount`, `RecalcStyleCount` and their durations. A CPU profile (250 µs) is taken for every 240-frame chunk; slow frames get their top functions and garbage-collector time from it. `--heap` switches to the sampling heap profiler (bytes allocated per frame, by function). |
| `bench/report.mjs` | Tables from the JSON of a run. |
| `t/micro.mjs` | Each known source alone, repeated, minimum and median, at 1×, 4× and 6× CPU throttle. The minimum is used because the machine was busy; the median is given where it says something. |
| `t/rt.mjs` | Real frame loop, real clock: title card up for 4 s, then 85 s of play with a nuke, two prizes, a UFO, a sleeper push-off, 暴風雪, a chess piece, a celebration, frenzy and a black hole. Lists what was compiled, uploaded or created after the card was dismissed. |

Scenes of the session: 5 s settle; steady table; each of the 12 nightmares (fire, thief, turn, tax, fake, gum, nuke, alien, ufo with taps, hole, moth, wakeup) and a second nuke; the 12 newer combos by `cStart`, the 3 older ones by dropping both element coins; chess `XC.setup` ptr, ptrScreen, mhp, eat (red and black), face, castle, race; all 20 pieces by `XC.spawn`; a three-coin stack; six celebration tiers and `J.win(130)`; frenzy with a drop every 0.1 s; slot ×4; two sleeper push-offs; new round; prizes pushed off; 8 weathers with the popover opened; 24 equipment grants and wears; the four sheets; queue popover; share card made and opened; goal chest opened twice; backup and the first press of restore; ribbon + nightmare message + weather popover + queue popover at once; four bed shakes; steady table again. Coverage read back from the save at the end: all 15 combos found, all 12 nightmares met, 13 chess kinds and 9 chess interactions.

Three things about the numbers:
- **Times from the long session are not usable.** With the machine that busy the median frame read 45 ms in base and in the fixed file alike. The counters from it are exact. All times below come from `t/micro.mjs`.
- **4× and 6× are CPU throttling only.** They scale JavaScript, layout and style. They say nothing about a phone's GPU, texture upload speed or memory.
- **Anything that touches GL is distorted by software GL.** A texture upload or a read-back of the canvas waits for the software rasteriser. Those rows say "GL" and should be read as "this is a synchronous GPU operation", not as a duration.

My first base run was invalid and was thrown away: the test library's click on 直接開始玩 was swallowed by the title card's tap gate, so the whole session ran with the card up and no nightmare ticked. The library now refuses to continue unless the card is gone.

## The sources, worst first

"Count" is over the 53,760 frames after the first 5 seconds of the session. Times are the minimum over repeats, base → after, at 1× / 4× / 6×.

| # | source | when it happens | cause | base count → after | cost base → after, 1× / 4× / 6× | status |
|---|---|---|---|---|---|---|
| 1 | Monster face texture redrawn and re-uploaded (1024×512 + mipmaps, 0.7 M pixels with mips) | Every time the monster changes to an expression that is not cached: measured 26 times a minute in ordinary play | PERF's face cache had 3 slots for 9 expressions (sleep, poke, joy, frown, roll, flat, cry, cross, drool). Sleep is pinned, the other eight fought over two slots | 1,084 uploads → 3 | Canvas redraw in tick 0.4 / 0.5 / 3.6 ms → same per redraw, 361× fewer. The upload itself is GL: not measurable here | **Fixed**: 5 slots (6 with ≥ 4 GB, 3 on ≤ 2 GB or sessions that start at level 2–3); poke, joy, frown, roll drawn and uploaded under the title card |
| 2 | Forced layout on every drop | Each coin dropped; up to 6.7 times a second when the finger is held | `showQueue()` read `offsetWidth` to restart an animation whose elements had just been rebuilt (they restart anyway); `updateHud()` read the buff strip's `clientWidth` after writing the frenzy bar | 11.1 layouts per drop → 0.9 | `drop()` call 2.2 / 3.4 / 15.0 ms → 0.9 / 1.0 / 1.1 ms. Layout + style per drop 5.4 / 18.5 / 32.2 ms → 2.1 / 6.7 / 9.6 ms | **Fixed** |
| 3 | Forced layout every frame while the sleeper's talk bubble is up | About 2 s out of every 15–20 s, and after every push-off | `draw()` read `offsetWidth`, `clientWidth`, `clientHeight` and wrote `left` / `top` every frame | 25 s of idle play: 248 layouts → 14 | Layout + style over those 25 s: 92 / 369 / 662 ms → 10 / 47 / 49 ms | **Fixed**: sizes measured once per sentence and every 0.5 s; position written only when it changes |
| 4 | Forced layout on every streak step and every pay-counter step | While coins are falling: the ×N 連掉 badge and the +N counter | `void el.offsetWidth` between removing and adding the `bump` class | part of the 37,990 → 5,974 forced layouts in the session (0.707 → 0.111 per frame) | included in rows 2 and 3 | **Fixed**: two identical keyframe sets, alternated |
| 5 | Shader compile + link in the middle of play | First alarm-clock prize of a session (in the soak: minute 10; in my session: during the tax nightmare) | The clock's top is the only material with a texture and vertex colours. The warm-up render only covers what is in the scene at start | 2 compiles, 1 link → 0 | GL. On phones a compile + link is commonly tens of milliseconds | **Fixed**: one of each prize is built off-screen under the title card and compiled |
| 6 | Coin icon rendered and PNG-encoded on first sight | The drop that first shows a coin type in the queue; first message with that icon; first chess intro. 66 types | `coinIcon()` makes a 112×112 canvas, draws the coin and calls `toDataURL()` synchronously | 41 → 1 (one type was needed before its turn in the queue came) | 1.0 / 4.6 / 9.0 ms (6× is the median; its minimum hit a cached one) → 0.2 / 0.1 / 0.2 ms | **Fixed**: all icons pre-rendered by the warm queue |
| 7 | New sleeper built on the frame it drops in | After every push-off | `buildSleeper()` makes about eight geometries (rounded boxes, capsule, spheres) plus outlines, new materials, a 256×256 blanket texture | every push-off | Tick in which the new sleeper appears 10.8 / 47.3 / 65.6 ms → 1.8 / 8.3 / 8.2 ms | **Fixed**: the next one is built in a calm frame beforehand, its blanket texture uploaded then |
| 8 | Prize model built on spawn | Every 90 coins pushed off (60 in fog), chest prize, slot 777, sleeper gifts | `prizeMesh()` builds rounded boxes and outlines; first of a kind also draws its face texture; everything disposed when it falls | every spawn | warmer 1.8 / 5.8 / 8.5, clock 0.9 / 3.2 / 6.9, pillow 1.2 / 4.3 / 8.4 ms → 0.0–0.2 / 0.0–0.2 / 0.0–0.7 ms. First of a kind 1.5–1.9 / 5–11 / 9–17 ms → 0.1–0.3 / 0.6–1.0 / 0.1–1.0 ms | **Fixed** for five kinds (pool of two per kind). **Not fixed** for cat and dog: 3.6–4.0 / 16–17 / 25 ms, unchanged; they carry animated parts whose reset I did not want to guess |
| 9 | Every canvas texture redrawn in one task when fonts arrive | Once or twice per session, whenever the two font promises resolve; on a slow connection that is during play | `TEXTURES.forEach(redraw)`: 49 scene textures, 11.1 M pixels, the 2048 atlas alone is half the time. Afterwards every visible texture uploads in the next frame and every hidden one on the frame its effect first shows | one or two bursts | Redraw 14.7 / 23.7 / 73.5 ms in one task, then one frame that uploads 11 M pixels (GL: 90 / 342 / 466 ms here) | **Changed**: while the title card is up, as before, and the uploads happen under the card; during play, one texture per frame, uploaded in that frame. The atlas redraw is still one job of about 7 / 10 / 45 ms. Not exercised in real time |
| 10 | Share screenshot: the whole 3D canvas drawn into a 2D canvas | 0.35 s after a sleeper tips; when a moment is registered; during a record streak every 0.6 s | `grab()`: `drawImage(renderer.domElement)` into a new 540×803 canvas. This is a synchronous read of the GL canvas | 83 grabs, 83 new canvases → 57 new canvases in s2 (streak shots reuse theirs); s4 also takes fewer streak shots, not counted | GL: 685 / 715 / 676 ms here, and 54–127 s when the software rasteriser had a queue (暴風雪 with a streak). These figures are the software renderer; a phone reads back in milliseconds, but how many is unknown | **Reduced**: the streak shot reuses its canvas and is taken at most every 1.5 s instead of 0.6 s. The read-back itself is **not fixed** |
| 11 | Garbage from the physics step | Every frame; it decides how often the collector runs | Boxed numbers and arrays reallocated inside the step (see the garbage table) | 620 KB per frame → 330 KB | Collector time cannot be attributed per frame here | **Reduced by 47 %** |
| 12 | Physics step when everything wakes | Nuke blast, UFO release, 暴風雪, frenzy with fast drops | `world.step` with 100+ awake coins: more contacts, more solver work. 85–90 % of all JavaScript time | — | Worst tick inside the event at 1× (unseeded random, one run each, so ±30 %): base plain 8.7, nuke 17.8, UFO 12.1, 暴風雪 18.2, frenzy 12.1, celebration 9.5 ms; after 5.9, 16.6, 10.3, 11.8, 8.6, 12.1 ms. The step's arithmetic is unchanged, so the differences are noise plus less garbage. 4× and 6× runs of this row did not finish (they stall on the screenshot read-back under software GL) | **Not fixed**: the remaining levers (solver iterations, sleep thresholds) change how far a push carries |
| 13 | Blanket face of a sleeper seen for the first time | First time each of the cast appears | `blanketTex()` 256×256 drawn and uploaded on the frame of the drop-in | 10 → 9, but moved | small (256×256) | **Moved**: drawn and uploaded one or more frames ahead by the warm queue |
| 14 | Countdown labels | Once a second during a nuke; each change of the 1–3 small tags (tax, fake coin) | `tagSet()` / nuke tag redraw a 96×96 or 160×160 canvas and re-upload it | 76 + 63 → 77 + 61 | 9,216 and 25,600 pixels per upload | **Left**: the text really changes; the textures are tiny |
| 15 | Equipment textures | Each equipment change | cloth 768×256 and 160×160 item sprites redrawn | cloth 10 → 9; item sprites are in the 160×160 count of row 14 | small | **Left**: happens on a player action in a sheet |
| 16 | `save()` | Every 5 s and after purchases, push-offs, equipment changes | `JSON.stringify(S)` + `localStorage.setItem`, synchronous | — | Seen as 2–4.5 ms in two profiled frames on the loaded machine | **Left**: moving the write changes when progress is safe; not worth the risk for this size |
| 17 | Audio nodes | Every coin hit, landing, payout | Three nodes per coin sound (source, filter, gain), by design | 2.16 per frame → 2.21 | not measurable separately | **Left**: sources cannot be reused; the count is already capped by the sound code |
| 18 | Governor changes resolution or probes during a big moment | When a 3-second window ends inside one | `apply()` resizes the canvas; the 30-fps probe skips drawing for four frames | not counted (the session runs with `fix`, governor off) | — | **Changed**: a verdict that falls inside a camera punch, a wake-everything event, frenzy, a coin shower, slow motion or an active nuke / UFO / black hole is skipped, at most three in a row. Logic only; not driven with fake frame times |
| 19 | New round | 重新開始, lab switch | clear + new sleeper + about 70 coins spawned | — | 9.2 / 51.9 / 58.0 ms → 8.1 / 29.9 / 45.8 ms | **Left** (excluded by the target) |

## Counters, base → after

Session counters are from `w/base2-1x.json` and `w/s2c-1x.json` (s2; s3 and s4 add the pools, the garbage cuts and the screenshot interval and were checked on sub-sessions, not on a third 80-minute run).

| counter (53,760 frames) | base | after |
|---|---|---|
| `compileShader` after start | 2 | 0 |
| `linkProgram` after start | 1 | 0 |
| texture upload calls | 2,548 | 364 |
| texture pixels uploaded | 575.5 million | 8.0 million |
| of which 1024×512 face | 1,084 | 3 |
| forced layouts (CDP `LayoutCount`) | 37,990 = 0.707 per frame | 5,974 = 0.111 per frame |
| style recalcs (CDP) | 38,910 = 0.724 per frame | 6,710 = 0.125 per frame |
| layout-property reads | 51,705 = 0.962 per frame | 9,323 = 0.173 per frame |
| of which after a write | 30,999 = 0.577 per frame | 4,628 = 0.086 per frame |
| DOM writes | 227,787 = 4.24 per frame | 230,460 = 4.29 per frame |
| of which wrote the value already there | 148,178 = 2.76 per frame | 150,558 = 2.80 per frame |
| `innerHTML` writes | 18,700 = 0.348 per frame | 18,229 = 0.339 per frame |
| 2D-canvas calls | 16,881 | 5,034 |
| canvases created | 218 | 126 |
| audio nodes created | 116,043 = 2.16 per frame | 118,701 = 2.21 per frame |
| programs at the end | 19 | 19 (all from the start) |
| page errors / scene errors | 0 / 0 | 0 / 0 |

DOM writes did not go down: most of them are `updateHud()` five times a second and on every drop rewriting text and classes that have not changed. Writing the same text or class is cheap in Chromium (no layout follows, which is why forced layouts fell without these falling). I left them.

Real clock, real frame loop (`t/rt.mjs`, 85 s after the card was dismissed):

| after the title card | base | s3 |
|---|---|---|
| shader compiles / links | 2 / 1 | 0 / 0 |
| 1024×512 uploads | 27 | 2 |
| 256×256 uploads | 14 | 1 |
| 96×96 and 160×160 label uploads | 8 | 54 (this run happened to show a long tax countdown) |
| coin-icon canvases + PNG encodes | 30 | 0 |
| screenshot canvases | 24 | 9 |
| warm-queue jobs left when the card went | — | 0 of 383 (card was up 4 s) |

## Garbage per frame

Sampling heap profiler, steady play, 116 coins, level 0. About 29 KB of every figure is the test's own seeded random-number wrapper.

| step | KB per frame | what was removed |
|---|---|---|
| base (= PERF's result, re-measured) | 620.4 | |
| world bounding box copy: six running extremes start as numbers | 553.1 | 62 KB: they started as `undefined`, so each assignment boxed a number |
| solver copy: `computeGWlambda` and `addToWlambda` written inline | 451.1 | 131 KB: one boxed number per equation per iteration as a method argument or return value |
| convex clipping copies: scratch lists keep their storage | 329.9 | 79 + 36 KB: `length = 0` releases an array's storage, so every push after it allocated |

What is left, by function: SAP broadphase pair lists 65 KB and `World.internalStep` 43 KB (both reset their arrays with `length = 0`, inside the library), `clipFaceAgainstHull` 35 KB, `computeB` 20 KB, friction-equation set-up 16 KB, `getContacts` 14 KB, the game's own contact shortcut 14 KB, separating-axis helper 11 KB. Going further means copying `internalStep` out of the library.

All three changes keep every floating-point operation and its order. Proof: the seeded 7,200-frame game is identical between stock cannon (`?noperf`) and the patched file, and between base and the patched file (see the report).

## Against the targets

| target (110 coins, level 0, 1×, this environment) | result |
|---|---|
| No frame's JS above 16 ms outside the first second and a new round | **Not met at big moments.** Plain play: worst tick 8.7 ms in base, 5.9 ms after. Nuke blast 17.8 → 16.6 ms, 暴風雪 18.2 → 11.8 ms (single runs): that is the physics step with everything awake. The non-physics spikes that pushed frames over (new sleeper 10.8–19.6 ms, first prize of a kind, icon encode, per-drop layouts) are gone |
| Zero shader compiles after the title card | **Met**: 0 in the stepped session and 0 in the real-time run |
| Zero texture uploads after the title card | **Not met, by design of what remains.** 364 uploads / 8.0 M pixels left in 15 minutes (was 2,548 / 575 M): countdown and tag labels that change, equipment textures on a player action, 3 rare faces, and the next sleeper's blanket (uploaded ahead, not at the drop-in). Late fonts would add one pass over all textures, spread over frames |
| Garbage per frame as low as can be shown | 620 → 330 KB |
| No long task over 50 ms after start | **Cannot be shown here.** With software GL every screenshot read-back is 0.6 s or more, and the machine load put ordinary frames over 50 ms. In the isolated measurements nothing in JavaScript reaches 50 ms at 1× except the read-back; at 6× a new round (46 ms) and the nuke's worst tick do |
