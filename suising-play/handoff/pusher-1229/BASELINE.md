# Baseline — coins8p/base.html (791,876 bytes, sha256 e2bd5f2a…b33465)

Measured with `bench/bench.mjs` (Playwright, Chromium with software GL: `--use-gl=swiftshader`), viewport 390×844. No real phone was used anywhere in this file.

## How the numbers were taken

- **Play phases** are stepped by the driver, not by the page's own frame loop: the game is paused and the driver calls `tick(1/60)` then `draw()` for a fixed number of frames, with `Math.random` seeded. Every run therefore simulates the same amount of game time with exactly one physics substep per frame, however slow the machine is. A first attempt with the page's real frame loop was unusable: software GL held the page at 7–10 fps, the game clamps dt to 0.05 s, and everything ran in slow motion with 2–3 substeps per frame.
- **Times are noisy** (other jobs on the same 4 cores; the same phase measured 8.6, 18.5 and 38 ms per substep in three early runs). Trust the counters: draw calls, triangles, bodies, contacts, SAT calls, bytes allocated. For times, compare runs taken back to back.
- **4× and 6×** use CDP `Emulation.setCPUThrottlingRate`. That slows JS uniformly, so those rows are roughly the 1× rows multiplied; they say nothing about a phone's GPU, memory bandwidth or thermal behaviour.
- **Garbage** is the total bytes seen by the V8 sampling heap profiler (collected objects included) divided by frames. `performance.memory` does not move inside a synchronous loop, so the heap-sawtooth method gave 0 and was dropped.
- **GPU time could not be measured**: `gl.finish()` returns in 0 ms under software GL. Pixel counts are given instead.
- Columns: *JS p50/p95* = tick + draw per frame; *step* = `world.step`; *logic* = rest of tick; *prep* = draw without `renderer.render`; *render* = `renderer.render` (command submission only). *SAT* = calls per frame into cannon's generic convex–convex test. Heavy-moment phases start from a ~110-coin table.

## Per phase

| phase | CPU | coins | JS p50 | JS p95 | step | logic | prep | render | draw calls (max) | triangles (max) | bodies | contacts | SAT/frame | particles max | garbage KB/frame | heap MB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| steady, ~60 coins | 1× | 60 | 4 | 8.2 | 3 | 0.1 | 0.2 | 0.6 | 110 (133) | 99,822 (105,758) | 68 | 303 | 210 | 77 | 739 | 33.93 |
| steady, ~60 coins | 4× | 60 | 17.4 | 30 | 12 | 0.4 | 1.3 | 3.1 | 111 (115) | 99,866 (105,708) | 68 | 285 | 204 | 76 | 713 | 32.77 |
| steady, ~60 coins | 6× | 60 | 24.8 | 41 | 16.6 | 0.2 | 1.8 | 4.8 | 111 (115) | 99,864 (105,708) | 68 | 279 | 196 | 73 | 714 | 28.91 |
| steady, ~110 coins | 1× | 110 | 10.6 | 17.4 | 9.2 | 0.1 | 0.2 | 0.7 | 111 (125) | 158,812 (166,050) | 118 | 534 | 501 | 57 | 1748 | 33.43 |
| steady, ~110 coins | 4× | 110 | 36.6 | 46 | 30.8 | 0.4 | 1.5 | 3.3 | 116 (132) | 159,992 (162,602) | 118 | 564 | 482 | 130 | 1593 | 31.13 |
| steady, ~110 coins | 6× | 110 | 51.5 | 64.3 | 42.6 | 0.9 | 2.4 | 5.4 | 116 (132) | 159,950 (162,590) | 118 | 566 | 466 | 93 | 1413 | 27.29 |
| steady, ~150 coins | 1× | 148 | 12.8 | 18.3 | 11.5 | 0.1 | 0.3 | 0.7 | 113 (123) | 204,810 (208,678) | 156 | 794 | 660 | 118 | 2004 | 42.91 |
| steady, ~150 coins | 4× | 103 | 36 | 48.9 | 30.3 | 0.5 | 0.9 | 3.5 | 113 (119) | 150,590 (152,832) | 111 | 555 | 415 | 31 | 1398 | 39.51 |
| steady, ~150 coins | 6× | 131 | 75.3 | 92.1 | 68.3 | 0.6 | 1.5 | 4.4 | 66 (69) | 173,370 (176,884) | 137 | 641 | 550 | 25 | 1965 | 35.72 |
| nuke (countdown + blast + cloud, 17 s) | 1× | 108 | 8.3 | 14.4 | 7.2 | 0.1 | 0.2 | 0.6 | 91 (106) | 151,120 (153,556) | 115 | 523 | 445 | 140 | 1109 | 42.51 |
| nuke (countdown + blast + cloud, 17 s) | 4× | 105 | 30.1 | 46 | 23.1 | 0.3 | 0.9 | 2.8 | 88 (101) | 146,990 (153,140) | 112 | 513 | 413 | 147 | 890 | 40.51 |
| nuke (countdown + blast + cloud, 17 s) | 6× | 106 | 47.4 | 69.4 | 38.5 | 0.5 | 1.5 | 3.9 | 65 (79) | 143,854 (148,586) | 112 | 499 | 397 | 142 | 912 | 32.56 |
| UFO (13 s) | 1× | 102 | 8 | 13.7 | 7 | 0.1 | 0.2 | 0.6 | 122 (129) | 146,382 (172,000) | 108 | 506 | 417 | 62 | 1392 | 41.46 |
| UFO (13 s) | 4× | 101 | 31.7 | 44 | 26.3 | 0.6 | 1.1 | 3.5 | 123 (129) | 147,774 (172,532) | 108 | 385 | 396 | 63 | 1197 | 40.31 |
| UFO (13 s) | 6× | 101 | 53.7 | 85.5 | 45.4 | 1 | 1.7 | 5.3 | 102 (108) | 143,396 (168,160) | 107 | 475 | 394 | 60 | 1214 | 32.22 |
| element combo — steam | 1× | 96 | 8.4 | 13.5 | 7.3 | 0.1 | 0.3 | 0.5 | 64 (69) | 132,288 (148,668) | 102 | 465 | 401 | 105 | 1458 | 28.76 |
| element combo — blizzard | 4× | 105 | 35.9 | 45.7 | 30.8 | 0.7 | 1 | 3 | 93 (96) | 147,692 (151,234) | 112 | 496 | 446 | 115 | 1339 | 30.33 |
| element combo — blizzard | 6× | 107 | 75.3 | 139.8 | 63 | 1.3 | 3.2 | 5.7 | 68 (75) | 145,616 (149,062) | 113 | 583 | 404 | 124 | 1236 | 36.42 |
| two chess actors (俥 + 傌) | 1× | 110 | 8.4 | 11.1 | 7.7 | 0.1 | 0.2 | 0.5 | 64 (65) | 149,968 (149,978) | 117 | 585 | 436 | 14 | 1546 | 39.45 |
| two chess actors (俥 + 傌) | 4× | 107 | 40.5 | 49.3 | 35.5 | 0.3 | 1.1 | 3.3 | 92 (93) | 151,866 (151,876) | 115 | 552 | 477 | 17 | 1434 | 29.98 |
| two chess actors (俥 + 傌) | 6× | 104 | 68 | 143.2 | 59.2 | 0.2 | 1.7 | 5.5 | 64 (66) | 141,986 (149,072) | 110 | 555 | 394 | 27 | 1136 | 32.91 |
| top celebration tier (J.win 130) | 1× | 110 | 8.5 | 10.3 | 7.7 | 0.1 | 0.2 | 0.5 | 64 (66) | 149,974 (150,276) | 117 | 598 | 428 | 68 | 1395 | 27.62 |
| top celebration tier (J.win 130) | 4× | 109 | 41.7 | 48.5 | 36.9 | 0.4 | 0.9 | 3.2 | 92 (94) | 154,230 (154,534) | 117 | 588 | 498 | 68 | 1470 | 38.29 |
| top celebration tier (J.win 130) | 6× | 110 | 63 | 128.6 | 52.9 | 0.3 | 2 | 5.7 | 64 (66) | 149,066 (149,370) | 116 | 600 | 421 | 68 | 1101 | 29.09 |
| frenzy, fast drops | 1× | 119 | 8.9 | 16.6 | 7.9 | 0.1 | 0.3 | 0.5 | 67 (80) | 162,780 (169,152) | 127 | 636 | 472 | 109 | 1524 | 33.89 |
| frenzy, fast drops | 4× | 124 | 46.7 | 57.2 | 41.2 | 0.7 | 1.1 | 3.3 | 98 (123) | 172,534 (180,382) | 132 | 652 | 562 | 317 | 1669 | 33.27 |
| frenzy, fast drops | 6× | 118 | 84.4 | 172.2 | 69.5 | 1 | 3.1 | 7.2 | 71 (79) | 159,856 (168,326) | 124 | 643 | 442 | 91 | 1233 | 34.83 |

Programs: 18 in every phase, never more (36 `compileShader` calls, all before the first frame). Textures 38 at load, 42–53 during play; geometries 42–61. DOM 217 elements at load, 220–255 in play.

The 4× "150 coins" row held only 111 coins: at that speed the driver's top-up did not keep the table full. Read it as a second 110-coin row.

All 12 new combos at 1× (JS p50 / p95 ms, particles max, draw calls max): steam 8.4/13.5, 105, 69, storm 9.1/13.1, 154, 76, blast 9.4/11.4, 91, 73, lava 9.7/12, 59, 75, sand 8.3/10.2, 97, 78, rift 8/10.9, 52, 89, dryzap 7.9/11.2, 71, 79, melt 7.8/11.7, 134, 78, shards 9.2/11.2, 47, 86, rink 6.9/10, 70, 71, blizzard 7.7/11.9, 179, 87, icechain 8.1/10, 37, 88. The three older ones (漏電, 火龍捲, 土石流) are started by `elXxx()` rather than `cStart()` and were not driven. None of the combos costs more than plain play; the differences are inside the noise. 暴風雪 (blizzard) has the most particles (179) and was used as "the biggest combo" for the throttled runs.

## Cold load (median of 3 at 1×, 2 at 4×/6×; CDN and fonts served from a local cache, so no network time)

| CPU | module starts | scene build (`initScene`) | `renderer.compile` | rest of `start()` | first frame cost | first frame done | long tasks after first frame (sum / longest) |
|---|---|---|---|---|---|---|---|
| 1× | 195 ms | 351 ms | 18 ms | 123 ms | 335 ms | 1022 ms | 2350 / 233 ms |
| 4× | 661 ms | 878 ms | 51 ms | 246 ms | 1287 ms | 3110 ms | 5924 / 414 ms |
| 6× | 835 ms | 1464 ms | 103 ms | 366 ms | 1666 ms | 4472 ms | 8321 / 543 ms |

At load: 18 programs, 38 textures, 42 geometries, 58 cannon bodies, 217 DOM elements, JS heap about 19–23 MB. The title card is shown by `start()` only after the whole scene is built and compiled. Not measured: real network. The page pulls three.js (about 1.2 MB of source), cannon-es (about 400 KB) and some forty font slices (Chiron GoRound TC and Noto Sans TC, 100–250 KB each) from two CDNs.

## Textures and the 9×9 atlas

- The coin atlas is one 2048×2048 canvas texture, 9×9 cells of 227 px, 65 of 81 cells used. As RGBA with mipmaps that is 16 MB + 5.3 MB = **21.3 MB of GPU memory**, plus the 16 MB canvas the page keeps so the atlas can be redrawn when fonts arrive.
- The 37 textures that are in the scene after a nuke add up to 7.49 million pixels: about 30 MB, about 40 MB with mipmaps, and roughly the same again in backing canvases. Largest after the atlas: 1024×768, 1024×512 (the monster's face), two 512×512, 768×256.
- When the atlas grew from 7×7 to 9×9 the canvas stayed 2048, so a cell went from 292 px to 227 px. A coin on a 390-wide phone at DPR 2 is drawn about 60–90 px wide, so there is still headroom; at DPR 1–1.25 a 1024 atlas (113 px cells) is enough.

## Where the time and the garbage go (top costs, found before changing anything)

1. **The physics step is 85–90% of all JS time in every phase**, including the "heavy" moments: 9.2 of 10.6 ms at 110 coins. Game logic is about 0.1 ms, draw preparation 0.2 ms, render submission 0.6 ms.
2. **About 1.6 MB of garbage per frame at 110 coins (about 100 MB/s at 60 fps)**. By allocation site: `clipFaceAgainstPlane` 30%, `findSeparatingAxis` 18%, `clipFaceAgainstHull` 13%, `clipAgainstHull` 6% — all cannon's generic convex–convex path — then `GSSolver.solve` 8%, `Vec3` 4%, `calculateWorldAABB` 2.5%. The game's own code (`draw`, `coinHit`, `tick`, `makeRoom`, sound) is under 5% together.
3. **Why the generic path runs so often**: the broadphase tests bounding *spheres*. The left wall's sphere (radius 5.4) covers the whole bed, so every awake coin is SAT-tested against a wall it is nowhere near. Per frame at about 70 coins: coin–table 55 tests, coin–left wall 43, coin–back stop 12, coin–right wall 8, coin–pusher 15, coin–sleeper/prizes 23, coin–coin 92 (most of those take the game's own flat-coin shortcut). About 500 SAT calls per frame at 110 coins.
4. **The monster's face texture (1024×512, mipmapped) is redrawn and re-uploaded on every expression change**: about twice a second while coins land near the pusher (`poke`, then back to `sleep`), and 6–8 times around a nuke or a UFO.
5. **Triangles**: about 159,000 per frame at 110 coins. A coin is a 32-segment lathe (576 triangles) drawn twice (body + outline hull); coins are 80% of the total. Draw calls 64–133, which is fine.
6. three.js re-resolves the outline material's program every time drawing switches between an instanced and a plain mesh (the two share one material): about 20 KB of garbage and 0.1 ms per frame.
7. HUD: `updateHud` runs 5 times a second and reads `clientWidth` after writing; `showQueue` reads `offsetWidth` on every drop. Neither is per frame; together under 1% of the main thread.

## The two spikes reported by the stage B team

Reproduced as upload bursts, not as shader work (no `compileShader` call after the first frame in any phase).

- **Nuke countdown**: the face texture (1024×512 + mipmaps, 2 MB) is uploaded 6 times between the drop and the blast, and the 160×160 countdown label once a second. On the blast frame 10–11 textures upload at once, three of them for the first time (512×512 scorch, two 256×256): `renderer.compile()` compiles shaders but uploads no textures, so anything hidden until then uploads on first sight. That frame's draw took 26 ms here at 1× against a 0.8 ms median.
- **UFO**: first appearance uploads a 256×256 and a 64×256 texture and 6 textures in one frame (8 ms here); the crash triggers another face upload.
- The driver also showed isolated multi-second stalls at the same frame number in both the nuke and the UFO run, with no upload and no canvas work on those frames. They track the number of GL commands issued, not the game event, and are the software-GL command buffer catching up; they are not counted as a game cost.

Whether a phone's driver additionally finishes shader work on first real use cannot be seen here.
