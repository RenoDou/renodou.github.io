import io,re
p='t/block.js'; s=io.open(p,encoding='utf-8').read()
def rep(a,b,n=1):
    global s
    assert s.count(a)==n,(a[:80],s.count(a)); s=s.replace(a,b)
caps={'bing':6,'ju':8,'ma':8,'pao':8,'pawn':6,'rook':8,'knight':8,'xiang':7,'shi':6,'king':8,'bishop':8,'cking':6,'queen':9}
for k,v in caps.items():
    m=re.search(r"(\n    %s:\s+\{[^\n]*?cap: )(\d+)"%k,s); assert m,k
    s=s[:m.start(2)]+str(v)+s[m.end(2):]
rep("uw 推下幾個人之後開始出現｜w 權重｜tell 預告幾秒｜cap 推下幾枚就收力｜","uw 推下幾個人之後開始出現｜w 權重｜tell 預告幾秒｜cap 這一次演出的額度：推下床的硬幣價值＋它自己發的獎金到這個數就收力｜")
rep("  faceSec: .8, faceShower: 8,","  promoCap: 10, lane: 1,                        // 小木兵升變後，連同前面一共的額度｜演員左右多寬以內掉下床的算它推的（皇后、相、仕、帥算整張床）\n  faceSec: .8, faceShower: 4,")
rep("bonus: { eat: 2, mate: 3, edge: 1, king: 6, castle: 4, race: 1 },","bonus: { eat: 2, mate: 3, edge: 1, king: 4, castle: 3, race: 1 },")
rep("aura: 1, auraMax: 10 },","aura: 1, auraMax: 4 },")
rep("a.kind = kind; a.cap = K.cap; a.pushed = 0; a.solid = !!K.hw; a.lane = (K.hw || K.kw) + .7;","a.kind = kind; if (a.promo) a.cap = Math.max(a.cap, XCFG.promoCap); else { a.cap = K.cap; a.pushed = 0; } a.solid = !!K.hw; a.lane = kind === 'queen' || kind === 'xiang' || kind === 'shi' || kind === 'king' ? 9 : (K.hw || K.kw) + XCFG.lane;")
rep("  if (a.kOn) { a.kT += sdt; const f = Math.min(a.kD, a.ksp * a.kT); xcShove(a.kx, a.kz, a.fz, a.kw, f, a.ksp); if (f >= a.kD) a.kOn = false; return; }",
    "  if (a.kOn) { a.kT += sdt; const f = Math.min(a.kD, a.ksp * a.kT); if (a.pushed >= a.cap) { xcEnd(a); return; } xcShove(a.kx, a.kz, a.fz, a.kw, f, a.ksp); if (f >= a.kD) a.kOn = false; return; }")
rep("function xcEnd(a) { if (a.ph === 3) return; a.ph = 3; a.t = 0; a.kOn = false; xcBody(a, false); xcArrows(a, false); }",
"""function xcEnd(a) {
  if (a.ph === 3) return; a.ph = 3; a.t = 0; a.kOn = false; xcBody(a, false); xcArrows(a, false);
  if (a.pushed >= a.cap) xcDamp();
}
/* 額度用完：還在往前衝的硬幣煞車（已經出了床邊的就算了） */
function xcDamp() {
  for (const o of coins) { const b = o.body, p = b.position, v = b.velocity; if (p.y < -.05 || p.y > 1.6 || p.z > FRONT - .02 || p.z < .2 || v.z < .6) continue; v.z *= .2; v.x *= .5; if (v.y > 1) v.y *= .5; }
}""")
rep("    o.xc = 1; for (const a of XA) if (a.on && a.ph === 2 && a.fz > 0 && Math.abs(p.x - a.cx) < a.lane) { a.pushed++; break; }",
    "    o.xc = 1; { const T = TYPES[o.type], w = T.dud ? 0 : T.val ? T.val(o) : T.v; for (const a of XA) if (a.on && a.ph === 2 && Math.abs(p.x - a.cx) < a.lane) { a.pushed += w; if (a.pushed >= a.cap && a.mode !== X_HOP && a.mode !== X_SHOT) xcEnd(a); break; } }")
rep("a.aura < XKIND.cking.auraMax && !TYPES[o.type].dud) { a.aura++; xcPay(XKIND.cking.aura, p.x, '國王'); break; }","a.aura < XKIND.cking.auraMax && !TYPES[o.type].dud) { a.aura++; a.pushed += XKIND.cking.aura; xcPay(XKIND.cking.aura, p.x, '國王'); break; }")
rep("  const bonus = a.side > 0 && T.xs < 0, v = bonus ? xcPay(XCFG.bonus.eat, p.x, '吃子') : 0;","  const bonus = a.side > 0 && T.xs < 0, v = bonus ? xcPay(XCFG.bonus.eat, p.x, '吃子') : 0; a.pushed += T.v + (bonus ? XCFG.bonus.eat : 0); o.xc = 1;")
rep("    xcAct('castle'); const v = xcPay(XCFG.bonus.castle, kx, '易位'); XS.promo();","    xcAct('castle'); const v = xcPay(XCFG.bonus.castle, kx, '易位'); XS.promo(); kg.pushed += XCFG.bonus.castle;")
rep("    xcAct('race'); const v = xcPay(XCFG.bonus.race, a.x, '賽馬'); XS.race();","    xcAct('race'); const v = xcPay(XCFG.bonus.race, a.x, '賽馬'); XS.race(); a.pushed += XCFG.bonus.race;")
rep("  xcLine(XC.faceX, XC.faceZ, FRONT, .42, 3.4);","  xcLine(XC.faceX, XC.faceZ, FRONT, .36, 2.4); if (XC.faceA && XC.faceA.on) XC.faceA.pushed += XCFG.bonus.king + XCFG.faceShower;")
rep("orders: 6, line: 2.8, bumps: 3 },","orders: 6, line: 2.4, bumps: 3 },")
for a,b in [("把硬幣頂回來。棋子本身值 2 枚。","把硬幣頂回來。硬幣不會少，只是要重推。"),("硬幣被推回來。棋子本身值 3 枚。","硬幣被推回來。"),("往回跳三下。棋子本身值 3 枚。","往回跳三下，每下把硬幣往回踩。"),("沒東西隔著就啞火。棋子本身值 3 枚。","沒東西隔著就啞火。"),("吹回後面。棋子本身值 3 枚。","吹回後面。"),("往兩邊掃開。棋子本身值 3 枚。","往兩邊掃開。")]:
    rep(a,b)
io.open(p,'w',encoding='utf-8').write(s)
p='t/rows.js'; s=io.open(p,encoding='utf-8').read()
for a,b in [("小小的，很煩。留下來的棋子值 2 枚。', c: '#F3E3C2', r: .38, h: .13, m: 1.6, v: 2,","小小的，很煩。', c: '#F3E3C2', r: .38, h: .13, m: 1.6, v: 1,"),
 ("往我這邊衝。留下來的棋子值 3 枚。', c: '#F3E3C2', r: .38, h: .13, m: 1.6, v: 3,","往我這邊衝。硬幣沒少，只是要重推。', c: '#F3E3C2', r: .38, h: .13, m: 1.6, v: 1,"),
 ("牠很開心，我不開心。留下來的棋子值 3 枚。', c: '#F3E3C2', r: .38, h: .13, m: 1.6, v: 3,","牠很開心，你不會開心。', c: '#F3E3C2', r: .38, h: .13, m: 1.6, v: 1,"),
 ("它就啞火。留下來的棋子值 3 枚。', c: '#F3E3C2', r: .38, h: .13, m: 1.6, v: 3,","它就啞火。', c: '#F3E3C2', r: .38, h: .13, m: 1.6, v: 1,"),
 ("鼻子長了不起。留下來的棋子值 3 枚。', c: '#F3E3C2', r: .38, h: .13, m: 1.6, v: 3,","鼻子長了不起。', c: '#F3E3C2', r: .38, h: .13, m: 1.6, v: 1,"),
 ("多事。留下來的棋子值 3 枚。', c: '#F3E3C2', r: .38, h: .13, m: 1.6, v: 3,","多事。', c: '#F3E3C2', r: .38, h: .13, m: 1.6, v: 1,"),
 ("擒王有賞。值 5 枚。', c: '#F3E3C2', r: .38, h: .13, m: 1.6, v: 5,","擒王有賞。', c: '#F3E3C2', r: .38, h: .13, m: 1.6, v: 2,")]:
    assert s.count(a)==1,a; s=s.replace(a,b)
io.open(p,'w',encoding='utf-8').write(s)
p='t/xpush.mjs'; s=io.open(p,encoding='utf-8').read()
s=s.replace("S.wins=20; S.pen.lv=20; S.coins=1e6;","S.wins=9; S.pen.lv=9; S.coins=1e6;")
a="return [P.paid-n0, pushed, cap, X.active.length]; },[id,col,SEC]);"; assert a in s
s=s.replace(a,"return [P.S.total-t0, pushed, cap, X.active.length, P.paid-n0]; },[id,col,SEC]);")
a="T.restore(K); const n0=P.paid; T.run(SEC); return [P.paid-n0,0,0,0]; },SEC)"; assert a in s
s=s.replace(a,"T.restore(K); const t0=P.S.total; T.run(SEC); return [P.S.total-t0,0,0,0]; },SEC)")
s=s.replace("const SEC = 9,","const SEC = +process.env.SEC || 9,")
s=s.replace("'extra mean', mean(f).toFixed(1), 'min'","'gain vs control: mean', mean(f).toFixed(1), 'min'")
io.open(p,'w',encoding='utf-8').write(s)
