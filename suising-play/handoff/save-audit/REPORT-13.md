# Save-data audit: 13 games and the shared scripts

**No script execution was found in any of the 13 games, before or after.** The coin-pusher bug (save text reaching `innerHTML`) is not present here. Every value from a save that reaches markup is a number, a flag or an index into the game's own table; the only free text (d-guess team names) already had `<>&"'` and whitespace stripped.

What did exist: saves that hang the page, throw at startup or on "continue", or turn numbers into Infinity/NaN that get written back. 8 of 13 games had at least one such case. Nothing has been committed.

## Entry points

- **12 `d-*` games:** localStorage `suising-<slug>-save-v1`. Cloud saves arrive through the same key (account.js writes it, then reloads). No `SuisingGame`, import code, share code or `postMessage`. No migration keys.
- **duvet:** localStorage `blanket-monster-save-v1` (including the old v1 format), plus `SuisingGame.set`, plus `window.claude.hot.data` (preview host only; same function).
- **d-dig:** also `suising-d-dig-world-v1`. It is local only; it is not in `data-keys`, so the cloud cannot write it.
- **d-smash:** also `?lv=N` (digits only, range-checked; safe).
- **d-beat, d-drop, d-guess, d-smash:** read `suising-sound-v1` for on/off only, inside try (safe).

## Results per game

"Bad" = page error, hang, or a wrong-type / non-finite number in memory or in the re-saved data. Script executions were 0 everywhere. "Changed" is what the game's existing sanitiser now does; it already covered every entry point.

| Game | Broken before? Concrete case | Changed | Bytes before → after | Valid saves equal | Cases | Bad before | Bad after |
|---|---|---|---|---|---|---|---|
| duvet | Yes. Object in a number field throws at startup; `g[0]:1e308` makes energy Infinity | Known fields only, caps, own achievement/event ids | 108295 → 108976 | 6/6 | 841 | 138 (see note) | 0 |
| d-beat | No | Nothing | 112261 | 4/4 | 497 | 0 | 0 |
| d-city | Yes. `cf:1e308` **hangs** the `while` loop; `march[0].node:0.5` page error; `bq[0].id:"constructor"` makes score NaN | Integers, caps, own ids only, finish times capped | 108418 → 109372 | 4/4 | 1379 | 28 | 0 |
| d-dash | Mild. `total:1e999` becomes Infinity, saved as null (score lost) | Upper cap | 107762 → 107844 | 4/4 | 349 | 7 | 0 |
| d-dig | Yes, local world key only. Object in a number field makes "continue" throw | Safe number conversion, own item/recipe ids, caps | 128220 → 128828 | 8/8 | 1173 | 45 | 0 |
| d-drop | Yes. 100k pieces in `snap.b` **hang**; `snap.pk:-1` or `snap.s:-1` page error | Snapshot rebuilt field by field, 160 pieces max | 80244 → 81204 | 4/4 | 681 | 16 | 0 |
| d-dungeon | Yes. `run.li:0, ni:1` page error on "continue" | `ni` limited to rooms that exist; own effect ids | 145701 → 145875 | 4/4 | 685 | 15 | 0 |
| d-farm | Mild. Crop id `"constructor"` accepted and re-saved; no crash seen | Crop ids must be integers in range; ticket date must look like a date | 136894 → 137101 | 4/4 | 979 | 15 | 0 |
| d-guess | No | Nothing | 93361 | 4/4 | 461 | 0 | 0 |
| d-paint | No | Nothing | 91133 | 3/3 | 277 | 0 | 0 |
| d-patrol | Yes. Object as a room id throws at startup | Room and member ids strictly checked; boss multiplier fixed at 1 | 100527 → 100634 | 4/4 | 637 | 3 | 0 |
| d-pinball | No failure; 1e308 was kept and displayed | Caps only (hardening) | 90221 → 90252 | 4/4 | 385 | 0 | 0 |
| d-smash | No failure; 1e308 was kept and displayed | Cap only (hardening) | 108691 → 108707 | 4/4 | 299 | 0 | 0 |
| **Total** | 8 games | 10 files changed | | 57/57 | **8643** | **267** | **0** |

**Note on duvet's 138.** 76 are harmless: a wrong type kept in an achievement/event marker or the version field. 21 are startup exceptions, 9 are Infinity/NaN, 11 are deep nesting that made account.js throw, and 21 are exceptions out of `SuisingGame.set`, which account.js catches in production. The strict count overstates the real damage.

Hashes and byte counts for every file are at the end. Forbidden strings: none in any of the 13 files. `<title>` unchanged in all. No new domains.

## How it was tested, and its limits

- **Matrix:** every field and container of a full late-game save × 18 values (two markup strings, 1e308, -1e308, 1e999, 0.5, -1, "NaN", "3", null, an object that cannot convert to a number, arrays, `constructor`, `__proto__`, 1 MB string, 100k arrays, 3,000 levels), plus hostile keys, whole-save replacement and all-fields-at-once. For arrays, representative elements were used, not every index.
- **Grouping:** all 8643 cases went through the game's real load function. Cases that loaded to an identical state were then played once per state: 1768 states on the original, 1162 on the first fixed version. Each was a real page with real mouse input, at least 0.9 s and normally 12 actions (4 s for whole-save cases), with a 20 s limit and one retry.
- **Routes:** localStorage for all; `SuisingGame.set` for duvet (whole-save cases and a subset of values per field); for the others, whole-save cases also went through account.js's pending-save route. Google sign-in itself was not used.
- **Longer run:** 303 states from the whole-save cases, 16 s each, fixed version: 0 bad.
- **Reruns after later edits:** d-drop (681 cases) and d-farm (979) were rerun in full after their final edit: 0 bad. In the first fixed-version run, d-beat showed 2 errors because the test clicked the home link; both passed on rerun with that link blocked, and d-beat is unmodified.
- **Valid saves:** 57 saves (41 from short play, 16 hand-built late-game or old-format ones). Old and new load functions gave identical output for 57/57. Whole-page comparison, with the clock held fixed by Playwright, matched 57/57 in the first run and 56/57 in the last. The one difference is d-patrol's randomly chosen new case on returning after a break, which uses `Math.random`.
- **Not covered:** the driver never reached some end-of-round screens: d-beat, d-dash clear, d-drop game over, d-dungeon loot and shop, d-farm season event, d-guess turn/final result, d-pinball game over, d-smash result. I read the code for these: they show numbers computed from the sanitised state. d-guess names shown there are stripped again. "Reset" buttons were deliberately not pressed. Only headless Chromium was used, on a busy machine; no Safari or real phone.
- **d-patrol:** four cases reach very large but finite numbers (overtime 999). They are capped at 1e15 on the next load.

## Shared scripts

**Fixed in `public/account.js`**
- A deeply nested cloud snapshot threw while the script was starting. The account button then never appeared on that game again, because the bad snapshot stayed queued. It is now discarded.
- Snapshot entries that are not strings are no longer written over the local save as `[object Object]`.
- Scores: every score, from `data-score` or `SuisingGame.score`, goes through one check. Non-number, NaN, Infinity, negative or above 1e60 counts as 0, both in comparisons and when sent. Before, 1e308 and -7 were sent as they were. The cap is high because duvet's total legitimately passes 1e24. Fractions are kept.

**Fixed in `src/worker.js` and the same code in `src/account-api.js`**
- Score: a finite number from 0 to 1e60, otherwise stored as empty.
- Save shape: rejects more than 64 levels, more than 256 top-level fields, non-finite numbers, `__proto__` keys, and `{ls:…}` snapshots whose values are not strings. Negative and 1e308 values inside a save are left to the game, since negatives can be legitimate.
- Body: reading now stops at the limit even without a `content-length`. Limits are unchanged: 32 KB per save, 36 KB per request.
- `playedAt` must be a number; an object there used to cause a 500.

**Checked, no problem found**
- `nav.js`, `start.js`, `intro.js`, `sound.js`: values are written with `textContent` or fixed markup; `games.json` values are escaped by the worker.
- Mute key: only `1` and `true` mean muted; anything else is ignored. 120 odd values across 8 shared keys gave 0 errors on both versions.
- Google name goes through `textContent`; the picture must be an `https://lh3.googleusercontent.com/` address. The admin page uses `textContent`, and the CSV export guards against formulas.
- This worker has no leaderboard and shows no player's name or score to other players. Scores appear only on the admin page.

**Tests:** API 30/30 (1 new), sync engine 25/25 (1 new), browser end-to-end 25/25, start screen 19/19. The browser suites ran from a copy on ports 46066–46069. The tests exercise `worker.js`; `account-api.js` has the identical save code but no test of its own.

## Recommendations (not done)

1. **Auto mode trusts key names from the cloud.** A game without `data-keys` learns up to 12 key names from its own cloud save, so a crafted save could write another game's key. Declare `data-keys` for every game, or accept only names containing the game's slug.
2. **Leaderboards.** Scores are reported by the player's browser and cannot be trusted. Before showing any to other players, the server needs plausibility checks per game, and names must be escaped on output.
3. **README is out of date:** it says `account-api.js` is identical to `worker.js`, but the page-injection part differs. Generate one from the other or delete it.
4. **CSP allows inline scripts**, which the single-file games need, so any future `innerHTML` mistake would be exploitable. Keep this matrix (`matrix.mjs`, `equal.mjs`) as a pre-release check.

## Final sha256

- `public/duvet/index.html` 108295 → 108976 bytes, 59007217e8e554d4f9f838184a037760933a3532826b513ae232b68076d2bc2e
- `public/d-beat/index.html` 112261 → 112261 bytes, 993ba665e9a69f630954f4db19f46621493fffa6b730c8d69a7913076bb9343f
- `public/d-city/index.html` 108418 → 109372 bytes, f070495b8fb20a343571de2b142bc792ea0f4d2f94b31d954eeab5c247d74384
- `public/d-dash/index.html` 107762 → 107844 bytes, 60618159d61e18daa1c37d65a47dcf5d979645d4de97714e13ba02ef033141e9
- `public/d-dig/index.html` 128220 → 128828 bytes, f62c4608f9d957efe411b2740db99f42632b5906459969b4bbfd8bf926467d07
- `public/d-drop/index.html` 80244 → 81204 bytes, ed238c603b76b7450d3887b5ed10c0451f277079656c53003f551a6f959fa858
- `public/d-dungeon/index.html` 145701 → 145875 bytes, c1981eb5010c6e4d6a607d3cc26bb0f25ff65dd3516739d76862854361abda1b
- `public/d-farm/index.html` 136894 → 137101 bytes, bec54140fd52a87a54fd5eef865f2d727a27e1c59f21b9e4cb773d537bb43a78
- `public/d-guess/index.html` 93361 → 93361 bytes, 7b47d5cf8b501d7f087fe1c966651207197c79bd719f7df3188ef52e3a00fc7f
- `public/d-paint/index.html` 91133 → 91133 bytes, 01505b5bf500fbc51d83ea705afc784a4744482b1c484822126a3ecfefc9afe1
- `public/d-patrol/index.html` 100527 → 100634 bytes, 383c241129af13a31c29c0fb677f9fcc3602b5908fa7f6a253f787ba68b4c737
- `public/d-pinball/index.html` 90221 → 90252 bytes, 8e2f9ac1bc08b074dfe970eadabb8bfcf2ec288eeebce2ea7a3e69fd7cf19070
- `public/d-smash/index.html` 108691 → 108707 bytes, f2c079f8f4baaf9c5344218d95e1a23f069e2cf68d9c975a0727aebfc101d49b
- `public/account.js` 96943 → 97783 bytes, 0012c880ec953d4f3fee8d82a19ca8b71e216c4800df7b05439376e40a57c624
- `src/worker.js` 56041 → 58055 bytes, 96a16fc9fd6192e9dfba546ef81c965aa00059fe923e284da6b7f18735416c26
- `src/account-api.js` 44166 → 46180 bytes, 33131516bc36804f522e1ce04029b104117a880933730b3dadfba8fb208c099d
- `tests/api.test.mjs` 73579 → 75546 bytes, c721a0ab70616b2e1bc012cf857620b72cf340711709e09d252e2e9f9877c4a1
- `tests/engine.test.cjs` 21267 → 21790 bytes, 448ac6b276adb84b942dd506ae003698feb9570c66080aa4f3e9b39d488f442a
