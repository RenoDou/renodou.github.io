# 棉被推幣機 — coin sound redesign, spring coin, title countdown (coins7)

Result file: `coins7/index.html` (built from `orig.html` by `build.py` + `snd.js`; see the last section for bytes / sha256).
Nobody on this project can listen. Everything below is measured from rendered samples (OfflineAudioContext in headless Chromium, 48 kHz) or from the physics, and **nothing has been judged by ear**.

Contents: 1 diagnosis · 2 materials (all 34 coins) · 3 design · 4 measurements after · 5 busy table · 6 mute / no audio · 7 performance · 8 spring coin · 9 title countdown · 10 tests · 11 known weaknesses and what is unverified

## 1. Diagnosis — why the old coin sounds were harsh

What the original played (all through one gain of 0.45 straight into the output: no filter, no compressor, no limiter, no pan):

| moment | what the code did |
|---|---|
| coin released | `sfx.drop`: one sine 1500→900 Hz, 60 ms. Identical every time. |
| coin lands | `sfx.clink`: three partials at **2380 / 3610 / 5270 Hz** (triangle + 2 sines), 4 ms attack, pitch ±6 %. Fired by a timer 0.42 s after the drop, not by the real contact, so the same loudness whether it fell hard or soft. Big coin = the same sound ×0.8 pitch. One global 45 ms gate (so up to 22 per second). |
| coin hits coin | nothing |
| coin slides | nothing |
| coin falls off the front (collected) | `sfx.pay(n)`: a **square wave** at 880 Hz × 2^(n/12) plus a sine one octave up, n counting up to 14 within a 1.4 s run → square at 1976 Hz + sine at **3951 Hz**. No rate limit at all. |
| coin falls off the sides | cannot happen: walls at x = ±3 (only the front is open) |

All 34 coin types used these same three sounds. Measured (each rendered alone; "attack" = time from 10 % to 90 % of the peak):

| event | peak | RMS dBFS | centroid Hz | <2.5 kHz % | 2–5 kHz % | >5 kHz % | attack ms | dur ms |
|---|---|---|---|---|---|---|---|---|
| coin drop (sfx.drop) | 0.022 | -44.9 | 1405 | 100 | 0 | 0 | 3.35 | 45 |
| coin land (clink 1) | 0.115 | -34.9 | 2955 | 67.4 | 92.6 | 6.6 | 3.23 | 92 |
| coin land big (clink .8) | 0.123 | -34.8 | 2387 | 68.6 | 33.6 | 1 | 3.77 | 91 |
| collected #1 (pay 1) | 0.026 | -44.2 | 1795 | 94.6 | 4 | 1.5 | 18.08 | 102 |
| collected #5 (pay 5) | 0.025 | -44.2 | 2231 | 94.7 | 71.9 | 2.3 | 17.79 | 102 |
| collected #14+ (pay 14) | 0.026 | -44.2 | 3634 | 25.9 | 72.8 | 4.6 | 17.75 | 102 |
| elem cue water | 0.045 | -39.5 | 547 | 100 | 0 | 0 | 3.15 | 335 |
| elem cue fire | 0.044 | -39.5 | 347 | 100 | 0 | 0 | 4.21 | 335 |
| elem cue earth | 0.043 | -41.3 | 121 | 100 | 0 | 0 | 6.63 | 336 |
| elem cue wind | 0.045 | -39.5 | 736 | 100 | 0 | 0 | 3.23 | 335 |
| elem cue thunder | 0.044 | -41.3 | 197 | 100 | 0 | 0 | 4.4 | 335 |
| cheer(3) | 0.041 | -40.7 | 877 | 99.3 | 1 | 0.1 | 3.35 | 247 |
| cheer(6) | 0.041 | -40.4 | 1313 | 98.9 | 17.2 | 0.4 | 3.35 | 459 |
| combo | 0.047 | -38.2 | 1018 | 99.2 | 0.9 | 0.1 | 4 | 448 |
| boom | 0.157 | -29 | 139 | 100 | 0 | 0 | 2.44 | 195 |
| whoosh (sleeper falls) | 0.054 | -40 | 625 | 99.7 | 0.3 | 0 | 3.15 | 843 |
| thump | 0.105 | -31 | 116 | 100 | 0 | 0 | 5.85 | 129 |
| shake | 0.133 | -28.7 | 95 | 100 | 0 | 0 | 2.75 | 150 |
| creak | 0.022 | -49.5 | 975 | 92.5 | 6.5 | 3.1 | 3.52 | 298 |
| snap (bed breaks) | 0.121 | -34.8 | 544 | 96.3 | 3.8 | 1.4 | 21.42 | 546 |
| fix | 0.044 | -44.5 | 952 | 98 | 3.8 | 0.2 | 448.1 | 750 |
| meow | 0.031 | -44.8 | 788 | 99.3 | 0.8 | 0 | 3.5 | 375 |
| woof | 0.041 | -40 | 506 | 97.1 | 2.5 | 1.3 | 3.63 | 282 |
| pop (fire hop) | 0.011 | -55 | 2341 | 80.4 | 34.6 | 6.9 | 7.85 | 37 |
| drip | 0.018 | -47 | 1266 | 100 | 0 | 0 | 3.44 | 62 |
| zap(0) | 0.022 | -43.5 | 2179 | 83.7 | 9.3 | 6.9 | 3.17 | 53 |
| zap(6) | 0.021 | -43.5 | 1652 | 83.3 | 12.2 | 5 | 3.25 | 53 |
| elem water | 0.087 | -39.3 | 1503 | 87.5 | 15.7 | 3.4 | 31.17 | 730 |
| elem fire | 0.079 | -45.1 | 7062 | 36.9 | 12.8 | 51.9 | 442.67 | 1742 |
| elem earth | 0.243 | -30.6 | 55 | 100 | 0 | 0 | 3 | 2369 |
| elem wind | 0.026 | -48.8 | 947 | 98.4 | 1.7 | 0.6 | 198.83 | 3212 |
| elem thunder | 0.3 | -29 | 2316 | 82.3 | 3.1 | 15.2 | 19.13 | 816 |


Plain reading:
- The landing clink is the loudest frequent sound in the game (peak 0.115–0.123, about −18.5 dBFS; only explosions, thumps and the two biggest elemental effects are louder) and **92.6 % of its energy sits between 2 and 5 kHz**, the band the ear is most sensitive to. Spectral centroid 2955 Hz.
- The collected sound climbs with the streak: by the 5th coin 72 % of its energy is in 2–5 kHz, by the 14th the centroid is 3634 Hz and only 26 % is below 2.5 kHz, and it is a raw square wave.
- Attacks were not the problem (3–4 ms, no clicks) and nothing clipped. The harshness is **where the energy is, how often it repeats, and that it is the same sound every time**.
- Busy table (≈205 coins on the bed, holding the finger down = one coin every 7 frames, 8 s; scenario A in section 5): 81 clinks + 26 collect sounds + 69 drop blips = 367 oscillators started, up to 15 in one 100 ms window. The summed output has centroid 2148 Hz with **62.4 % of all energy in 2–5 kHz**; peak 0.156, 0 clipped samples. With a shake + thunder + earthquake on top (scenario B) the peak reaches 0.307, still no clipping, but there was nothing in the chain that would have prevented it.
- For reference, the physics reports about 127 000 contact-begin events in those 8 s (each pair is reported once per contact point and once per body). Their impact speed along the normal: median 0.24, p90 1.14, p99 3.46, max 13 m/s. So a sound per contact is out of the question; the new system has to pick.

Checklist from the brief: square/saw with no low-pass — yes (collect sound; also zap, woof, snap, creak, fire, thunder outside the coin path) · high fundamentals — yes (2.4–5.3 kHz landing, up to 3.95 kHz collect) · zero-length attacks — no · identical pitch every time — drop and collect yes, landing ±6 % · per-frame voice cap — no (only the 45 ms gate on landing) · velocity scaling — none · compressor/limiter — none · stereo — none.

## 2. Materials — all 34 coin types

17 families. Assignment is by the coin's name and look (`SMAT` in the file):

| family | count | coins |
|---|---|---|
| brass | 2 | 賴床幣 `normal`、補眠幣 `nap` |
| heavy | 1 | 大硬幣 `big` |
| iron | 4 | 炸彈幣 `bomb`、磁鐵幣 `magnet`、起床氣幣 `grumpy`、星期一幣 `monday` |
| spring | 1 | 彈簧床幣 `spring` |
| cloth | 7 | 踢被子幣 `kick`、羽絨幣 `down`、小羽毛幣 `feather`、絲綢幣 `silk`、翻身幣 `turnover`、癢癢幣 `tickle`、懶骨頭幣 `beanbag` |
| ceramic | 2 | 咖啡幣 `coffee`、撲滿幣 `piggy` |
| rubber | 1 | 熱水袋幣 `hotwater` |
| bell | 2 | 鬧鐘幣 `alarm`、貪睡幣 `snooze` |
| crystal | 4 | 好夢幣 `sweet`、冷氣幣 `aircon`、夜燈幣 `lamp`、發財夢幣 `dream` |
| wet | 1 | 口水幣 `drool` |
| wood | 2 | 包裹幣 `parcel`、媽媽幣 `mom` |
| gold | 2 | 七七幣 `seven`、金幣 `gold` |
| water | 1 | 漏水幣 `water` |
| fire | 1 | 電毯幣 `fire` |
| earth | 1 | 地震幣 `earth` |
| wind | 1 | 電扇幣 `wind` |
| thunder | 1 | 打雷幣 `thunder` |


Family → character:

| family | 中文 | idea |
|---|---|---|
| brass | 一般金屬 | soft brass disc: partials 1180 / 1876 / 2726 / 3563 Hz, quick decay |
| heavy | 厚重金屬 | low plate 520 / 764 / 1087 … Hz, long ring, 118 Hz thump |
| iron | 悶金屬 | dull clank 620 / 825 / 1153 / 1680 Hz, short |
| gold | 金 | harmonic "ching" 1100 / 2200 / 3300 Hz with a slow beat (1100 + 1106), longer |
| bell | 鈴 | small bell: strike 990 Hz, hum 495, partials ×1.19 / ×1.5 / ×2, longest ring |
| crystal | 玻璃／水晶 | almost pure 1760 Hz pair (beating) + a faint 2630 Hz, long |
| ceramic | 陶瓷 | dry "tok": 1280 / 1900 Hz, 16 ms decay, noise tick |
| wood | 木／紙箱 | knock: 400 / 640 / 960 Hz + low-passed noise, very short |
| cloth | 布／軟 | no pitch: low-passed noise puff (450 Hz) + faint 210 Hz |
| spring | 彈簧 | "boing": 330 Hz gliding up from ×0.62 with 27 Hz wobble |
| rubber | 橡膠水袋 | 170 Hz blob gliding down + low noise |
| wet | 黏 | splat: band noise sweeping 1000→450 Hz + 330 Hz blip |
| water | 水 | droplet: sine chirping up to 980 Hz, a second smaller drop 55 ms later |
| fire | 火 | five 3 ms crackle ticks spread over 110 ms + a low "whoomp" |
| earth | 地 | stone thud: 105 Hz dropping, 196 / 331 / 468 / 742 Hz clack, low noise |
| wind | 風 | band noise swelling in over 30 ms, sweeping 560→1450 Hz, breathy tone |
| thunder | 雷 | 82 Hz rumble dropping + long low noise + three small crackles |

Size also matters inside a family: playback pitch follows the coin's radius (小羽毛幣 ×1.48, 大硬幣 ×0.68, 懶骨頭幣 ×0.55 × 0.88 for its weight), and loudness follows mass^0.22.

## 3. Design

**Synthesis.** Each family has three sounds: `hit` (coin on coin), `land` (coin on the bed / pusher / a sleeper) and `col` (collected). Each is a list of layers: decaying sine partials at inharmonic ratios, each with its own decay time and optional pitch glide / vibrato; band- or low-passed noise bursts (a state-variable filter run in JS); and for `land` a bed thud (low-passed noise at 280 Hz + a 112 Hz sine drop) while the body partials are shortened ×0.65 and their highs reduced. `col` is two soft notes a fifth apart, 85 ms apart, built from the family's own partial set and noise texture, pitched on a pentatonic note per family. The layers are rendered **once** into a short mono 32 kHz buffer (≤ 1 s, 5 ms raised-cosine attack on tones, ≥ 4 ms on noise, normalised) the first time that family/sound/variant is needed, then cached: 3 variants of `hit`, 2 of `land`, 1 of `col` per family (different partial detune and strengths = different strike point). Remaining buffers are filled in the background, one every 6 frames. No oscillators and no noise generation per hit; no square or sawtooth anywhere in the coin path.

**Per hit**: 3 nodes — buffer source (playback rate = size × random ±4.5 %) → low-pass (cutoff rises with impact speed, e.g. brass 1500→4200 Hz) → gain (rises with impact speed) → one of 5 fixed stereo-pan buses chosen from the coin's x (±0.55 pan at the edges). The old clink used 6 nodes.

**What triggers it.** Real contacts: every coin body gets cannon-es' `collide` listener. The handler computes the normal impact speed itself (no allocation), drops everything under 0.9 m/s immediately, handles each pair once, and then:
- a coin the player just dropped always gets its first contact (priority), with loudness/brightness from the real impact speed;
- other contacts must exceed a threshold that rises with how much is already sounding: 2.6 m/s + 0.6 per voice started in the last 0.3 s;
- the faster of the two coins decides the material; coin-on-coin → `hit`, coin-on-anything-else → `land`.
The old timer (0.42 s after the drop) remains only as a fallback for a dropped coin that never got a voice.

**Voice budget** (`SND.coin`): per frame max 2 voices (3 for priority); per 100 ms max 4 (6); at most 9 (12) still sounding (counted to half the buffer length); per family+sound cooldown 70 ms hit / 45 ms land / 50 ms collect (halved for priority); two voices never start at the same instant — the second is delayed 12–20 ms, and dropped if it cannot fit within 50 ms; every new voice is turned down by 1/(1 + 0.15 × voices in the last 0.4 s). Priority = the player's own drop, all collect sounds, and rare / epic / elemental / gold coins. Nothing is scheduled while the AudioContext is not running (so there is no burst of queued sounds on the first touch).

**Collected.** One voice per collected coin (subject to the budget), in the coin's own material, stepping up a pentatonic ladder with the streak (0, 2, 4, 7, 9, 12 semitones, then cycling 9 / 12 / 7 — it tops out one octave up instead of climbing 14 semitones). Big coins a fourth lower, the tiny feather a fourth higher. Prizes use the gold sound.

**Master bus.** Everything the game plays (coins and all the older effects: slot, combo, shake, pets, sleeper, elementals) goes through: gain 0.45 → high shelf −5 dB above 4.2 kHz → low-pass 9.5 kHz (Q 0.5) → compressor (threshold −16 dB, knee 10, ratio 6, attack 4 ms, release 150 ms) → trim 0.5 (cancels the compressor's automatic make-up, measured) → soft clipper (linear to 0.40, tanh knee, hard ceiling 0.62) → output. The ceiling is 0.62 because the shared `/sound.js` multiplies the game's output by up to 1.5 afterwards (0.62 × 1.5 = 0.93). `/sound.js` still adopts the context exactly as before (the last node connects to `AudioContext.destination`); no second mute control was added, and the game's own mute button is still hidden when the nav bar is present.

**Other sounds.** Left as they were, apart from now passing through the bus. One retune: the electric-blanket (fire) effect's crackle was 12 bursts of noise high-passed at 2.6 kHz — the only sound in the game with more than 10 % of its energy above 5 kHz (49 %, centroid 6965 Hz). It is now band-passed at 1.9 kHz (Q 1.2). `zap` (square, 1.4 kHz, up to 25/s during the thunder chain) was considered and **not** changed: it is quiet (−33 dBFS peak) and 84 % of its energy is below 2.5 kHz. Raw square/sawtooth oscillators remain in zap, woof, snap, creak, fire and thunder.

Before → after for the older sounds (same render, now through the bus; small differences are the shelf and the random parts of each effect):

| event (before → after) | peak | RMS dBFS | centroid Hz | 2–5 kHz % | >5 kHz % | attack ms |
|---|---|---|---|---|---|---|
| elem cue water | 0.045 → 0.044 | -39.5 → -39.7 | 547 → 547 | 0 → 0 | 0 → 0 | 3.15 → 3.17 |
| elem cue thunder | 0.044 → 0.043 | -41.3 → -41.4 | 197 → 197 | 0 → 0 | 0 → 0 | 4.4 → 4.4 |
| cheer(3) | 0.041 → 0.039 | -40.7 → -40.9 | 877 → 870 | 1 → 0.8 | 0.1 → 0.1 | 3.35 → 3.35 |
| cheer(6) | 0.041 → 0.039 | -40.4 → -40.6 | 1313 → 1290 | 17.2 → 16.7 | 0.4 → 0.2 | 3.35 → 3.35 |
| combo | 0.047 → 0.045 | -38.2 → -38.3 | 1018 → 1007 | 0.9 → 0.7 | 0.1 → 0.1 | 4 → 4 |
| boom | 0.157 → 0.153 | -29 → -29.2 | 139 → 139 | 0 → 0 | 0 → 0 | 2.44 → 2.46 |
| whoosh (sleeper falls) | 0.054 → 0.052 | -40 → -40.2 | 625 → 622 | 0.3 → 0.3 | 0 → 0 | 3.15 → 3.15 |
| thump | 0.105 → 0.103 | -31 → -31.2 | 116 → 116 | 0 → 0 | 0 → 0 | 5.85 → 5.88 |
| shake | 0.133 → 0.131 | -28.7 → -28.9 | 95 → 95 | 0 → 0 | 0 → 0 | 2.75 → 2.75 |
| creak | 0.022 → 0.018 | -49.5 → -49.8 | 975 → 765 | 6.5 → 5.7 | 3.1 → 1.2 | 3.52 → 3.42 |
| snap (bed breaks) | 0.121 → 0.115 | -34.8 → -35.1 | 544 → 418 | 3.8 → 2.7 | 1.4 → 0.6 | 21.42 → 22.25 |
| fix | 0.044 → 0.042 | -44.5 → -44.6 | 952 → 946 | 3.8 → 4.1 | 0.2 → 0.1 | 448.1 → 449.65 |
| meow | 0.031 → 0.03 | -44.8 → -45 | 788 → 783 | 0.8 → 0.7 | 0 → 0 | 3.5 → 3.5 |
| woof | 0.041 → 0.039 | -40 → -40 | 506 → 415 | 2.5 → 2.1 | 1.3 → 0.5 | 3.63 → 3.23 |
| pop (fire hop) | 0.011 → 0.012 | -55 → -54.4 | 2341 → 2343 | 34.6 → 61.3 | 6.9 → 2.5 | 7.85 → 10.4 |
| drip | 0.018 → 0.018 | -47 → -47.2 | 1266 → 1019 | 0 → 0 | 0 → 0 | 3.44 → 3.54 |
| zap(0) | 0.022 → 0.02 | -43.5 → -44 | 2179 → 1716 | 9.3 → 6.8 | 6.9 → 2.6 | 3.17 → 3.35 |
| zap(6) | 0.021 → 0.019 | -43.5 → -43.9 | 1652 → 1296 | 12.2 → 10.5 | 5 → 1.8 | 3.25 → 3.42 |
| elem water | 0.087 → 0.053 | -39.3 → -39.7 | 1503 → 1268 | 15.7 → 13.9 | 3.4 → 1.5 | 31.17 → 28.15 |
| elem fire | 0.079 → 0.04 | -45.1 → -48.3 | 7062 → 722 | 12.8 → 10.7 | 51.9 → 1.5 | 442.67 → 7.35 |
| elem earth | 0.243 → 0.225 | -30.6 → -30.6 | 55 → 54 | 0 → 0 | 0 → 0 | 3 → 3.02 |
| elem wind | 0.026 → 0.027 | -48.8 → -48.8 | 947 → 889 | 1.7 → 1.4 | 0.6 → 0.2 | 198.83 → 321.92 |
| elem thunder | 0.3 → 0.156 | -29 → -30.4 | 2316 → 448 | 3.1 → 3.5 | 15.2 → 3.1 | 19.13 → 13.27 |


**No slide sound** was added (none existed). A continuous scrape under 200 coins is the kind of thing that cannot be tuned without ears.

## 4. Measurements after

Same harness as section 1. Each event is rendered 0.5 s into the buffer so the compressor is settled. `land` = a coin dropped by the player (impact 9 m/s), `hit` = coin on coin at 7 m/s, `hit soft` = 2.2 m/s.
Note on "attack" for collected sounds: the figure is time to the overall peak, which for the two-note motif is often the second note (≈ 88 ms). The first note's own rise is the 5 ms window.

Before → after for the moments that existed before:

| event | peak (before → after) | RMS dBFS (before → after) | centroid Hz (before → after) | <2.5 kHz % (before → after) | 2–5 kHz % (before → after) | >5 kHz % (before → after) | attack ms (before → after) | dur ms (before → after) |
|---|---|---|---|---|---|---|---|---|
| drop (release) | 0.022 → 0.018 | -44.9 → -46.3 | 1405 → 600 | 100 → 100 | 0 → 0 | 0 → 0 | 3.35 → 5 | 45 → 66 |
| land, ordinary coin (brass) | 0.115 → 0.085 | -34.9 → -37.1 | 2955 → 706 | 67.4 → 99.6 | 92.6 → 0.5 | 6.6 → 0 | 3.23 → 9.81 | 92 → 144 |
| land, big coin (heavy) | 0.123 → 0.109 | -34.8 → -35.3 | 2387 → 295 | 68.6 → 100 | 33.6 → 0 | 1 → 0 | 3.77 → 4.75 | 91 → 338 |
| collected, 1st of a run (brass) | 0.026 → 0.077 | -44.2 → -36 | 1795 → 664 | 94.6 → 100 | 4 → 0.1 | 1.5 → 0 | 18.08 → 88.42 | 102 → 628 |
| collected, 6th+ of a run (brass) vs old #14 | 0.026 → 0.081 | -44.2 → -35.6 | 3634 → 1121 | 25.9 → 97.8 | 72.8 → 2.2 | 4.6 → 0 | 17.75 → 52.58 | 102 → 371 |


(Collected is deliberately louder than before in level — it was the quietest sound in the game at −44 dB RMS — but its energy moved from 2–4 kHz to 0.5–1.3 kHz.)

Every family:

| event | peak | RMS dBFS | centroid Hz | <2.5 kHz % | 2–5 kHz % | >5 kHz % | attack ms | dur ms | −20 dB decay ms |
|---|---|---|---|---|---|---|---|---|---|
| brass / land | 0.085 | -37.1 | 706 | 99.6 | 0.5 | 0 | 9.81 | 144 | 69 |
| brass / hit | 0.078 | -37.6 | 1407 | 98.2 | 1.9 | 0 | 4.5 | 181 | 87 |
| brass / hit soft | 0.035 | -44 | 1349 | 99.6 | 0.4 | 0 | 2.94 | 186 | 89 |
| brass / collected | 0.077 | -36 | 664 | 100 | 0.1 | 0 | 88.42 | 628 | 260 |
| heavy / land | 0.109 | -35.3 | 295 | 100 | 0 | 0 | 4.75 | 338 | 155 |
| heavy / hit | 0.091 | -37.9 | 410 | 100 | 0 | 0 | 10.17 | 537 | 242 |
| heavy / hit soft | 0.044 | -44.3 | 416 | 100 | 0 | 0 | 10.15 | 537 | 242 |
| heavy / collected | 0.091 | -35.6 | 370 | 100 | 0 | 0 | 118.73 | 1094 | 489 |
| iron / land | 0.086 | -37.3 | 556 | 99.7 | 0.7 | 0 | 3.58 | 149 | 59 |
| iron / hit | 0.071 | -39.7 | 777 | 99.8 | 0.5 | 0 | 3.96 | 159 | 70 |
| iron / hit soft | 0.033 | -45.9 | 758 | 100 | 0.1 | 0 | 3.94 | 159 | 70 |
| iron / collected | 0.073 | -35.3 | 417 | 100 | 0 | 0 | 2.31 | 406 | 248 |
| gold / land | 0.08 | -39.3 | 1087 | 99.7 | 3.2 | 0 | 3.96 | 279 | 105 |
| gold / hit | 0.07 | -39.4 | 1244 | 99 | 7.7 | 0 | 3.5 | 453 | 193 |
| gold / hit soft | 0.034 | -45.7 | 1219 | 99.7 | 6.3 | 0 | 3.06 | 453 | 194 |
| gold / collected | 0.087 | -36.1 | 1313 | 98.2 | 4.3 | 0 | 86.96 | 927 | 380 |
| bell / land | 0.081 | -38.9 | 953 | 100 | 0.3 | 0 | 2.98 | 437 | 208 |
| bell / hit | 0.068 | -39.5 | 1023 | 100 | 0.6 | 0 | 4.06 | 686 | 322 |
| bell / hit soft | 0.033 | -45.7 | 1026 | 100 | 0.4 | 0 | 2.58 | 684 | 317 |
| bell / collected | 0.082 | -37.4 | 950 | 100 | 1.2 | 0 | 100.31 | 906 | 349 |
| crystal / land | 0.077 | -40.1 | 1697 | 99.8 | 0.3 | 0 | 3.54 | 312 | 129 |
| crystal / hit | 0.066 | -38.8 | 1836 | 99.6 | 0.4 | 0 | 3.06 | 547 | 248 |
| crystal / hit soft | 0.033 | -44.9 | 1836 | 99.6 | 0.4 | 0 | 3.04 | 547 | 248 |
| crystal / collected | 0.077 | -36.4 | 1592 | 99.7 | 1.7 | 0 | 3.46 | 989 | 503 |
| ceramic / land | 0.09 | -38.7 | 483 | 99.2 | 2 | 0 | 2.46 | 142 | 74 |
| ceramic / hit | 0.081 | -37 | 1471 | 98.7 | 3.5 | 0 | 2.17 | 67 | 31 |
| ceramic / hit soft | 0.037 | -43.3 | 1432 | 99.7 | 1.9 | 0 | 2.17 | 68 | 31 |
| ceramic / collected | 0.075 | -35.5 | 822 | 99.2 | 0.9 | 0 | 3.77 | 337 | 209 |
| wood / land | 0.085 | -37.7 | 323 | 100 | 0.2 | 0 | 2.63 | 133 | 44 |
| wood / hit | 0.076 | -38.8 | 477 | 100 | 0.3 | 0 | 3.06 | 102 | 41 |
| wood / hit soft | 0.034 | -45.3 | 470 | 100 | 0 | 0 | 2.67 | 103 | 41 |
| wood / collected | 0.084 | -33.9 | 396 | 100 | 0 | 0 | 6.08 | 342 | 124 |
| cloth / land | 0.095 | -36.3 | 209 | 99.9 | 0.2 | 0 | 4.33 | 149 | 67 |
| cloth / hit | 0.083 | -37.7 | 335 | 99.9 | 0.3 | 0 | 3.85 | 138 | 63 |
| cloth / hit soft | 0.038 | -44.3 | 314 | 100 | 0 | 0 | 3.9 | 138 | 64 |
| cloth / collected | 0.079 | -36.7 | 505 | 100 | 0.1 | 0 | 5.69 | 282 | 170 |
| spring / land | 0.096 | -35.4 | 280 | 100 | 0 | 0 | 2.71 | 291 | 123 |
| spring / hit | 0.08 | -36.7 | 295 | 100 | 0 | 0 | 3.94 | 456 | 212 |
| spring / hit soft | 0.037 | -43.4 | 296 | 100 | 0 | 0 | 3.92 | 457 | 215 |
| spring / collected | 0.083 | -34.9 | 627 | 100 | 0 | 0 | 92.58 | 588 | 242 |
| rubber / land | 0.113 | -32.7 | 159 | 100 | 0 | 0 | 11.54 | 209 | 81 |
| rubber / hit | 0.095 | -34.5 | 202 | 100 | 0 | 0 | 17.23 | 318 | 140 |
| rubber / hit soft | 0.044 | -41.1 | 202 | 100 | 0 | 0 | 17.21 | 318 | 134 |
| rubber / collected | 0.087 | -33.7 | 549 | 100 | 0 | 0 | 5.19 | 380 | 232 |
| wet / land | 0.096 | -35.2 | 635 | 98.3 | 5.3 | 0 | 4.85 | 150 | 81 |
| wet / hit | 0.076 | -38 | 904 | 98.2 | 7.4 | 0 | 4.29 | 162 | 80 |
| wet / hit soft | 0.032 | -45.6 | 652 | 99.8 | 0.9 | 0 | 4.81 | 170 | 85 |
| wet / collected | 0.075 | -37 | 584 | 99.8 | 0.6 | 0 | 3.9 | 307 | 183 |
| water / land | 0.083 | -35.9 | 675 | 99.8 | 0.3 | 0 | 3.52 | 190 | 101 |
| water / hit | 0.067 | -35.6 | 794 | 99.9 | 0.1 | 0 | 2.98 | 292 | 162 |
| water / hit soft | 0.03 | -42 | 798 | 100 | 0 | 0 | 2.96 | 297 | 171 |
| water / collected | 0.08 | -34.3 | 878 | 100 | 0.1 | 0 | 94.04 | 519 | 215 |
| fire / land | 0.088 | -36.2 | 525 | 96.1 | 7.9 | 0.1 | 2.23 | 212 | 133 |
| fire / hit | 0.081 | -39.4 | 744 | 93 | 15.6 | 0.1 | 2.19 | 232 | 134 |
| fire / hit soft | 0.029 | -46.7 | 491 | 98.7 | 5.7 | 0 | 2.21 | 236 | 134 |
| fire / collected | 0.079 | -34.9 | 957 | 99.6 | 1.6 | 0 | 3.02 | 410 | 240 |
| earth / land | 0.097 | -35.7 | 207 | 100 | 0 | 0 | 2.46 | 180 | 62 |
| earth / hit | 0.084 | -39.8 | 196 | 100 | 0 | 0 | 5.13 | 247 | 75 |
| earth / hit soft | 0.039 | -46.4 | 196 | 100 | 0 | 0 | 5.15 | 243 | 75 |
| earth / collected | 0.086 | -34.5 | 375 | 100 | 0 | 0 | 6.13 | 461 | 175 |
| wind / land | 0.095 | -38.5 | 701 | 97.5 | 3.9 | 0.1 | 37.02 | 689 | 293 |
| wind / hit | 0.08 | -41.2 | 906 | 97.2 | 5.2 | 0.1 | 36.33 | 610 | 245 |
| wind / hit soft | 0.038 | -47.7 | 832 | 99.5 | 1.6 | 0 | 35.56 | 600 | 244 |
| wind / collected | 0.081 | -36 | 662 | 99.8 | 0.3 | 0 | 42.21 | 647 | 285 |
| thunder / land | 0.088 | -38.6 | 158 | 99.9 | 0.1 | 0 | 2.13 | 554 | 207 |
| thunder / hit | 0.08 | -37.7 | 140 | 99.9 | 0.2 | 0 | 3.08 | 803 | 337 |
| thunder / hit soft | 0.035 | -44.4 | 137 | 100 | 0 | 0 | 2.98 | 804 | 409 |
| thunder / collected | 0.085 | -36.2 | 435 | 100 | 0 | 0 | 4.5 | 615 | 322 |


Across all 72 coin renders: lowest share below 2.5 kHz is 93 % (fire hit); highest 2–5 kHz share 15.6 % (fire hit; next gold hit 7.7 %); highest share above 5 kHz 0.1 %; highest centroid 1836 Hz (crystal); shortest attack 2.13 ms; highest single-voice peak 0.127 (懶骨頭幣 landing). Pan check: a brass hit at x = +2.8 comes out 8.7 dB louder on the right.

### Are the materials actually different?

`f1` = strongest spectral peak, `partials` = the next strongest, `d20` = time for the envelope to fall 20 dB, `tonal %` = share of energy within ±12 Hz of the five strongest peaks (high = rings, low = noise or a glide). Distance = Euclidean distance over (log2 centroid, log2 d20, tonal/50, log2 f1, log2 attack/2); 1.0 is roughly "an octave apart, or twice as long".

| family | event | centroid | f1 | partials | d20Ms | durMs | tonalPct | lt2k5 | b2_5k |
|---|---|---|---|---|---|---|---|---|---|
| brass | hit | 1407 | 1231 | 1231 / 1928 / 2821 | 87 | 181 | 82 | 98.2 | 1.9 |
| heavy | hit | 410 | 371 | 371 / 536 / 768 / 104 | 242 | 537 | 91 | 100 | 0 |
| iron | hit | 777 | 647 | 647 / 847 / 1193 / 1731 | 70 | 159 | 77 | 99.8 | 0.5 |
| gold | hit | 1244 | 1148 | 1148 / 2276 / 3396 | 193 | 453 | 78 | 99 | 7.7 |
| bell | hit | 1023 | 1017 | 1017 / 516 / 1219 / 1529 | 322 | 686 | 94 | 100 | 0.6 |
| crystal | hit | 1836 | 1837 | 1837 | 248 | 547 | 72 | 99.6 | 0.4 |
| ceramic | hit | 1471 | 1336 | 1336 / 1951 / 2104 / 1754 | 31 | 67 | 55 | 98.7 | 3.5 |
| wood | hit | 477 | 417 | 417 / 657 / 995 / 273 | 41 | 102 | 62 | 100 | 0.3 |
| cloth | hit | 335 | 219 | 219 / 130 / 344 / 492 | 63 | 138 | 35 | 99.9 | 0.3 |
| spring | hit | 295 | 248 | 248 / 483 / 554 | 212 | 456 | 33 | 100 | 0 |
| rubber | hit | 202 | 179 | 179 / 374 / 612 | 140 | 318 | 41 | 100 | 0 |
| wet | hit | 904 | 466 | 466 / 771 / 1052 / 315 | 80 | 162 | 22 | 98.2 | 7.4 |
| water | hit | 794 | 623 | 623 / 866 / 919 / 798 | 162 | 292 | 31 | 99.9 | 0.1 |
| fire | hit | 744 | 157 | 157 / 205 / 263 / 344 | 134 | 232 | 43 | 93 | 15.6 |
| earth | hit | 196 | 202 | 202 / 149 / 483 / 774 | 75 | 247 | 55 | 100 | 0 |
| wind | hit | 906 | 751 | 751 / 883 / 664 / 611 | 245 | 610 | 27 | 97.2 | 5.2 |
| thunder | hit | 140 | 89 | 89 / 131 / 208 / 344 | 337 | 803 | 64 | 99.9 | 0.2 |
| brass | land | 706 | 1231 | 1231 / 132 / 212 / 1928 | 69 | 144 | 63 | 99.6 | 0.5 |
| heavy | land | 295 | 371 | 371 / 536 / 88 / 768 | 155 | 338 | 63 | 100 | 0 |
| iron | land | 556 | 647 | 647 / 847 / 209 / 125 | 59 | 149 | 55 | 99.7 | 0.7 |
| gold | land | 1087 | 1148 | 1148 / 2276 / 119 / 212 | 105 | 279 | 67 | 99.7 | 3.2 |
| bell | land | 953 | 1017 | 1017 / 516 / 1219 / 1529 | 208 | 437 | 88 | 100 | 0.3 |
| crystal | land | 1697 | 1837 | 1837 / 119 / 212 | 129 | 312 | 65 | 99.8 | 0.3 |
| ceramic | land | 483 | 143 | 143 / 212 / 1335 / 318 | 74 | 142 | 40 | 99.2 | 2 |
| wood | land | 323 | 418 | 418 / 143 / 272 / 320 | 44 | 133 | 44 | 100 | 0.2 |
| cloth | land | 209 | 130 | 130 / 267 / 368 / 421 | 67 | 149 | 38 | 99.9 | 0.2 |
| spring | land | 280 | 248 | 248 / 135 / 483 / 557 | 123 | 291 | 46 | 100 | 0 |
| rubber | land | 159 | 109 | 109 / 171 / 368 / 297 | 81 | 209 | 60 | 100 | 0 |
| wet | land | 635 | 140 | 140 / 67 / 467 / 771 | 81 | 150 | 34 | 98.3 | 5.3 |
| water | land | 675 | 625 | 625 / 144 / 855 / 223 | 101 | 190 | 19 | 99.8 | 0.3 |
| fire | land | 525 | 158 | 158 / 205 / 263 / 345 | 133 | 212 | 40 | 96.1 | 7.9 |
| earth | land | 207 | 141 | 141 / 204 / 272 / 609 | 62 | 180 | 46 | 100 | 0 |
| wind | land | 701 | 492 | 492 / 545 / 442 / 611 | 293 | 689 | 31 | 97.5 | 3.9 |
| thunder | land | 158 | 131 | 131 / 344 / 422 / 524 | 207 | 554 | 42 | 99.9 | 0.1 |
| brass | col | 664 | 526 | 526 / 788 / 1051 / 1575 | 260 | 628 | 94 | 100 | 0.1 |
| heavy | col | 370 | 296 | 296 / 443 / 148 / 591 | 489 | 1094 | 94 | 100 | 0 |
| iron | col | 417 | 331 | 331 / 496 / 914 / 1370 | 248 | 406 | 90 | 100 | 0 |
| gold | col | 1313 | 1051 | 1051 / 1575 / 2103 / 3151 | 380 | 927 | 93 | 98.2 | 4.3 |
| bell | col | 950 | 788 | 788 / 1180 / 394 / 590 | 349 | 906 | 90 | 100 | 1.2 |
| crystal | col | 1592 | 1325 | 1325 / 1985 | 503 | 989 | 92 | 99.7 | 1.7 |
| ceramic | col | 822 | 662 | 662 / 992 / 1722 / 2580 | 209 | 337 | 88 | 99.2 | 0.9 |
| wood | col | 396 | 295 | 295 / 442 / 1180 / 1768 | 124 | 342 | 87 | 100 | 0 |
| cloth | col | 505 | 442 | 442 / 662 / 333 / 239 | 170 | 282 | 77 | 100 | 0.1 |
| spring | col | 627 | 461 | 461 / 576 / 685 / 874 | 242 | 588 | 27 | 100 | 0 |
| rubber | col | 549 | 454 | 454 / 687 / 933 / 1403 | 232 | 380 | 35 | 100 | 0 |
| wet | col | 584 | 435 | 435 / 655 / 309 / 1021 | 183 | 307 | 28 | 99.8 | 0.6 |
| water | col | 878 | 880 | 880 / 803 / 617 / 1321 | 215 | 519 | 20 | 100 | 0.1 |
| fire | col | 957 | 788 | 788 / 1180 / 1576 / 2361 | 240 | 410 | 86 | 99.6 | 1.6 |
| earth | col | 375 | 263 | 263 / 394 / 526 / 789 | 175 | 461 | 91 | 100 | 0 |
| wind | col | 662 | 528 | 528 / 780 / 854 / 653 | 285 | 647 | 39 | 99.8 | 0.3 |
| thunder | col | 435 | 295 | 295 / 442 / 885 / 590 | 322 | 615 | 88 | 100 | 0 |

closest pairs by hit distance:
| pair | hit | land | col |
|---|---|---|---|
| gold – bell | 0.88 | 1.12 | 0.65 |
| cloth – earth | 0.94 | 0.47 | 0.91 |
| gold – crystal | 0.96 | 0.98 | 2.4 |
| wet – water | 1.16 | 2.22 | 2.59 |
| brass – gold | 1.18 | 1.1 | 1.51 |
| iron – wet | 1.23 | 2.31 | 1.5 |
| iron – wood | 1.27 | 1.13 | 1.23 |
| rubber – earth | 1.3 | 1.32 | 1.54 |
| brass – iron | 1.31 | 1.26 | 2.8 |
| bell – crystal | 1.35 | 1.46 | 2.7 |

closest by land:
| pair | hit | land | col |
|---|---|---|---|
| cloth – earth | 0.94 | 0.47 | 0.91 |
| ceramic – wet | 2.31 | 0.65 | 1.44 |
| heavy – spring | 1.55 | 0.86 | 1.96 |
| ceramic – fire | 3.88 | 0.87 | 0.42 |
| wet – fire | 1.87 | 0.97 | 1.67 |
| gold – crystal | 0.96 | 0.98 | 2.4 |

closest by col:
| pair | hit | land | col |
|---|---|---|---|
| ceramic – fire | 3.88 | 0.87 | 0.42 |
| rubber – wet | 2.9 | 2.19 | 0.44 |
| wood – earth | 1.91 | 1.77 | 0.54 |
| iron – thunder | 4.42 | 3.48 | 0.64 |
| gold – bell | 0.88 | 1.12 | 0.65 |
| spring – wind | 2.79 | 2.82 | 0.69 |

Reading: no two families are copies (smallest distance on any of the three sounds is 0.42). The closest pairs, which may well be hard to tell apart in play: **cloth vs earth on landing** (0.47 — both are low thuds), **ceramic vs fire collected** (0.42), **rubber vs wet collected** (0.44), **gold vs bell** (0.65–1.1 — both are ringing metal), **wood vs earth collected** (0.54).

## 5. Busy table

Method: seeded random, lab mode, limit 200, the bed filled to ≈195 coins, then 8 s of play driven frame by frame (60 fps) with the audio clock tied to game time and the whole output rendered offline. Scenario A: a coin every 7 frames (8.6/s) cycling through 26 types (half ordinary, plus big, spring, silk, hot-water, kick, down, coffee, lamp, drool, piggy, seven, beanbag, sweet, nap). Scenario B: the same plus a bed shake at 2 s, a thunder coin at 4 s and an earthquake coin at 5.5 s. The two builds do not get identical physics (the old sound code consumed game random numbers, the new one has its own generator), so this compares like with like, not sample with sample. "Source nodes" counts oscillators / buffer sources started — the old clink is 3 per sound, the new voice is 1.

| run | sound triggers in 8 s | source nodes started | per second | max started in any 100 ms | max simultaneous | audio nodes created | summed peak | RMS dBFS | samples ≥0.999 | centroid Hz | <2.5 kHz % | 2–5 kHz % | >5 kHz % |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A before | land 81, collect 26, drop 69 | 367 | 31/49/56/58/39/48/49/36 | 15 | 14 | 741 | 0.156 | -34.1 | 0 | 2148 | 72.6 | 62.4 | 4 |
| A after | land 76, hit 80, collect 30, drop 69; asked 235, played 186, refused cooldown 44 / window 5 / frame 0 / too many 0 | 296 | 29/32/34/42/39/42/42/35 | 11 | 17 | 798 | 0.151 | -34.6 | 0 | 714 | 99.2 | 1.9 | 0 |
| B before | land 83, collect 47, drop 71 | 469 | 34/56/55/53/59/72/81/57 | 18 | 24 | 962 | 0.307 | -30.6 | 0 | 1445 | 84 | 30 | 4.3 |
| B after | land 75, hit 74, collect 26, drop 69; asked 238, played 175, refused cooldown 54 / window 4 / frame 5 / too many 0 | 327 | 29/35/38/54/33/59/38/37 | 10 | 22 | 864 | 0.208 | -31.3 | 0 | 429 | 98.7 | 1.5 | 0.5 |


- Summed output: 2–5 kHz share **62.4 % → 1.9 %** (A), 30 % → 1.5 % (B); centroid 2148 → 714 Hz (A). Overall RMS is about the same (−34.1 → −34.6 dB), i.e. it is not quieter, it is lower.
- No clipping before or after (0 samples ≥ 0.999). After, the output is bounded at 0.62 by construction; the highest seen is 0.208.
- Coin voices after: about 23 per second in A (9.5 landings, 10 coin-on-coin, 3.75 collects) against 13 per second before (10 clinks, 3 collect sounds). That is **more** events than before — the old game had no coin-on-coin sound at all. Each is one soft low voice and they are turned down as they get denser, but whether this reads as "soft clatter" or "too busy" is exactly what cannot be judged without ears. The two numbers to turn are in `coinHit` (`2.6 + .6 * …`, raise for fewer) and the per-100 ms cap in `SND.coin`.
- "Max simultaneous" went up (14 → 17, 24 → 22) because the new sounds ring longer (bell / gold / heavy up to 0.5–1 s to −40 dB) even though fewer start per 100 ms (15 → 11).

## 6. Mute, volume, no AudioContext

Real (not offline) AudioContext, page served with `/nav.js` + `/sound.js` injected as the worker does, an analyser tapped on whatever reaches the game context's destination (i.e. after the shared script's gain), a deliberately brutal burst (coin, gold collect, big landing, cheer, boom, zap every 60 ms for 0.9 s):

| state | peak at the output |
|---|---|
| unmuted (default sfx volume 0.7) | 0.199 |
| `SuisingSound.setMute(true)` | **0** (38 coin voices were still scheduled by the game; the shared gain is what silences them, as before) |
| unmuted again | 0.127 |
| sfx volume 0.35 | 0.037 |
| sfx volume 1.0 (the shared script's ×1.5) | 0.248 |

The game's own mute button is not visible with the nav bar (unchanged), 0 page errors.

Without any AudioContext (both constructors removed before load): 60 drops of every droppable type, 1200 ticks, 0 page errors, 0 voices, game state advances normally.

## 7. Performance

Tick time (ms), same machine (headless Chromium, software GL, other jobs sharing it — the absolute numbers swing by ±30 % between runs, so only same-session pairs mean anything):

| test | original | new |
|---|---|---|
| `t/perf.mjs`: seeded, ≈210 coins, 600 ticks, a drop every 7 frames; 3 alternating rounds — mean of avg / median / p95 | 16.67 / 16.53 / 22.73 | 16.30 / 16.37 / 21.40 |
| `prev/stress.mjs rapid` (900 drops with elementals and shakes), run back to back on a quiet machine — avg / p95 | 2.52 / 4.9 | 2.49 / 4.7 |
| same test, run back to back while the machine was busy | 3.55 / 7.4 | 3.93 / 9.0 |
| `prev/old_lab400.mjs` three phases — avg | 5.72 / 7.86 / 17.56 | 5.53 / 8.19 / 17.46 (first run), 6.51 / 8.54 / 18.15 (second run) |

No measurable rise in the quiet pairs. Two things were found and fixed on the way, both worth knowing: an early version stored the coin record on the cannon `Body` object and called cannon's `getImpactVelocityAlongNormal()` (which allocates two vectors per call); on that version `stress rapid` read 3.46 and 3.23 against 2.75 and 2.71 for the original. The final version keeps the coin record in a `WeakMap`, computes the impact speed inline, and stops asking for the rest of the frame when the AudioContext is not running.
Audio nodes created in the 8 s busy test: 741 → 798 (A), 962 → 864 (B).

## 8. Spring coin (彈簧床幣) — 「更彈好幾倍」

Before: the only bounce behaviour was the contact material (restitution 0.72) plus a −5 m/s start. In practice that is one real bounce and a couple of twitches.
After: `springTick` (the coin's per-tick hook). Each time the coin's fall is stopped (downward speed > 2.2 m/s that the solver arrests) it is sent back up with a fixed sequence: 12.2 m/s for the first bounce (≈ back up to the height it was dropped from), then ×0.748 in speed (×0.56 in height) each time, 7 scripted bounces, then it is left to the engine. On each bounce: horizontal speed halved and clamped to ±1.2, spin cut to a quarter, a nudge forward if it is on the pusher, the existing landing squash is replayed, and the spring "boing" plays, a little higher each bounce. In the air it is drawn stretched (up to 2.2× thick at full speed). While high it is turned back at the side walls and the back, and its upward speed is capped. One general safety line was added to the coin loop: any coin above y = 3.6 moving up has its upward speed halved (ordinary play never gets there — coins are dropped from 3.2 — but two spring coins colliding in mid-air could throw something to y = 7 without it; found by the 30-coin test below). Description text changed to 「會彈，而且彈很多下。彈到哪我不負責。值 2 枚。」 Value, mass, friction, material unchanged.

40 single drops on a fresh board, 8 s each (heights in world units; a coin is 0.11 thick; the drop height is 3.2):

| 40 drops each | spring coin before | spring coin after | ordinary coin (after build, for reference) |
|---|---|---|---|
| 1st bounce height (avg / median / max) | 1.13 / 1.61 / 1.7 | 3.06 / 3.01 / 3.31 | 0.05 / 0.05 / 0.19 |
| 2nd bounce avg | 0.24 | 1.78 | 0.02 |
| 3rd bounce avg | 0.12 | 0.97 | 0 |
| 4th bounce avg | 0.05 | 0.53 | 0 |
| 5th bounce avg | 0.01 | 0.28 | 0 |
| bounces higher than 0.2 (avg count) | 1.48 | 4.88 | 0 |
| bounces higher than 0.05 (avg count) | 3.13 | 6.6 | 0.33 |
| highest point reached (world y) | 3.11 | 3.7 | 3.19 |
| max |x| while on the bed (wall at 3.0) | 2.67 | 2.72 | 2.32 |
| max speed | 12.5 | 12.5 | 11.6 |
| last upward motion, avg s after drop | 2.03 | 4.04 | 0.25 |
| last upward motion, max s | 5.37 | 6.2 | 4.18 |
| other coins paid out within 8 s of the drop (avg) | 0.93 | 0.78 | 0.8 |
| … max | 2 | 2 | 2 |
| neighbours displaced >0.3 (avg) | 0.6 | 0.6 | 0.57 |
| fastest neighbour on the bed, avg | 1.7 | 1.79 | 1.63 |
| NaN frames | 0 | 0 | 0 |
| out-of-bounds frames | 0 | 0 | 0 |
| frames outside the camera frame | 0 | 0 | 0 |


What this says, plainly:
- First bounce: 1.13 → 3.06 on average (**2.7×**); by the median 1.61 → 3.01 (**1.9×**). The asked-for 3–4× is met only loosely by the average and **not by the median**. It cannot be: 3× the old median is 4.8, and at 360×560 the top of the camera frame at the back of the bed is y = 4.7; the back wall ends at 3.92. The first bounce now returns to about the height the coin was dropped from, which is as high as the frame and walls allow.
- Where "several times bouncier" does show: bounces higher than 0.2: 1.48 → 4.88 (**3.3×**); summed height of the first five bounces 1.55 → 6.62 (**4.3×**); second bounce 0.24 → 1.78 (7×).
- It stops: the last upward movement is on average 4.0 s after the drop (6.2 s worst case; the pusher shoving it up the slope also counts in this figure, which is why the old coin shows 5.4 s worst case too).
- Other coins knocked off: 0.93 → 0.78 per spring-coin drop within 8 s, against 0.80 for an ordinary coin dropped the same way — **no increase** (the difference is inside the noise of 40 drops). Neighbours are not thrown: the fastest neighbour averages 1.8 m/s (1.7 before).
- 30 spring coins dropped in 3.5 s onto a part-filled bed (`t/spam.mjs`), 12 s: 0 NaN, 0 out of bounds, 0 frames outside the camera frame, highest point y = 3.90 (ordinary coins 3.19), top speed 12.5; coins paid out in 12 s: 4 (same test with 30 ordinary coins: 5; original build: 5 and 6).
- Stress tests (section 10): NaN 0 in every run.
- `t/prev/old_fx.mjs` item `spring` (peak rise > 0.25 on a random board): passes on the new build in both runs; the original failed it once here with 0.228. Its expectation did not need changing.
- Not checked by eye on a real device.

## 9. Title card: start by itself after 5 seconds

Site rule from the owner: 「遊戲頁面五秒沒反應 會直接到新手教學 旁邊有倒數計時」.

- First-time player (the game's existing test: tutorial key not set **and** `S.drops === 0` — the same test that decides which button is highlighted): after 5 s of no input it behaves exactly as tapping 新手教學. The number and the draining bar are on that button; the line under the buttons reads 「5 秒沒有選擇，就會開始新手教學。」
- Returning player: after 5 s it behaves exactly as tapping 直接開始玩; number and bar on that button; 「5 秒沒有選擇，就會直接開始。」
- The button shows 「…（5）」 down to 「…（1）」 and a 6 px bar along its bottom edge drains left over the 5 s (driven per frame, always animated).
- Cancelled for good, for this page load, by any pointer-down / click / key anywhere that is not the counting button: the other big button, 升級, 收藏冊, blank card, the backdrop, the nav bar. The number, bar and hint line disappear; the hint line keeps its 16 px so nothing moves. Coming back from a sheet does not restart it.
- Counts visible time only: it advances in `requestAnimationFrame`, at most 0.1 s per frame, and not at all while `document.hidden`. It starts only after `document.fonts.ready` (or 1.5 s, whichever first) plus two frames.
- Never fires with a sheet open or the tutorial running (checked every frame); both button handlers now return immediately if the title is already hidden, so a tap in the same frame as the timeout starts once.
- **Marker for the shared script**: the card root carries `data-autostart="own"` (`<div class="title-card" data-autostart="own">`, static in the HTML, so it is there before any script runs and stays after the countdown is cancelled). `/start.js` should skip this game when it sees it.

`t/title.mjs`, run for both player kinds — **114 checks, 0 failed, 0 page errors**:
- fires with no input: 5.13 s (returning) and 5.39 s (first-time; this software-rendered machine drops frames, frames longer than 0.1 s count as 0.1 s, so it can only be late, never early) after the hint line appears; the button showed 5, 4, 3, 2, 1; the bar only ever shrank; the first-time player ended in the tutorial (title hidden, tutorial on, tutorial key not written), the returning player in normal play (key written once, no tutorial); a coin could be dropped; nothing else fired in the next 6 s.
- tapping the other big button, 升級, 收藏冊, the title text (blank card) and the backdrop each cancel: number and hint gone, label restored, still on the title 6 s later; with a sheet open nothing fires for 6 s, and closing the sheet and waiting another 6 s does not restart it; the counting button still works by hand afterwards.
- hidden tab (simulated by overriding `document.hidden` — headless cannot really background a tab): 4 s hidden moved the remaining time by under 0.1 s and nothing fired; after showing again it fired after the remaining 1.8–1.9 s.
- same-frame tap + timeout, both orders: exactly one start.
- layout at 360×560, 360×640, 390×844 with the nav bar: card inside the screen and below the nav bar (360×560: card 117–487 px of 560), no scrolling, hint line inside the card, four buttons 48 / 48 / 44 / 44 px (54 / 54 / 44 / 44 on the taller two), each hit at its centre, and every rectangle identical before and after cancelling (no shift).

Screenshots: `coins7/sheet-title.png` (first-time and returning player, 360×640 and 390×844, at 5 / 3 / 1).

## 10. Tests

Unless marked †, on the final file (sha256 `1e74d4b9458cda5cea90d41d3e5386cbb282e5fddb4f3836323130069290d0c3`), own ports 77xx–79xx. "Original" = the same suite pointed at an untouched copy. † = one of the listed runs (the first of each ×N row, and the second figure where two are given for one suite) was made about an hour earlier on the build before the last two edits (title countdown choosing its target by player kind; the y = 3.6 ceiling and 12.2 instead of 12.6 m/s for the spring coin); the sound code was the same.

| suite | result on the new file | original, same session |
|---|---|---|
| `t/verify.mjs all` (coins6 acceptance: layout, message queue, 3-coin queue, taps; 7 viewport configs) | **611 checks, 0 failed, 0 page errors** | — (was 611 / 0 in coins6) |
| `t/title.mjs` | 114 / 0 failed / 0 errors | n/a (new) |
| `t/mute.mjs` | mute → 0 output; no-AudioContext run 0 errors | n/a (new) |
| `prev/layout.mjs` | 6 ok / 0 fail | 6 / 0 |
| `prev/old_ui.mjs` | 8 ok / 0 fail | 8 / 0 |
| `prev/old_fx.mjs` | 34 ok / 1 fail (`dexAll`) | 33 ok / 2 fail (`dexAll`, `spring`) |
| `prev/eltest.mjs` ×4 † | 18/0, 18/0, 17/1 (`giftWithin15`), 17/1 (`thunder`) | ×3: 18/0, 18/0, 18/0 |
| `prev/shaketest.mjs` ×4 † | 23/1 each time (`shakeMoves`) | ×3: 24/0, 23/1, 23/1 (`shakeMoves`) |
| `prev/old_first.mjs index.html` | ran, 0 errors (first payout after 3–4 drops) | ran, 0 errors |
| `prev/old_lab400.mjs` ×2 † | NaN 0, 0 errors | NaN 0, 0 errors |
| `prev/old_endless.mjs` (10 sleepers, real economy) † | `bad: []`, 0 errors, RTP 3.28 and 3.37 (two runs) | `bad: []`, RTP 3.29 |
| `prev/stress.mjs rapid` ×3 † | NaN 0; out-of-bounds 0, 0, 1 | ×4: NaN 0; out-of-bounds 1, 0, 1, 0 |
| `prev/stress.mjs long` (3 minutes, 200 coins) ×2 † | NaN 0, coin out-of-bounds 0 and 0, cat out-of-bounds 8 and 16 | ×2: NaN 0, coin out-of-bounds 16 and 6, cat out-of-bounds 16 |

Page errors: **0 in every run of every suite**, both builds.

Failures, stated plainly:
- `old_fx dexAll` fails on the original too. It is an old test that expects the five elemental coins not to exist in the collection; not touched.
- `shaketest shakeMoves` fails on the new build in 4 of 4 runs and on the original in 2 of 3 here (and in 2 of 4 of the logs left in coins6). It needs at least 3 coins to fall from one shake on a random board; the new runs had 1–2, the original's failing runs 1. I did not change anything the shake uses and believe this is the same random-board flake, but 4/4 against 2/3 is not proof.
- `eltest` had one failing item in 2 of 4 runs on the new build (a different item each time) and none in 3 runs of the original. `giftWithin15 [5,1]`: an elemental coin came up by the ordinary random roll on drop 5, before the scripted gift, which the test does not allow for. `thunder [13]`: 13 coins still on the bed had been zapped; the test expects 6–11, the code allows up to 19. Both depend only on the game's random rolls, which this work does not touch, but I have not shown that the original can produce them.
- The stress "out-of-bounds" hits (new: one in three rapid runs; original: two in three) are all the same thing: an ordinary coin already falling in front of the bed (y ≈ −0.7, z ≈ 9), counted by the test's z > 9 rule.

Forbidden strings (`t/scan.sh`): `fetch(`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `eval(`, `new Function`, `document.cookie`, `<iframe`, `import(`, `alert(`, `confirm(`, `prompt(`, `prefers-reduced` — **0 occurrences each**, comments included. External domains in the file: cdn.jsdelivr.net (3), fonts.googleapis.com (2), fonts.gstatic.com (1), www.w3.org (1, the favicon SVG namespace) — the same four as the original. Nothing checks reduced motion. Save key and save format untouched (no new fields in the save; the per-coin sound flags live on the in-memory coin records only). All new player-facing text is Traditional Chinese.

Result: `coins7/index.html`, 322,492 bytes (original 298,596), sha256 `1e74d4b9458cda5cea90d41d3e5386cbb282e5fddb4f3836323130069290d0c3`.

Files: `index.html` (result) · `orig.html` (original) · `snd.js` + `build.py` (the change, reproducible: `python3 build.py .5 index.html`) · `spec-before.png`, `spec-after.png` (spectrograms, 0–10 kHz, lines at 2 and 5 kHz) · `sheet-title.png` · `t/` (harness: `aud.mjs` fake-clock offline renderer and metrics, `m-before.mjs`, `m-after.mjs`, `busy.mjs`, `distinct.mjs`, `mute.mjs`, `spring.mjs`, `spam.mjs`, `title.mjs`, `perf.mjs`; raw numbers in `t/out/*.json`, logs in `t/logs/`). `orig-inst.html` is the original plus one debug accessor so its sounds can be called from the harness. The harness itself uses an indirect evaluate call; the game file does not.

## 11. Known weaknesses, and what is unverified

Unverified — all of it by ear:
- Whether the new sounds are pleasant, whether "less 2–5 kHz" has gone too far into dull or boomy, whether the families are recognisable, whether collected feels rewarding, whether the spring boing is funny or annoying, whether the busy table is a soft clatter or still too much. The measurements say where the energy is and how much there is; they do not say it sounds good.
- Real devices. Phone speakers reproduce little below about 300–400 Hz. Heavy / rubber / earth / thunder / cloth have most of their energy below that (centroids 140–410 Hz), so on a phone speaker they will be noticeably quieter and thinner than these numbers suggest; each has some content above 300 Hz (clack, noise, crackle) but the balance is a guess.
- Safari / iOS and Firefox: not run at all. The compressor's automatic make-up gain was measured in Chromium only (trim 0.5); if another engine differs, the level differs — the 0.62 ceiling holds regardless. Buffers are created at 32 kHz inside a 44.1/48 kHz context, which the spec allows; untested elsewhere.
- Balance against the shared background music (`/sound.js` plays it in its own context): not measured. The two are only summed at the device, so "the sum never clips" is proven for the game's own output, not for game + music.
- By eye: the spring coin's flight, squash and stretch, and the title countdown, have been checked in headless screenshots and by numbers, not on a real device.

Known weaknesses:
- More coin sound events than before in a full table (≈ 23/s vs 13/s in scenario A), see section 5.
- The first-bounce target for the spring coin (3–4×) is not met when measured by the median; see section 8.
- A first-time visitor who does nothing for 5 s is now put into the tutorial (which re-lays the board and tops coins up to 40, as the tutorial always did). That is the owner's rule; it is a behaviour change for people who open the page and look away.
- Some pairs of families are close (cloth / earth landings, gold / bell, the collected sounds of ceramic / fire and rubber / wet), section 4.
- Memory: up to 102 cached buffers (17 families × 6), 5.84 MB in total once all are rendered (which the background fill does within about 10 s of the first sound); rendering one takes 1.2 ms median, 8.9 ms for the longest (1 s) ones on this slow software-rendered test machine, one per 6 frames — a possible one-frame hitch for the few long ones.
- The voice budget uses the audio clock; if the context is suspended (before the first touch, or when a phone interrupts audio) coin sounds are skipped rather than queued.
- Elemental cue and effect sounds were not redesigned; fire's crackle is the only one retuned.
- A coin that is thrown above y = 3.6 by anything now has its upward speed damped. Nothing in the existing effects was measured reaching that height, but it is a rule that applies to every coin.
- The busy-table comparison is not sample-identical between builds (different random streams), and uses one seed.
