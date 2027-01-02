# sound.js: fewer audio nodes

File: `/home/user/renodou.github.io/suising-play/public/sound.js`, version 2, 79,202 bytes (original 76,550)
sha256 `e66ed72f7039988cdc5a83f1692e48e23e0eeb485fd7d63964a9e851fba66421`

**Result:** about 40% fewer nodes created, and the rendered sound is unchanged. **Main-thread time did not measurably improve, and audio-thread load did not fall.** The gain is less garbage. I did not show that it makes animation smoother.

Version 1 (sha256 `5c7ab0d4…`, 78,949 bytes, reported first) cost more main-thread time than the original, about +16% at 1x. Version 2 replaces it.

## Where nodes were created

"Before" and "after" are from reading the code. Counts by function were not measured; counts by node type are below.

| Place | Before, each | After, each |
|---|---|---|
| `o()`, `cv()`: every tone partial, effects and music | oscillator + gain | oscillator (gain recycled) |
| `n()`: every noise burst, effects and drums | source + filter + gain | the same, now explicitly disconnected |
| `fm()`: alarm, freeze, boss bell | 2 oscillators + 2 gains | 2 oscillators + 1 gain |
| `voice()`: every effect | 1 volume gain | recycled |
| `thru()`: rooster, door, snore and similar | 1 filter | the same |
| `Player`: every track change | 1 gain | the same |
| `mkGraph`, `reverb`: once per page | master chain, 8 convolvers | the same |
| Analyser | debug call only | the same |

Nothing is created per animation frame. The 100 ms music timer creates nodes only for notes that are due. There are no panners.

## Nodes created in 40 s

Real pages with the worker's own tag injection, 8 effects/s, music at intensity 0.7, a panel toggling every 3 s. Counted by Chrome's WebAudio inspector.

| Game (track) | Before | After | Gains | Filters | Oscillators | Noise sources |
|---|---|---|---|---|---|---|
| d-smash (bouncy) | 4,772 | 2,854 (-40%) | 2,344 -> 426 | 404 | 1,620 | 404 |
| d-pinball (bouncy) | 4,772 | 2,854 (-40%) | 2,344 -> 426 | 404 | 1,620 | 404 |
| d-dungeon (action) | 6,854 | 4,031 (-41%) | 3,339 -> 520 | 497 | 2,521 -> 2,517 | 497 |

Peak nodes in memory, including finished ones not yet garbage collected:

| Game | Before | After |
|---|---|---|
| d-smash | 4,929 | 2,974 |
| d-dungeon | 7,195 | 4,291 |
| d-pinball | 3,226 | 1,969 |

These peaks mostly show when Chrome chose to collect. I did not separately count nodes that were actually sounding.

## Main-thread time

CDP profile, d-dungeon, 6 interleaved 10 s runs per cell, median ms per second of play. This test page is light; no game was being played.

| | Original | Version 1 | Version 2 |
|---|---|---|---|
| Sound work, 1x | 4.99 | 5.81 | 4.89 |
| Sound work, 4x throttle | 24.1 | 25.3 | 22.7 |
| sound.js page watching (panels, button), 1x | 0.28 | 0.32 | 0.20 |
| sound.js page watching, 4x | 1.07 | 1.04 | 1.12 |
| All garbage collection, 1x | 0.35 | 0.27 | 0.33 |
| All garbage collection, 4x | 0.76 | 0.88 | 0.82 |

Original and version 2 overlap run to run (1x: 4.73-5.46 against 3.56-5.45), so treat them as equal. Version 1 was slower because it handled one `onended` event per note; version 2 recycles by the audio clock instead.

Audio-thread load (Chrome `renderCapacity`, median, one run each): d-smash 10.2% -> 10.5%, d-dungeon 12.4% -> 13.0%, d-pinball 10.0% -> 10.7%. No improvement; slightly higher in all three.

## Is the sound the same?

Method: the real `play()` and music scheduler run on an `OfflineAudioContext` stepped every 50 ms, with seeded `Math.random`, so recycling really happens during the render. No test hook was added to sound.js. Stereo, 48 kHz, every sample compared.

| Test | Largest difference | RMS difference |
|---|---|---|
| Control: original against itself (20 s) | -132.5 dB | -157.9 dB |
| 61 effects, each repeated and in a burst | -141 dB or lower | see `s.log` |
| 6 tracks x 2 intensities, 60 s each | -135 dB or lower | see `m.log` |
| 40 s effects at 10/s | -131.9 dB | -157.2 dB |
| 40 s effects + music | -135 dB | -156.2 dB |
| 40 s with track changes, boss, mute, volumes | -135 dB | -158.8 dB |

All are far below the -80 dB target and at the level of rounding. Per-effect and per-track lines are in `s.log` and `m.log`.

## 5-minute leak check

d-smash, track change every 20-40 s, live nodes after a forced collection every 20 s:

- Original: 148 102 145 228 220 221 220 154 203 198 199 177 191 186 201
- Version 2: 138 125 165 203 209 237 217 166 201 210 169 220 207 172 218

Both level off. Created in total: 41,448 -> 25,084.

## Deliberately left alone

- **Sources** (oscillators, noise): one-shot by specification. Leaving them running would change their phase, so the sound would differ.
- **Noise filters:** a recycled filter keeps the end of the previous burst and cannot be cleared. Comparison showed clicks of about -15 dB.
- **Noise gains:** a noise source can start one sample before its envelope. Only a new gain reproduces that exactly (a recycled one matched 115 of 119 cases).
- **FM gains:** recycling them coincided with a click of up to -4 dB that went away when they were kept new. I did not find the exact cause.
- **Voice limits:** unchanged; no new cap.

One small change: when a track is dropped, its output is set to 0 and unplugged after its last note ends, instead of immediately. The level at that moment is the same.

## Tests

`node --check` passes. `start.test.mjs` 19/19 on version 2; `tests/.shots` restored.

## Not verified

- No real speakers, no real phone, no iOS Safari, no Firefox. Everything here is headless Chromium 159.
- Safari: recycling relies on `cancelScheduledValues(0)`, then `.value`, then new automation on the same gain. That is standard, but old Safari versions smooth `.value` changes, so the first milliseconds of an effect could differ there. Worth listening to fast repeated coins on an iPhone. Only the no-argument `disconnect()` is used on recycled parts, and `onended` is not used.
- The "1,000-4,900 nodes" measurement of the other team was not repeated with their script.
- Hiding the page and coming back was not tested on its own.
- The settings panel was not opened in the live runs; mute, music on/off and volumes were tested through the API only.
- Frame rate during real play was not measured.

## Files

`offline.mjs` (sound comparison), `live.mjs` (counts, CPU, leak), `srv.mjs` (server), `micro2.mjs`, `micro3.mjs` (recycling experiments), `rep.log` (CPU runs), `n2.log` (counts), `l-old.json`, `l-new.json` (leak), `sound.old.js`, `sound.v1.js`.
