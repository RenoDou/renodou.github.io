# Performance pass — report

Final file: `coins8p/p3b.html` (= `index.html`), 825,488 bytes, sha256 `81257fa223d4a88ad177b1ca05ef50eb97ef9bad694bdabca0ccb6332ff92da4`. Start: `base.html`, 791,876 bytes. Milestones: `p1.html`, `p2.html`, `p3.html`, `p3b.html`, each with a `.diff` against the one before. The benchmark tables below were taken on `p3.html`; `p3b.html` differs only in when the title buttons become active. No P4 file: nothing in the size/parse area clearly paid (see the end).

Everything here was measured in headless Chromium with software GL on a shared 4-core machine. **No real phone was used.** How the driver works and why times are noisy is in `BASELINE.md`; in short, trust the counters (SAT calls, garbage, triangles, pixels) and read times only as back-to-back comparisons.

## The short version

- The physics step was 85–90% of all JS time in every phase, heavy moments included. It produced about 1.7 MB of garbage per frame at 110 coins.
- P2 cuts the garbage by about two thirds and the generic collision tests by about half, and the step time by roughly a quarter at 1×, with **bit-identical physics**: a 7,200-frame seeded game ends in exactly the same state with the patches on and off.
- Level 0 of the final file is **pixel-identical** to the base file: 0 of 814,000 pixels differ at 12 compared frames.
- A four-level governor (P1) lowers resolution, particle counts, coin detail and the coin limit when frames are slow; the lowest level draws a quarter of the pixels and 40% fewer triangles. A 省電模式 switch (自動／開／關) sits in 收藏冊.
- The title card now appears before the 3D scene is built (P3), and its buttons stay inert until the card's layout has stopped moving (P3b).

## Baseline vs final, per phase

Final = `p3.html` at level 0 (省電模式 關), so the comparison is like for like. *JS* = tick + draw per frame; *step* = `world.step`; *rest* = game logic + draw preparation + render submission. Heavy moments start from about 110 coins. Draw calls, triangles and programs are the same in both files at level 0 (the picture is identical), so they are listed once.

| phase | CPU | JS p50 ms (base → final) | JS p95 ms | step ms | rest ms | SAT calls/frame | garbage KB/frame | heap MB | coins (base/final) |
|---|---|---|---|---|---|---|---|---|---|
| ~60 coins | 1× | 4 → 3.7 | 8.2 → 6.2 | 3 → 2.8 | 1 → 0.9 | 210 → 102 | 739 → 343 | 33.93 → 29.28 | 60/60 |
| ~60 coins | 4× | 17.4 → 17.5 | 30 → 52.5 | 12 → 11.6 | 5.4 → 5.9 | 204 → 87 | 713 → 350 | 32.77 → 30.63 | 60/60 |
| ~60 coins | 6× | 24.8 → 28.4 | 41 → 43.2 | 16.6 → 18.6 | 8.2 → 9.8 | 196 → 108 | 714 → 338 | 28.91 → 31.8 | 60/60 |
| ~110 coins | 1× | 10.6 → 8 | 17.4 → 11.7 | 9.2 → 6.9 | 1.4 → 1.1 | 501 → 271 | 1748 → 612 | 33.43 → 32.61 | 110/110 |
| ~110 coins | 4× | 36.6 → 40.9 | 46 → 64.2 | 30.8 → 33.8 | 5.8 → 7.1 | 482 → 251 | 1593 → 610 | 31.13 → 28.09 | 110/110 |
| ~110 coins | 6× | 51.5 → 52.8 | 64.3 → 64 | 42.6 → 43.3 | 8.9 → 9.5 | 466 → 246 | 1413 → 487 | 27.29 → 30.43 | 110/110 |
| ~150 coins | 1× | 12.8 → 7.6 | 18.3 → 9.6 | 11.5 → 6.7 | 1.3 → 0.9 | 660 → 245 | 2004 → 587 | 42.91 → 41.27 | 148/113 |
| ~150 coins | 4× | 36 → 41.4 | 48.9 → 74.2 | 30.3 → 34.3 | 5.7 → 7.1 | 415 → 259 | 1398 → 611 | 39.51 → 32.86 | 103/111 |
| ~150 coins | 6× | 75.3 → 65.3 | 92.1 → 78.3 | 68.3 → 57.2 | 7.0 → 8.1 | 550 → 309 | 1965 → 508 | 35.72 → 28.12 | 131/126 |
| nuke | 1× | 8.3 → 6.6 | 14.4 → 13.4 | 7.2 → 5.6 | 1.1 → 1.0 | 445 → 215 | 1109 → 382 | 42.51 → 37.38 | 108/111 |
| nuke | 4× | 30.1 → 26.7 | 46 → 74.9 | 23.1 → 20.2 | 7.0 → 6.5 | 413 → 236 | 890 → 273 | 40.51 → 31.45 | 105/105 |
| nuke | 6× | 47.4 → 41.7 | 69.4 → 60.5 | 38.5 → 34.8 | 8.9 → 6.9 | 397 → 218 | 912 → 309 | 32.56 → 35.47 | 106/102 |
| UFO | 1× | 8 → 6.8 | 13.7 → 11.6 | 7 → 6 | 1 → 0.8 | 417 → 190 | 1392 → 456 | 41.46 → 42.9 | 102/101 |
| UFO | 4× | 31.7 → 30.2 | 44 → 44.9 | 26.3 → 25.6 | 5.4 → 4.6 | 396 → 207 | 1197 → 364 | 40.31 → 28.16 | 101/102 |
| UFO | 6× | 53.7 → 47.6 | 85.5 → 61.8 | 45.4 → 39.9 | 8.3 → 7.7 | 394 → 208 | 1214 → 479 | 32.22 → 27.87 | 101/102 |
| biggest combo (blizzard) | 1× | 8.4 → 9.7 | 13.5 → 14.1 | 7.3 → 8.6 | 1.1 → 1.1 | 401 → 241 | 1458 → 522 | 28.76 → 40.24 | 96/105 |
| biggest combo (blizzard) | 4× | 35.9 → 37.7 | 45.7 → 66.5 | 30.8 → 32.2 | 5.1 → 5.5 | 446 → 225 | 1339 → 455 | 30.33 → 39.79 | 105/107 |
| biggest combo (blizzard) | 6× | 75.3 → 54.8 | 139.8 → 66.8 | 63 → 46.4 | 12.3 → 8.4 | 404 → 248 | 1236 → 563 | 36.42 → 35.27 | 107/106 |
| two chess actors | 1× | 8.4 → 8.3 | 11.1 → 14.2 | 7.7 → 7.6 | 0.7 → 0.7 | 436 → 263 | 1546 → 566 | 39.45 → 32.91 | 110/109 |
| two chess actors | 4× | 40.5 → 35.9 | 49.3 → 50.2 | 35.5 → 31.5 | 5.0 → 4.4 | 477 → 240 | 1434 → 413 | 29.98 → 38.31 | 107/109 |
| two chess actors | 6× | 68 → 54.2 | 143.2 → 67 | 59.2 → 47.9 | 8.8 → 6.3 | 394 → 267 | 1136 → 578 | 32.91 → 39.42 | 104/110 |
| top celebration | 1× | 8.5 → 8 | 10.3 → 15.2 | 7.7 → 7.1 | 0.8 → 0.9 | 428 → 260 | 1395 → 550 | 27.62 → 30.94 | 110/110 |
| top celebration | 4× | 41.7 → 37.2 | 48.5 → 59.9 | 36.9 → 31.8 | 4.8 → 5.4 | 498 → 253 | 1470 → 421 | 38.29 → 41.61 | 109/111 |
| top celebration | 6× | 63 → 56.6 | 128.6 → 67.2 | 52.9 → 49.5 | 10.1 → 7.1 | 421 → 261 | 1101 → 523 | 29.09 → 38.82 | 110/110 |
| frenzy | 1× | 8.9 → 8.4 | 16.6 → 11.2 | 7.9 → 7.5 | 1.0 → 0.9 | 472 → 274 | 1524 → 605 | 33.89 → 41.32 | 119/123 |
| frenzy | 4× | 46.7 → 42.3 | 57.2 → 67.5 | 41.2 → 36.9 | 5.5 → 5.4 | 562 → 273 | 1669 → 503 | 33.27 → 32.23 | 124/123 |
| frenzy | 6× | 84.4 → 59.6 | 172.2 → 79.9 | 69.5 → 52.7 | 14.9 → 6.9 | 442 → 295 | 1233 → 643 | 34.83 → 35.21 | 118/124 |

Reading the table:
- **SAT calls and garbage are the columns to trust.** SAT calls fall by 40–60% and garbage by 55–70% in every phase at every throttle.
- **1× times** improve in most rows (110 coins: 10.6 → 8.0 ms p50, 17.4 → 11.7 ms p95). The 暴風雪, chess and celebration rows are flat or slightly worse; those differences are inside the noise.
- **The 4× and 6× final runs overlapped with another CPU-heavy test of mine** (the tap sweep), which the 4×/6× baseline runs did not. Their times are not a fair comparison: several 4× p95 values are worse than base, several 6× values much better, and neither should be believed. I did not rerun them. The counters in those rows are unaffected.
- The 1× "~150 coins" final run held only 113 coins against 148 in base, so that row overstates the gain; the 1× base "biggest combo" row is 蒸氣 while all others are 暴風雪.
- Garbage per second at 60 fps is the per-frame figure × 60: about 105 MB/s → about 37 MB/s at 110 coins.

Counters that do not depend on machine load (final file, 1×, level 0; the picture is identical to base, so base draws the same for the same table):

| phase | draw calls p50 (max) | triangles p50 (max) | bodies | contacts | particles max | programs |
|---|---|---|---|---|---|---|
| ~60 coins | 109 (131) | 100,084 (105,756) | 68 | 282 | 301 | 18 |
| ~110 coins | 113 (125) | 158,824 (163,726) | 118 | 553 | 78 | 18 |
| ~150 coins | 93 (113) | 156,508 (161,580) | 120 | 586 | 33 | 18 |
| nuke | 67 (82) | 149,700 (149,792) | 117 | 561 | 145 | 18 |
| UFO | 103 (110) | 143,392 (167,982) | 107 | 435 | 61 | 18 |
| biggest combo | 69 (77) | 143,374 (149,176) | 111 | 538 | 131 | 18 |
| two chess actors | 66 (67) | 147,878 (147,890) | 115 | 554 | 14 | 18 |
| top celebration | 66 (68) | 149,036 (149,372) | 116 | 546 | 69 | 18 |
| frenzy | 69 (96) | 165,766 (171,476) | 130 | 597 | 75 | 18 |

Textures: the final file has 63–67 uploaded after the warm-up render against 42–53 in base. That is the same set of textures uploaded early instead of on first sight, plus up to two extra face textures. Geometries: 95–114 against 47–61, for the same reason (hidden meshes get their buffers during the title card), plus three 16-sided coin meshes once level 2 or 3 has been used.

### Lowest level (省電模式 開, level 3) against level 0, final file

| phase | CPU | canvas pixels | triangles p50 | particles max | JS p50 ms | step ms |
|---|---|---|---|---|---|---|
| ~110 coins | 1× | 4× fewer at DPR 2 (DPR cap 1) | 158,824 → 95,446 | 78 → 43 | 8 → 8.2 | 6.9 → 7 |
| nuke | 1× | 4× fewer at DPR 2 (DPR cap 1) | 149,700 → 66,240 | 145 → 69 | 6.6 → 3.5 | 5.6 → 2.8 |
| top celebration | 1× | 4× fewer at DPR 2 (DPR cap 1) | 149,036 → 90,454 | 69 → 27 | 8 → 7.6 | 7.1 → 6.9 |
| frenzy | 1× | 4× fewer at DPR 2 (DPR cap 1) | 165,766 → 98,324 | 75 → 12 | 8.4 → 9.1 | 7.5 → 8.1 |
| ~110 coins | 6× | 4× fewer at DPR 2 (DPR cap 1) | 159,956 → 95,436 | 92 → 5 | 52.8 → 51.5 | 43.3 → 43.2 |
| nuke | 6× | 4× fewer at DPR 2 (DPR cap 1) | 144,630 → 95,422 | 138 → 70 | 41.7 → 39.5 | 34.8 → 29.5 |
| top celebration | 6× | 4× fewer at DPR 2 (DPR cap 1) | 153,438 → 95,966 | 69 → 30 | 56.6 → 57.6 | 49.5 → 49.4 |

The nuke row is not like for like: the two runs took different paths after the blast and the level-3 run had fewer awake coins. The other rows are the honest picture: level 3 saves on the GPU side (pixels, triangles, particles, a 30 fps cap) and through the lower coin limit. It does not make a given number of coins cheaper to simulate. The benchmark steps frames itself, so the 30 fps cap and the 2-substep limit do not show in these rows. On a 390×844 screen at DPR 2 the canvas goes from 814,000 to 203,500 pixels.

## Cold load

CDN files and fonts are served from a local cache, so there is no network time in these numbers. *Title visible* is the first animation frame in which the title card is no longer hidden.

| file | CPU | title visible | module starts | scene build | first frame done | long tasks after first frame (sum / longest) |
|---|---|---|---|---|---|---|
| base | 1× | 722 ms | 162 ms | 326 ms | 965 ms | 2409 / 215 ms |
| final | 1× | 278 ms | 266 ms | 268 ms | 1003 ms | 2686 / 394 ms |
| base | 6× | 3653 ms | 960 ms | 1670 ms | 4922 ms | 8101 / 583 ms |
| final | 6× | 885 ms | 826 ms | 1544 ms | 4957 ms | 9239 / 514 ms |

Base at 4× (from the baseline run, before the title stamp existed): module starts 661 ms, scene build 878 ms, first frame done 3110 ms. The final file was not load-tested at 4×.

"Final" in this table is `p3.html`: it measures when the card is *visible*. In `p3b.html` the buttons become active later (next section).

Showing the title card first moves "something on screen" from after the whole scene build to right after the module starts. The scene build itself is not faster; the card's buttons stay dimmed and inert until it is done and the card's layout has settled (next section). The long tasks after the first frame are fonts arriving (every canvas texture is redrawn once), the sound warm-up and, new, the one-off warm-up render; they happen under the title card.

### When the title buttons become active (P3b)

On the site, `intro.js` inserts an introduction block into the title card and pushes the two buttons down a row. A tap aimed at 「直接開始玩」 could land on 「新手教學」. Two findings shaped the fix:
- `intro.js` recognises the start screen with `elementFromPoint`, so buttons with `pointer-events:none` are invisible to it. The dim buttons are therefore dimmed by opacity only and blocked by a capture-phase click listener; the block now arrives during the dim phase.
- A tap made while the scene is building is delivered seconds later, after everything has settled. The guard uses `event.timeStamp` (when the finger touched): a click is dropped if it was made before the buttons went live, or less than 300 ms after a button last moved by more than 3 px.

Buttons go live when the scene is ready and: with `intro.js` on the page, its block is in the card, the card has not changed for 300 ms, and page load and fonts are done (at most 3 s after the block, 6.5 s in total); in the standalone file, after 300 ms of quiet, at most about 0.6 s (measured 0.35–0.75 s). The 5-second countdown is armed at that moment.

Test (`bench/taptest.mjs`): real `nav.js`, `sound.js`, `account.js`, `start.js`, `intro.js` injected in that order, 6× CPU, 390×844; one raw touch per run at the dim-phase position of 「直接開始玩」, sent 500–7400 ms after navigation in 300 ms steps, new and returning player. 0 of 48 runs started anything from a tap made before the buttons were live; 37 taps were ignored; 11 taps made after live, with 2.6–3.5 s of unchanged layout before them, started what was under the finger. No page errors.

## The governor

Levels (level 0 is the base picture):

| level | DPR cap | particle multiplier | particle pool ceilings (combos / weather) | coin mesh | coin limit cap / floor | HUD text | other |
|---|---|---|---|---|---|---|---|
| 0 | 2 | 1 | 540 / 400 | 32 sides | 300 / 90 | every 0.2 s | — |
| 1 | 1.5 | 0.75 | 432 / 320 | 32 sides | 220 / 90 | 0.2 s | — |
| 2 | 1.25 | 0.55 | 324 / 240 | 16 sides | 160 / 90 | 0.3 s | — |
| 3 | 1 | 0.4 | 243 / 180 | 16 sides | 120 / 80 | 0.4 s | 30 fps cap; at most 2 physics substeps per frame |

A session that *starts* at level 2 or 3 also gets no MSAA and a 1024×1024 coin atlas instead of 2048×2048 (about 16 MB less GPU memory and 12 MB less canvas memory). Those two cannot change mid-play, so they follow the start level only.

The particle multiplier is written to `BCFG.q`, `CCFG.q` and `JCFG.scale` (weather already multiplies by `JCFG.scale`). Every count goes through `Math.max(1, …)` in STAGEB and STAGEC, so no effect drops to zero particles.

Thresholds (all in `PCF`):

| what | value |
|---|---|
| frames ignored | first 6 s; hidden tab; any single frame over 250 ms |
| window | 3 s of visible frames, at least 20 frames |
| step down | average frame interval over 24 ms in two consecutive windows, or over 40 ms in one |
| step up | 10 consecutive windows (30 s) with interval under 18.5 ms and JS work under 6 ms; at level 3 (30 fps cap) only JS work under 5 ms counts |
| back-off | an up followed by a down within 60 s doubles the wait (max 80 windows = 4 min); after 3 such failures no more ups this session |
| start level | last session's level if stored; else: deviceMemory ≤ 2 GB → 2; deviceMemory ≤ 4 GB and ≤ 4 cores → 1; ≤ 2 cores → 1; stored coin limit under 110 → at least 1; level 1 on a screen over 3.3 M pixels → 2. Never 3 from hints |

The older adaptive coin limit still runs underneath and is only clamped by the level's cap and floor. When a level lowers the limit, the previous value is remembered and put back when the level rises, unless the adaptive logic lowered it further in the meantime. Chess: the cap never goes below 120 and the floor is 80, so the "one actor under 110" rule only applies when the adaptive limit itself goes there, as before.

省電模式 switch: 自動 = governor; 開 = level 3 fixed; 關 = level 0 fixed. Keys: `blanket-pusher-eco`, `blanket-pusher-eco-lv` (last auto level), `blanket-pusher-eco-told` (hint shown). The hint 「畫面調簡單一點，比較不卡。」 is sent once ever, the first time auto mode steps down.

### What each level reduces — and what it never does

Nothing is switched off at any level. Every event, animation and effect still plays; only amounts change.

| | level 1 | level 2 | level 3 |
|---|---|---|---|
| resolution | DPR ≤ 1.5 | DPR ≤ 1.25 | DPR ≤ 1 |
| particles (nuke, UFO, hole, moth, combos, celebration, sparks, weather) | 75% | 55% | 40% |
| coin outline and body | unchanged | 16-sided (invisible at this resolution) | 16-sided |
| frame rate | unchanged | unchanged | 30 fps |
| table | up to 220 coins | up to 160 | up to 120, floor 80 |

Checked by eye at level 3: a nuke is still a mushroom cloud with shock rings, scorch mark and flying coins (`out/nuke-cmp.png`, peak particles 190 → 90).

## Hot spots found and what was done

| # | finding (baseline) | action | result |
|---|---|---|---|
| 1 | Broadphase tests bounding spheres; the left wall's sphere covers the bed, so every awake coin is SAT-tested against walls, back stop, pusher and sleeper it is not touching. About 500 SAT calls per frame at 110 coins | Coin vs non-coin pairs use bounding boxes; coin–coin keeps spheres (the game's flat-coin shortcut works on true circles, and the octagon's box is smaller than the circle). Boxes of bodies the game moves by hand are refreshed before the test | SAT calls about halved; physics identical |
| 2 | 1.7 MB of garbage per frame, 67% of it in four cannon functions that allocate vectors, arrays and objects per call; `clipFaceAgainstHull` also rebuilt each face's neighbour list on every call | Same-arithmetic copies with reused temporaries; neighbour list cached per face | garbage 1748 → about 600 KB/frame at 110 coins |
| 3 | `testSepAxis` returns `false` or a number, which makes V8 box every depth; `GSSolver.solve` keeps three growing plain arrays; convex `calculateWorldAABB` allocates a vector per call | Internal test returns −1 for "separated"; typed arrays in the solver; hoisted temporary | part of the figure above |
| 4 | Face texture (1024×512 + mipmaps) redrawn and re-uploaded on every expression change | One cached texture per expression, at most 3, `sleep` always kept; all redrawn when fonts arrive or the monster's length changes | no upload after the first use of an expression |
| 5 | Textures of hidden effects upload on first sight (blast frame: 512×512 + two 256×256 + others) | One render of everything into a 1-pixel scissor 0.7 s after start | uploads move under the title card; 0 new programs |
| 6 | Outline material shared by instanced and plain meshes; three.js re-resolves the program at every switch | Instanced copy sharing the same uniforms | `getParameters` gone from the profile |
| 7 | 159,000 triangles per frame at 110 coins, 80% coins | Left alone at levels 0–1 (picture must not change); 16-sided coins at levels 2–3 | about −40% triangles at levels 2–3 |
| 8 | 21 MB atlas | 1024 atlas when the session starts at level 2–3 | −16 MB GPU on slow devices from their second visit, or at once with 省電模式 開 after a reload |
| 9 | Title card appears only after scene build, compile and first frame | Card first, scene on the next task | see load table |
| 10 | Audio context keeps running in a hidden tab | Suspended on hidden / pagehide, resumed on return | checked: `suspended` while hidden, `running` after |

Looked at and left alone, with the reason:
- **Solver iterations, sleeping thresholds, materials**: they change how far a push carries, which is balance. The existing "fewer iterations when many coins are awake" rule is untouched.
- **Instancing coins / merging geometry**: already done (three instanced meshes, one atlas). Draw calls are 64–133 and are not a cost.
- **HUD**: `updateHud` runs 5 times a second, not per frame; it reads `clientWidth` after writing. Under 1% of the main thread; only its rate is lowered at levels 2–3.
- **CSS**: no backdrop filters or large blurs; one small `drop-shadow`. Nothing to do.
- **Deferring nuke/UFO/chess/prop meshes to first use**: not done. With the title card up first, the build no longer blocks the first paint, and building mid-play is exactly what causes hitches.
- **Timers**: one 20 s weather check and DAILY's interval run while hidden; both are trivial.
- **Remaining garbage** (about 600 KB/frame at 110 coins): boxed numbers inside cannon's equations and solver, and collide events. Removing it means replacing more of the library.
- **cannon's own guard**: `world.step` already stops adding substeps when one took longer than 16.7 ms, so a slow phone does not spiral; it runs in slow motion instead. Level 3's 2-substep limit caps that earlier.

## Evidence that level 0 is unchanged

- **Physics**: `bench/difftest.mjs`. Seeded `Math.random`, virtual clock and timers, sound muted, 7,200 frames with drops every 20 frames plus nuke, UFO, black hole, gum, moth, 爆炸 / 暴風雪 / 地裂 combos, two chess pieces and bed shakes. With `?noperf` (all patches off) and `?noperf=gfx` (physics patches on) the coin count, position checksum, total payout and contact count are identical at all 144 checkpoints. Getting there took two corrections that the test caught: octagon bounding boxes are smaller than the circles the coin shortcut uses, and bodies moved by hand had stale boxes.
- **Picture**: `bench/pixdiff.mjs`. Same seeded game, base vs final at level 0, 740×1100 canvas: 0 pixels differ by more than 8/255 (maximum difference 0) at frames 5, 120, 260, 330, 460, 620, 760, 1000, 1020, 1060, 1200, 1499 — through 暴風雪, a chess piece, frenzy, a celebration and a nuke.
- `?noperf` in the URL turns the P2 and P3 changes off (the governor stays), for A/B on a real device.

## Soak: 10 simulated minutes on the final physics and graphics (p3.html, level 0)

Stepped driver, a drop every half second, and every 20 s a forced nuke / UFO / moth / black hole / fire / gum in turn, a combo in turn and a celebration; random nightmares and chess on. Heap is read after a forced GC. One draw per three ticks, to keep software GL from stalling.

| minute | heap MB | DOM elements | cannon bodies | coins | textures | geometries | programs | scene children | audio nodes created (total) | JS p50 ms | garbage KB/frame |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 0.5 | 26.5 | 246 | 63 | 56 | 71 | 95 | 18 | 118 | 1,873 | 3.9 | 359 |
| 1 | 27.2 | 241 | 61 | 55 | 72 | 95 | 18 | 119 | 3,190 | 3.5 | 260 |
| 2 | 28.1 | 246 | 110 | 101 | 74 | 111 | 18 | 119 | 5,989 | 4.7 | 382 |
| 3 | 28.3 | 242 | 97 | 88 | 77 | 115 | 18 | 118 | 8,859 | 6 | 433 |
| 4 | 28.1 | 238 | 80 | 73 | 79 | 100 | 18 | 116 | 11,630 | 4.3 | 307 |
| 5 | 28.3 | 245 | 74 | 65 | 83 | 106 | 18 | 117 | 14,350 | 4 | 274 |
| 6 | 28.6 | 245 | 68 | 60 | 85 | 104 | 18 | 120 | 17,036 | 3.2 | 225 |
| 7 | 28.9 | 241 | 71 | 62 | 85 | 113 | 18 | 119 | 19,844 | 3.2 | 236 |
| 8 | 29.1 | 245 | 81 | 71 | 85 | 111 | 18 | 121 | 22,386 | 3.9 | 283 |
| 9 | 28.7 | 240 | 94 | 87 | 85 | 99 | 18 | 119 | 25,191 | 4.3 | 347 |
| 10 | 29.2 | 243 | 89 | 78 | 86 | 111 | 19 | 120 | 28,294 | 4.3 | 295 |

- **Flat**: DOM (238–246), scene children (116–121), bodies (follow the coin count), geometries (95–125, moving with prizes and sleepers), no page errors.
- **Heap** rises from 26.5 to about 29 MB, most of it in the first two minutes; about 0.1 MB a minute after that. Small; not chased. Debug mode keeps message and timing logs that the live game does not.
- **Textures** climb from 71 to 85 over the first six minutes and then stop. They are created on demand by the game (one per sleeper and prize face as each first appears), a bounded set, and not part of this pass.
- **Programs** went 18 → 19 in the last half minute: one material variant was first used ten minutes in. The warm-up render covers what exists in the scene at start, not objects built later. One mid-play shader compile after ten minutes is a possible hitch on a phone; which material it is was not tracked down.
- **Audio**: about 2,700 node creations a minute, steady. Live node counts cannot be read from a page; the steady heap suggests they are collected.
- Not done: the same soak on `base.html`, so "textures and the 19th program behave the same before this pass" is inferred from the code, not measured.

## Background behaviour

Checked on the final file (`bench/probe-p3.mjs`, hidden state simulated by overriding `document.hidden` and firing `visibilitychange`):
- While hidden for 3 s: simulated time advanced by 0.000 s (no physics, no render); the audio context went to `suspended`.
- On return: the first two frames advanced the game by 0.058 s in total (no jump; the existing dt clamp of 0.05 s and the reset of `last` still hold), audio back to `running`, the governor's window is reset so the gap is not counted.
- `pagehide`: the existing save still runs; audio is suspended. The WebGL context is deliberately **not** released there: the page can come back from the back/forward cache, and a lost context would leave a dead canvas. Nothing else is held that a page unload does not free (no object URLs are created by this pass; SHARE's own are untouched).

## Edits outside the PERF blocks

Each is one line or one expression and carries a `/* PERF */` comment. Line numbers are for `p3b.html`.

| line | where | change |
|---|---|---|
| 605–611 | `<style>` | PERF CSS block: the three-way switch, dimmed title buttons until the card settles |
| 1368 | `withOutline` | instanced outline uses `perfOutlineI()` |
| 1627 | `buildAtlas` | atlas size from `PF.atlas()` |
| 1681 | `buildMound` | face texture redraw routed through `perfFaceReset` |
| 1692 | `updateExpr` | `perfFace()` instead of a full redraw |
| 1776–1777 | `initScene` | DPR cap and antialias from the governor |
| 1788 | `initScene` | `perfPhysics()` after the world is created |
| 3755 | `breakBed` | (a) flash decay .35 → .23 (0.30 s total) |
| 4562 | `renderSheet` | `PF.sheet()` adds the 省電模式 row |
| 4657 | reset handler | (d) purse filled to `cap()` after 重新開始 |
| 5128 | `tick` | substep limit from the governor |
| 5184 | `tick` | HUD interval from the governor |
| 5280 | `setLimit` | clamp by the level's floor and cap |
| 5298, 5306 | `frame` | 30 fps skip; governor meter |
| 5311, 5323, 5394 | `start` | skip the second `load()`; `PF.apply()` before compile; warm-up timer |
| 5367 | `__pusher` | `PF`, `PFACE`, `PSET` |
| 5832–5833 | `WX.show` | (c) popover placed by measured `top` |
| last two lines | module end | `perfStart` instead of `start` |

The four small issues:
- **(a)** done, line 3755. Other flashes with a longer decay (thunder leak .5, lucky hole .4, three at .35) were not asked for and are unchanged.
- **(b)** no change. In this file the reset in `GOALS.onBump` reads `g.prev[g.step] = g.tpl; begin(); live.rowKey = ''; live.panelKey = '';   // …` — the reset is before the comment and runs. If the live file has the comment earlier on that line, that is the bug; this file does not.
- **(c)** done. Reproduced on base by making `innerHeight` 70 px smaller than the layout viewport: the popover covered the top 30 px of 搖床 and 裝備. Now clear in that case and unchanged in the normal case at 390×844, 360×640, 320×568 and 412×915.
- **(d)** done: 40 after 重新開始 (was 30).

## Known issues

- **A display that runs at 30 fps on its own** (iOS Low Power Mode caps animation frames at 30) looks slow to the governor: the average interval is 33 ms, over the 24 ms line. Auto mode will walk such a phone down to level 3 within about 20 s even if it is fast, and the back-off will keep it there. 省電模式 關 overrides it. A fix would need to tell "capped" from "struggling", which needs a real device to tune.
- A phone that is slow only because of its GPU gives the governor no JS-time signal; stepping back up from levels 1–2 relies on the frame interval alone and on the back-off if the guess was wrong.
- The DPR change resizes the canvas mid-play. A one-frame blink is possible; not seen in screenshots, not watched live.
- The atlas and MSAA choice follow the *start* level. A phone that drops to level 3 in its first session keeps the 2048 atlas and MSAA until the next load.
- The face cache holds up to 3 textures of 1024×512 (about 8 MB with mipmaps, against 2.8 MB before).
- On the nuke's blast frame two 256×256 textures that the game creates at that moment still upload then.
- The title buttons are visible but dim and inert until the scene is built and the card has settled. At 6× CPU with the site's scripts that was 5.3–7.1 s after navigation (the scene alone takes about 4.9 s there); the wait for page load and fonts adds up to about 2 s of that.
- A tap made while the buttons are dim is dropped, not replayed. The player has to tap again once they light up.
- The warm-up render is one long task (about 70 ms here at 1×) roughly 0.7 s after start. A player who taps 直接開始玩 immediately may feel it once.
- File size grew by 33.6 KB (791,876 → 825,488), mostly the copied cannon functions and comments.

## P4 (file size / parse time): not done

Module start (parse and compile of the page's module plus three.js and cannon-es) is about 140 ms at 1× and about 850 ms at 6×, and the page's own 800 KB is the smaller part of what is parsed. I found no dead block large enough to matter without a careful per-stage audit, and removing code from nine stages written in one day is where regressions come from. No removals were made, so there is nothing to list.

## Not verified — read this before trusting any number above

- **No real phone, no real GPU.** Software GL makes fill rate, texture upload and shader behaviour unrepresentative; `gl.finish()` returned 0 ms, so GPU time was never measured. The pixel, triangle and particle reductions are real counts; what they buy on a device is unknown.
- **CPU throttling ×4 / ×6 is not a phone.** It scales JS time evenly. It does not model a slow memory bus, small caches, thermal throttling or a slower garbage collector — and the garbage reduction should matter more there than these tables show.
- **The governor's step-up path** was exercised only with faked frame times, and even then did not complete in headless (too few frames per window). Step-down, the hint, the switch and persistence were tested.
- **The 30 fps cap and the 2-substep limit** at level 3 were not exercised by the benchmark (it steps frames itself) and not watched live.
- **Frame-interval thresholds** were not tried on 90/120 Hz screens.
- **Soak** ran in the stepped driver, not in real time: timers and audio scheduling ran, but not at their real rate.
- **Audio**: node creation was counted; whether suspended contexts resume cleanly on iOS after a long background stay was not tested.
- **The start-level guess** (deviceMemory, hardwareConcurrency) was never seen on a real low-end device; Safari and Firefox do not report deviceMemory.
- **The three older combos** (漏電, 火龍捲, 土石流) were not driven by the benchmark.
- **The tap guard** relies on `event.timeStamp` being the touch time for a queued tap. True in Chromium; not checked in Safari. The timed tap sweep ran at 390×844 with the site's scripts only.
- **Smoke, sheets, tutorial auto-start, returning-player auto-start** pass on the final file; the long suites from earlier stages (`verify`, `pen`, `sec`, …) are not in this folder and were not run.

### What to look at first on a real low-end Android

1. Open with `?debug`, play to a full table, and read `__pusher.PF.st.log` and `__pusher.ADAPT.log`: does auto mode settle within a minute, and where? If it oscillates, raise `PCF.upN`.
2. Compare `?noperf` against the normal URL with 省電模式 關 on the same table: is the stutter from garbage collection visibly less?
3. Drop a nuke coin (`__pusher.forcePenalty('nuke', 0)`) right after load and again later: is the blast frame smooth the first time?
4. Watch for a blink when the level changes (canvas resize).
5. Check memory: if the tab reloads under pressure, start with 省電模式 開 (1024 atlas) and see whether it survives.

### And on an older iPhone

1. Low Power Mode on and off: does auto mode drop to level 3 only because of the 30 fps cap (see known issues)?
2. Background the tab for a minute, return: does sound come back without a tap, and does the game continue without a jump?
3. Tap 「直接開始玩」 as early as possible on a cold load of the site: it must do nothing while dim and must never start the tutorial.
4. The weather popover with the URL bar shown and hidden: it must stay above 搖床 and 裝備.
5. Rotate or resize (if allowed): the cached face textures must redraw when the monster's length changes.
6. Level 3 on a 2× or 3× screen: is DPR 1 acceptable, or should the floor be 1.25?
