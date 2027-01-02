# Dead code and duplicates in the coin pusher: report

The saving is small: 1,700 bytes of 864,723 (0.2 %), or 544 bytes after gzip, with no measurable change in load time. The file looked as if it might hide a lot of old code, but it does not. Of 1,003 top-level declarations, four had no reference, and one of those is a switch the owner may want.

| file | bytes | gzip -9 | sha256 |
|---|---|---|---|
| base.html | 864,723 | 304,006 | `1ae465b2e5d24246c565f1a9b688a0678b180f25a346f7810eee5c91a7fab58c` |
| d1.html | 863,326 | 303,520 | `97a242737568d54768f486ede5a128e7a73c34bf36ff3229243295d1692044f7` |
| d2.html (same as index.html) | 863,023 | 303,462 | `2c2d090d622c06e83690b9c991da08dd5428fa7355340f5438ad3ba9b0bdb0ea` |

## What was removed

### d1: code nothing uses

| item | why it is safe |
|---|---|
| The old upgrade sheet in `renderSheet()` | It could never run: the line above it handles the same sheet kind and returns. |
| `UPS[].d`, six descriptions | Only the old upgrade sheet printed them. |
| `bPenOf()`, `xcRookish()` | No references; never ran. |
| `bRumble`, and `white` in WEATHER | No references. |
| `live.panelKey` in GOALS | Written three times, never read. |
| `st.nx`, `st.saidOff` (WEATHER), `st.sumTxt` (JUICE), `EQ.hello` (EQUIP) | Start values that are never read or changed. |

### d2: duplicates, and one CSS rule

| item | why it is safe |
|---|---|
| `okCoin` inside `load()` | Uses the global `okCoin` now. Every value it checks has already passed the global one in `cleanSave()`. |
| `own` inside DAILY | Same expression as the global `own`. |
| `plain` inside DAILY | Same expression as the global `isObj`; two call sites changed. |
| `.b-txt em` | Nothing puts an `<em>` in a message. |

In total: five named functions, one unreachable block and one of 470 CSS rules.

### d3: not done

The debug objects are a few object literals, and `__pusher` itself is already built only under `?debug`. I did not measure their cost, but there is little there to save.

## Looked dead, but kept

| item | why it stays |
|---|---|
| `GUEST_PLAIN` | No references, but the comment above it tells the owner to switch to it to replace the guest character. |
| `isBurning`, `isHeld`, `hotCoins` | Used only through `__pusher`, and documented there for people adding nightmares. |
| Counters that are only written (`warmProg`, `armWhy`, `draws`, `swaps`, …) | Test scripts can read them through `__pusher`. |
| `?seg`, `?iters`, `?bp`, `?sleep`, `?noperf` | Test switches, used to compare old and new behaviour. |
| Second clean-up of fields in `load()` | Probably redundant after `cleanSave()`, but it runs on every load. |
| `typeof GOALS !== 'undefined'` and similar checks | Always true once the page has loaded; removing them saves about 200 bytes and touches other blocks. |
| CSS classes such as `t-rare`, `j-f2`, `t3` | Their names are built from strings in JS. |
| 38 CSS rules not seen in use | Pressed and focus states, other screen sizes, and rare states. Each one still has code or a state that reaches it. |
| Similar helpers: the two `mk` in GOALS, the two `dayOf`, the `ball` mesh helpers, the tone and noise helpers | They differ in empty-text handling, in which config they read, in mesh detail, or in volume and audio routing. |
| Comments (about 115 KB) | Most explain code that is still there. They are the largest possible saving, but the brief was to keep them. |

`INVENTORY.md` lists every top-level declaration, CSS class, keyframes name and HTML id.

## Proof

| check | d1 | d2 |
|---|---|---|
| Syntax, forbidden strings, title, no new domains | pass | pass |
| `smoke.mjs` | `"errs":[]` | `"errs":[]` |
| Fixed `difftest`, 7,200 frames | identical | identical |
| Fixed `pixdiff`, 12 frames | 0 pixels differ | 0 pixels differ |
| Full scripted session, 390×844 and 360×640 | only sheets, title and old saves, at 390×844 | 0 page errors; 128 of 128 checkpoints equal at each size |
| Nuke, alarm clock and UFO carried to the end, both sizes | not run | 8 of 8 entries equal at each size |
| 1,500 damaged saves through `load()`, 500 backup codes | not run | all results equal |

A checkpoint compares every coin and prize position and the whole save. The session covers the nightmares, all 15 combos, every chess setup for both colours, the four celebration levels, frenzy, slot, shaking, 34 sleepers, all weathers, all equipment, every sheet and tab, chest, share card, backup and restore, reset, two old saves, and the tutorial.

**Screenshots.** d2 was compared with base on 164 screenshots (78 and 86). Six differed, by 8 to 548 edge pixels. Repeat runs showed the same kind of differences between two runs of base:
- **Title card (4 pictures):** in 5 fresh loads per case, every picture from d2 also appeared among base's.
- **Share card over the equipment sheet (`eq-lucky`):** it has two versions that differ in 118 corner pixels. Base and d2 each produced both.
- **`eq-leak`:** 8 pixels. Two runs of base differed from each other by 9 on the same picture.

**The first bench results do not count.** The original `difftest` and `pixdiff` ran with the title card still up and never started a chess piece. The results above are from the fixed tools.

## Load time

Time to insert the module as a script with its imports removed, so parsing and compiling only. Median of 5, two rounds, in headless Chromium.

| | base | d2 |
|---|---|---|
| 1× CPU, lazy parse | 23.8 / 21.2 ms | 24.0 / 23.2 ms |
| 1× CPU, whole body | 25.4 / 22.1 ms | 22.5 / 20.3 ms |
| 6× slowdown, lazy parse | 204 / 158 ms | 202 / 156 ms |
| 6× slowdown, whole body | 198 / 220 ms | 205 / 185 ms |

The two rounds differ from each other more than the files do.

## Not verified

- No real phone, Safari or Firefox, and nobody listened to the sound.
- The state comparison ran muted with a virtual clock and a 90-coin limit, because sound timing changes the random numbers. With sound on, d2 had no page errors in the combo, chess, sleeper and effects sessions. The other sessions were not run on d2 with sound.
- About 5 % of the module never ran in the coverage session: mostly error handling, sharing through the phone's share menu, account login and rare chess situations. Nothing was removed on coverage alone.
- The title screen was tested without the site's `nav.js`, `intro.js` and `start.js`. The page's HTML is unchanged.
- The file merged with the other agent's work was not tested here.

## Gap in the fixed difftest

It forces a nuke at frame 500 but reports `nukeCountdownRan: 0`, so the nuke never ticks past one second there. My `boom` session covers the countdown and the explosion.
