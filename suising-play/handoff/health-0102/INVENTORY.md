# Inventory of base.html

References were counted with acorn and eslint-scope, so shadowed names are resolved correctly. "Ran" comes from precise JS coverage of the scripted session at 390×844. Line numbers are those of base.html.

1003 top-level declarations (577 functions), 208 CSS classes, 21 keyframes, 76 HTML ids.

## Top-level declarations

| name | line | kind | references | ran |
|---|---|---|---|---|
| `INK` | 715 | variable | 242 | – |
| `PATCH` | 715 | variable | 155 | – |
| `PINK` | 716 | variable | 40 | – |
| `PINKD` | 716 | variable | 39 | – |
| `YEL` | 716 | variable | 87 | – |
| `CLOTH_SH` | 717 | variable | 13 | – |
| `YEL_SH` | 717 | variable | 9 | – |
| `PINK_SH` | 717 | variable | 2 | – |
| `MOUTH` | 718 | variable | 12 | – |
| `BLUSH` | 718 | variable | 5 | – |
| `TEAR` | 718 | variable | 18 | – |
| `CAT` | 718 | variable | 16 | – |
| `PEACH` | 718 | variable | 18 | – |
| `CLS` | 729 | variable | 8 | – |
| `TIER_NAME` | 730 | variable | 6 | – |
| `BAD_C` | 731 | variable | 9 | – |
| `BAD_R` | 731 | variable | 11 | – |
| `TYPES` | 732 | variable | 148 | – |
| `TYPE_IDS` | 817 | variable | 10 | – |
| `DROPPABLE` | 822 | variable | 4 | – |
| `CAST` | 826 | variable | 5 | – |
| `GUEST_TRUMP` | 847 | variable | 2 | – |
| `GUEST_PLAIN` | 850 | variable | 0 | – |
| `GUEST` | 852 | variable | 1 | – |
| `BOSSES` | 855 | variable | 4 | – |
| `ALL_CAST` | 861 | variable | 5 | – |
| `BOSS_EVERY` | 862 | variable | 7 | – |
| `castAt` | 864 | function | 5 | yes |
| `MILES` | 870 | variable | 3 | – |
| `MISSIONS` | 875 | variable | 10 | – |
| `ECON` | 891 | variable | 20 | – |
| `FZ_NEED` | 897 | variable | 5 | – |
| `FZ_SEC` | 897 | variable | 1 | – |
| `COMBO_BONUS` | 898 | variable | 1 | – |
| `UPS` | 899 | variable | 7 | – |
| `MAXLV` | 907 | variable | 6 | – |
| `PRIZES` | 908 | variable | 12 | – |
| `SYM` | 918 | variable | 6 | – |
| `SYM_NAME` | 919 | variable | 1 | – |
| `SYM_SVG` | 920 | variable | 1 | – |
| `TALK` | 927 | variable | 1 | – |
| `PROGRESS` | 928 | variable | 3 | – |
| `KEY` | 935 | variable | 4 | – |
| `QN` | 936 | variable | 8 | – |
| `S` | 937 | variable | 736 | – |
| `fresh` | 938 | function | 6 | yes |
| `cap` | 958 | function | 8 | yes |
| `regenEvery` | 959 | function | 5 | yes |
| `valueMult` | 960 | function | 12 | yes |
| `specialChance` | 961 | function | 2 | yes |
| `period` | 962 | function | 4 | yes |
| `upCost` | 963 | function | 3 | yes |
| `own` | 970 | function | 35 | yes |
| `isObj` | 971 | function | 16 | yes |
| `numIn` | 972 | function | 11 | yes |
| `intIn` | 973 | function | 17 | yes |
| `count` | 974 | function | 27 | yes |
| `cleanMap` | 975 | function | 11 | yes |
| `okCoin` | 976 | function | 3 | yes |
| `OPAQUE` | 977 | variable | 1 | – |
| `cleanSave` | 978 | function | 3 | yes |
| `load` | 1003 | function | 4 | yes |
| `save` | 1035 | function | 27 | yes |
| `fmt` | 1036 | function | 16 | yes |
| `$` | 1042 | function | 222 | yes |
| `rand` | 1043 | function | 675 | yes |
| `pick` | 1044 | function | 16 | yes |
| `clamp` | 1045 | function | 92 | yes |
| `DEBUG` | 1046 | variable | 17 | – |
| `MSG` | 1058 | variable | 65 | – |
| `MSG_MIN` | 1059 | variable | 2 | – |
| `MSG_GAP` | 1059 | variable | 1 | – |
| `esc` | 1060 | function | 12 | yes |
| `SAY_ICON` | 1061 | variable | 2 | – |
| `msgMs` | 1063 | function | 2 | yes |
| `notify` | 1070 | function | 77 | yes |
| `msgDrop` | 1093 | function | 2 | yes |
| `msgBusy` | 1097 | function | 1 | yes |
| `msgPump` | 1098 | function | 3 | yes |
| `msgRender` | 1118 | function | 3 | yes |
| `toast` | 1130 | function | 23 | yes |
| `say` | 1131 | function | 21 | yes |
| `circ` | 1134 | function | 12 | yes |
| `ell` | 1135 | function | 7 | yes |
| `Ln` | 1136 | function | 14 | yes |
| `Fl` | 1137 | function | 20 | yes |
| `SHUT` | 1138 | variable | 2 | – |
| `FACES` | 1140 | variable | 1 | – |
| `faceParts` | 1157 | function | 2 | yes |
| `faceCanvas` | 1169 | function | 13 | yes |
| `faceSvg` | 1184 | function | 9 | yes |
| `MON_BODY` | 1198 | variable | 4 | – |
| `MON_QUILT` | 1199 | variable | 2 | – |
| `MON_AHOGE` | 1200 | variable | 1 | – |
| `iconCache` | 1202 | variable | 7 | – |
| `coinIcon` | 1203 | function | 50 | yes |
| `reelSvg` | 1218 | function | 3 | yes |
| `UP_ICON` | 1219 | variable | 1 | – |
| `upBadge` | 1227 | function | 2 | yes |
| `PRIZE_ART` | 1229 | variable | 1 | – |
| `prizeSvg` | 1248 | function | 2 | yes |
| `titleArt` | 1255 | function | 1 | yes |
| `renderer` | 1267 | variable | 31 | – |
| `scene` | 1267 | variable | 51 | – |
| `camera` | 1267 | variable | 47 | – |
| `world` | 1267 | variable | 48 | – |
| `DPR` | 1267 | variable | 6 | – |
| `MAXA` | 1267 | variable | 2 | – |
| `pusherBody` | 1268 | variable | 18 | – |
| `pusherMesh` | 1268 | variable | 8 | – |
| `simT` | 1268 | variable | 329 | – |
| `realT` | 1268 | variable | 249 | – |
| `phase` | 1268 | variable | 5 | – |
| `timeScale` | 1268 | variable | 6 | – |
| `coins` | 1269 | variable | 139 | – |
| `prizes` | 1269 | variable | 35 | – |
| `fx` | 1269 | variable | 6 | – |
| `sprites` | 1269 | variable | 5 | – |
| `BED_W` | 1270 | variable | 16 | – |
| `FRONT` | 1270 | variable | 88 | – |
| `PUSH_BASE` | 1270 | variable | 3 | – |
| `PUSH_AMP` | 1270 | variable | 3 | – |
| `PUSH_TOP` | 1270 | variable | 16 | – |
| `MAX_COINS` | 1271 | variable | 7 | – |
| `LIMIT_KEY` | 1274 | variable | 3 | – |
| `LIMIT_MIN` | 1274 | variable | 2 | – |
| `LIMIT_MAX` | 1274 | variable | 1 | – |
| `LIMIT_START` | 1274 | variable | 1 | – |
| `boardLimit` | 1275 | variable | 14 | – |
| `QS` | 1278 | variable | 14 | – |
| `OPT` | 1279 | variable | 8 | – |
| `VIS_W` | 1280 | variable | 10 | – |
| `VIS_BACK` | 1280 | variable | 4 | – |
| `VIS_FRONT` | 1280 | variable | 8 | – |
| `EDGE_R` | 1280 | variable | 5 | – |
| `STEP` | 1281 | variable | 1 | – |
| `UP` | 1282 | variable | 3 | – |
| `dummy` | 1283 | variable | 47 | – |
| `v3` | 1283 | variable | 99 | – |
| `q4` | 1283 | variable | 18 | – |
| `TAU` | 1284 | variable | 122 | – |
| `TEXTURES` | 1286 | variable | 3 | – |
| `tex` | 1288 | function | 27 | yes |
| `worldTex` | 1299 | function | 17 | yes |
| `faceLen` | 1303 | function | 21 | yes |
| `stitch` | 1305 | function | 7 | yes |
| `seamBig` | 1309 | function | 4 | yes |
| `seamSmall` | 1310 | function | 6 | yes |
| `seamQuilt` | 1311 | function | 3 | yes |
| `rr` | 1312 | function | 8 | yes |
| `glyph` | 1317 | function | 13 | yes |
| `basic` | 1331 | function | 69 | yes |
| `mapped` | 1332 | function | 12 | yes |
| `LINE_CSS_PX` | 1335 | variable | 3 | – |
| `outlineUniforms` | 1336 | variable | 4 | – |
| `outlineMat` | 1337 | variable | 4 | – |
| `withOutline` | 1361 | function | 57 | yes |
| `coinGeo` | 1374 | function | 3 | yes |
| `domeGeo` | 1392 | function | 1 | yes |
| `GRID` | 1405 | variable | 9 | – |
| `CELL_M` | 1405 | variable | 5 | – |
| `ringU` | 1406 | function | 49 | yes |
| `pen` | 1411 | function | 111 | yes |
| `poly` | 1412 | function | 78 | yes |
| `dot` | 1413 | function | 85 | yes |
| `starPath` | 1414 | function | 14 | yes |
| `COIN_ART` | 1419 | variable | 5 | – |
| `atlasTex` | 1621 | variable | 3 | – |
| `buildAtlas` | 1622 | function | 1 | yes |
| `MOUND_W` | 1639 | variable | 8 | – |
| `MOUND_T` | 1639 | variable | 2 | – |
| `MOUND_R` | 1639 | variable | 6 | – |
| `SLOPE` | 1639 | variable | 11 | – |
| `mound` | 1640 | variable | 20 | – |
| `moundMesh` | 1640 | variable | 6 | – |
| `moundTex` | 1640 | variable | 7 | – |
| `moundL` | 1640 | variable | 15 | – |
| `ahoge` | 1640 | variable | 6 | – |
| `snot` | 1640 | variable | 7 | – |
| `curExpr` | 1640 | variable | 6 | – |
| `eyeT` | 1641 | function | 6 | yes |
| `faceScale` | 1642 | function | 8 | yes |
| `drawMound` | 1643 | function | 2 | yes |
| `buildMound` | 1662 | function | 2 | yes |
| `tempExpr` | 1681 | variable | 4 | – |
| `tempUntil` | 1681 | variable | 2 | – |
| `lastDropT` | 1681 | variable | 11 | – |
| `droolSaid` | 1681 | variable | 3 | – |
| `jellyT` | 1681 | variable | 2 | – |
| `lastPokeT` | 1681 | variable | 2 | – |
| `setExpr` | 1682 | function | 48 | yes |
| `updateExpr` | 1683 | function | 1 | yes |
| `jelly` | 1690 | function | 37 | yes |
| `zTex` | 1693 | variable | 5 | – |
| `buildSpriteTextures` | 1694 | function | 1 | yes |
| `spritePool` | 1710 | variable | 2 | – |
| `floatSprite` | 1711 | function | 13 | yes |
| `updateSprites` | 1718 | function | 1 | yes |
| `popSprites` | 1733 | function | 2 | yes |
| `shadows` | 1736 | variable | 10 | – |
| `chinShadow` | 1737 | variable | 4 | – |
| `buildShadows` | 1738 | function | 1 | yes |
| `nShadow` | 1753 | variable | 4 | – |
| `putShadow` | 1754 | function | 9 | yes |
| `coinMesh` | 1767 | variable | 9 | – |
| `luckyFlash` | 1768 | variable | 5 | – |
| `luckyFlashT` | 1768 | variable | 2 | – |
| `chevrons` | 1768 | variable | 8 | – |
| `sleeperMat` | 1768 | variable | 6 | – |
| `tableMat` | 1768 | variable | 5 | – |
| `wallMat` | 1768 | variable | 6 | – |
| `sleeperCM` | 1768 | variable | 7 | – |
| `coinShader` | 1768 | variable | 3 | – |
| `PM` | 1769 | variable | 23 | – |
| `initScene` | 1770 | function | 1 | yes |
| `PITCH` | 1918 | variable | 3 | – |
| `placeCamera` | 1919 | function | 5 | yes |
| `resize` | 1924 | function | 4 | yes |
| `shapeCache` | 1969 | variable | 3 | – |
| `coinShape` | 1970 | function | 1 | yes |
| `installCoinContacts` | 1978 | function | 1 | yes |
| `spawnCoin` | 2026 | function | 16 | yes |
| `prizeTexCache` | 2042 | variable | 3 | – |
| `prizeTex` | 2043 | function | 6 | yes |
| `prizeMesh` | 2085 | function | 1 | yes |
| `spawnPrize` | 2106 | function | 5 | yes |
| `disposeGroup` | 2121 | function | 7 | yes |
| `removePrize` | 2125 | function | 2 | yes |
| `FXGEO` | 2128 | variable | 14 | – |
| `explode` | 2129 | function | 1 | yes |
| `puffs` | 2156 | function | 11 | yes |
| `updateFx` | 2163 | function | 1 | yes |
| `talkPos` | 2178 | variable | 4 | – |
| `talkFixed` | 2178 | variable | 6 | – |
| `SL` | 2179 | variable | 258 | – |
| `roundState` | 2179 | variable | 10 | – |
| `roundDrops` | 2179 | variable | 13 | – |
| `roundLab` | 2179 | variable | 4 | – |
| `winAt` | 2179 | variable | 2 | – |
| `talkAt` | 2179 | variable | 5 | – |
| `talkUntil` | 2179 | variable | 9 | – |
| `labK` | 2180 | variable | 3 | – |
| `pushed` | 2180 | variable | 4 | – |
| `sleeperK` | 2181 | function | 8 | yes |
| `slTexCache` | 2182 | variable | 8 | – |
| `headTex` | 2183 | function | 2 | yes |
| `blanketTex` | 2191 | function | 1 | yes |
| `buildSleeper` | 2199 | function | 1 | yes |
| `placeSleeper` | 2275 | function | 3 | yes |
| `nearSleeper` | 2302 | function | 3 | yes |
| `inLane` | 2303 | function | 1 | yes |
| `sleeperHead` | 2304 | function | 8 | yes |
| `clearSpot` | 2306 | function | 4 | yes |
| `updateSleeper` | 2316 | function | 1 | yes |
| `shedCoins` | 2395 | function | 1 | yes |
| `twitchAt` | 2410 | variable | 2 | – |
| `onBoard` | 2410 | variable | 5 | – |
| `roomPick` | 2410 | variable | 7 | – |
| `makeRoom` | 2411 | function | 1 | yes |
| `stripBoss` | 2439 | function | 1 | yes |
| `tipSleeper` | 2451 | function | 2 | yes |
| `sleeperPushed` | 2474 | function | 1 | yes |
| `newRound` | 2497 | function | 3 | yes |
| `E` | 2505 | variable | 82 | – |
| `resetEffects` | 2507 | function | 1 | yes |
| `rigSpins` | 2508 | variable | 3 | – |
| `magnetOn` | 2508 | variable | 3 | – |
| `lastTier` | 2508 | variable | 8 | – |
| `comboN` | 2508 | variable | 20 | – |
| `comboUntil` | 2508 | variable | 3 | – |
| `frenzyOn` | 2509 | function | 11 | yes |
| `isOpen` | 2516 | function | 5 | yes |
| `tierPool` | 2517 | function | 4 | yes |
| `PLAIN_W` | 2520 | variable | 3 | – |
| `plainSwap` | 2521 | function | 1 | yes |
| `rollTier` | 2527 | function | 10 | yes |
| `rollElem` | 2536 | function | 4 | yes |
| `rollNext` | 2541 | function | 3 | yes |
| `isLoud` | 2572 | function | 4 | yes |
| `TIER_BADGE` | 2573 | variable | 1 | – |
| `queueTier` | 2574 | function | 5 | yes |
| `rollOne` | 2575 | function | 1 | yes |
| `fillQueue` | 2581 | function | 9 | yes |
| `advanceQueue` | 2587 | function | 1 | yes |
| `giftCoin` | 2596 | function | 4 | yes |
| `forceNext` | 2602 | function | 7 | yes |
| `explainFront` | 2604 | function | 5 | yes |
| `showQueue` | 2612 | function | 16 | yes |
| `QTIP` | 2635 | variable | 4 | – |
| `QMAT` | 2641 | variable | 1 | – |
| `QP` | 2642 | variable | 8 | – |
| `qTip` | 2643 | function | 2 | yes |
| `qClose` | 2648 | function | 5 | yes |
| `qOpen` | 2652 | function | 1 | yes |
| `discover` | 2668 | function | 8 | yes |
| `lastDrop` | 2674 | variable | 2 | – |
| `brokeAt` | 2674 | variable | 2 | – |
| `lastType` | 2674 | variable | 4 | – |
| `drop` | 2675 | function | 6 | yes |
| `hintShown` | 2704 | variable | 3 | – |
| `paidN` | 2704 | variable | 4 | – |
| `TALLY` | 2705 | variable | 18 | – |
| `collectCoin` | 2706 | function | 1 | yes |
| `addLucky` | 2724 | function | 2 | yes |
| `collectPrize` | 2728 | function | 1 | yes |
| `pop` | 2739 | function | 29 | yes |
| `comboHit` | 2750 | function | 1 | yes |
| `addFrenzy` | 2770 | function | 4 | yes |
| `startFrenzy` | 2775 | function | 2 | yes |
| `fillMissions` | 2781 | function | 3 | yes |
| `bump` | 2787 | function | 13 | yes |
| `magnetF` | 2798 | variable | 2 | – |
| `magnetTick` | 2799 | function | 1 | yes |
| `thud` | 2809 | function | 2 | yes |
| `SPRING_V` | 2821 | variable | 3 | – |
| `SPRING_K` | 2821 | variable | 1 | – |
| `SPRING_N` | 2821 | variable | 1 | – |
| `springTick` | 2822 | function | 1 | yes |
| `burstDown` | 2839 | function | 1 | yes |
| `ringAlarm` | 2849 | function | 1 | yes |
| `tickleSleeper` | 2858 | function | 1 | yes |
| `openParcel` | 2863 | function | 1 | yes |
| `gildNear` | 2869 | function | 1 | yes |
| `momShout` | 2877 | function | 1 | yes |
| `mondayTick` | 2884 | function | 1 | yes |
| `boardEffects` | 2891 | function | 1 | yes |
| `ELEM` | 2907 | variable | 17 | – |
| `ELEM_IDS` | 2917 | variable | 11 | – |
| `COMBOS` | 2919 | variable | 17 | – |
| `COMBO_IDS` | 2941 | variable | 17 | – |
| `PARTNER` | 2942 | variable | 3 | – |
| `ELEM_PITY` | 2946 | variable | 1 | – |
| `EL` | 2950 | variable | 214 | – |
| `elemReset` | 2959 | function | 1 | yes |
| `capV` | 2967 | function | 10 | yes |
| `onBed` | 2968 | function | 35 | yes |
| `PMAX` | 2972 | variable | 10 | – |
| `fA` | 2973 | function | 20 | yes |
| `PA` | 2974 | variable | 119 | – |
| `FX` | 2976 | variable | 77 | – |
| `LC` | 2977 | variable | 304 | – |
| `P_ORI` | 2978 | variable | 30 | – |
| `P_ADD` | 2978 | variable | 13 | – |
| `P_ORBIT` | 2978 | variable | 2 | – |
| `P_FLOOR` | 2978 | variable | 12 | – |
| `C_SOFT` | 2980 | variable | 4 | – |
| `C_DROP` | 2980 | variable | 11 | – |
| `C_FLAME` | 2980 | variable | 12 | – |
| `C_ROCK` | 2980 | variable | 10 | – |
| `C_LEAF` | 2980 | variable | 7 | – |
| `C_STAR` | 2980 | variable | 21 | – |
| `C_PUFF` | 2980 | variable | 32 | – |
| `C_STREAK` | 2980 | variable | 16 | – |
| `C_BUBBLE` | 2980 | variable | 5 | – |
| `C_DISC` | 2980 | variable | 10 | – |
| `C_BOLT` | 2980 | variable | 4 | – |
| `C_FEATHER` | 2980 | variable | 8 | – |
| `C_TWINK` | 2980 | variable | 35 | – |
| `C_MUD` | 2980 | variable | 6 | – |
| `C_SMOKE` | 2980 | variable | 19 | – |
| `C_EMBER` | 2980 | variable | 17 | – |
| `pe` | 2982 | function | 143 | yes |
| `updateParticles` | 2992 | function | 1 | yes |
| `drawParticleAtlas` | 3029 | function | 1 | yes |
| `DECALS` | 3058 | variable | 3 | – |
| `BOLTS` | 3058 | variable | 5 | – |
| `DTEX` | 3059 | variable | 38 | – |
| `decal` | 3060 | function | 84 | yes |
| `updateDecals` | 3067 | function | 1 | yes |
| `seeded` | 3078 | function | 10 | yes |
| `blobPath` | 3079 | function | 9 | yes |
| `buildFxTextures` | 3085 | function | 1 | yes |
| `BOLT_SEG` | 3126 | variable | 7 | – |
| `BOLT_N` | 3126 | variable | 2 | – |
| `BSCR` | 3127 | variable | 9 | – |
| `boltMesh` | 3128 | variable | 10 | – |
| `boltPos` | 3128 | variable | 5 | – |
| `boltCol` | 3128 | variable | 5 | – |
| `boltDirty` | 3128 | variable | 4 | – |
| `bolt` | 3129 | function | 23 | yes |
| `updateBolts` | 3135 | function | 1 | yes |
| `BOLT_W` | 3164 | variable | 1 | – |
| `boltV` | 3165 | function | 6 | yes |
| `pudMesh` | 3167 | variable | 7 | – |
| `pudSheen` | 3167 | variable | 7 | – |
| `crackMesh` | 3167 | variable | 6 | – |
| `crackTop` | 3167 | variable | 5 | – |
| `scorchMesh` | 3167 | variable | 5 | – |
| `swirlMesh` | 3167 | variable | 8 | – |
| `funnel` | 3167 | variable | 11 | – |
| `funnelU` | 3167 | variable | 6 | – |
| `bedMesh` | 3167 | variable | 5 | – |
| `camBaseP` | 3168 | variable | 5 | – |
| `camBaseQ` | 3168 | variable | 5 | – |
| `camFwd` | 3168 | variable | 3 | – |
| `CAM` | 3169 | variable | 87 | – |
| `buildElemFx` | 3170 | function | 1 | yes |
| `WASH` | 3257 | variable | 6 | – |
| `FLASH` | 3257 | variable | 5 | – |
| `wash` | 3258 | function | 31 | yes |
| `flash` | 3262 | function | 26 | yes |
| `overlayStep` | 3263 | function | 2 | yes |
| `noiseBuf` | 3270 | variable | 11 | – |
| `noise` | 3271 | function | 41 | yes |
| `lastSmall` | 3279 | variable | 5 | – |
| `ESFX` | 3280 | variable | 28 | – |
| `fxBurst` | 3301 | function | 32 | yes |
| `fxLines` | 3304 | function | 7 | yes |
| `elemImpact` | 3307 | function | 6 | yes |
| `elemBegin` | 3315 | function | 7 | yes |
| `comboFound` | 3324 | function | 3 | yes |
| `inPud` | 3337 | function | 2 | yes |
| `startPuddle` | 3338 | function | 1 | yes |
| `elWater` | 3345 | function | 1 | yes |
| `ignite` | 3362 | function | 4 | yes |
| `elFire` | 3368 | function | 1 | yes |
| `elEarth` | 3389 | function | 1 | yes |
| `startTwister` | 3406 | function | 2 | yes |
| `elWind` | 3411 | function | 1 | yes |
| `chainPush` | 3422 | function | 3 | yes |
| `buildChain` | 3423 | function | 1 | yes |
| `zapCoin` | 3445 | function | 1 | yes |
| `strike` | 3459 | function | 2 | yes |
| `elThunder` | 3473 | function | 1 | yes |
| `makeMud` | 3480 | function | 2 | yes |
| `slTalk` | 3488 | function | 13 | yes |
| `elemTick` | 3491 | function | 1 | yes |
| `emA` | 3591 | variable | 3 | – |
| `emB` | 3591 | variable | 3 | – |
| `emC` | 3591 | variable | 3 | – |
| `elemDraw` | 3592 | function | 1 | yes |
| `TINT` | 3691 | variable | 12 | – |
| `coinTint` | 3692 | function | 1 | yes |
| `SHAKE` | 3709 | variable | 16 | – |
| `BED_FIX_SEC` | 3710 | variable | 4 | – |
| `BED_FIX_COST` | 3710 | variable | 7 | – |
| `frameK` | 3711 | function | 2 | yes |
| `frameR` | 3711 | function | 5 | yes |
| `shakeBed` | 3712 | function | 3 | yes |
| `breakBed` | 3746 | function | 2 | yes |
| `repairBed` | 3762 | function | 3 | yes |
| `payRepair` | 3768 | function | 1 | yes |
| `shakeTick` | 3772 | function | 1 | yes |
| `shakeKey` | 3778 | variable | 2 | – |
| `updateShakeUI` | 3779 | function | 4 | yes |
| `PCFG` | 3809 | variable | 54 | – |
| `PENALTIES` | 3834 | variable | 12 | – |
| `PEN_IDS` | 3834 | variable | 8 | – |
| `addPenalty` | 3835 | function | 12 | yes |
| `PEN` | 3840 | variable | 47 | – |
| `penFresh` | 3841 | function | 2 | yes |
| `penLoad` | 3843 | function | 2 | yes |
| `penLevelUp` | 3854 | function | 1 | yes |
| `stepOf` | 3858 | function | 3 | yes |
| `penLv` | 3859 | function | 3 | yes |
| `penOpen` | 3860 | function | 6 | yes |
| `penLow` | 3861 | function | 5 | yes |
| `penOn` | 3862 | function | 13 | yes |
| `penFrozen` | 3863 | function | 1 | yes |
| `penGapOK` | 3864 | function | 1 | yes |
| `penAllowed` | 3866 | function | 4 | yes |
| `isBurning` | 3867 | function | 1 | no |
| `isPinned` | 3867 | function | 1 | yes |
| `isHeld` | 3867 | function | 1 | no |
| `hotCoins` | 3868 | function | 1 | no |
| `coinMat` | 3869 | function | 9 | yes |
| `coinWorth` | 3870 | function | 3 | yes |
| `penRoll` | 3873 | function | 2 | yes |
| `penElemPick` | 3884 | function | 1 | yes |
| `penDz` | 3890 | function | 1 | yes |
| `penHot` | 3891 | function | 10 | yes |
| `penDrop` | 3893 | function | 1 | yes |
| `penClearQueue` | 3899 | function | 2 | yes |
| `penStart` | 3906 | function | 7 | yes |
| `penEnd` | 3919 | function | 24 | yes |
| `penDestroy` | 3921 | function | 6 | yes |
| `penPay` | 3929 | function | 2 | yes |
| `penBeat` | 3930 | function | 13 | yes |
| `penLand` | 3937 | function | 8 | yes |
| `penTick` | 3944 | function | 1 | yes |
| `penShake` | 3957 | function | 1 | yes |
| `penWater` | 3958 | function | 6 | yes |
| `penTap` | 3959 | function | 3 | yes |
| `penReset` | 3960 | function | 1 | yes |
| `squeak` | 3964 | function | 4 | yes |
| `hotOK` | 3969 | function | 3 | yes |
| `hotLight` | 3970 | function | 3 | yes |
| `toAsh` | 3975 | function | 1 | no |
| `douse` | 3981 | function | 9 | yes |
| `mouse` | 4029 | variable | 13 | – |
| `thiefTarget` | 4030 | function | 2 | yes |
| `thiefDrop` | 4038 | function | 3 | yes |
| `thiefHold` | 4043 | function | 3 | yes |
| `TAGS` | 4112 | variable | 7 | – |
| `tagSet` | 4113 | function | 1 | yes |
| `taxCollect` | 4124 | function | 1 | yes |
| `fakeCollect` | 4135 | function | 1 | yes |
| `unpin` | 4141 | function | 6 | yes |
| `gumBlob` | 4169 | variable | 6 | – |
| `gumLine` | 4169 | variable | 9 | – |
| `GUM_N` | 4170 | variable | 2 | – |
| `buildPen` | 4171 | function | 1 | yes |
| `penA` | 4192 | variable | 13 | – |
| `penB` | 4192 | variable | 7 | – |
| `penDraw` | 4193 | function | 1 | yes |
| `penBeatN` | 4231 | function | 4 | yes |
| `PET_HINT` | 4237 | variable | 2 | – |
| `DOGC` | 4238 | variable | 3 | – |
| `DOGD` | 4238 | variable | 3 | – |
| `CATD` | 4238 | variable | 3 | – |
| `petFaceTex` | 4239 | function | 1 | yes |
| `petTopTex` | 4259 | function | 1 | yes |
| `petHead` | 4267 | function | 2 | yes |
| `petMesh` | 4272 | function | 1 | yes |
| `petInit` | 4303 | function | 1 | yes |
| `petGround` | 4309 | function | 3 | yes |
| `catJump` | 4310 | function | 7 | yes |
| `petTick` | 4329 | function | 1 | yes |
| `petDraw` | 4363 | function | 1 | yes |
| `spinQ` | 4374 | variable | 4 | – |
| `spinning` | 4374 | variable | 3 | – |
| `shower` | 4374 | variable | 18 | – |
| `showerT` | 4374 | variable | 3 | – |
| `REELS` | 4376 | variable | 5 | – |
| `slotMsg` | 4377 | function | 6 | yes |
| `queueSpin` | 4380 | function | 4 | yes |
| `spin` | 4381 | function | 2 | yes |
| `finishSpin` | 4405 | function | 2 | yes |
| `spawnPrizeTop` | 4421 | function | 5 | yes |
| `regenAcc` | 4430 | variable | 5 | – |
| `hudKey` | 4430 | variable | 14 | – |
| `whoKey` | 4430 | variable | 4 | – |
| `buffKey` | 4430 | variable | 4 | – |
| `updateHud` | 4431 | function | 22 | yes |
| `sheetKind` | 4480 | variable | 14 | – |
| `resetArmed` | 4480 | variable | 2 | – |
| `sheetOpener` | 4480 | variable | 4 | – |
| `openSheet` | 4481 | function | 6 | yes |
| `closeSheet` | 4485 | function | 5 | yes |
| `renderSheet` | 4486 | function | 14 | yes |
| `updateMsButtons` | 4560 | function | 2 | yes |
| `sleeperSvg` | 4571 | function | 4 | yes |
| `updateUpButtons` | 4593 | function | 3 | yes |
| `loginOpen` | 4606 | variable | 3 | – |
| `signedIn` | 4607 | function | 4 | yes |
| `setLab` | 4608 | function | 7 | yes |
| `ray` | 4659 | variable | 2 | – |
| `plane` | 4659 | variable | 1 | – |
| `hit` | 4659 | variable | 2 | – |
| `tapX` | 4661 | function | 2 | yes |
| `holdId` | 4666 | variable | 5 | – |
| `holdX` | 4666 | variable | 4 | – |
| `holdTO` | 4666 | variable | 2 | – |
| `holdIV` | 4666 | variable | 2 | – |
| `holdStop` | 4667 | function | 2 | yes |
| `SMAT` | 4695 | variable | 6 | – |
| `MATS` | 4705 | variable | 6 | – |
| `sndSeed` | 4724 | variable | 3 | – |
| `srnd` | 4725 | function | 6 | yes |
| `SND_EV` | 4726 | variable | 1 | – |
| `SND_NV` | 4726 | variable | 2 | – |
| `SND_CD` | 4726 | variable | 1 | – |
| `SND_LADDER` | 4726 | variable | 1 | – |
| `sndBake` | 4728 | function | 1 | yes |
| `sndLayers` | 4760 | function | 1 | yes |
| `SND` | 4777 | variable | 50 | – |
| `sndBody` | 4840 | variable | 3 | – |
| `coinHit` | 4841 | function | 1 | yes |
| `MUTE_KEY` | 4861 | variable | 3 | – |
| `muted` | 4862 | variable | 14 | – |
| `AC` | 4869 | variable | 130 | – |
| `master` | 4869 | variable | 10 | – |
| `coinBus` | 4869 | variable | 5 | – |
| `panBus` | 4869 | variable | 5 | – |
| `audio` | 4870 | function | 83 | yes |
| `SND_TRIM` | 4880 | variable | 1 | – |
| `sndBus` | 4881 | function | 1 | yes |
| `tone` | 4896 | function | 87 | yes |
| `sfx` | 4902 | variable | 3 | – |
| `muteIcon` | 4906 | function | 3 | yes |
| `aimRing` | 4911 | variable | 12 | – |
| `aimT` | 4911 | variable | 3 | – |
| `aim` | 4912 | function | 3 | yes |
| `payAcc` | 4921 | variable | 7 | – |
| `payShown` | 4921 | variable | 7 | – |
| `payUntil` | 4921 | variable | 3 | – |
| `payN` | 4921 | variable | 3 | – |
| `recent` | 4921 | variable | 5 | – |
| `shakeAmp` | 4921 | variable | 7 | – |
| `lastFeelT` | 4921 | variable | 2 | – |
| `shakeScreen` | 4922 | function | 48 | yes |
| `FEEL` | 4923 | variable | 34 | – |
| `TUT_KEY` | 4962 | variable | 3 | – |
| `tutSeen` | 4963 | function | 2 | yes |
| `TUTOR` | 4964 | variable | 58 | – |
| `TUT_STEPS` | 4965 | variable | 3 | – |
| `showTitle` | 5004 | function | 3 | yes |
| `hideTitle` | 5011 | function | 2 | yes |
| `AUTO` | 5019 | variable | 37 | – |
| `autoStop` | 5020 | function | 8 | yes |
| `autoTouch` | 5026 | function | 6 | yes |
| `autoFrame` | 5027 | function | 2 | yes |
| `autoArm` | 5039 | function | 2 | yes |
| `clearBoard` | 5054 | function | 1 | yes |
| `fillBoard` | 5062 | function | 2 | yes |
| `ripe` | 5082 | variable | 3 | – |
| `tips` | 5082 | variable | 6 | – |
| `ripeTip` | 5083 | function | 1 | yes |
| `tipStep` | 5089 | function | 1 | yes |
| `last` | 5099 | variable | 4 | – |
| `saveAcc` | 5099 | variable | 3 | – |
| `hudAcc` | 5099 | variable | 3 | – |
| `tick` | 5101 | function | 2 | yes |
| `axis` | 5184 | variable | 4 | – |
| `draw` | 5185 | function | 2 | yes |
| `monZAt` | 5265 | variable | 2 | – |
| `perf` | 5265 | variable | 4 | – |
| `awakeN` | 5271 | variable | 4 | – |
| `ADAPT` | 5272 | variable | 19 | – |
| `p95` | 5273 | function | 2 | no |
| `setLimit` | 5274 | function | 5 | yes |
| `adaptLimit` | 5280 | function | 1 | yes |
| `frame` | 5291 | function | 2 | yes |
| `start` | 5305 | function | 3 | yes |
| `JCFG` | 5398 | variable | 5 | – |
| `J` | 5423 | variable | 24 | – |
| `WCFG` | 5750 | variable | 3 | – |
| `WTYPE` | 5759 | variable | 24 | – |
| `WORDER` | 5770 | variable | 1 | – |
| `WIDS` | 5770 | variable | 1 | – |
| `WICON` | 5771 | variable | 1 | – |
| `WX` | 5776 | variable | 16 | – |
| `GOALS_CFG` | 5905 | variable | 3 | – |
| `GOALS_STEP_NAME` | 5920 | variable | 1 | – |
| `GOALS_TPL` | 5921 | variable | 5 | – |
| `goalsFresh` | 5941 | function | 3 | yes |
| `GOALS` | 5942 | variable | 25 | – |
| `DAILY_CFG` | 6164 | variable | 1 | – |
| `DAILY` | 6198 | variable | 8 | – |
| `SHARE` | 6411 | variable | 14 | – |
| `BCFG` | 6658 | variable | 89 | – |
| `bN` | 6679 | function | 18 | yes |
| `bBus` | 6734 | variable | 12 | – |
| `bRumble` | 6734 | variable | 0 | – |
| `bVoice` | 6734 | variable | 4 | – |
| `bAudio` | 6735 | function | 15 | yes |
| `bSlot` | 6740 | function | 2 | yes |
| `bTone` | 6741 | function | 26 | yes |
| `bNoise` | 6747 | function | 6 | yes |
| `BS` | 6753 | variable | 23 | – |
| `bBuzz` | 6774 | function | 3 | yes |
| `NK` | 6777 | variable | 32 | – |
| `RAIN` | 6778 | variable | 15 | – |
| `BST` | 6779 | variable | 24 | – |
| `bMesh` | 6780 | variable | 13 | – |
| `bFree` | 6781 | function | 4 | yes |
| `bGone` | 6782 | function | 3 | yes |
| `bKill` | 6783 | function | 3 | yes |
| `bStill` | 6784 | function | 5 | yes |
| `bMark` | 6785 | function | 6 | yes |
| `bTint` | 6786 | function | 1 | yes |
| `bXY` | 6787 | function | 2 | yes |
| `bPenOf` | 6788 | function | 0 | no |
| `bGate` | 6790 | function | 3 | no |
| `bRound` | 6792 | function | 2 | yes |
| `bBlock` | 6794 | function | 1 | yes |
| `bLoot` | 6799 | function | 1 | no |
| `bDefuse` | 6831 | function | 1 | yes |
| `bDetonate` | 6839 | function | 1 | no |
| `bToss` | 6916 | function | 1 | yes |
| `bUz` | 6920 | function | 15 | yes |
| `bBeam` | 6921 | function | 1 | yes |
| `bDropHeld` | 6937 | function | 3 | no |
| `bLoose` | 6938 | function | 3 | yes |
| `bUfoDown` | 6939 | function | 3 | yes |
| `bZap` | 6952 | function | 2 | yes |
| `bOver` | 6997 | function | 2 | yes |
| `MOTHS` | 7000 | variable | 8 | – |
| `bHoley` | 7028 | function | 1 | yes |
| `bTick` | 7055 | function | 1 | yes |
| `bFoldZ` | 7069 | function | 2 | no |
| `bReset` | 7070 | function | 1 | yes |
| `bBuild` | 7075 | function | 1 | yes |
| `bCol` | 7121 | variable | 4 | – |
| `bAcc` | 7121 | variable | 5 | – |
| `bCloud` | 7122 | function | 1 | no |
| `bDraw` | 7140 | function | 1 | yes |
| `BDBG` | 7183 | variable | 1 | – |
| `CCFG` | 7191 | variable | 38 | – |
| `cN` | 7213 | function | 35 | yes |
| `cRoom` | 7213 | function | 3 | yes |
| `C10` | 7214 | variable | 4 | – |
| `cPair` | 7215 | function | 4 | yes |
| `C_OLD` | 7216 | variable | 1 | – |
| `CMK` | 7217 | variable | 9 | – |
| `CEV` | 7217 | variable | 7 | – |
| `CST` | 7217 | variable | 39 | – |
| `CROCK` | 7220 | variable | 13 | – |
| `cV` | 7234 | variable | 4 | – |
| `cNz` | 7234 | function | 31 | yes |
| `cTn` | 7234 | function | 32 | yes |
| `CS` | 7235 | variable | 26 | – |
| `cWake` | 7260 | function | 15 | yes |
| `cOK` | 7261 | function | 14 | yes |
| `cTake` | 7262 | function | 2 | yes |
| `cSl` | 7263 | function | 7 | yes |
| `cPay` | 7264 | function | 3 | yes |
| `cFreeze` | 7265 | function | 4 | yes |
| `cThaw` | 7270 | function | 5 | yes |
| `cFreezeNear` | 7271 | function | 6 | yes |
| `cMark` | 7280 | function | 3 | yes |
| `cMarkAt` | 7288 | function | 1 | yes |
| `cFire` | 7295 | function | 2 | yes |
| `cFound` | 7309 | function | 1 | yes |
| `elIce` | 7319 | function | 1 | yes |
| `CPR` | 7331 | variable | 6 | – |
| `cProp` | 7332 | function | 30 | yes |
| `cFly` | 7336 | function | 3 | yes |
| `cSpike` | 7338 | function | 3 | yes |
| `cBob` | 7339 | function | 7 | yes |
| `cPropDraw` | 7340 | function | 1 | yes |
| `cStart` | 7351 | function | 2 | yes |
| `cEnd` | 7359 | function | 2 | yes |
| `cRelease` | 7360 | function | 3 | yes |
| `CDEF` | 7362 | variable | 5 | – |
| `cThawAll` | 7571 | function | 1 | yes |
| `cRock` | 7574 | function | 1 | yes |
| `cRockOff` | 7581 | function | 4 | yes |
| `cTick` | 7588 | function | 1 | yes |
| `cReset` | 7594 | function | 2 | yes |
| `cEnd2` | 7595 | function | 1 | yes |
| `cTint` | 7596 | function | 1 | yes |
| `cTrail` | 7597 | function | 1 | yes |
| `cBuff` | 7598 | function | 1 | yes |
| `COLD` | 7602 | variable | 18 | – |
| `cOldDraw` | 7603 | function | 1 | yes |
| `cOldLeak` | 7626 | function | 1 | yes |
| `cOldFire` | 7634 | function | 1 | yes |
| `cOldMud` | 7649 | function | 1 | yes |
| `cOldSheen` | 7662 | function | 1 | yes |
| `cMesh` | 7665 | variable | 14 | – |
| `cBuild` | 7666 | function | 1 | yes |
| `cDraw` | 7740 | function | 1 | yes |
| `cDexPage` | 7760 | function | 1 | yes |
| `CDBG` | 7785 | variable | 1 | – |
| `XCFG` | 7798 | variable | 97 | – |
| `XKIND` | 7851 | variable | 44 | – |
| `XKINDS` | 7851 | variable | 4 | – |
| `XIDS` | 7851 | variable | 4 | – |
| `XQ_RED` | 7852 | variable | 12 | – |
| `XQ_WOOD` | 7852 | variable | 7 | – |
| `XQ_DARK` | 7852 | variable | 7 | – |
| `xcId` | 7853 | function | 8 | yes |
| `xcFace` | 7869 | function | 14 | yes |
| `xcToy` | 7874 | function | 6 | yes |
| `xcFS` | 7875 | function | 15 | yes |
| `XACTS` | 7889 | variable | 1 | – |
| `xcFresh` | 7890 | function | 3 | yes |
| `xcLoad` | 7891 | function | 2 | yes |
| `xcAct` | 7900 | function | 13 | yes |
| `xcX` | 7903 | function | 31 | yes |
| `xcZ` | 7903 | function | 41 | yes |
| `xcCol` | 7904 | function | 10 | yes |
| `xcRow` | 7904 | function | 9 | yes |
| `X_SLIDE` | 7905 | variable | 26 | – |
| `X_HOP` | 7905 | variable | 23 | – |
| `X_WAIT` | 7905 | variable | 14 | – |
| `X_STROKE` | 7905 | variable | 5 | – |
| `X_SHOT` | 7905 | variable | 15 | – |
| `X_TOPPLE` | 7905 | variable | 5 | – |
| `X_BLOW` | 7905 | variable | 4 | – |
| `X_SPIN` | 7905 | variable | 4 | – |
| `X_SIT` | 7905 | variable | 7 | – |
| `EV_KICK` | 7906 | variable | 15 | – |
| `EV_CHECK` | 7906 | variable | 12 | – |
| `EV_HALF` | 7906 | variable | 2 | – |
| `EV_OFF` | 7906 | variable | 6 | – |
| `EV_PROMO` | 7906 | variable | 2 | – |
| `EV_CROSS` | 7906 | variable | 2 | – |
| `EV_BOOM` | 7906 | variable | 3 | – |
| `EV_SWEEP` | 7906 | variable | 6 | – |
| `XA` | 7907 | variable | 20 | – |
| `XC` | 7912 | variable | 83 | – |
| `XR` | 7914 | variable | 50 | – |
| `XL` | 7915 | variable | 6 | – |
| `XW` | 7915 | variable | 3 | – |
| `XD_N` | 7917 | variable | 6 | – |
| `XD` | 7917 | variable | 68 | – |
| `xcN` | 7918 | function | 8 | yes |
| `xcRookish` | 7919 | function | 0 | no |
| `xcPiece` | 7921 | function | 9 | yes |
| `xcSlBox` | 7922 | function | 13 | yes |
| `XT` | 7925 | variable | 34 | – |
| `XSTK` | 7926 | variable | 2 | – |
| `xcStacks` | 7927 | function | 7 | yes |
| `xcTallAt` | 7946 | function | 5 | yes |
| `xcNextTall` | 7958 | function | 5 | yes |
| `xcRay` | 7972 | function | 7 | yes |
| `xcFreeRow` | 7985 | function | 2 | yes |
| `xcPay` | 7988 | function | 7 | yes |
| `xcName` | 7994 | function | 8 | yes |
| `XTELL` | 7995 | variable | 1 | – |
| `xcIntro` | 8001 | function | 1 | yes |
| `xcCheck` | 8007 | function | 3 | yes |
| `xcMate` | 8021 | function | 1 | yes |
| `xcEat` | 8029 | function | 2 | yes |
| `xcEatNear` | 8038 | function | 2 | yes |
| `xcClear` | 8052 | function | 3 | yes |
| `xcShove` | 8062 | function | 2 | yes |
| `xcBounce` | 8072 | function | 2 | yes |
| `xcBox` | 8079 | function | 1 | yes |
| `xcBody` | 8082 | function | 6 | yes |
| `xcPt` | 8089 | function | 55 | yes |
| `xcLeg` | 8091 | function | 6 | yes |
| `xcCoinsIn` | 8095 | function | 4 | yes |
| `xcMarch` | 8097 | function | 4 | yes |
| `XK` | 8132 | variable | 5 | – |
| `xcWalk` | 8287 | function | 2 | yes |
| `xcLine` | 8301 | function | 2 | yes |
| `xcSweep` | 8310 | function | 1 | yes |
| `xcStar` | 8321 | function | 1 | yes |
| `xcBlow` | 8335 | function | 1 | yes |
| `xcFaceOff` | 8350 | function | 1 | yes |
| `xcFaceHit` | 8364 | function | 1 | yes |
| `xcPartner` | 8379 | function | 2 | yes |
| `xcCombo` | 8389 | function | 1 | yes |
| `xcStackUse` | 8421 | function | 3 | yes |
| `xcStackHit` | 8426 | function | 3 | yes |
| `xcStackMark` | 8442 | function | 1 | yes |
| `xcTower` | 8448 | function | 3 | yes |
| `xcBlockOff` | 8481 | function | 3 | yes |
| `xcDebris` | 8486 | function | 1 | yes |
| `xcDebrisEnd` | 8500 | function | 2 | yes |
| `xcFree` | 8509 | function | 3 | yes |
| `xcSkin` | 8510 | function | 2 | yes |
| `xcStart` | 8516 | function | 6 | yes |
| `xcOff` | 8526 | function | 6 | yes |
| `xcEnd` | 8527 | function | 3 | yes |
| `xcTell` | 8529 | function | 5 | yes |
| `xcArrows` | 8547 | function | 4 | yes |
| `xcPuff` | 8548 | function | 7 | yes |
| `xcDust` | 8550 | function | 13 | yes |
| `xcStars` | 8551 | function | 14 | yes |
| `xcConfetti` | 8552 | function | 7 | yes |
| `xcImpact` | 8554 | function | 8 | yes |
| `xcBang` | 8559 | function | 13 | yes |
| `xcTrail` | 8561 | function | 1 | yes |
| `xcKickStart` | 8576 | function | 1 | yes |
| `xcArrive` | 8589 | function | 1 | yes |
| `xcGo` | 8618 | function | 1 | yes |
| `xcTick` | 8660 | function | 1 | yes |
| `xcHasCheck` | 8718 | function | 1 | yes |
| `xcReset` | 8719 | function | 3 | yes |
| `xcShake` | 8725 | function | 1 | yes |
| `xcDrop` | 8735 | function | 1 | yes |
| `xcLand` | 8749 | function | 20 | yes |
| `xcOpen` | 8758 | function | 6 | yes |
| `XPAIR` | 8759 | variable | 1 | – |
| `xcRoll` | 8760 | function | 2 | yes |
| `xcQueue` | 8793 | function | 1 | yes |
| `XS` | 8806 | variable | 38 | – |
| `XGEO` | 8837 | variable | 15 | – |
| `XM` | 8837 | variable | 13 | – |
| `XSEG` | 8837 | variable | 3 | – |
| `XCOL` | 8837 | variable | 24 | – |
| `XB` | 8837 | variable | 6 | – |
| `XUV` | 8838 | variable | 3 | – |
| `xcGeo` | 8839 | function | 13 | yes |
| `xcBuild` | 8852 | function | 1 | yes |
| `xcDraw` | 8965 | function | 1 | yes |
| `xcGoalOK` | 9021 | function | 5 | yes |
| `xcGoalGift` | 9022 | function | 1 | no |
| `XDBG` | 9026 | variable | 1 | – |
| `ECFG` | 9056 | variable | 98 | – |
| `EQ_SLOTS` | 9084 | variable | 22 | – |
| `EQ_ITEMS` | 9093 | variable | 23 | – |
| `EQ_IDS` | 9120 | variable | 8 | – |
| `eqSlot` | 9120 | function | 1 | yes |
| `eqOf` | 9120 | function | 8 | yes |
| `eqNum` | 9121 | function | 2 | yes |
| `eqC` | 9124 | function | 13 | yes |
| `EQ_POCKET` | 9125 | variable | 3 | – |
| `EQ_QUILT` | 9125 | variable | 5 | – |
| `EQ_WOOD` | 9125 | variable | 3 | – |
| `EQ_ART` | 9126 | variable | 2 | – |
| `eqSvg` | 9158 | function | 16 | yes |
| `eqPaint` | 9160 | function | 3 | yes |
| `EQ` | 9167 | variable | 83 | – |
| `eqFresh` | 9170 | function | 3 | yes |
| `eqOpenAt` | 9171 | function | 12 | yes |
| `eqOpenN` | 9172 | function | 4 | yes |
| `eqStashOK` | 9173 | function | 3 | yes |
| `eqLoad` | 9175 | function | 2 | yes |
| `eqSync` | 9194 | function | 9 | yes |
| `eqOn` | 9195 | function | 82 | yes |
| `eqIn` | 9196 | function | 9 | yes |
| `eqPick` | 9197 | function | 6 | yes |
| `eqRegenK` | 9200 | function | 1 | yes |
| `eqValueK` | 9201 | function | 1 | yes |
| `eqFzNeed` | 9202 | function | 4 | yes |
| `eqFzSec` | 9203 | function | 3 | yes |
| `eqBedMax` | 9204 | function | 4 | yes |
| `eqBedRate` | 9205 | function | 1 | yes |
| `eqBed` | 9206 | function | 9 | yes |
| `eqShakeCost` | 9207 | function | 1 | yes |
| `eqHalf` | 9208 | function | 2 | yes |
| `eqShakePush` | 9209 | function | 1 | yes |
| `eqSpring` | 9210 | function | 2 | yes |
| `eqComboSec` | 9211 | function | 1 | yes |
| `eqComboK` | 9212 | function | 1 | yes |
| `eqLastK` | 9213 | function | 3 | yes |
| `eqFireR` | 9214 | function | 3 | yes |
| `eqSpreadK` | 9215 | function | 1 | yes |
| `eqWaterR` | 9216 | function | 3 | yes |
| `eqColdK` | 9217 | function | 1 | yes |
| `eqMothK` | 9218 | function | 1 | yes |
| `eqNukeSec` | 9219 | function | 1 | yes |
| `eqPace` | 9220 | function | 1 | no |
| `eqLuckW` | 9221 | function | 1 | yes |
| `eqSlot2` | 9222 | function | 2 | yes |
| `eqWarn` | 9223 | function | 2 | yes |
| `eqElemP` | 9224 | function | 1 | yes |
| `eqElemPity` | 9225 | function | 1 | yes |
| `eqFollow` | 9226 | function | 1 | yes |
| `eqRareK` | 9227 | function | 1 | yes |
| `eqSpecial` | 9228 | function | 1 | yes |
| `eqRestK` | 9229 | function | 2 | yes |
| `eqPet` | 9230 | function | 4 | yes |
| `eqPrizeEvery` | 9231 | function | 1 | yes |
| `eqPrizeV` | 9232 | function | 1 | yes |
| `eqCatK` | 9233 | function | 1 | yes |
| `eqDogK` | 9234 | function | 1 | yes |
| `eqToss` | 9235 | function | 1 | yes |
| `eqPrizePick` | 9236 | function | 1 | yes |
| `eqQN` | 9238 | function | 2 | yes |
| `eqSee` | 9239 | function | 7 | yes |
| `EQ_WIDE` | 9241 | variable | 3 | – |
| `eqCfg` | 9242 | function | 1 | yes |
| `eqFire` | 9250 | function | 16 | yes |
| `eqBuff` | 9254 | function | 1 | yes |
| `eqStroke` | 9258 | function | 1 | yes |
| `eqAmp` | 9264 | function | 1 | yes |
| `eqSpd` | 9265 | function | 1 | yes |
| `eqDrop` | 9267 | function | 1 | yes |
| `eqPuff` | 9276 | function | 1 | yes |
| `eqBank` | 9283 | function | 1 | yes |
| `eqBankPay` | 9284 | function | 2 | no |
| `eqPenStart` | 9290 | function | 1 | yes |
| `eqPenEnd` | 9291 | function | 1 | yes |
| `eqBeatN` | 9295 | function | 1 | yes |
| `eqShakeOut` | 9296 | function | 1 | yes |
| `eqSide` | 9307 | function | 2 | no |
| `eqDouse` | 9308 | function | 1 | yes |
| `eqBoom` | 9309 | function | 1 | no |
| `eqRested` | 9311 | function | 1 | yes |
| `eqGotPrize` | 9312 | function | 1 | yes |
| `eqTick` | 9315 | function | 1 | yes |
| `eqCheck` | 9345 | function | 2 | yes |
| `eqGrant` | 9355 | function | 3 | yes |
| `eqPushed` | 9362 | function | 2 | yes |
| `eqSleeper` | 9375 | function | 1 | yes |
| `eqPut` | 9381 | function | 4 | yes |
| `eqWear` | 9382 | function | 3 | yes |
| `eqBuy` | 9389 | function | 3 | yes |
| `eqPocket` | 9398 | function | 4 | yes |
| `eqPocketTap` | 9405 | function | 2 | yes |
| `eqLocked` | 9423 | function | 3 | yes |
| `eqQueue` | 9425 | function | 1 | yes |
| `eqBtn` | 9436 | function | 9 | yes |
| `eqStars` | 9446 | function | 2 | yes |
| `eqCard` | 9447 | function | 1 | yes |
| `eqSheet` | 9459 | function | 1 | yes |
| `eqOpened` | 9485 | function | 1 | yes |
| `eqScroll` | 9488 | function | 2 | yes |
| `eqBtns` | 9490 | function | 1 | yes |
| `eqWorn` | 9502 | function | 2 | yes |
| `eqPhoto` | 9505 | function | 1 | yes |
| `eqBrag` | 9516 | function | 1 | yes |
| `EQM` | 9529 | variable | 11 | – |
| `EQ_TINT` | 9530 | variable | 1 | – |
| `eqBuild` | 9531 | function | 1 | yes |
| `eqCloth` | 9554 | function | 1 | yes |
| `eqDress` | 9567 | function | 1 | yes |
| `eqHop` | 9574 | function | 4 | yes |
| `eqDraw` | 9575 | function | 1 | yes |
| `eqShow` | 9598 | function | 5 | yes |
| `EQDBG` | 9602 | variable | 1 | – |
| `PCF` | 9619 | variable | 1 | – |
| `PF` | 9632 | variable | 19 | – |
| `perfPhysics` | 9765 | function | 1 | yes |
| `perfOI` | 9977 | variable | 4 | – |
| `perfOutlineI` | 9978 | function | 1 | yes |
| `PFACE` | 9981 | variable | 9 | – |
| `perfFaceDraw` | 9982 | function | 1 | yes |
| `perfFace` | 9987 | function | 2 | yes |
| `perfFaceReset` | 10000 | function | 1 | yes |
| `perfWarm` | 10004 | function | 1 | yes |
| `perfStart` | 10019 | function | 2 | yes |
| `PSET` | 10031 | variable | 58 | – |
| `perfArm` | 10040 | function | 1 | yes |
| `perfSettle` | 10051 | function | 1 | yes |
| `perfGuard` | 10083 | function | 1 | yes |
| `perfQuiet` | 10094 | function | 3 | yes |

## CSS classes (count of the name in HTML and JS)

| class | uses |
|---|---|
| `stage` | 45 |
| `app` | 2 |
| `stitch` | 17 |
| `thin` | 3 |
| `quilt` | 16 |
| `ink` | 16 |
| `icon` | 57 |
| `ownbar` | 2 |
| `sn-on` | 1 |
| `mute` | 6 |
| `top` | 81 |
| `purse` | 7 |
| `label-row` | 1 |
| `label` | 9 |
| `q-label` | 4 |
| `chip` | 20 |
| `regen` | 12 |
| `coins` | 220 |
| `queue` | 13 |
| `q-col` | 2 |
| `q1` | 1 |
| `q-more` | 2 |
| `q2` | 4 |
| `qpop` | 5 |
| `t-rare` | 0 as a literal; built from strings |
| `t-epic` | 0 as a literal; built from strings |
| `t-curse` | 0 as a literal; built from strings |
| `t-bad` | 0 as a literal; built from strings |
| `t-hot` | 1 |
| `t-elem` | 0 as a literal; built from strings |
| `loud` | 6 |
| `shift` | 16 |
| `reveal` | 1 |
| `band` | 14 |
| `tut` | 2 |
| `lift` | 22 |
| `has` | 28 |
| `band-idle` | 1 |
| `coach` | 5 |
| `who` | 16 |
| `fz` | 129 |
| `fz-bar` | 1 |
| `on` | 310 |
| `band-msg` | 2 |
| `b-ico` | 1 |
| `b-txt` | 1 |
| `good` | 51 |
| `warn` | 34 |
| `big` | 91 |
| `noico` | 1 |
| `bad` | 56 |
| `reels` | 1 |
| `reel` | 3 |
| `hit` | 47 |
| `rattle` | 2 |
| `b` | 1077 |
| `tut-hi` | 1 |
| `stage-wrap` | 1 |
| `lab` | 118 |
| `frenzy` | 13 |
| `wash` | 36 |
| `flash` | 36 |
| `talk` | 28 |
| `pop` | 49 |
| `fail` | 1 |
| `pips` | 5 |
| `tray` | 3 |
| `buffs` | 3 |
| `more` | 6 |
| `gain` | 26 |
| `combo` | 27 |
| `hot` | 77 |
| `bump` | 19 |
| `pay` | 21 |
| `bottom` | 7 |
| `dot` | 96 |
| `shake` | 38 |
| `bar` | 11 |
| `danger` | 1 |
| `broke` | 31 |
| `sheet` | 48 |
| `sheet-body` | 1 |
| `sheet-head` | 1 |
| `sheet-scroll` | 2 |
| `list` | 34 |
| `row` | 19 |
| `badge` | 11 |
| `info` | 51 |
| `buy` | 13 |
| `sec` | 144 |
| `grid` | 6 |
| `card` | 32 |
| `art` | 21 |
| `off` | 48 |
| `stat` | 21 |
| `tabs` | 7 |
| `tag` | 40 |
| `rare` | 38 |
| `epic` | 18 |
| `curse` | 12 |
| `elem` | 25 |
| `j-fx` | 1 |
| `j-glow` | 3 |
| `j-sum` | 1 |
| `x2` | 3 |
| `j-pop` | 3 |
| `s` | 1024 |
| `j-ban` | 2 |
| `j-card` | 3 |
| `t1` | 6 |
| `t2` | 7 |
| `t3` | 0 as a literal; built from strings |
| `stamp` | 9 |
| `j-d` | 1 |
| `j-f2` | 0 as a literal; built from strings |
| `j-f3` | 0 as a literal; built from strings |
| `j-f4` | 0 as a literal; built from strings |
| `j-near` | 1 |
| `g-bar` | 3 |
| `j-miss` | 2 |
| `j-slow` | 4 |
| `j-idle` | 1 |
| `wx-chip` | 1 |
| `wx-title` | 1 |
| `gust` | 9 |
| `wx-pop` | 1 |
| `ctri` | 1 |
| `ch` | 43 |
| `cc` | 7 |
| `cnote` | 1 |
| `mile` | 4 |
| `prog` | 5 |
| `go` | 57 |
| `foot` | 4 |
| `lab-row` | 3 |
| `switch` | 4 |
| `track` | 2 |
| `knob` | 2 |
| `eye-on` | 1 |
| `eye-off` | 1 |
| `title` | 30 |
| `title-card` | 4 |
| `hero` | 1 |
| `sub` | 30 |
| `big-btn` | 2 |
| `main` | 8 |
| `title-row` | 1 |
| `cd-clip` | 2 |
| `cd-fill` | 4 |
| `cd-t` | 2 |
| `cd-hint` | 1 |
| `g-on` | 2 |
| `g-row` | 1 |
| `g-who` | 2 |
| `g-t` | 2 |
| `g-in` | 2 |
| `g-n` | 3 |
| `g-dots` | 3 |
| `cur` | 42 |
| `g-chest` | 1 |
| `g-panel` | 1 |
| `g-step` | 1 |
| `done` | 53 |
| `g-note` | 1 |
| `shr` | 3 |
| `shr-btn` | 1 |
| `dly-box` | 1 |
| `dly-note` | 1 |
| `dly-row` | 3 |
| `dly-armed` | 2 |
| `dly-msg` | 1 |
| `shr-view` | 1 |
| `shr-box` | 1 |
| `shr-row` | 1 |
| `t-xq` | 0 as a literal; built from strings |
| `t-chess` | 0 as a literal; built from strings |
| `xc-r` | 1 |
| `xc-b` | 1 |
| `xc-t` | 1 |
| `xq` | 28 |
| `chess` | 7 |
| `eq-dots` | 1 |
| `op` | 24 |
| `eq-chip` | 1 |
| `eq-call` | 1 |
| `eq-i` | 1 |
| `eq-bed` | 3 |
| `eq-six` | 2 |
| `ex` | 21 |
| `eq-next` | 2 |
| `eq-slot` | 1 |
| `eq-tag` | 2 |
| `eq-lock` | 1 |
| `eq-cards` | 1 |
| `eq-card` | 1 |
| `no` | 4 |
| `c` | 1134 |
| `w` | 368 |
| `eq-pk` | 1 |
| `full` | 7 |
| `dim` | 3 |
| `eq-peek` | 1 |
| `eq-lk` | 1 |
| `eq-q4` | 1 |
| `eq-dark` | 1 |
| `eq-half` | 2 |
| `eq-show` | 1 |
| `pf-pre` | 5 |

## Keyframes

| name | uses |
|---|---|
| `qfirst` | 1 |
| `qshift` | 1 |
| `qin` | 1 |
| `reveal` | 4 |
| `fzpulse` | 1 |
| `bandin` | 3 |
| `bandpop` | 1 |
| `jelly` | 41 |
| `tuthi` | 1 |
| `rise` | 13 |
| `wob` | 8 |
| `up` | 96 |
| `jflame` | 1 |
| `jnear` | 1 |
| `jmiss` | 1 |
| `jidle` | 1 |
| `sewin` | 1 |
| `gslide` | 1 |
| `gpulse` | 1 |
| `eqcall` | 1 |
| `eqin` | 1 |

## HTML ids

| id | uses besides its own attribute |
|---|---|
| `app` | 2 |
| `mute` | 7 |
| `labChip` | 1 |
| `regen` | 12 |
| `coins` | 226 |
| `queue` | 20 |
| `qpop` | 9 |
| `band` | 38 |
| `bandIdle` | 1 |
| `who` | 19 |
| `gRow` | 3 |
| `fz` | 134 |
| `fzLabel` | 1 |
| `fzFill` | 1 |
| `fzN` | 9 |
| `coach` | 11 |
| `coachText` | 1 |
| `coachSkip` | 1 |
| `bandMsg` | 3 |
| `stage` | 53 |
| `wash` | 36 |
| `flash` | 36 |
| `talk` | 29 |
| `pips` | 8 |
| `eqPk` | 2 |
| `tray` | 4 |
| `buffs` | 6 |
| `gain` | 26 |
| `combo` | 36 |
| `pay` | 24 |
| `shake` | 49 |
| `shakeTxt` | 1 |
| `shakeBar` | 1 |
| `shakeSub` | 1 |
| `openUp` | 6 |
| `eqChip` | 1 |
| `eqDots` | 1 |
| `openMs` | 2 |
| `openCol` | 1 |
| `title` | 32 |
| `titleArt` | 3 |
| `goTut` | 3 |
| `goTutT` | `AUTO.btn + 'T'` |
| `tutChip` | 1 |
| `goPlay` | 3 |
| `goPlayT` | `AUTO.btn + 'T'` |
| `tUp` | 1 |
| `tCol` | 1 |
| `cdHint` | 3 |
| `sheet` | 49 |
| `sheetTitle` | 5 |
| `closeSheet` | 8 |
| `sheetBody` | 18 |
| `dlyBox` | 1 |
| `dlyBak` | 1 |
| `dlyCopy` | 1 |
| `dlyOut` | 1 |
| `dlyIn` | 1 |
| `dlyRes` | 1 |
| `dlyMsg` | 1 |
| `shrView` | 6 |
| `shrImg` | 2 |
| `shrHint` | 1 |
| `shrGo` | 2 |
| `shrDl` | 2 |
| `shrClose` | 2 |
| `nextName` | 1 |
| `reset` | 21 |
| `secPrize` | 2 |
| `secCast` | 1 |
| `secCoin` | 1 |
| `secStat` | 2 |
| `labSwitch` | 2 |
| `jVib` | styled and labelled where it is created |
| `wxOff` | 1 |
| `secShr` | heading anchor in the collection book |
