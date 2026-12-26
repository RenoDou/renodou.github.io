# 棉被怪推幣機 — Visual Spec (art direction → engineering)

Target file: `pusher/index.html` (three.js r160 + cannon-es). Reference: `mock/index.html` (approved mood), `blanket/index.html` (sister game: copy its `:root` tokens, `.stitch/.thin/.quilt/.ink` classes, `.row/.card/.buy/.tabs/.toast` rules and `face()` drawing code verbatim).

One sentence: **a cream cloth table seen from above, a big pink blanket monster flopped behind it with a face a third of the screen tall, flat palette colours, every edge a row of stitches.** Nothing dark, nothing glossy, nothing purple.

Physics is not redesigned. Every collider in the current file stays where it is unless this spec says otherwise (only the sleeper is new). All changes are visual meshes, textures, lights, camera, DOM.

---

## 0. Tokens

```css
:root{
  --cloth:#F8EFDF; --patch:#FFF9EE; --ink:#5A3A2E; --soft:#A08876;
  --pink:#F6A6B5; --pink-deep:#E8869B; --yellow:#F6CE6B;
  --font-body:"Chiron GoRound TC","Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif;
  --font-num:"Baloo 2","Chiron GoRound TC","Noto Sans TC",system-ui,sans-serif;
  color-scheme:light;
}
```
Fonts link (same as sister game): `Baloo+2:wght@600;800`, `Chiron+GoRound+TC:wght@400;700;900`, `Noto+Sans+TC:wght@400;700;900`. Remove Unbounded. Remove the dark theme blocks entirely (single theme).

Colour budget for the 3D scene:

| Role | Hex | Used for |
|---|---|---|
| cloth | `#F8EFDF` | page, stage card background |
| patch | `#FFF9EE` | table top, pillow, clock face, sleeper skin, magnet coin |
| ink | `#5A3A2E` | every stitch, every face line, bomb coin, remote, sleeper hair |
| pink / deep | `#F6A6B5` / `#E8869B` | monster, quilt seams, big coin, lucky-zone accents |
| yellow | `#F6CE6B` | normal coin, lucky patch, sleeper's blanket, buttons |
| **derived shades (sides only)** | cloth-shade `#EADCC4`, yellow-shade `#E3B450`, pink-shade `#D9788E`, ink-shade `#452B21` | the vertical side of a cylinder/box whose top is the base colour. Never used as a top or a fill in DOM. |
| **micro accents (≤ 2% of frame)** | mouth `#B94A63`, blush `#F2879C` @55%, tear/bubble `#CFE6F4`, cat `#8C8094`, warmer peach `#F5A873` | face details and the two prizes that were approved in the mock |

Deliberate departure from the mock: the mock's blue magnet coin (`#8FB4F2`) and lavender table (`#EDE3F5`) are dropped. They were the only cold areas in the frame; with them gone the scene is strictly four colours plus faces.

---

## 1. Diagnosis — why the current scene looks crude

Measured on the 358×560 stage in `shot2.png`:

1. **The largest object is the ugliest one.** The navy back board (`#2A2350`, 6×3.2) covers ~22% of the stage and is the darkest, most saturated thing on screen. It carries a 900-weight yellow title that renders blurry (512 px texture stretched over a 6:3.2 face, so the glyphs are also horizontally stretched ~1.9×).
2. **The main character is a 2%-tall strip.** The pusher's face lives on a 0.7-high front face, viewed at 50° pitch: ~20 px tall on screen, eyes ~10 px wide. The game is named after a character you cannot see.
3. **Muddy palette.** Mauve walls `#8C6A8E`, lavender table `#C9C2F0`, navy lip, orange/gold coins, salmon pusher, sky gradient lilac→pink: six unrelated hue families, none from the agreed palette. The walls are two big grey-purple trapezoids framing everything.
4. **Lighting is default-PBR.** `MeshStandardMaterial` with `metalness .25` and a hemisphere light with a purple ground colour gives greyish tops, purple-tinted sides, no contact shadows. Coins don't sit on the table; they float on it. Nothing has a soft, deliberate shadow.
5. **Coins look like cut paper.** Thickness 0.11 vs radius 0.36, side colour = face colour, so there is no visible rim. The solid ring on the face is drawn at 55% alpha and reads as a smudge.
6. **Typography on coins is broken.** The cap UV is rotated, and `fillBoard` spawns every coin with identity rotation, so all 40 "Z" glyphs read as a field of identical sideways **N**s. The glyph is Noto Sans TC 900 (or a fallback, since textures are built before the webfont loads).
7. **Quilt pattern is harsh.** Solid 4 px dark-pink diagonal lines at a 64 px step on the pusher and the mini-monster produce a moiré-like lattice at small size (look at the pink prize: it reads as a waffle).
8. **Wasted frame.** Top 6% and bottom 22% of the stage are empty gradient; the playfield (pusher front → table edge) gets only ~35% of the height. The scene looks like a small model floating in a box.
9. **The edge doesn't read.** The drop-off is a thin navy bar; the lucky zone is a flat orange rectangle with no relation to anything, no label, no stitching.
10. **Prizes are untextured primitives.** White/blue box (pillow), grey box (cat), text-on-box (暖). No faces, hard 90° edges, Chinese glyph on a 0.6-wide object.
11. **Explosion is a translucent pink sphere.** Alpha-blended ball scaling up: the most "default three.js" effect possible.
12. **HUD is a different app.** White cards with 1.5 px solid lavender borders, Unbounded numerals, navy text. Slot reels show Chinese characters (睡/枕/鐘) at 900 weight; the slot message wraps to two lines and the slot card is 2× taller than needed. "下一枚" is a bare dot with a 3 px translucent border.
13. **No hierarchy of line.** Nothing has an outline, and where there are lines they are different weights and colours. "Simple line art" needs *one* line: ink, round caps, dashed, one weight per scale.

---

## 2. Scene composition (portrait canvas ≈ 360×480, aspect 0.75)

### 2.1 Camera (numbers verified by projection; script kept at `research/cam.py`)

- Pitch **56°** below horizontal (steeper than now: the table is seen more from above, coins become rounder, playfield gets more pixels). The monster compensates by **leaning back 38°**, so its face is only 18° off the view axis and reads almost frontal.
- At aspect 0.75: `camera.fov = 38` (vertical), `position (0, 14.2, 8.56)`, `lookAt (0, 0, -1.02)`.
- Fit rule for other aspects (replace `resize()`): keep horizontal fov constant → `vfov = clamp(2·atan(0.2582 / aspect), 30°, 46°)`; keep pitch 56°; then solve two numbers by alternating bisection (5 rounds is enough): camera distance `D` so that world point `(-3.4, 0.2, 4.0)` projects to **x = 3.5%** of width, and look-at z so that `(0, -1.1, 4)` projects to **y = 95.5%** of height. Pre-solved values:

| aspect | vfov | camera pos | lookAt z |
|---|---|---|---|
| 0.60 | 46.0 | (0, 15.03, 7.69) | −2.45 |
| 0.64 | 43.9 | (0, 14.66, 7.88) | −2.01 |
| 0.70 | 40.5 | (0, 14.39, 8.28) | −1.43 |
| 0.75 | 38.0 | (0, 14.20, 8.56) | −1.02 |
| 0.85 | 33.8 | (0, 13.89, 9.03) | −0.34 |

  The bottom of the scene is therefore pinned; any extra height appears at the top and is mostly absorbed by the monster getting taller (see 3.2 `L`).

### 2.2 What fills the frame (360×480, top → bottom)

| Band | y px | % of height | Content |
|---|---|---|---|
| Air | 0–26 | 5% | cloth; ahoge tip at ~y 26, mound top edge at y 51; floating Z's live at top-right (x≈250, y≈56) |
| Monster face slope | 51–191 | **29%** | pink mound, 244 px wide at the chin (x 58→302), 260 px at the top. Eyes at y≈129, 88 px apart, each eye arc ≈ 25 px wide. Mouth y≈150. |
| Pusher slab top + hem | 191–237 (±12 as it strokes) | 9% | quilted pink strip, deeper-pink front hem |
| Playfield | 237–442 | **43%** | cream table. Back edge 244 px wide, front edge 292 px wide (x 34→326). A coin is ≈ 32×29 px. |
| Front skirt | 442–458 | 3.5% | cloth-shade band with the lucky tab hanging over it |
| Margin | 458–480 | 4.5% | cloth |

Monster (face + slab) : table ≈ 38 : 47. The face alone is ≈ 14× larger in area than today.

### 2.3 What replaces what

- **Dark back board → the monster's body.** The static scraper collider at z = −2.5 stays exactly as is and becomes invisible; in front of/over it sits the monster mound (visual only). The title text is deleted from the scene (the page `<title>` is enough).
- **Thin pusher face → gone.** The kinematic slab is now the monster's blanket hem that it shoves out from under its chin. No face on the slab.
- **Purple side walls → two low cream bolsters** (stuffed rolls). Wall colliders stay tall and invisible.
- **Navy lip → cloth skirt** with a stitched pocket seam; coins fall past it and are culled as now.
- **Sky gradient → none.** `.stage` is a cloth card: `background:var(--cloth)`, `border:2.5px dashed var(--ink)`, `border-radius:22px`. Canvas stays `alpha:true`.
- **Empty space → the sleeper** (section 4) at mid-table, Z's in the air band, the lucky tab at the front.

---

## 3. Objects

### 3.0 Rendering rules (apply to everything)

- Materials: `MeshLambertMaterial` only. No `MeshStandardMaterial`, no metalness, no env map, no transparency except shadows/FX sprites. `renderer.toneMapping = NoToneMapping`.
- Lights (r160 physical units): `AmbientLight(0xffffff, 2.6)` + `DirectionalLight(0xfff4e6, 0.55)` at `(-3, 10, 6)`, target `(0,0,1)`. This makes lit tops ≈ the exact hex and unlit sides ≈ 83% of it. Delete the hemisphere light. Acceptance: eyedropper on the table top in a screenshot must be within ±3 per channel of `#FFF9EE`; the monster's face slope within ±4 of `#F6A6B5`.
- Shadows: one soft shadow map from the directional light. `renderer.shadowMap.enabled = true; type = PCFSoftShadowMap`; map 1024², ortho frustum x ±4.5, y ±6, near 1, far 30, `bias -0.0005`, `radius 4`. Cast: coins, prizes, sleeper, slab, mound. Receive: table top, slab top, bolsters. Result is a warm ~17% darkening = the mock's "flat oval shadow". No other shadow tricks.
- Stitches are **drawn into canvas textures** with `ctx.setLineDash`, `lineCap='round'`, colour `#5A3A2E`. One dash rhythm per scale, expressed in world units so every object matches:
  - large seams (table, mound, slab): width 0.06, dash 0.20, gap 0.17, inset 0.18 from the edge
  - small objects (coins, prizes, sleeper): width 0.035, dash 0.09, gap 0.09, inset 12% of the object's radius/half-width
- Texture hygiene: `colorSpace = SRGBColorSpace`, `anisotropy = min(4, max)`, mipmaps on. Coin caps 256², prizes 256², table 768×1024, mound face 1024×512.
- **Build textures only after fonts are ready**: `await Promise.race([document.fonts.load('800 64px "Baloo 2"'), timeout(1500)])` before `buildAssets()`; if it timed out, rebuild coin textures on `document.fonts.ready`.
- Soft shapes: import `RoundedBoxGeometry` from `three/addons/geometries/RoundedBoxGeometry.js` (same CDN, r160). Every box in the scene is a rounded box; minimum radius 0.06.
- Text in the 3D scene: only `Z` and `5` (Baloo 2 800). No Chinese glyphs on any mesh.

### 3.1 Table (cloth)

- Mesh: top face 6×8 at y = 0 (collider unchanged). Only z ∈ [−2, 4] is ever visible.
- Top texture: fill `#FFF9EE`; diamond quilt hairlines (two sets of 45° lines, period 1.0 world unit, 1.5 px at 768 px width, ink @ 6% alpha — same recipe as the page background); ink large-seam stitch along left, right and front edges, inset 0.18; nothing along the back.
- Sides/front skirt: `#EADCC4`, 1.0 tall. On the front face draw one large-seam stitch as a wide "U" pocket (from x −2.6 down 0.55 and back up at x +2.6) so the drop reads as "falls into the pocket". Delete the navy lip mesh.
- Front edge: add a thin rounded "piping" along z = 4: `CapsuleGeometry(0.07, 6, 4, 8)` rotated to lie along x at `(0, 0.0, 4.0)`, colour `#EADCC4`. It gives the edge a soft highlight line and hides the hard corner.

### 3.2 Pusher = the blanket monster (two visual parts, one character)

**a) Mound (static, visual only; replaces the back board)**

- `RoundedBoxGeometry(6.0, L, 1.6, 6, 0.75)` — 6 wide, `L` long up the slope, 1.6 thick. `L = clamp(3.5 + (0.75 − aspect)·10, 3.5, 4.4)`: 3.5 at aspect 0.75, 4.4 on tall phones (aspect ≤ 0.66), so the air band above the ahoge stays between 5% and ~11%.
- Orientation: `rotation.x = -38°` (top leans away from the player). Place it so the face plane passes through the chin line `(y 0.71, z −2.0)`: with slope param `t` measured up the face from the chin, a face point is `(x, 0.71 + 0.788·t, −2.0 − 0.616·t)`, the outward normal is `(0, 0.616, 0.788)`. The box covers `t ∈ [−0.2, L−0.2]`; its centre is the face point at `t = L/2 − 0.2` moved 0.8 against the normal. For L = 3.5: centre ≈ `(0, 1.44, −3.59)`. The bottom 0.2 tucks into the slab, so the chin appears to rest on it.
- Colour `#F6A6B5`. The visual never crosses in front of z = −2.0 above the slab, so coins never intersect it.
- Face-slope texture (drawn on the +z face, or on a separate plane 0.01 off the surface, which makes expression swaps a 512×256 redraw):
  - ink large-seam stitch around the face perimeter, inset 0.2, following the rounded corners
  - three quilt seams, `#E8869B`, width 0.05, dash 0.11 / gap 0.17, gently curved like the mock: at x = −1.5 (bowing outward), x = 0 (straight), x = +1.5 (bowing outward), running the full slope
  - **Face** (port `face()` from the sister game; scale so 1 SVG unit = 0.0375 world units, i.e. the mock's 1.25 scale on a 200-unit-wide body): eye centres at x = ±1.05, t = `0.45·(L − 0.2)` (= 1.5 at L 3.5); closed-eye arcs 0.6 wide, 0.26 deep; stroke width 0.11 (≈ 5 px on screen — the heaviest line in the frame); mouth dot r 0.11 at 0.5 below the eyes (t 1.0); blush ellipses 0.34×0.19 radii at x = ±1.65, 0.45 below the eyes, `#F2879C` @ 55%.
  - Expressions used in this game (same six as the sister game): `sleep` (default), `poke` (>< when a coin lands on the slab/chin area), `joy` (slot three-of-a-kind, shower), `roll` (out of coins and still tapping), `frown` (bomb goes off), `drool` (no drop for 20 s). Each reverts to `sleep` after 1.2–1.6 s.
- **Ahoge**: a curled tuft at the top-centre edge, on the slope plane continuing past the top: `TorusGeometry(0.22, 0.075, 8, 16, 4.4 rad)` pink `#F6A6B5` plus a 0.09-radius sphere on its free end; centre at `t = L − 0.1`, x = 0.15, tilted with the slope. Total protrusion past the top edge ≈ 0.55. It sways (section 6).
- Snot bubble: sprite (canvas circle, `#CFE6F4` fill, 2 px ink outline), anchored at x = +0.55, t = 1.2, diameter 0 → 0.5; same 3.4 s cycle as the sister game. Only in `sleep`.

**b) Slab (kinematic, the part that pushes)**

- Collider unchanged (6×0.7×5). Mesh: `RoundedBoxGeometry(5.98, 0.7, 5, 4, 0.12)`.
- Top: `#F6A6B5` with a dashed diamond quilt in `#E8869B` (cell 1.0, width 0.05, dash 0.11 / gap 0.17) — replaces the solid lattice. One ink large-seam stitch parallel to the front edge, inset 0.18 (the hem).
- Front face (0.7 tall, the face that touches coins): solid `#E8869B`, no texture, no face.
- Sides: `#D9788E`.

Reading: sleepy head lying behind the table, pushing its blanket out and pulling it back. Head still, hem moves.

### 3.3 Side walls → bolsters

- Two `CapsuleGeometry(0.2, 5.8, 6, 12)` lying along z, centres `(±3.2, 0.2, 1.05)` (spanning z −1.95 → 4.15), colour `#EADCC4`, with a small-rhythm ink stitch running along the top (texture, or skip the stitch if UVs fight you — shape + shadow is enough).
- Colliders unchanged (invisible, tall). Coins leaning on "nothing" above 0.4 is acceptable; it is rare and brief.

### 3.4 Coins

Common: `CylinderGeometry(r, r, hVis, 32)` with **visual thickness 0.14** (0.19 for the big coin); colliders keep the current 0.11 / 0.15. Cap texture = flat fill + small-rhythm dashed ring at 80% radius + one centred glyph/icon. Side = the derived shade. Rotate the cap texture so the glyph is upright at yaw 0 (`map.center.set(.5,.5); map.rotation = ±π/2`, verify by eye), and give every spawned coin, including `fillBoard` ones, a random yaw.

| Coin | Cap fill | Side | Stitch ring | Mark | Notes |
|---|---|---|---|---|---|
| 賴床幣 normal (r 0.36) | `#F6CE6B` | `#E3B450` | ink | `Z`, Baloo 2 800, cap-height 42% of diameter, ink | the baseline; 90% of what is on screen |
| 大硬幣 big (r 0.58) | `#F6A6B5` | `#D9788E` | ink, **double ring** (80% and 68%) | `5`, Baloo 2 800, 44% of diameter, ink; two blush dots beside it | pink = monster's own money; size + colour make it unmistakable |
| 炸彈幣 bomb (r 0.36) | `#5A3A2E` | `#452B21` | `#FFF9EE` | `> <` eyes and a small flat mouth in `#FFF9EE` (stroke 7% of diameter) | plus a fuse: `CylinderGeometry(0.035,0.035,0.16)` ink, tipped with a 0.07 yellow sphere, standing on the cap centre. The only dark object on the table, so it reads as danger without red. |
| 磁鐵幣 magnet (r 0.36) | `#FFF9EE` | `#EADCC4` | ink | horseshoe `U`: stroke `#E8869B` 13% of diameter, round caps, with the two tips capped `#F6CE6B`; ink 2 px outline around the horseshoe | while active (0.7–4.7 s) show three dashed chevrons `#E8869B` on the table in front of it (z +0.5, +0.9, +1.3), each 0.6 wide, pulsing in sequence at 2 Hz |

"下一枚" chip in the HUD uses the same cap drawing as a 26 px inline SVG/canvas, not a coloured dot.

### 3.5 Prizes (each has a face; colliders unchanged)

Faces are drawn on the **top** face (the camera looks down 56°), oriented so the face's "up" points toward −z at spawn. Line weight: ink stroke = 0.045 world. Each prize has a `calm` texture and a `fall` texture; swap to `fall` when its centre passes z > 4.0.

| Prize | Shape (visual) | Colours | Calm face | Fall face |
|---|---|---|---|---|
| 暖暖包 warmer | RoundedBox 0.9×0.24×0.6, r 0.1 | `#F5A873`, side 85% | flat eyes `— —`, wavy mouth, one sweat drop `#CFE6F4` | same (「已經融化，沒在怕」) |
| 冷氣遙控器 remote | RoundedBox 0.36×0.16×1.0, r 0.07 | body ink `#5A3A2E`; lines `#FFF9EE` | `roll` eyes (cream circles, pupils up) in the top third; below them a 2×2 grid of button dots: one `#F6A6B5`, three `#F6CE6B` | pupils look down |
| 鬧鐘 clock | Cylinder r 0.5, h 0.34, + two bell hemispheres r 0.14 `#F6CE6B` on the rim at ±35° toward −z | cap `#FFF9EE`, side `#F6CE6B` | dot eyes r 0.05, open mouth ellipse `#B94A63` with ink outline, two short "ringing" ticks top-right; small-rhythm ring stitch | eyes become `× ×`, mouth bigger |
| 枕頭 pillow | RoundedBox 1.2×0.34×0.8, r 0.16 | `#FFF9EE`, side `#EADCC4` | `sleep` arcs, dot mouth, blush; stitched border inset 0.1 | unchanged (「一路睡到掉下去」) |
| 貓 cat | RoundedBox 0.7×0.5×0.9, r 0.14, two ear cones r 0.13 h 0.2 at (±0.2, 0.3, −0.3) | `#8C8094`, ear inner dot `#F6A6B5` | flat eyes `— —`, tiny `v` mouth, two whiskers each side | unchanged (「牠自己要跳的」) |
| 小棉被怪 mini | sphere r 0.58 scaled y 0.62, sitting on the cylinder collider; ahoge torus r 0.09 | `#F6A6B5`, three `#E8869B` quilt seams | `sleep` + blush | crying: `> <` eyes, two tear drops `#CFE6F4`, open mouth |

Delete the "暖" glyph texture, the blue pillow stripe and the yellow sphere cat eyes.

### 3.6 Lucky zone

- Replace the orange strip with a **sewn-on yellow patch**: on the table texture (or a decal plane at y 0.006), rounded rect x ∈ [−1, 1], z ∈ [3.15, 4.0], corner radius 0.16, fill `#F6CE6B`, small-rhythm ink stitch inset 0.07, and a single ink `Z` (Baloo 2 800, 0.42 tall) centred, upright to the camera.
- The patch continues over the edge as a **tab**: a plane on the front skirt, x ∈ [−1, 1], from y 0 down to y −0.42, bottom corners rounded 0.16, same yellow, stitch around it. This is what makes "the drop-off here is special" readable.
- Hit feedback: when a coin counts for the lucky zone, the patch flashes to `#FFF9EE` and back in 180 ms and one HUD pip fills. No particles.

### 3.7 Explosion (bomb)

Delete the translucent sphere. Replace with a 0.45 s "seam pops" effect, all opaque, palette colours:
1. Pre-roll (the existing 1.1 s): the bomb coin shakes ±0.03 in x at 12 Hz; the fuse's yellow tip scales 1 → 0.
2. At detonation: 8 **thread dashes** (boxes 0.22×0.03×0.05, ink) fly radially from the centre to radius 1.4, rotating to stay radial, then shrink to 0 length.
3. 5 **stuffing puffs** (spheres r 0.14–0.22, `#FFF9EE`) pop up to y 0.9 and out to radius 0.9 on short arcs, scaling to 0 by 0.45 s.
4. A star-shaped yellow decal (8-point, radius 0.7) on the table at the blast point: appears full size for 90 ms, then fades in 120 ms (this one decal may use opacity).
5. Monster face → `frown` for 1.2 s.

### 3.8 Coin shower

- Coins spawn as now (rate 0.09 s). Visual framing: the monster "coughs them up" — face `joy`, mound does the jelly squash once at shower start (section 6), and for the duration the slot card gets `box-shadow:0 0 0 4px var(--yellow)`.
- Showered coins spawn with random yaw and random tilt ±0.25 rad so they flutter. No extra particles, no screen flash.

---

## 4. New object: the sleeper (推下床就贏)

### 4.1 Look (built from 6 primitives, reads at ~70×40 px)

Lying on their back across the table, **long axis along x** (head on the left, feet on the right), so the camera sees the full silhouette and the pusher hits them broadside.

| Part | Geometry | Position (local, origin at body centre on table, y up) | Colour |
|---|---|---|---|
| Pillow | RoundedBox 0.62×0.14×0.56, r 0.07 | (−0.62, 0.07, 0) | `#FFF9EE`, side `#EADCC4` |
| Head | Sphere r 0.27 | (−0.60, 0.36, 0) | `#FFF9EE` (skin is cream: stays in palette) |
| Hair | Sphere r 0.285, only the −x/−z third (`phiLength`/`thetaLength` cap), + one 0.06 sphere as a cowlick | around the head, covering the crown (the side away from the body) | `#5A3A2E` |
| Body | Capsule r 0.2, length 0.7, along x | (0.12, 0.22, 0) | `#FFF9EE` (pyjamas; hidden until the fall) |
| Arms/legs | 4 capsules r 0.07, length 0.3 | folded along the body, hidden under the blanket | `#FFF9EE` |
| Blanket | RoundedBox 1.02×0.34×0.66, r 0.15 | (0.2, 0.2, 0), covers from the chin to past the feet | `#F6CE6B`, side `#E3B450`; top texture: small-rhythm ink stitch border inset 0.07 + a 3×2 dashed quilt grid in `#E3B450` |

- Overall footprint ≈ 1.6 (x) × 0.66 (z) × 0.5 (y). On screen ≈ 72 px wide, head ≈ 24 px.
- Face (texture or 3 tiny meshes on the upper hemisphere of the head, facing +y, tilted 20° toward +z so the camera sees it): two closed-eye arcs (0.1 wide, ink, 0.03 stroke), a round open mouth (ink ring r 0.04, fill `#B94A63`), two blush dots `#F2879C`. That is all.
- Why yellow blanket: pink is reserved for the monster; yellow-on-cream with an ink head is the highest-contrast combination left, and it ties the sleeper to "coins" (the jackpot).

### 4.2 Snore (must be visible without sound)

Cycle **2.4 s**: inhale 1.3 s → hold 0.1 s → exhale 1.0 s.
- Blanket mesh `scale.y` 1.00 → 1.14 on inhale (ease-in-out), back on exhale; `scale.z` 1.00 → 1.04.
- Mouth ring radius 0.04 → 0.065 on exhale.
- At the start of each exhale, emit one **Z sprite** (canvas text, Baloo 2 800, ink) from just above the head: rises 0.9 units over 1.6 s, drifts +0.25 in x, rotates 12°, fades over the last 0.5 s. Sizes cycle small/medium/large = 0.20 / 0.28 / 0.36 world units, so the classic `z Z Z` staircase is always in the air (≤ 3 sprites alive). Sprites render with `depthTest:false` so they are never hidden by coins.
- Every 14–22 s, a small DOM speech bubble (the sister game's `.bubble`, 12 px, max-width 150 px) appears above the sleeper's projected head position for 2.2 s with a sleep-talk line (section 7). Never while a toast is showing.
- The monster's own Z's (top-right air band) are offset by half a cycle so the two snores alternate: a visible rhythm across the whole frame.

### 4.3 Physics feel (so that winning takes a while)

- One compound body: Box half-extents `(0.8, 0.22, 0.33)`, centre y 0.22. **mass 12** (coin 1, prize 4), `angularDamping 0.9`, `linearDamping 0.25`, own contact material vs table with **friction 0.6** (default is 0.28), restitution 0.
- `angularFactor = (0, 1, 0)` while on the table (it can yaw, cannot roll or stand up); set to `(1,1,1)` the moment it starts to fall (below).
- `allowSleep = true` (same thresholds as prizes).
- Bomb impulse on the sleeper × 0.25 (睡太死); magnet does not affect it.
- Start: centre at **`(x0, 0.22, 0.45)`** with `x0` random in ±0.9, yaw random ±0.15 rad. That is 0.8 in front of the slab's furthest reach (z −0.35), in the back third of the table, with 3.2 units of table to travel. `fillBoard` must leave a coin-free rectangle (footprint + 0.1) there and must not stack the 10 loose coins on it.
- Tuning target: a first-time player needs **90–150 drops** (≈ 3–5 minutes with regen) to push them off; with upgrades, 50–80. Tune friction first (0.5–0.8), then mass. Do not tune by moving the start position forward.
- Spawned prizes and showers avoid a 1.0-radius circle around the sleeper.

### 4.4 Progress cue (restrained)

The sleeper's z maps to three states the monster comments on (once each per round, as bubbles from the monster — section 7): z > 1.8, z > 2.9, z > 3.5. No progress bar.

### 4.5 Fall reaction and win sequence (total ≈ 2.6 s, input locked from step 1)

1. **Tip** — trigger when the body centre z > 3.85 or its y < 0.12: unlock rotation, snore stops, all Z sprites pop (scale to 0 in 120 ms). Face swaps to awake: eyes = two ink dots r 0.045 with cream highlights, mouth = big `#B94A63` ellipse. A `!` sprite (Baloo 2 800, 0.4 tall, ink on a yellow round patch) pops above the head for 0.6 s. Monster face → `poke`.
2. **Tumble** — simulation time scale 0.4 for 0.9 s real time. The yellow blanket detaches (remove from the body, becomes a free visual): it falls at 35% of gravity speed, rocking ±0.3 rad at 2 Hz, like cloth. Underneath, the cream pyjama capsule and the four limb capsules are revealed; limbs snap to a starfish pose (±50°) and wiggle ±15° at 6 Hz. Add an angular impulse about x so the body does one forward roll as it drops. The DOM bubble shows the wake-up line.
3. **Gone** — when body y < −3.5: remove; time scale back to 1; a single 5-coin-wide puff of 6 stuffing spheres rises from below the front edge (same puffs as 3.7). Monster face → `joy` for 0.4 s, then **back to `sleep`** — it does not care. Hold 0.5 s on the empty spot.
4. **Card** — win overlay sews in (section 5.6 + motion 6).

"再來一局": clear and refill the board, re-place the sleeper, reset the round counters (`roundDrops`, `roundT`); **keep** coins, upgrades and collection. `S.wins++` (shown in 戰績 as 「推下床的人」).

---

## 5. HUD and sheets

General: page background = cloth with the diamond hairlines (copy the sister game's `body` rule). All cards = `background:var(--patch); border:2px dashed var(--ink); border-radius:16px`. Pills = `border-radius:999px`. Text ink; secondary text `--soft`. No solid 1.5 px borders, no white, no shadows except the yellow "active" halo `box-shadow:0 0 0 4px var(--yellow)`. Focus ring `3px solid var(--ink)`.

### 5.1 Top bar (target height ≤ 104 px incl. padding; currently ~135)

Row 1 (baseline-aligned):
- Left: label 「賴床幣」 12 px/700 `--soft`, letter-spacing .08em. Below it the number: Baloo 2 800, **34 px**, tabular-nums, followed by Z units exactly like the sister game's `.energy`: `<i>z</i><i>Z</i>` at 15 px and 21 px (ink). Example: `23 z Z`.
- Right: "next coin" chip: pill, patch bg, dashed ink border, padding 4px 10px 4px 5px: a 26 px rendering of the next coin's cap + its name 12 px/700. No "下一枚" label inside the chip; put 「下一枚」 10 px `--soft` above it.
- Under the number: regen line 12 px `--soft`, Baloo 2 600 for digits: 「3 秒後 +1」 / 「口袋滿了（上限 30）」.

Row 2: slot card (5.2). Gap between rows 6 px.

### 5.2 Slot reels (line icons, no characters)

Card: `.slot` from the mock — patch, dashed 2 px ink, radius 14, padding 8, height 50. Contents left → right: three reels, then pips, then a **one-line** message (12 px/700, `text-overflow:ellipsis`). The long instruction sentence moves to the first-run hint bubble.

Reel: 34×34, `background:var(--cloth)`, radius 9, no border. Icon = inline SVG, `viewBox="0 0 34 34"`, `fill:none; stroke:var(--ink); stroke-width:2.4; stroke-linecap:round; stroke-linejoin:round`.

| # | Name | SVG body |
|---|---|---|
| 0 | 枕頭 pillow | `<rect x="7" y="11" width="20" height="13" rx="6"/>` |
| 1 | 鬧鐘 alarm | `<circle cx="17" cy="18" r="9"/><path d="M17,13v5l4,2M9,8l4,3M25,8l-4,3"/>` |
| 2 | Z | `<path stroke-width="2.8" d="M10,10h14L10,24h14"/>` |
| 3 | 棉被 blanket | `<path d="M8,12q0,-3 3,-3h12q3,0 3,3v10q0,3 -3,3h-12q-3,0 -3,-3z"/><path d="M8,15h18"/><path stroke-dasharray="2 3" d="M14,15v10M20,15v10"/>` (a blanket with the top folded down and two quilt seams) |
| 4 | 7 | `<path stroke-width="2.8" d="M11,10h13L16,25"/>` |

`SYM` becomes `['pillow','clock','z','blanket','seven']`; display names for messages: 枕頭／鬧鐘／Z／棉被／７. Jackpot check uses `'seven'`.

- Spinning: swap icons every 70 ms as now, plus `translateY(-2px ↔ 2px)` alternating per swap (a tiny rattle). 
- Hit reel: `background:var(--yellow)`, plus one `jelly` keyframe run (0.55 s, from the sister game).
- Pips: five 14×8 pills, dashed 1.5 px ink outline, fill `--yellow` when on; label 「幸運洞 2 / 5」 11 px `--soft` after them.

### 5.3 Stage

`.stage`: margin 0 16px, cloth bg, `border:2.5px dashed var(--ink)`, radius 22. First-run hint is a `.bubble` (cloth bg, dashed border, 13 px/700) at top-centre, coming from the monster; hidden after the first drop. `.pop` gain numbers: Baloo 2 800, 19 px, ink, with the unit: `+1 z`; rise + 8° tilt (`rise` keyframes from the sister game). Prize pop: yellow pill with dashed ink border.

### 5.4 Bottom buttons

Two equal pills, height 44, gap 8, font 14 px/900: 「升級」 = patch bg, dashed 2 px ink. 「收藏冊」 = same. (Neither is filled; the only filled-yellow button in the app is the primary action on a card.) `:active{transform:scale(.96)}`. If any upgrade is affordable, 「升級」 gets a 8 px yellow dot with an ink dashed ring at its top-right.

### 5.5 Sheets (patch cards)

- Scrim: `rgba(90,58,46,.35)` (ink, not navy/black).
- Sheet body: cloth bg + diamond hairlines, radius 24 24 0 0, and a dashed ink line inset 7 px from the top and side edges (`::after`, like `.patch::after`) so the whole sheet reads as one big sewn-on patch. `max-height:78%`. Entry animation: existing 0.22 s slide.
- Header: title 18 px/900; close button = small pill 「關閉」, ink bg, patch text, solid (the one inverted element, same as the selected tab in the sister game).
- **升級**: rows = `.row` from the sister game. Left badge 36×36 line icon (one per upgrade, same stroke style: moon, pocket, thick coin, clover, angry-vein mark). Title 14/900 + `Lv 3 / 10` in Baloo 2 600 12 px `--soft`. Buy button = `.buy` (pink, dashed ink, radius 14; price in Baloo 2 800 14 px with a trailing `z`). Disabled: transparent, `--soft` text and border. Maxed: 「滿了」.
- **收藏冊**: sections 「獎品 3 / 6」, 「特殊硬幣」, 「戰績」, then 「實驗模式」 last.
  - Prize cards (2-col grid): each shows a 56 px SVG of the prize **with its face** (reuse/extend the mock's `P` drawings; add remote, mini, warmer) above the name and one-line description. Collected: `box-shadow:inset 0 0 0 3px var(--pink)` + count `×2` in Baloo. Not yet collected: only the dashed silhouette of the prize (stitch outline, no fill, no face), name 「？？？」, opacity .55.
  - Special coins: three `.row`s, each with a 36 px coin cap as the badge.
  - 戰績: 2-col cards, number in Baloo 2 800 20 px. Add a fifth stat 「推下床的人」 = `S.wins`.
  - Footer note + 「重新開始」 link stay in the upgrade sheet.

### 5.6 實驗模式 toggle (very bottom of 收藏冊, after 戰績)

- Container: one `.row`, margin-top 18 px, placed after everything else in the scroll area. Left: title 「實驗模式」 14/900 and helper text (12 px `--soft`, 2 lines max). Right: the switch.
- Switch: `<button role="switch" aria-checked="false" aria-label="實驗模式">`, 54×30, radius 999, `border:2px dashed var(--ink)`, track `--patch` (off) / `--yellow` (on). Knob 22 px circle, 2 px from the edge, slides 24 px in 160 ms: off = cloth fill, solid 2 px ink ring, two tiny closed-eye arcs; on = `--pink` fill, two dot eyes (it woke up). Hit area ≥ 44 px tall.
- Behaviour (recommended): while on, drops cost nothing and can't run out; the real balance is frozen and hidden; earnings are not added; `total / drops / spins / jack / wins` are not incremented; collection unlocks still count. Persist `S.lab` in the save.
- **HUD signals when on** (all three):
  1. The coin number is replaced by `∞` (Baloo 2 800, 34 px) followed by the `z Z` units.
  2. A chip 「實驗中」 sits right after the label 「賴床幣」: yellow bg, dashed 2 px ink, 11 px/900, padding 1px 8px.
  3. The regen line reads 「硬幣無限．不算戰績」, and the stage card gets `box-shadow:0 0 0 4px var(--yellow)`.
- Upgrade buy buttons are disabled while on, with the sheet footnote 「實驗中不能升級。」

### 5.7 Win card

- Overlay inside `.stage` (not full-screen): scrim `rgba(248,239,223,.72)` (cloth, so the scene stays visible but quiet).
- Card: `.patch` (patch bg, radius 20, padding 18, inset dashed ink border), width `min(300px, 86%)`, centred, text centred.
- Contents, top → bottom:
  1. Illustration 120×84 SVG, stitch style: the sleeper sitting on the floor, awake (dot eyes, flat mouth), yellow blanket over the head like a hood, one small star; above the edge behind them, the top of the monster peeking down with `sleep` eyes.
  2. Title, 20 px/900.
  3. Body, 14 px/700, max 2 lines.
  4. Stat line, 12 px `--soft`, digits in Baloo 2: 「這局投了 132 枚．花了 4 分 07 秒」. In experiment mode add the 「實驗中」 chip and use the experiment body copy.
  5. Primary button 「再來一局」: `.btn` from the mock (yellow, dashed 2.5 px ink, pill, 15 px/900, min-width 160, height 44).
  6. Under it, 12 px `--soft` aside line.
- Focus moves to the primary button; Enter/Space activates.

---

## 6. Motion

Principle: three things are always gently alive (monster breath, sleeper snore, slab stroke). Everything else moves only as a reaction, once, for under 0.7 s, then stops.

**Animate**
- **Monster breath**: mound `scale` about its base: y 1 → 0.965, x 1 → 1.02, period 3.4 s ease-in-out (the sister game's `breathe`). Ahoge lags by 0.3 s and rotates ±6°.
- **Monster Z's**: one Z sprite every 3.4 s from the top-right of the mound, same sprite behaviour as the sleeper's but sizes 0.3 / 0.42 world units.
- **Snot bubble**: 3.4 s grow/pop cycle, only in `sleep`.
- **Reaction when a coin lands on the slab** (first contact with y > 0.6 and z < slab front): face → `poke` for 0.5 s and one jelly squash of the mound (scale y 0.9 / x 1.05 → overshoot → 1, 0.45 s, `cubic-bezier(.3,1.6,.5,1)`). Rate-limit to once per 1.2 s; during a shower it stays `joy` and does not re-trigger.
- **Coin landing squash**: on a coin's first contact, mesh `scale` y 0.7 / xz 1.12 → 1 over 160 ms. Visual only; once per coin; skip while more than 12 are mid-air (showers).
- **Coin leaving the edge**: nothing extra on the coin; the `+1 z` pop is the feedback.
- **Prize sew-in**: a new prize does not just drop. At its landing spot draw a dashed ink outline of its footprint on the table (decal, stitch by stitch: reveal the dash array over 0.7 s), then the prize drops from y 3.4 into the outline with the landing squash; outline fades over 0.3 s. (This is the sister game's "新東西是被縫出來的" rule.) Same sew-in for the sleeper at the start of each round (0.9 s) and for the win card's inset border (stroke draws around in 0.6 s, then the content fades in over 0.2 s).
- **Slot hit**: reel `jelly` + monster `joy` 1.4 s.
- **Lucky patch flash** 180 ms; **bomb** and **win** sequences as specified in 3.7 and 4.5.
- **Slab**: unchanged sine stroke. It is the metronome; do not add easing or pauses.

**Do NOT animate**
- The camera. No shake, no zoom, no dolly — not on bombs, not on the win.
- The table, bolsters, skirt, lucky patch (except its 180 ms flash), the background.
- Idle coins and idle prizes (no bobbing, spinning, glinting, sparkles).
- Prize faces, other than the single calm → fall swap.
- HUD numbers (no count-up tween, no pulsing), buttons (only the :active scale), the 「實驗中」 chip (static).
- No confetti, no particles other than the thread dashes and stuffing puffs defined above, no glow, no bloom, no screen flash, no gradients.
- `prefers-reduced-motion`: keep physics, drop breath/jelly/squash/sew-in (objects appear instantly), keep the Z sprites but static for 1.2 s then remove; win sequence without slow motion.

---

## 7. Copy (Traditional Chinese, Taiwan; the monster speaks as 「我」 — cute face, bad mouth)

**First-run hint (monster bubble)**
- 「點檯面投幣。點哪裡掉哪裡。不要點我。」

**Sleeper sleep-talk (small bubble, rotate)**
- 「呼……嚕……」
- 「再五分鐘……」
- 「老闆，我在路上了……」
- 「不是我……是鬧鐘沒響……」
- 「這個明天再弄……」
- 「不要推……」

**Monster comments on progress (once per round each)**
- z > 1.8: 「那個人睡在我的檯面上。你處理一下。」
- z > 2.9: 「欸，他快掉下去了。我先說，我不會救。」
- z > 3.5: 「再一下。我假裝沒看到。」

**Wake-up (sleeper, at the edge)**
- 「蛤？等一下等一下等——」

**Win card**
- Title: 「恭喜，你把人推下床了。」
- Body (rotate): 
  - 「他醒了。我哄了一整晚，你幾枚硬幣就毀掉。」
  - 「全世界只有他起床了。你跟我都還躺著。」
  - 「他去上班了。很好，床又變大了。」
- Stat line: 「這局投了 {n} 枚．花了 {m} 分 {ss} 秒」
- Button: 「再來一局」
- Aside under the button: 「我會再塞一個人上來。反正你也沒別的事。」
- Experiment-mode body: 「用無限硬幣贏的。這樣你也高興喔。」 (+ 「實驗中」 chip; aside: 「這局不算。我有在記。」)

**Experiment mode**
- Label: 「實驗模式」
- Helper: 「硬幣無限，隨便你丟。開著的時候不算戰績，我也不算你的。」
- HUD chip: 「實驗中」
- HUD regen line: 「硬幣無限．不算戰績」
- Toast on: 「實驗模式開了。硬幣無限，尊嚴另計。」
- Toast off: 「實驗結束。歡迎回來當窮人。」
- Upgrade sheet note while on: 「實驗中不能升級。少來。」

**Slot (replaces the current strings; icon names instead of characters)**
- Idle: 「幸運洞集滿 5 枚就拉霸。」
- Spinning: 「拉霸中，不要吵。」
- Three 7s: 「７７７。灑 30 枚再送一個獎品。今天不用起床了。」
- Three of a kind: 「三個{名稱}。灑 18 枚，拿去。」
- Pair: 「兩個一樣。灑 6 枚，聊勝於無。」
- Miss (rotate): 「槓龜。我表示同情，大概。」／「差一點。騙你的，差很多。」／「沒中。但你有努力過，吧。」

**Toasts**
- Out of coins: 「沒幣了。去睡，不要煩我。」
- Out of coins, tapping again within 3 s (face `roll`): 「就說沒了。點我也沒用。」
- Regen full: label only — 「口袋滿了（上限 {n}）」
- Bomb: 「誰把炸彈放在床上。」
- Magnet: 「磁鐵幣。硬幣自己往外走，我省力。」
- Prize sewn in: 「縫了一個新的給你推。不用謝。」
- Sleeper re-placed (new round): 「又一個睡死的。開始吧。」
- Idle 20 s (face `drool`, bubble): 「你也睡著了嗎。那我繼續。」
- Reset: 「全部歸零。我翻個身，當作沒發生過。」
- WebGL failure: 「這台裝置開不了 3D。換個瀏覽器，或者乾脆去睡。」

Punctuation: full-width 「，。？！」; ellipsis 「……」; numbers and `z` units half-width; no exclamation marks in the monster's lines (it is never excited).

---

## 8. Prioritised checklist

### Must (without these it still looks rough)
1. Palette purge: delete navy / mauve / lavender / orange / sky gradient; every material and CSS colour comes from section 0. Single light theme.
2. New camera (56°, fit rule) + new framing: monster 29% / slab 9% / table 43% at 360×480.
3. Back board → leaning monster mound with the big `sleep` face, blush, quilt seams, ahoge. No text in the scene.
4. Lambert + ambient 2.6 / directional 0.55 + one soft shadow map; eyedropper acceptance on table and mound.
5. Coins: 0.14 visual thickness, shaded side, dashed ink ring, Baloo `Z` upright, random yaw, fonts loaded before textures. Four coin types per the table (no blue, no orange).
6. Table as cloth: `#FFF9EE` top, perimeter stitches, cloth-shade skirt, bolsters instead of walls, yellow sewn patch + tab for the lucky zone.
7. The sleeper: model, snore (blanket rise + Z staircase), heavy physics, fall + wake sequence, win card with 「再來一局」.
8. HUD restyle: tokens, fonts, `23 z Z` number, line-icon reels, one-line slot message, dashed patch cards, dashed pill buttons.
9. 實驗模式 switch at the bottom of 收藏冊, with ∞ + 「實驗中」 chip + yellow halo.
10. All new copy from section 7.

### Should (this is what makes it feel "refined")
11. Rounded geometry everywhere (RoundedBox, capsule piping on the front edge).
12. Prizes with calm/fall faces, per the table.
13. Monster reactions: breath, ahoge sway, `poke` + jelly on coin landing, `joy` on slot hit, `frown` on bomb, `roll` when broke.
14. Seam-pop explosion replacing the sphere; magnet chevrons.
15. Sew-in for prizes, the sleeper and the win-card border.
16. Collection cards with prize drawings and stitched silhouettes for locked ones; upgrade badges.
17. Monster progress comments and sleeper sleep-talk bubbles.
18. Mound length `L` adapting to tall phones so there is never a dead band at the top.

### Nice
19. Coin landing squash.
20. Snot bubble on the monster; alternating snore rhythm between monster and sleeper.
21. Knob-with-a-face on the experiment switch.
22. Tap feedback: a dashed ink ring (r 0.36, 0.3 s) on the slab at the drop x.
23. Win-card illustration (ship with title + copy only if short on time).
24. `drool` idle face and its bubble.

### Acceptance — look at a 360×480 screenshot and check
- Squint test: you see one pink shape with a face, one cream field with yellow dots, one small yellow-and-ink figure. Nothing else competes.
- No pixel darker than ink `#5A3A2E` except inside the bomb coin's side.
- Every visible edge either has a stitch line next to it or is a soft rounded form with a shadow. No bare hard polygon edges.
- The `Z` on at least one coin near the front is legible and upright-ish; no row of identical glyphs.
- The monster's eyes are each ≥ 22 px wide.
- The only text inside the canvas is `Z`, `5` and `!`.
