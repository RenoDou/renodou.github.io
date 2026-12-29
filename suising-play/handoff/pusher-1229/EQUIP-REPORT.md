# Equipment: final report

Final file `m3.html` (same as `index.html`), 709,500 bytes, sha256 `b7f7cd16c0a5da37bada2da51450bfa45f50d11f2d4d961d0e537f0d07e095b3`. It differs from `m2.html` by one line of card text (`m3-vs-m2.diff`). Pictures: `sheet-equip.png` (four full builds, the sheet, the share card, the message when a slot opens, the pocket cards).

## What is in
- Six slots opened at 3 / 6 / 10 / 15 / 20 / 30 sleepers, 18 base items and 6 extension items. The old upgrades are the slot levels; `S.up` and its formulas are unchanged.
- Each new slot gives one free pick from its three base items. The rest are bought or earned. Empty slots fill at once; a swap waits for the next sleeper.
- Every equipped item shows in the scene. When a slot opens, three items fall onto the bed with a fanfare and the 裝備 button turns yellow with 「挑一件」.
- The sheet shows the six slots, progress to the next slot, the collection count, and 「曬我的床」, which makes a share card. Three goals use equipment. `EQ.teaser()` feeds the next-unlock line.

## Where it differs from the design
- The 暗袋 / 零錢盒 button is on the stage's top right corner. There is no room beside the queue at 360 px.
- Percentages are applied to today's economy: frenzy need 240 (not 80), two alike 2 → 3 coins, the cat worth a third of its present value.
- 羽絨被's cost: moths bite sooner. The design said holes last longer, but holes are already permanent.
- 狗骨頭 returns 30 % of what the UFO would have kept, on top of the 70 % it throws back anyway.
- Stars for sleepers pushed with an item are cosmetic; the design's +5 % per star is not in.
- 暗袋 has no time limit on a stored element coin.

## The two questions
- **加濕器's cost is real.** The ice coin still stops the pusher: 2.98 s without the item, 3.90 s with it. The text was vague, so it now says 「冷氣幣會讓推板多停快一秒。」
- **`cv` is consumed on purpose.** It is 1 after conversion while the title screen shows, and goes to 0 within about half a second of play, when 「升級變成裝備了」 is announced once. A second visit does not announce it again.

## Tests
| test | file | result |
|---|---|---|
| `t/eqtest.mjs`, item effects, slot opening, buying | m3 | 28 / 0 |
| `t/eqsafe.mjs`, 255 old saves, 757 hostile values, backup → restore | m2 | 1016 / 0 |
| `t/eqlayout.mjs`, 4 sizes × nav bar on / off | m2 | 65 / 0 |
| `t/eqstress.mjs`, 500 drops, 42 forced nightmares, random swaps | m2 | no NaN, no negative purse, no coin left held |
| `t/two.mjs`, the two questions | m3 | as above |

No page errors in any of them. The nav bar in the layout test is a 48 px stand-in; you checked the real one.

Speed: with builds measured in random order on a loaded machine, equipped and bare ticks overlapped (14.7–19.9 against 11.1 and 18.0 units), so I see no clear cost, but the noise would hide a small one. Equipping ten items one by one compiled no new shader program. In one other run the count rose from 17 to 18 and I did not find out why.

After a restore, `S.eq.own` comes back in the fixed item order, so compare it by key, not as a string.

## Not tested
- Wired, but without a test of their own: 電熱毯's wider fire range, 晴天娃娃's two extra seconds, 幸運襪's extra slot coin, 貓抓板's cheaper and livelier cat, 狗骨頭's push, UFO return and slower prizes, 平安符's more frequent nightmares, 加濕器's slower fire, 破洞口袋's 3 % chance from prizes.
- Two of the three goal templates (`eq_fire`, `eq_spr`) were registered but not seen coming up.
- Real phones, Safari and Firefox, sound by ear, how it feels, balance (not measured, as asked).
- m3 inside your merged file.
