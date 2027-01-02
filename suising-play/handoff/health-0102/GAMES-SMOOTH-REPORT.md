# Smoothness pass: 13 games and the shared scripts

## Read this first
- **Biggest wins:** the hitch on the player's first tap (every game), constant observer work during play (every game), and frame rate in duvet and the canvas games.
- **Little or no gain:** d-city, d-patrol, d-guess. d-dig has no clear gain in play. d-dash needed no change.
- **Visible trade-off:** d-drop, d-dungeon, d-pinball, d-smash and d-beat draw at 2x instead of 2.5-3x on 3x screens. Edges are slightly softer when zoomed in.
- **How far to trust the numbers:** no GPU and no real phone. Other jobs shared the 4 cores (load about 20 during most runs). Except where marked, each row is ONE old run and ONE new run of 9-18 seconds. Look at the direction, not the decimals.
- Task counts cover a fixed time, not a fixed number of frames. A version that draws more frames can show more tasks over 16 or 50 ms and still be smoother.
- "Old" in the game tables uses the NEW shared scripts, so those tables show the game change alone.
- *Garbage is read from collections inside the window; "0.0" or "0" often means no collection was caught, not that nothing was allocated.

## Shared scripts
| File | Bytes, sha256 | Cost found | Change |
|---|---|---|---|
| sound.js | 76550 3a7d81d1e2cbad65 | First tap computed noise and reverb. Observer reset two timers per animated frame and measured all panels 8 times a second. | Samples baked in small slices after load; reverb attached in 8 idle steps; only relevant changes trigger a check, once a second otherwise; measured after paint; hidden panels skipped without a layout. |
| nav.js | 34640 849c70dae41ae663 | Whole-document tidy-up after any added node, such as "+1" texts. | Immediate only for nodes the bar cares about; otherwise an idle look about once a second. |
| start.js | 37877 e6f4e35f1c8afe23 | Tutorial layer rewrote its styles every frame. | Writes only changed values. |
| intro.js | 31894 306be12b364f2d0b | Searched for the start buttons after any added node. | Immediate only when a button appears; otherwise once a second. |

Measured with the OLD games and the first version of these scripts:

| Game | Longest task at first tap, 4x (ms) | At 6x (ms) | Observer JS per frame, 4x (ms) |
|---|---|---|---|
| duvet | 327 → 220 | 716 → 245 | 2.72 → 0.31 |
| d-farm | 386 → 277 | 670 → 311 | 1.39 → 0.09 |
| d-dash | 542 → 259 | 486 → 359 | 0.95 → 0.06 |
| d-pinball | 1007 → 453 | not run | 0.64 → 0.07 |
| d-city | 1280 → 580 | not run | 12.4 → 0.61 |

The rest of the first tap is mostly AudioContext creation and the game's own start.

Behaviour checks: start.test 19/19 with the final scripts, in a scratch copy using the HEAD-snapshot account.js and src/, not the security reviewer's edits. 14 panel and toast cases gave the same automatic sounds within about 0.1 s. Offline audio with the same seed: the effect is identical, three music tracks differ at about -62 dB.

## Games, in the order shipped
### duvet
- **File:** 110944 a83ef976ec3d7456
- **Causes:** Text, buttons and bars rewritten up to 10 times a second even when unchanged; progress bars animated by `width`; three forced layouts per poke; an always-on SVG mask.
- **Changed:** Writes only on change; bars use `transform`; poke animations restart by swapping between two identical keyframe names; mask removed after sewing; scene and list have their own layout boundary.
- **Proof:** Fixed-clock replay: saves match in 27 of 29 steps (2 differ by 0.1 s in the next-event time); fights can be a frame apart. Old-against-old runs also differ. Save-loading comparison 6/6.

| CPU | fps | frame JS median / p95 (ms) | tasks >16 ms | tasks >50 ms | longest task (ms) | garbage/frame (KB)* | layouts/frame | layout ms/frame |
|---|---|---|---|---|---|---|---|---|
| 1x | 34.2 → 44.5 | 0.36 → 0.27 / 6.54 → 4.31 | 330 → 145 | 13 → 4 | 92 → 56.8 | 6.6 → 5 | 1.47 → 1.18 | 2.068 → 0.832 |
| 4x | 8.9 → 13.6 | 4.33 → 1.96 / 29.95 → 23.34 | 278 → 312 | 142 → 118 | 308.7 → 208 | 12.9 → 7.2 | 1.8 → 1.35 | 14.461 → 6.559 |
| 6x | 4.3 → 9 | 8.53 → 3.14 / 26.45 → 26.45 | 187 → 253 | 125 → 134 | 690.7 → 353.4 | 15.6 → 6.9 | 2.4 → 1.55 | 44.367 → 12.69 |

Load at 4x, median of 3, all old files against all new: start button usable 4059 → 3281 ms; longest task 603 → 756 ms.

### d-farm
- **File:** 137952 91c4d65eeb6fe2ec
- **Causes:** Walking cotton ball moved with `left` and read `clientWidth` every frame: about 2 layouts per frame. Floating texts animated `margin-top`.
- **Changed:** `translate` instead of `left`, cached width, writes only on change, `transform` keyframes, layout boundaries on bars.
- **Proof:** Replay: 12 of 13 steps match, 1 differs by 1 in the day timer. Pixel differences only at the cotton ball and its label. Season-end event not reached. Repeat at 4x, median of 3: 11.8 → 14.2 fps, layout 8.5 → 4.2 ms/frame.

| CPU | fps | frame JS median / p95 (ms) | tasks >16 ms | tasks >50 ms | longest task (ms) | garbage/frame (KB)* | layouts/frame | layout ms/frame |
|---|---|---|---|---|---|---|---|---|
| 1x | 59.3 → 59 | 0.69 → 0.23 / 4.55 → 1.31 | 15 → 14 | 1 → 1 | 55.8 → 56.9 | 2.1 → 1.6 | 1.97 → 0.95 | 0.505 → 0.131 |
| 4x | 26.9 → 19 | 7.94 → 4.05 / 23.53 → 13.75 | 325 → 305 | 66 → 86 | 130.5 → 284.7 | 4.3 → 3 | 1.92 → 0.97 | 3.21 → 2.252 |
| 6x | 17 → 24.9 | 12.29 → 1.7 / 30.4 → 14.35 | 245 → 326 | 104 → 50 | 322.1 → 255.1 | 3.5 → 2.6 | 1.92 → 0.96 | 5.78 → 1.465 |

Load at 4x, median of 3, all old files against all new: start button usable 2096 → 2891 ms; longest task 516 → 743 ms.

### d-city
- **File:** 110339 f2791a1be94a7904
- **Causes:** Every open/close rebuilt the whole screen, and each rebuild forced a layout to measure the scene; marchers stepped 4 times a second.
- **Changed:** Rebuild only when the HTML changed; scene size measured once; bars use `transform`; marchers glide between positions; battle replay forces one layout per round, not six.
- **Proof:** Replay: saves match in all 24 steps. One step shows a 3,967-pixel difference: the original leaves the queue countdowns blank until the next 0.25 s tick after a card closes, the new version keeps them. **Little or no fps gain**; `innerHTML` writes fell 224 → 54 at 1x.

| CPU | fps | frame JS median / p95 (ms) | tasks >16 ms | tasks >50 ms | longest task (ms) | garbage/frame (KB)* | layouts/frame | layout ms/frame |
|---|---|---|---|---|---|---|---|---|
| 1x | 36 → 32.8 | 0.07 → 0.07 / 0.13 → 0.25 | 106 → 158 | 8 → 4 | 73.2 → 103.8 | 27 → 25.1 | 1.36 → 1.61 | 3.3 → 3.291 |
| 4x | 12 → 12.4 | 0.09 → 0.09 / 1.7 → 9.44 | 263 → 305 | 79 → 81 | 406.5 → 217.6 | 26.8 → 37.4 | 1.79 → 2.01 | 23.786 → 25.737 |
| 6x | 9.4 → 10.6 | 0.12 → 0.14 / 11.54 → 5.37 | 255 → 287 | 100 → 86 | 251.4 → 195.5 | 25.9 → 31 | 1.88 → 2.09 | 33.58 → 32.027 |

Load at 4x, median of 3, all old files against all new: start button usable 2249 → 2337 ms; longest task 418 → 406 ms.

### d-dungeon
- **File:** 146845 d836f33131200feb
- **Causes:** Canvas at 3x (1074×2190); room walls and floor redrawn as vectors every frame.
- **Changed:** Canvas capped at 2x; room drawn once and reused, except while the screen shakes.
- **Proof:** Replay: identical through the menu, first room and walking; fights diverge by a frame, which one of two old-against-old runs also did. **Fights are not proven identical.**

| CPU | fps | frame JS median / p95 (ms) | tasks >16 ms | tasks >50 ms | longest task (ms) | garbage/frame (KB)* | layouts/frame | layout ms/frame |
|---|---|---|---|---|---|---|---|---|
| 1x | 19.9 → 43.1 | 0.79 → 0.84 / 6.85 → 7.5 | 199 → 289 | 77 → 0 | 78.6 → 44 | 4.4 → 4.7 | 0.02 → 0.02 | 0.003 → 0.014 |
| 4x | 4.7 → 10.1 | 15.41 → 10.73 / 44.49 → 31.76 | 67 → 129 | 55 → 88 | 315.8 → 139.4 | 0 → 0 | 0.04 → 0.02 | 0.151 → 0.007 |
| 6x | 4.9 → 8.3 | 7.45 → 13.63 / 43.8 → 41.32 | 86 → 133 | 61 → 80 | 362.6 → 260 | 0 → 0 | 0.04 → 0.02 | 0.404 → 0.145 |

Load at 4x, median of 3, all old files against all new: start button usable 3099 → 2600 ms; longest task 434 → 632 ms.

### d-smash
- **File:** 108937 af5e6234a296f540
- **Causes:** Canvas at 2.5x; background rebuilt on every retry.
- **Changed:** Canvas capped at 2x; background kept when the size is unchanged.
- **Proof:** Replay: pixels and state identical in all 9 steps. The retry button was not reached in the replay.

| CPU | fps | frame JS median / p95 (ms) | tasks >16 ms | tasks >50 ms | longest task (ms) | garbage/frame (KB)* | layouts/frame | layout ms/frame |
|---|---|---|---|---|---|---|---|---|
| 1x | 19.9 → 36.6 | 3.23 → 0.59 / 15.91 → 7.94 | 247 → 323 | 90 → 1 | 90.7 → 52.2 | 26.4 → 18.8 | 0.02 → 0.01 | 0.015 → 0.009 |
| 4x | 6.6 → 8.6 | 15 → 16.32 / 46.45 → 42.05 | 92 → 144 | 68 → 113 | 371.7 → 270.6 | 15.9 → 26.3 | 0.04 → 0.03 | 0.717 → 0.14 |
| 6x | 6.3 → 12.1 | 20.64 → 8.6 / 71.27 → 30.32 | 93 → 153 | 68 → 98 | 294.3 → 210.4 | 15.4 → 24.9 | 0.04 → 0.03 | 0.51 → 0.072 |

Load at 4x, median of 3, all old files against all new: start button usable 2436 → 2809 ms; longest task 387 → 370 ms.

### d-drop
- **File:** 83219 f5d162166b786816
- **Causes:** Canvas at 3x; physics created new contact objects 120 times a second; 11 sprites redrawn at every game start.
- **Changed:** Canvas capped at 2x; contacts reused; solver split into a small function; static box cached; no redraw on the start screen; no resize work when the size is unchanged.
- **Proof:** 1,102,772 physics steps (2 modes, 3 boxes, 20 seeds): 0 differences. Browser: 3 of 4 replays matched, the other drifted by a frame, as old-against-old also does. Allocation sampling: 54 → 30 and 92 → 26 KB/frame.

| CPU | fps | frame JS median / p95 (ms) | tasks >16 ms | tasks >50 ms | longest task (ms) | garbage/frame (KB)* | layouts/frame | layout ms/frame |
|---|---|---|---|---|---|---|---|---|
| 1x | 22.8 → 30.8 | 2.22 → 1.56 / 12.37 → 15.58 | 219 → 272 | 37 → 15 | 85.4 → 76.3 | 100.9 → 40.6 | 0.11 → 0.07 | 0.114 → 0.102 |
| 4x | 6.3 → 7.8 | 9.99 → 15.42 / 23.72 → 52.92 | 86 → 110 | 68 → 76 | 236.5 → 271.7 | 122.2 → 75.9 | 0.02 → 0.06 | 0.004 → 0.446 |
| 6x | 5.8 → 9.5 | 8.33 → 8.03 / 50.2 → 35.55 | 105 → 128 | 64 → 80 | 361.2 → 155.3 | 138.9 → 75.7 | 0.02 → 0.03 | 0.003 → 0.005 |

Load at 4x, median of 3, all old files against all new: start button usable 3193 → 3489 ms; longest task 407 → 455 ms.

### d-pinball
- **File:** 90450 75f83a9ff690a97f
- **Causes:** Canvas at 3x; DOM query and class toggles repeated every frame or key press.
- **Changed:** Canvas capped at 2x; element list and pad state cached.
- **Proof:** Replay: state identical in all 8 steps, pixels identical in 7 (the start screen differed). Physics untouched: I tried an allocation change, saw no gain and removed it.

| CPU | fps | frame JS median / p95 (ms) | tasks >16 ms | tasks >50 ms | longest task (ms) | garbage/frame (KB)* | layouts/frame | layout ms/frame |
|---|---|---|---|---|---|---|---|---|
| 1x | 18.6 → 31.4 | 6.09 → 3.37 / 23.39 → 13.26 | 163 → 261 | 65 → 7 | 103.3 → 113.2 | 114 → 87 | 0.15 → 0.1 | 0.318 → 0.17 |
| 4x | 6.1 → 6.4 | 30.18 → 44.07 / 79.9 → 92.72 | 70 → 82 | 57 → 59 | 266.2 → 234.7 | 339.7 → 358.5 | 0.17 → 0.21 | 0.686 → 1.301 |
| 6x | 4.8 → 6.9 | 46.64 → 43.06 / 105.54 → 101.22 | 64 → 88 | 46 → 61 | 444.9 → 254.7 | 279 → 266.2 | 0.3 → 0.19 | 2.371 → 1.018 |

Load at 4x, median of 3, all old files against all new: start button usable 2271 → 3502 ms; longest task 386 → 500 ms.

### d-beat
- **File:** 112813 1a3c263f66a66cd6
- **Causes:** Canvas at 2.5x; song list rebuilt with forced layouts on every tap; drum noise computed at the first drum hit.
- **Changed:** Canvas capped at 2x; only the selection changes; noise prepared shortly after audio starts; park icons measured together.
- **Proof:** Replay: identical in all 9 menu steps. **Playing a song was not compared with the original.**

| CPU | fps | frame JS median / p95 (ms) | tasks >16 ms | tasks >50 ms | longest task (ms) | garbage/frame (KB)* | layouts/frame | layout ms/frame |
|---|---|---|---|---|---|---|---|---|
| 1x | 20.8 → 25.9 | 2 → 2.07 / 12.62 → 11.5 | 200 → 239 | 54 → 9 | 77.4 → 75.3 | 5.6 → 5.1 | 0.01 → 0.01 | 0.014 → 0.025 |
| 4x | 5.2 → 7.5 | 16.64 → 13.49 / 56.46 → 40.69 | 81 → 121 | 57 → 80 | 272.5 → 162.2 | 0 → 0 | 0.02 → 0.03 | 0.723 → 0.35 |
| 6x | 3.7 → 5.1 | 35.71 → 27.9 / 74.67 → 73.61 | 81 → 96 | 56 → 61 | 376.1 → 264.8 | 0 → 0 | 0.02 → 0.04 | 0.965 → 1.12 |

Load at 4x, median of 3, all old files against all new: start button usable 2499 → 2492 ms; longest task 331 → 363 ms.

### d-paint
- **File:** 92596 edcbb92b62a36177
- **Causes:** Pulsing and growing labels used a new font size each frame, so glyphs were rasterised again each time.
- **Changed:** Those labels come from cached images, scaled at most 20%; hearts and furniture order computed only when needed.
- **Proof:** Replay: state identical in all 11 steps; pixel differences in 5 steps, up to 1,784 pixels. I attribute them to the label text but did not open those images.

| CPU | fps | frame JS median / p95 (ms) | tasks >16 ms | tasks >50 ms | longest task (ms) | garbage/frame (KB)* | layouts/frame | layout ms/frame |
|---|---|---|---|---|---|---|---|---|
| 1x | 24.6 → 25.6 | 9.82 → 1.75 / 24.81 → 12.41 | 248 → 247 | 33 → 21 | 100.8 → 99.8 | 22.2 → 19.4 | 0.02 → 0.02 | 0.055 → 0.173 |
| 4x | 4.7 → 6 | 45.79 → 12.41 / 121.65 → 73.35 | 96 → 105 | 60 → 74 | 513.3 → 242.1 | 0 → 17.1 | 0.02 → 0.01 | 0.004 → 0.267 |
| 6x | 2.9 → 4.2 | 97.17 → 27.49 / 179.44 → 153.48 | 72 → 106 | 53 → 62 | 488.4 → 340.7 | 0 → 0 | 0.03 → 0.02 | 0.004 → 0.004 |

Load at 4x, median of 3, all old files against all new: start button usable 2867 → 2745 ms; longest task 420 → 482 ms.

### d-dig
- **File:** 129871 a12bb873546e6604
- **Causes:** Hotbar rebuilt with new canvases on every block; recipe icons drawn when the sheet first opens.
- **Changed:** Hotbar changes only the numbers; icons drawn ahead; unchanged recipe list kept.
- **Proof:** Replay: pixels identical in all 14 steps; save differs only in a timestamp (4 ms). **No clear fps gain in play**; frame p95 fell at 4x and 6x.

| CPU | fps | frame JS median / p95 (ms) | tasks >16 ms | tasks >50 ms | longest task (ms) | garbage/frame (KB)* | layouts/frame | layout ms/frame |
|---|---|---|---|---|---|---|---|---|
| 1x | 19.8 → 17.6 | 4.69 → 1.21 / 20.81 → 19.64 | 193 → 183 | 57 → 68 | 102.3 → 143.6 | 12.1 → 18.1 | 0.1 → 0.11 | 0.212 → 0.351 |
| 4x | 5.7 → 6.7 | 13.04 → 13.69 / 84.33 → 41.98 | 99 → 106 | 62 → 69 | 350.6 → 211.2 | 0 → 0 | 0.09 → 0.1 | 0.523 → 0.619 |
| 6x | 4.9 → 4.8 | 18.29 → 25.32 / 87.89 → 58.32 | 111 → 98 | 67 → 62 | 465.6 → 293.8 | 0 → 0 | 0.1 → 0.09 | 0.627 → 1.077 |

Load at 4x, median of 3, all old files against all new: start button usable 2708 → 2616 ms; longest task 541 → 376 ms.

### d-patrol
- **File:** 101028 3b2ac93529e5b49d
- **Causes:** Case bars animated by `width`; rooms rebuilt on every event.
- **Changed:** Bars use `transform`; unchanged rooms kept.
- **Proof:** Replay: same apart from a 6 ms timestamp and up to 48 pixels; it stayed inside the question minigame from step 8. **No measurable fps gain.**

| CPU | fps | frame JS median / p95 (ms) | tasks >16 ms | tasks >50 ms | longest task (ms) | garbage/frame (KB)* | layouts/frame | layout ms/frame |
|---|---|---|---|---|---|---|---|---|
| 4x, median of 3 | 12.3 → 11.0 | 4.63 → 5.57 / 20.5 → 19.3 | 138 → 142 | 62 → 60 | 424.7 → 447 | n/a | 1.13 → 1.08 | 11.4 → 8.6 |

Load at 4x, median of 3, all old files against all new: start button usable 2664 → 2221 ms; longest task 819 → 502 ms.

### d-guess
- **File:** 93399 8b511341595214c8
- **Causes:** Nothing serious found.
- **Changed:** One repeated text write removed.
- **Proof:** Replay: pixels and state identical in all 12 steps. **Already fine.**

| CPU | fps | frame JS median / p95 (ms) | tasks >16 ms | tasks >50 ms | longest task (ms) | garbage/frame (KB)* | layouts/frame | layout ms/frame |
|---|---|---|---|---|---|---|---|---|
| 4x, median of 3 | 10.2 → 6.7 | 0.15 → 0.16 / 8.59 → 0.16 | 125 → 101 | 25 → 18 | 422.2 → 286 | n/a | 1.45 → 1.63 | 11.4 → 10.9 |

Load at 4x, median of 3, all old files against all new: start button usable 2445 → 2069 ms; longest task 374 → 432 ms.

### d-dash
- **File:** 107844 60618159d61e18da
- **Causes:** Nothing in the game itself: sprites cached, canvas already at 2x, HUD writes only on change.
- **Changed:** **No change.**
- **Proof:** File untouched. Differences in the repeat are noise, since both sides run the same code.

| CPU | fps | frame JS median / p95 (ms) | tasks >16 ms | tasks >50 ms | longest task (ms) | garbage/frame (KB)* | layouts/frame | layout ms/frame |
|---|---|---|---|---|---|---|---|---|
| 4x, median of 3 | 6.3 → 7.7 | 12.44 → 7.5 / 28.85 → 30.95 | 74 → 90 | 65 → 73 | 249.4 → 275.6 | n/a | 0.25 → 0.20 | 0.8 → 0.4 |

Load at 4x, median of 3, all old files against all new: start button usable 3385 → 3120 ms; longest task 459 → 426 ms.

## Load time
No conclusion. Some games came out faster, others slower, including d-dash, whose file did not change. Font links already had `display=swap`.

## Checks across all games
- The existing save-loading comparison passes for all 13 games (equal.mjs, "bad games 0").
- Forbidden strings: none in the 12 edited files. Titles unchanged. No new domains.
- No page errors in the fixed-clock replays (every game except d-dash).
- Replays ran at 2x screen density, so they do not show the 3x → 2x softening. I compared 3x crops by eye for d-drop, d-dungeon, d-pinball and d-beat, not d-smash.

## Not done, or not verified
- No real phone, no GPU, no Safari, no real audio output.
- Traced play was 9-18 seconds per run, not the 2-3 minutes in the brief. Not every game reached its boss, game over and restart while being traced, and not every menu was opened.
- Work while hidden or paused was checked by reading the code, not measured.
- Not compared with the original: playing a song in d-beat, the d-farm season-end event, d-dash in play. d-dungeon fights were compared but diverged.
- Older browsers: without CSS `translate`, the d-farm cotton ball uses the old `left` movement. Without `checkVisibility`, sound.js measures as before.

## For the main session
- `public/games.json` in the repo lists only duvet and d-paint of these 13. `worker.js` injects the shared scripts only for listed games. If production is the same, the other 11 get no nav.js, sound.js, start.js or intro.js from the worker. I tested them with a made-up entry.
- `account.js` (read only, two of its timers looked at): every 15 s it checks the save content, and every 5 s it may check for the sign-in reminder. I did not measure either.
