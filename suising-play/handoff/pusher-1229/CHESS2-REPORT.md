# Chess, second pass: 炮打城堡, coin stacks, three goals

Final file: `coins8y/index.html` = `coins8y/y4.html`, 847,524 bytes, sha256 `f945ae5a83db0bd0faff32759653ec845de8d1fe01423bded1082ca6c6abd559` (base 825,488).
Frozen steps: `y1.html` (炮打城堡), `y2.html` (reachability fix, `XC.setup`, coin stacks), `y3.html` (goals, larger slower blocks), `y4.html` (one fix found in testing). Each has a diff against the step before (`y1.diff` … `y4.diff`).
Every edit is inside the file-end `==== CHESS begin/end ====` block. No line outside it changed, no new hook was needed. GOALS is used through `GOALS.register` and `GOALS.emit` only; EQ and PF are not touched (particle counts read `JCFG.scale`, which PF sets).
Build scripts: `t2/p1.py`, `p1b.py`, `p2.py`, `p3.py`, `p4.py` (exact-string patches that refuse to touch anything outside the block). Contact sheet: `coins8y/sheet-chess2.png` (13 moments × 360×640 and 390×844, taken from y3; y4 differs by four lines that do not change what these frames show).

## 1. 炮打城堡

When a cannon plans its shot it first looks for a 積木城堡 ahead on its file, within 0.5 sideways: a lying rook coin or a rook actor that has not turned back yet. If there is one, it is always the cannon's business. With something tall between cannon and rook, the rook is the target and the shot is aimed at it. With nothing between, the rook is the screen and collapses as the ball passes over (or at 70 % of the flight if the ball cannot pass it, or on landing at the latest). A cannon with only a rook ahead no longer duds. 馬後炮 keeps priority when both apply, and the ordinary capture does not happen to that rook.

The tower becomes five coloured blocks: a fixed pool of five dynamic boxes and five outlined meshes built at start. They lob out in a fan, roll, shove coins for 2.2 s, shrink and puff away. A red cannon consumes the rook and pays its face value times the value multiplier, which is what capturing it paid before; there is no extra bonus, as the design asks for "one more collapse" only. The collapse shove is the rook's own topple, 30 % wider. A black cannon throws the blocks toward the monster, pays nothing, destroys nothing, and when the blocks expire a rook coin re-stacks at their centre (「疊回去了」). Blocks are kept off the pusher top.

Effects: block burst with star trails, burst and three staggered rings, yellow and pink speed lines, stars, confetti, flash, camera punch, a wooden clatter sound, rings and a "!" on the doomed tower during the tell, pop 「炮打城堡！」, and a message (red: 「積木塔被轟成 5 塊，滾了一床。反正不是我要收。城堡照價算你的，N 枚。」; black: 「黑砲把積木塔轟回我這邊。積木一塊沒少，等一下它會自己疊回去。」). Counter `S.pc.act.ptr`. Numbers in `XCFG.ptr`.

The first version (y1) could not be triggered by a tester with natural placement. The cause was found and reproduced: a rook that topples at the end of its push leaves its coin at z 3.8, the landing point is clamped to 3.75, so the ball never passed the rook and the normal capture took it. After the fix, 54 natural acts on a played-in table (rook pushed from a random file and row, then a red cannon): same file 18 of 18, adjacent file 3 of 18, random file 3 of 18.

Debug helper: `__pusher.XC.setup('ptr')`, `setup('ptr', true)` for the black cannon, `setup('ptrScreen')`, and also `mhp`, `face`, `castle`, `race`, `eat`. It clears live actors, picks a file with no sleeper and nothing tall, places the pieces and returns a string. All nine produced their interaction in one run each.

## 2. Coin stacks as tall things

A stack is a rested coin at third-layer height with at least two coins beneath it whose centres are within 0.13. `xcStacks(x0, x1, z0, z1)` makes one pass over the coins and a second pass only for the few that are high enough; results go into fixed typed arrays (at most 8). It is called from `xcTallAt` and `xcNextTall` when a piece plans, every 0.08 s for the strip in front of a sliding 俥 or rook, and every 0.6 s for the marker. Nothing runs when no piece needs it. Measured on this VM with 143 coins: 0.27 ms for the whole table, 0.04 ms for one file lookup.

What a stack does: it is a cannon screen (kind 5, pop 「硬幣堆當炮架」); it blocks a horse's leg, an elephant's eye and a landing cell (the leg stack is ringed in red during the tell, pop 「拐馬腳」); it blocks 王見王; a 俥 or rook charging at it scatters it up and outward with 「嘩啦！」, a clink, a ring and stars, at most three times per act; a cannon shot aimed at a stack scatters it on landing. Scattering only moves coins, for black pieces too. The marker is two small pale rings floating on each stack (up to 4 stacks), drawn from the existing decal pool, only while a cannon, horse, 俥, rook or elephant is in the queue or in its morph or tell. Counter `S.pc.act.stk`; the first two uses explain themselves in a message. Numbers in `XCFG.stack`.

How often stacks exist matters, and I only have one run per setting. With an overlap radius of 0.3 a played-in table of about 140 coins had 8 or more stacks, which would have blocked almost every file. With 0.13 one 200-drop run gave 0, 0, 0, 1, 0, 2, 2, 3, 3, 4 stacks at twenty-drop intervals. So late in a long round cannons find a screen more often than before and horses are hobbled more often. `XCFG.stack.r` is the knob; I picked the value and did not tune it further. The effect on payout was not measured (balance is off the table).

## 3. Goal templates

| step | id | text | counts | n / max | gift |
|---|---|---|---|---|---|
| 1 手感 | `xc_push` | 讓棋子推下 {n} 枚 | each coin a red or toy actor pushes off | 8 / 14 | 紅俥 if unlocked and seen, else 紅兵 |
| 2 系統 | `xc_end` | 讓 {n} 個兵走到床邊 | 紅兵 jumping off, or 小木兵 promoting | 1 / 1 | 紅兵 or 小木兵 |
| 3 主線 | `xc_chk` | 用棋子將軍 {n} 次 | a piece actually bumping the sleeper | 1 / 2 | 紅兵 |

They are drawn only when chess is on, 兵 is unlocked and the player has already seen a 紅兵. I left out 「吃掉 N 個棋子」: a capture needs two pieces of different sides to meet, and I could not make that reliably completable in a few minutes. Numbers in `XCFG.goal`. No save field was added for goals. The only new save keys in the whole pass are `S.pc.act.ptr` and `S.pc.act.stk`, which go through `xcLoad` → `cleanMap` like the other counters (checked: a string value and an unknown key are dropped, 1e99 is clamped).

## 4. Tests

All on `y4.html` unless noted, headless Chromium with software GL, game stepped by hand at 60 ticks per second, one run each.

- `node --check` on the module, forbidden-string scan (the listed strings plus `postMessage`, `new Worker`): pass, none. `t/smoke.mjs`: `"errs":[]`.
- The 33 older forced cases (`t2/xint.mjs`, output `t2/final-xint.out`): all occurred, 0 page errors. On y2 the `mate` case reported 0 once and 1 on the rerun; the same harness is flaky on the base file because its sleeper placement does not always hold.
- Tower, 6 cases (`t2/x1.mjs`, on y3 and the two main ones again on y4): target, screen, black, live rook actor, reset mid-debris, 馬後炮 precedence. Five blocks each time, no leftover bodies, rook count correct, red pays 3, black pays 0.
- Stacks, 12 cases (`t2/c2.mjs`, on y3; five again on y4): detection of 3- and 4-stacks and not 2-stacks, screen, no screen from a 2-stack, target, hobble (one leg and all four), 俥 forward and sideways, black 車, rook, 王見王 blocked, marker timer on and off. One weak case: `stkTarget` counted the scatter in two runs and not in two others, because the test's four-coin stack slumps before the ball lands; a direct check on y4 showed the scatter happening.
- Goals, 6 cases (`t2/c3.mjs`, on y3): never drawn while locked (120 draws) or unlocked but unseen (90); drawn 9–21 times in 60 once seen; push progress 7 of 8 and then completion from one 俥; 將軍 completes; edge jump and promotion both complete; gift arrives three drops in.
- `xmisc`: 7 malformed `pc` saves and a round trip clean; shader programs 18 before and 18 after every piece played; 20 s hold-fire with 166 pieces: at most 2 actors, 2 bodies, no NaN. In the new-case runs the count was 18 at start and 18 at the end; it reads 19 right after the harness starts a new round, before any chess piece is spawned, so that extra program is not from this work (I did not repeat that on the base file).
- Both viewports: 13 screenshots each, looked at. Effects stay inside the stage frame; queue, purse, goal row, message band and buttons are not covered; the three goal texts fit the goal row at 360 px; nothing of mine sits on the sleeper's face except the usual impact rings when the action is next to him.

## 5. Known issues and untested

- Sound was never heard. No real phone, no Safari or Firefox, no touch input. Nothing was run in real time; frame cost with five blocks out was not measured.
- Stack frequency and its effect on duds, hobbles and payout rest on one run (section 2).
- The blocks are ordinary dynamic bodies: they can push the sleeper and prizes a little. Not tested against any nightmare (thief, fire, UFO, black hole, nuke).
- A second tower hit while blocks are out ends the first set at once (a black-cannon rook still re-stacks).
- The collection book still has no page for interaction counters; `ptr` and `stk` are saved and counted like the others but shown nowhere.
- The goal 「讓 1 個兵走到床邊」 depends on the pawn not being stopped by the sleeper or by its 14-coin cap. The design estimated half of pawns arrive; I did not measure it. If it is too slow, the goal chain's own 400-drop swap applies.
- In the screenshot runs a small yellow ring with sparkles appears on the blanket's right side from the fifth case on. It stays with the stack marker switched off and I could not tie it to anything in the chess block; I believe it belongs to another system (the equipment pocket on the blanket) but did not prove it.
