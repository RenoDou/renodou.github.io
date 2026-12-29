# Chess pieces for 棉被推幣機 — final report

Final file: `coins8x/index.html` = `coins8x/fix1.html`, 608,248 bytes (base 502,204), sha256 `f35b41465f4267b1c5c2d42f8ae61d51d9d663ddd69ca3d0b732cf6faac23f10`.
Earlier states: M1 (566,163 bytes, see `M1.md`), M2 (`m2.html`, 597,679 bytes, sha `65c86178…`, see `M2.md`), then fix1 (effects pass, `fix1.diff` against M2).
Build: `cp base.html index.html && python3 t/hooks.py` (`t/rows.js` = the TYPES rows, `t/block.js` = the file-end block). Contact sheet: `coins8x/sheet-chess.png`.

## 1. What it is

A piece coin comes through the normal 3-coin queue, drops onto its file (x snaps to one of 9 files; red and toys land on the back rank, black on the front rank), and 0.6 s after landing turns into an actor: morph (0.32 s) → tell (stitched arrows and target rings, 0.5–1 s) → move → turns back into a real coin of the same type that stays on the table and can later be captured, used as a cannon screen, block a horse's leg, or be woken up for castling or a race. Two actor slots exist; a third piece waits up to 4 s lying down, then stays a plain piece coin. Red (xs 1) and toys (xs 0) push toward the player, black (xs −1) pushes toward the monster and never destroys a coin. The sleeper is the general: a red or toy piece that reaches him announces 將軍 and shoves him 0.4 forward (bosses 0.2); if he falls within 5 s it is 將死 (bonus, and the normal sleeper count goes up because he really fell).

## 2. Piece table

Unlock = sleepers pushed off. Cap = coins fallen in the piece's lane during its act, after which it stops. Black versions need 6 sleepers, the red twin dropped 3 times, purse ≥ 15, no nightmare running, no frenzy, and never twice in a row.

| coin | unlock | weight | move | effect on coins | cap |
|---|---|---|---|---|---|
| 紅兵 / 黑卒 | 1 / 6 | 26 | one cell per pusher stroke (or after 2.4 s if the pusher is frozen), max 6 steps; after the river it grows 15 % and 40 % of steps go sideways toward the fuller side; 紅兵 at the front rank jumps off (+1 and its value); 黑卒 stops at the back rank | solid block (half-width .26) ploughing one cell at a time | 14 |
| 紅俥 / 黑車 | 2 / 6 | 17 | 50 % straight ahead, otherwise sideways (the longer side is more likely); a red cart that reaches the wall pauses and charges forward along it with half the cap; shaking the bed during the tell picks a different direction | solid block at speed 4 | 18 |
| 紅傌 / 黑馬 | 4 / 6 | 17 | three L-hops forward (hobbled if the leg cell holds something tall; all four blocked → it sits and kicks in place) | each landing bounces nearby coins and shoves .75 forward | 12 |
| 紅炮 / 黑砲 | 7 / 7 | 14 | stays put; needs exactly one tall thing ahead on its file as a screen (sleeper, prize, pet, lying piece, large coin, the other actor) and hits the next tall thing behind it, or 1.24 behind the screen; no screen → dud, rolls two cells | shot lands and shoves 1.45 forward over a 1.1-wide strip | 12 |
| 紅相 / 黑象 | 11 / 11 | 11 | one elephant-jump (2 diagonal) to the river bank, never across; eye blocked on both sides → stays | lobs up to 8 nearby coins (black 6) one at a time across the river | 10 |
| 紅仕 / 黑士 | 13 / 13 | 10 | four diagonal steps inside the 3×3 palace | each step sweeps that rank toward the centre file (black: away from it); last step shoves .6 forward | 8 |
| 紅帥 | 15 | 5 | hops to the palace centre and sits 10 s | every coin the player drops on the three middle files pushes that file from the river to the edge, up to 6 times | 10 |
| 黑將 | 15 | (5) | sits in front of the lucky hole 10 s as a solid block | three drops on the middle files knock him off the bed: 擒王 (his value 5 + bonus 6) | 10 |
| 小木兵 (pawn) | 5 | 34 | like 兵 but first step is two cells, steps diagonally onto an enemy piece, promotes at the front rank: queen 60 / knight 25 / rook 10 / bishop 5 | solid block | 12 |
| 積木城堡 (rook) | 8 | 17 | pushes slowly 4 cells, then topples forward | 1.1-wide solid block, then a 1.0 shove | 20 |
| 搖搖馬 (knight) | 10 | 20 | one high L-jump to the landing with most coins ahead (or where it can kick the sleeper) | 1.65 shove | 14 |
| 發條企鵝 (bishop) | 12 | 17 | slides diagonally 2.4 s, bounces off walls and the first/last rank; stops beside the sleeper | solid block at speed 2.4 | 14 |
| 紙皇冠熊 (king) | 14 | 8 | walks one cell at a time for 8 s toward coins | small block; coins that fall within 1.0 of his file pay +1 each, max 10 | 8 |
| 音樂盒皇后 (queen) | 16 | 4 | spins three times in place, then slides to the front rank | each turn throws coins on the 8 rays outward (radius 1.0 → 1.7 → 2.4) | 24 |

Coin values: red 2 (兵 1, 帥 3), black 3 (卒 2, 將 5), pawn 1, knight/bishop 2, rook/bear 3, queen 5.

Interactions (all counted in `S.pc.act`): capture (a moving piece within reach of a lying or live piece of another side; the victim is flung off the edge and pays its value; red taking black +2), 將軍 / 將死 (+3), river crossing, promotion, 馬後炮 (same-colour horse ahead on the same or adjacent file → two shots), 王見王 (帥 and 將 on one file with nothing tall between, live or lying; red always wins: file pushed forward, 將 flung, +6, 8-coin shower), 擒王, castling (bear + rook, one just arrived, the other not yet moving or lying; +4), 賽馬 (horse + rocking horse, same rule; +1), shake-to-redirect (俥, 傌, rocking horse, penguin; once per piece).

## 3. Pacing and gates

Base interval 20 drops (uniform chance after a minimum gap of 6 drops and 6 s since the last piece was queued; forced at 30). 30 % of pieces schedule a partner 2–4 drops later, so a roll simulation of 3,000 drops with the earlier base of 16 gave one piece per 12.8–14.2 drops; with 20 it should be about 16 (not re-simulated). At most 2 piece coins in the queue; none in the tutorial, none in the slot right after a nightmare coin. Unseen pieces are introduced one at a time (at most one new kind per 12 drops, in unlock order); xiangqi : toys = 65 : 35 among seen kinds. In the simulation: 0 pieces at 0 sleepers, only 兵 at 1, 10 kinds at 8, 19 kinds at 20; blacks were 7–12 % of pieces.

## 4. Tunables (`XCFG`, one object at the top of the file-end block)

`every, minGap, minSec, pity, maxQ, maxAct, lowLimit, waitSec, xqShare, blackP, blackWins, blackSeen, newGap, followP, tellMsgN, lowPurse, morph, back, fxHold, nudge, nudgeSec, checkSec, checkGap, bonus{eat, mate, edge, king, castle, race}, faceSec, faceShower, promo[]`, and per kind in `XCFG.k`: `uw, w, tell, cap, max, top, ms` plus `hw hz hy sp` (sliders), `hop hopH kick kw ksp` (hoppers) and the kind's own numbers (`steps wait side fwd fly arc far dud cells fall blow gap n nB reach sweep sw sit orders line bumps dur walk rest aura auraMax spin out up fwd`). Coin values and unlock numbers shown in the book live in the TYPES rows.

## 5. Edits outside the CHESS blocks

Three delimited blocks: CSS (queue frame/badge colours, two book tags), 20 TYPES rows (after the STAGEB rows, before the element coins), the file-end block. One added line each, all marked `/* CHESS */`, in: `fresh()` (`pc: xcFresh()`), `cleanSave()` (`R.pc = xcLoad(…)`), `rollNext()` (after the nightmare roll), `showQueue()`, `drop()`, `tick()`, `draw()` (before the shadow count), `clearBoard()`, `initScene()`, `shakeBed()`, and the `__pusher` debug object (`XC: XDBG`).
One existing line changed: `const GRID = 7` → `9`. The design said 8×8, but the file already had 45 coin types and 45 + 20 = 65. Each atlas cell is now 227 px instead of 292.
Nothing in GOALS, DAILY, SHARE, STAGEB or the penalty code was touched. Module-level tables are extended from inside the block (`TIER_NAME.xq/chess`, `SMAT[id] = 'wood'`, `QTIP`, `COIN_ART`, `TALLY.xc`). Piece rows use `u: 1 / 0` so the ordinary rarity roll and the "new coin every 6 drops" rule never pick them; side effect: turning unlimited mode off replaces piece coins waiting in the queue with plain coins, and the book hint for a locked piece always reads 「推下 N 個人之後開始出現」.

## 6. Performance

- Fixed pools: 2 actor slots (each one merged vertex-coloured mesh + outline, a label disc + rim, a cannon ball, one kinematic box, 3 arrow quads), one board overlay. Geometry for all 13 kinds is built at start. Effects use the existing particle, decal, bolt and sprite pools. Shader programs: 17 after start, 17 after every piece and effect had played (`xmisc programs`).
- Per frame the block allocates nothing that I could find by reading it; planning, captures and messages allocate at events only. Not profiled with a heap tool.
- Tick time, table refilled to ~130–135 coins before each of 12 rounds, six different pairs of pieces: idle avg 50.5 ms / median 46.4 / p95 87.7 (1,800 ticks, 53 coins awake on average); two actors on stage avg 48.2 / median 44.4 / p95 87.4 (1,849 ticks, 72 awake). The machine was at load 25–50 on 4 cores, so the absolute numbers are several times a quiet run and only the comparison means anything: no measurable cost from two actors beyond the extra coins they wake. Needs repeating on a quiet machine and on a phone.
- Draw calls per actor: 4 (body, outline, label, rim), +2 for a cannon ball in flight, +≤3 arrows during the tell, +1 board overlay.

## 7. Economy (work stopped on instruction; numbers are inconclusive)

Random-drop bot, one drop per second of game time, save with 12 sleepers and every coin already in the book, nightmares off, `S.total` gained per drop:

| build | drops × runs | chess on | chess off |
|---|---|---|---|
| base interval 16, M2-like values | 300 × 2 | 1.713, 1.916 | 1.664, 1.969 |
| **M2 / fix1 balance** (interval 20) | 400 × 2 | 1.948, 1.668 (mean 1.81) | 1.711, 1.689 (mean 1.70) |
| experimental stricter caps, black coins worth 1 (not shipped) | 400 × 2 | 1.943, 1.826 | 1.770, 1.955 |

The six chess-off runs range 1.66–1.97, so run-to-run noise (prizes and sleepers) is about ±0.15, the same size as the limit. For the shipped balance the point estimate is +0.11 with two runs per side; the coin-only part of the tally (coins + combos + chess bonuses + silent removals, per drop) is about +0.06. **I cannot state that the +0.15 limit holds or fails**; it needs roughly 10 runs per side on a quiet machine. One earlier pair with nightmares on (300 drops, M1) read 1.93 vs 1.49, dominated by a nuke in the off run.
Known and not fixed, because balance was taken off the table: the cap counts fallen coins and stops the piece, but coins already moving keep going. A 紅俥 driven into an artificial lane of 60 coins stacked three deep paid 24–44 coins in four trials (no control run; some of that pile would have collapsed by itself). The coordinator's forced test (two pieces at a time for ~100 s, no drops) took the purse from 40 to 133 and to 219. Per-piece payout on a normal full table was being measured when the work was stopped; there is no per-type average/max table. Black pieces are not a net cost in coins: they only delay, and their coins are worth more than red ones.
If balance is reopened: `XCFG.every`, the per-kind `cap`, `XCFG.bonus`, and the values in the TYPES rows are the knobs; a patch that budgets each act by coin value, brakes moving coins when the budget is spent and sets black coins to 1 exists as `t/patch3.py` (it applies to the M2 `block.js`/`rows.js`, not to fix1's).

## 8. Tests run

| test | file tested | result |
|---|---|---|
| `node --check` on the module, forbidden-string scan (`t/check.sh`) | fix1 | pass, none |
| `t/xsmoke.mjs` — each of 20 pieces spawned, runs to completion; 12 penalties forced | fix1 (and M1, M2, two intermediate builds) | 20/20 end by themselves, 0 leftover kinematic bodies, 0 non-finite coordinates; only the toy-server "Unexpected token '<'" |
| `t/xint.mjs` — 33 forced cases: capture of a lying piece / toy / live actor, check, mate (sleeper count +1), black does not check, promotion ×4, edge jump, river, dud, screen, shot over the sleeper, 馬後炮, hobble, three hops, 王見王 (lying 將; blocked by a coin; live vs live), 擒王 by bumps, 6 orders, castling, race, shake redirect, slot queueing, reset mid-act, queen, bishop, 相, 仕, bear | fix1 | all occur, 0 page errors, 1 run. One case (`paoDud`) reported "not a dud" in this run because a prize happened to stand on the file — correct behaviour, weak test |
| `t/xmisc.mjs save` — 7 malformed `pc` values + round trip | M2-era build (code unchanged since) | all replaced by defaults or clamped; round trip identical |
| `t/xmisc.mjs roll` — 3,000 simulated drops at 0/1/2/5/8/12/20 sleepers, tutorial, `XC.off`, unlimited mode | M2-era build, base interval 16 | see section 3 |
| `t/xmisc.mjs programs`, `hold` | fix1 | 17 → 17 programs; 20 s hold-fire with pieces forced on nearly every drop (166 pieces): max 2 actors, max 2 bodies, 0 NaN, all gone at the end |
| `t/xsheet.mjs` — both viewports, every piece, projection of the actor and its label tracked every tick | fix1 | always inside the stage; nearest approach to the monster's face box 6 px at 360×640, 51 px at 390×844; five longest chess messages not clipped at either width; 0 page errors |
| `t/xfx.mjs` — effect screenshots at 360×640 | fix1 | looked at: capture, cart, check, shot, 馬後炮, 王見王 stare and strike, castling, race, promotion, queen, rocking horse, 仕. 將死 never landed in a screenshot (the sleeper fell before the piece arrived in that setup) |

Tests that needed two actors failed at first for an environmental reason worth knowing: on this overloaded machine the game's own adaptive limit dropped the table below 110 coins, which (by design, `lowLimit`) allows only one actor. The test pages now load with `&fix`, which freezes that limit.

## 9. Known issues

- Payout per act is not bounded (section 7). Black pieces are a delay, not a cost.
- One-actor devices (table limit < 110) never see castling, 賽馬 or a live-vs-live 王見王.
- The 仕, 相, 傌 and rocking horse have no collision body, so coins pushed by the pusher pass through them while they stand.
- A hop does not check its landing cell again when it lands; a prize or the sleeper that moved there in the meantime is simply landed on (the shove still happens).
- The 黑將 can be bumped by any coin dropped on the middle three files, including another piece coin.
- Piece coins are ordinary coins to the nightmares: the thief can take one, fire can turn one to ash, the UFO can lift one.
- "Tall thing" does not include a three-coin stack (the design mentioned it); 炮打城堡 (cannon knocks a tower over early) and the three mission templates from the design were not built.
- The collection book has the 20 coin rows but no page for the interaction counters.
- Arrows show only the first three legs of a path (a penguin with more bounces shows three).
- The 王見王 strike flash was reduced once after looking at it; the promotion flash tints the whole stage for a third of a second and may still be too much.

## 10. Unverified

Sounds (never heard; written to the same rules as the existing ones), feel, difficulty, any real phone, Safari, Firefox, touch during a tell, cloud-save round trip of `S.pc` on the live site, behaviour together with each nightmare (only a smoke run with all twelve forced), the GOALS/DAILY/SHARE panels with piece coins in the queue, long sessions (the longest run was 400 drops), heap allocation per frame, tick time on a quiet machine, the +0.15 economy limit, and the pacing after the change from 16 to 20.
