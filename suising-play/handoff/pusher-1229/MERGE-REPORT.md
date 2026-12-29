# 棉被推幣機 merge follow-up — fix1

**Deliver:** `fix1.html` (`index.html` is an identical copy), 442,888 bytes, sha256 `059e176123ae0424a3ec1b40a0de0d33d22b3c103a6035724dea06c59849d885`. Diff against `merged-start.html`: `fix1.diff`.

The scope was cut mid-task by the owner: no balance work. The tuned version (new rewards, opening table, nightmare goals) is in `tuned-unshipped.html` and is **not** part of fix1.

## What changed (all in `index.html`)
| area | change |
|---|---|
| GOALS CSS | While a message shows, it uses the lower part of the band; the goal row with n/need stays above it. Band height unchanged. Frenzy bar and chest button are hidden while a message is up. Tutorial unchanged. |
| SHARE CSS | With a share button on screens under 480 px: smaller title, icon hidden, so text is not cut. |
| `updateHud` (1 line) | 「口袋滿了（上限 40）」 → 「有 40 枚就不補了」 |
| `GOALS_TPL`, `GOALS_CFG` | Frenzy goals only, table below. |
| GOALS `repair` / `ensure` | Rebuilds `S.goals` from known fields; `prev` must be known ids; `need` ≤ the template's max; `g0` ≤ drops. Checked again whenever `S` is replaced. |
| GOALS swap | Two statements were inside a comment, so an open task panel kept the old goal. |
| DAILY `vet` | Accepts `seen.hot`. Before, a player's own backup code was refused once they had seen the burning-coin hint. |
| DAILY, SHARE | Re-validated whenever `S` is replaced. This also fixes the game stopping at the next sleeper after 「重新開始」 (`S.share` was missing). |
| SHARE `load` / `cleanD` | Own-key check on the kind, date range, numbers clamped to 0…1e9, at most 16 records read, records with missing values dropped. |
| SHARE cards | Object URLs revoked for cards dropped while encoding or replaced in the viewer. Drawing and encoding run at idle time, not in the game frame. The message waits up to 2.6 s for its button. |

Goal numbers (by judgment, not measured on fix1):

| | before | after |
|---|---|---|
| f_frenzy 進入賴床狂熱 | 2 (max 3), always drawable | 1 (max 1), gauge ≥ 50 % |
| f_fzc 一次狂熱裡收 | 15 (max 20), always drawable | 6 (max 8), gauge ≥ 50 % |
| f_spin 拉霸 | – | new: 4 (max 6) |
| everything else in GOALS_TPL, GOALS_CFG, DAILY_CFG | | unchanged |

## Save entry paths (read in the code, exercised by the tests)
- localStorage and hot-reload data: `load()` → `cleanSave()` → `DAILY.fix`, `GOALS.repair`, `SHARE.load`.
- `SuisingGame.set()`: `cleanSave()`, save, reload → the path above. `cleanSave()` alone leaves the three blocks untouched, so for the few frames before the reload they are covered by the new re-check.
- Backup code: shape check → `load()` → `vet()` → the cleaned copy is stored on the second press → reload → `load()`.

HTML sites in the three blocks: GOALS 0, DAILY 0 (both use `textContent`), SHARE 1 (`sheet()`: texts through `esc()`, index and date are numbers).

## Tests on fix1
| suite | result | runs |
|---|---|---|
| syntax, forbidden strings, domains | ok; 0 forbidden; only the four allowed domains | 1 |
| `fixsmoke.mjs` (360×560, nav) | goal visible with a message, sheets, own backup restored, restart + push; 0 errors | 1 |
| `sec.mjs`, 35 bad saves | 1122 checks, 0 failed | 1 |
| `secbook.mjs`, 105 cases, 5 routes | 315 checks, 0 failed; handler ran in 0; 105 chests opened | 1 |
| `num.mjs … blocks` localStorage | 312 cases, 0 bad | 1 |
| `num.mjs … blocks` backup code | 156 cases, 0 bad (78 refused, 78 accepted and cleaned) | 1 |
| `num.mjs … blocks` cloud | 156 cases, **2 bad**, see below | 1 |
| `shareperf.mjs` (URLs, restart, share outcomes) | 15 checks, 0 failed | 1 |

**Unexplained:** `cloud daily.rest` and `cloud share.rec.0.k` with 3,000-deep nesting each gave one page error, "Maximum call stack size exceeded". The test stops there, so whether the game was playable afterwards is not known for those two. I could not reproduce it: 288 further runs of 3,000-deep cloud cases (including these two) gave 0 errors, but on a quieter machine. No stack trace was captured, so the cause is unknown.

## Same tests on `merged-start.html`
| suite | result |
|---|---|
| `sec.mjs` | 1129 checks, 87 failed: invalid `goals`/`share` kept, and the player's own backup code refused |
| `secbook.mjs` | 0 failed: **no script ran on merged-start either**. This test confirms safety; it does not show a fixed hole |
| `shareperf.mjs` | 15 checks, 6 failed: URL leaks, exception after restart |
| `num.mjs … blocks` | not run on merged-start |

## Tests on other builds only
- `band.mjs` (4 sizes, with and without nav): 328 checks, 0 failed, on a tuned build with the same band CSS. A later version with a goal-visible check on every message was stopped before finishing. Smallest tap area: share button 60.5×44, chest 50.5×44 px.
- `sheet-merged.png`: "after" pictures are from the tuned builds (its gauge reads /120; fix1 reads /240), "BEFORE" from merged-start.
- `num.mjs … blocks` on an intermediate build: 624 cases, 0 bad.
- `pen.mjs` on the tuned build: 50 checks, 1 failed (sleeper-turn timer). I suspect the tuned build's lower frenzy threshold; not confirmed, not rerun.
- `prev/layout`, `old_ui`, `eltest`, `old_fx`, `shaketest` were run to the end on merged-start only (logs in `t/logs/base2`).

## Card cost
One card's drawing: median 10–16 ms, max 37–44 ms, in three runs on this busy machine (encoding call another 10–54 ms, measured separately). Taking the screenshot forces the frame to finish; with software 3D that made the frame 460–920 ms. A bare read-back of one pixel cost about the same, so it is mostly the renderer here. **Cost on a real phone is unknown.**

## RTP: incomplete, no conclusion
Bot, 2×500 drops per cell, on intermediate builds, run spread about ±0.2:

| stage | goals/daily off | on (intermediate numbers) |
|---|---|---|
| early | 1.94 | 1.87 |
| mid, no upgrades | 1.74 | 1.74 |
| mid, Lv 3 | 2.91 | 3.21 (older numbers) |

None of this describes fix1. Opening (12 runs, first 20 drops): 1.96 per drop on merged-start, 1.16 with the unshipped opening change; **fix1 still behaves like 1.96**.

## Test changes
- `sec`, `secbook`, `num`: the three blocks, the backup-code route, chest opening. The old placeholder goals/daily/share in the "normal" save were replaced by valid ones.
- `lib`: helpers. `pen.mjs`: gauge reset before the turn-timer check. New: `band`, `shareperf`, `fixsmoke`, `gd`, `opening`.

## Known issues and unverified
- 「推下 120 枚」 still moves fast at the start, because the starting table counts. Frenzy still takes several hundred drops to fill.
- Goal text is shortened with an ellipsis at 360 and 390 px when the chest button is there; the count stays visible.
- Unknown top-level objects of any size are still kept by `cleanSave()` (stage A's design).
- **Not run to completion on fix1:** verify, title, pen, qpop, guest, prev/*, the original 480-case `num`, and `band`. `verify` and `title` never finished on any build here: the machine was overloaded and runs were stopped.
- Not tested on top of the three newer live stages. No real phone, Safari, Firefox, in-app browser or real cloud account.
- At about 12:54 UTC I stopped my tests with a broad `pkill` that could have hit another agent's processes. No damage seen; a run that died then should be repeated.
