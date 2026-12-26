# Rendering recommendation — coin pusher, "stitched line art" look (three r160)

## Verdict

Drop all lights and PBR. Render every piece **unlit with exact palette colours** (`MeshBasicMaterial`), give each piece a **solid ink silhouette from an inverted hull whose width is measured in device pixels**, keep **stitch dashes inside the canvas textures** (never on the silhouette), bevel the coins with a small **lathe profile** and tint the rim with vertex colours, ground everything with **one instanced, stencil-merged flat blob-shadow layer**, and shoot it with a **long-lens (22° FOV) or orthographic camera** fitted to the bed. Coins become one `InstancedMesh` per type. This needs no post-processing, keeps native MSAA, and costs about 30 draw calls. I built this in a standalone page and screenshotted it next to the current look; the difference is large and the result has no artifacts at 2× DPR.

Evidence (all in `/tmp/claude-0/s/265808703128/scratchpad/research/`):

| file | what it shows |
|---|---|
| `before_after.png` | left: current materials/camera; middle: recommendation, 22° perspective; right: same, orthographic |
| `new.png`, `new_zz.png` | recommendation full frame (390×600 CSS px @2×) and an 6× nearest-neighbour zoom |
| `sheet.png` | 4-up zoom: `new` (recommended) / `toon` / `stock` (hull on plain CylinderGeometry) / `sink` (naive world-normal hull) |
| `test.html` | the working page; query switches `?v=old|new&shade=toon&geo=stock&out=sink&cam=ortho|wide` |
| `shot.js` | Playwright runner: `node shot.js name="v=new&cam=ortho"` |

**Verified by screenshot** (SwiftShader Chromium, test page carries a CSP meta with the same script-src allow-list): importmap + `RoundedBoxGeometry` from jsdelivr load under that CSP; hull outline on instanced lathe coins, rounded boxes and a tilted coin; the two hull failure modes and their fixes; unlit vs toon; stencil-merged shadows; perspective-22 / ortho / current-wide framing; palette colours come out byte-exact (`#F6CE6B`, `#E8869B`, `#5A3A2E`, `#FFF9EE`, `#F8EFDF` are the top colours in the PNG histogram).
**From knowledge, not measured**: phone frame times and draw-call budgets (SwiftShader timings are meaningless), the post-process and `OutlineEffect` comparisons, behaviour of 16-bit depth buffers.

---

## 0. Module setup (needed for RoundedBoxGeometry)

Addons import the bare specifier `three`, so the game must switch to an importmap and import `three` through it (otherwise two copies of three load). The importmap must come before the first module script.

```html
<script type="importmap">{"imports":{
  "three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js",
  "three/addons/":"https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as CANNON from 'https://cdn.jsdelivr.net/npm/cannon-es@0.20.0/dist/cannon-es.js';
```

Renderer:

```js
const DPR = Math.min(devicePixelRatio || 1, 2);
renderer = new THREE.WebGLRenderer({ antialias:true, alpha:true, stencil:true, powerPreference:'high-performance' });
renderer.setPixelRatio(DPR);          // no tone mapping, no lights, no shadowMap
```

---

## 1. Outlines — inverted hull, pixel-constant, solid

**Recommendation: one shared `ShaderMaterial` hull (back faces, pushed out along the normal in the screen plane by N device pixels, then pulled slightly toward the camera).** Keep silhouettes solid; put the dashes in textures.

Comparison:

| technique | constant width | cost | verdict |
|---|---|---|---|
| **Inverted hull, custom shader (below)** | yes — exact at silhouettes, 0.8–1.0× around a flat coin at 52° tilt | +1 draw call per instanced batch / per mesh, vertex-only work, MSAA kept | **use** |
| `OutlineEffect` (examples/jsm/effects) | roughly (thickness is a ratio, not pixels) | re-renders the whole scene with swapped materials; no fix for the resting-surface problem below; splits at hard normals | no |
| Screen-space edge detect (depth+normal Sobel) | yes | extra normal/depth pass + full-screen pass at DPR 2, loses default-framebuffer MSAA, noisy in coin piles | no — too expensive for mid-range phones and not cleaner |
| Outline baked into face texture | n/a | free | only for interior marks; a baked rim line doubles up with the silhouette line and vanishes when the coin tilts |

Two things break a naive hull, both seen in `sheet.png`:

1. **Hard normals split the hull** (`stock` panel: plain `CylinderGeometry` leaves gaps and whiskers at the rim). Fix: the hull geometry must have smooth normals. `LatheGeometry` and `RoundedBoxGeometry` already do, so the same geometry serves both body and hull.
2. **A world-space push sinks the hull into whatever the piece rests on** (`sink` panel: the near edge of every flat coin has no line, plus z-fight hairs). Fix: displace only in view-space XY, then move the vertex toward the camera by just enough to stay on the supporting plane. This is the important bit of the shader.

```js
const INK = '#5A3A2E', LINE_CSS_PX = 2.5;            // 2.5 CSS px ≈ 0.045 world units at the framing below; try 2.0–2.5
const outlineUniforms = {
  uPx:   { value: LINE_CSS_PX * DPR },                // device pixels
  uResY: { value: 1 },                                // drawing-buffer height, set in resize()
  uColor:{ value: new THREE.Color(INK) } };
const outlineMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, uniforms: outlineUniforms,
  vertexShader: `
    uniform float uPx; uniform float uResY;
    void main(){
      #ifdef USE_INSTANCING
        mat4 m = modelMatrix * instanceMatrix;
      #else
        mat4 m = modelMatrix;
      #endif
      vec4 mv = viewMatrix * m * vec4(position, 1.);
      vec3 vn = normalize(mat3(viewMatrix) * mat3(m) * normal);
      float w = (projectionMatrix[3][3] == 0.) ? -mv.z : 1.;      // perspective : orthographic
      float s = uPx * w * 2. / (uResY * projectionMatrix[1][1]);  // world units spanned by uPx pixels at this depth
      mv.xy += vn.xy * s;                                         // widen in the screen plane only
      mv.z  += s * ((1. - vn.z*vn.z) / clamp(-vn.z, .35, 1.) + .15); // stay on top of the resting surface
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `
    uniform vec3 uColor;
    void main(){ gl_FragColor = vec4(uColor, 1.);
      #include <colorspace_fragment>
    }` });

function withOutline(mesh){                           // works for Mesh and InstancedMesh
  let o;
  if (mesh.isInstancedMesh){
    o = new THREE.InstancedMesh(mesh.geometry, outlineMat, mesh.instanceMatrix.count);
    o.instanceMatrix = mesh.instanceMatrix;           // share the buffer: one upload per frame for both
    scene.add(o); mesh.userData.hull = o;             // keep o.count = mesh.count each frame
  } else { o = new THREE.Mesh(mesh.geometry, outlineMat); mesh.add(o); }
  o.frustumCulled = false; o.renderOrder = -1;
  return mesh;
}
// in resize(): outlineUniforms.uResY.value = h * DPR;
```

Do not `normalize(vn.xy)`: it is unstable for normals pointing at the camera and makes the near edge 30% heavier. Uniform instance scale only (non-uniform scale skews normals).

**Dashed silhouette?** No. A hull has no parameter along the silhouette, so dashes would have to come from screen position or UVs and would crawl as coins move and rotate. Solid ink outside, stitches inside is also exactly what the mock does (`.ink` solid shapes vs `.stitch` seams). Stitches go in textures (section 5).

Interior creases (coin face ↔ rim, pusher top ↔ front) get no hull line. Separate them by flat tone (section 2), not by a baked ink line.

---

## 2. Shading — unlit, with an authored rim tone

**Recommendation: `MeshBasicMaterial` everywhere, no lights.** "Shading" is one authored darker flat tone on side surfaces.

- Coins: one material `MeshBasicMaterial({ map: faceTexture, vertexColors: true })`. Vertex colour is white on the two faces and a tint on bevel + side wall. Verified tint `[.80,.70,.66]` (multiplies the base: yellow `#F6CE6B` → rim `#DFB058`).
- Boxes: per-face material arrays; top = base colour/texture, sides = one authored darker flat (`#F6A6B5` top → `#E8869B` sides for the pusher; `#FFF9EE` bed top → `#EBDCC6` skirt; walls `#F1E3CD`).

Why not `MeshToonMaterial` + 2-step `gradientMap`: tested (`sheet.png`, `toon` panel). With the smooth normals the hull needs, the thin rim falls in the same band as the face and the coin reads as a flat sticker; fixing that needs split normals, which break the hull. Toon also makes colours depend on tumble angle (banding flips as coins rotate), drifts off the palette, and costs a lit fragment shader. Unlit gives byte-exact palette colours and a rim that is always the same quiet step darker — that is what reads as drawn rather than "untextured 3D".

What stops the sticker look, in order of effect: the rim tone, the 0.028 bevel (the tinted ring is visible from above as a thin lip), the hull line wrapping under the near edge, and the offset blob shadow.

---

## 3. Contact shadows — one instanced flat blob layer, merged with stencil

**Recommendation: a single `InstancedMesh` of flat discs lying on the support surface, ink colour at 16% alpha, with a stencil test so overlapping blobs do not double-darken.** One draw call, no shadow map, no lights, and it is flat (matches "no gradients"). Real shadow maps would re-render 170 casters per frame, need lit materials, and give noisy slivers at this scale.

```js
const shadowGeo = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI/2);
const shadowMat = new THREE.MeshBasicMaterial({
  color: INK, transparent: true, opacity: .16, depthWrite: false,
  stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const shadows = new THREE.InstancedMesh(shadowGeo, shadowMat, MAX_PIECES);
shadows.frustumCulled = false; shadows.renderOrder = 1; scene.add(shadows);

// per frame, for each coin/prize i (r = radius, or half-diagonal for boxes):
const PUSH_TOP = .71;                                   // pusher top y
const onPusher = b.position.z < pusherBody.position.z + 2.5 && b.position.y > PUSH_TOP;
const sy   = onPusher ? PUSH_TOP : 0;                   // support height
const lift = Math.max(0, b.position.y - sy);
dummy.position.set(b.position.x + .05 + lift*.25, sy + .004, b.position.z + .07 + lift*.35);
dummy.rotation.set(0,0,0); dummy.scale.set(r*1.06, 1, r*1.06); dummy.updateMatrix();
shadows.setMatrixAt(i, dummy.matrix);
// after the loop: shadows.count = n; shadows.instanceMatrix.needsUpdate = true;
```

Requires `stencil:true` on the renderer (default in r160, set it explicitly; the default flipped in r163). Shadows of coins stacked on coins land on the table and peek out from under the lower coin, which reads correctly. Hide the shadow (scale 0) once a coin has fallen past the front edge.

---

## 4. Geometry

**Coins — `LatheGeometry` profile with a 0.028 quarter-round bevel, 32 radial segments, 2 arc steps.** 576 triangles; body and hull share it.

```js
function coinGeo(R, h, b = .028, seg = 32, rim = [.80,.70,.66]){
  const P = [], e = .0015, A = 2;                        // e: tiny duplicate ring so the face/rim colour edge is crisp
  P.push(new THREE.Vector2(0,-h/2), new THREE.Vector2(R-b-e,-h/2));
  for (let i=0;i<=A;i++){ const a=-Math.PI/2+i/A*Math.PI/2; P.push(new THREE.Vector2(R-b+Math.cos(a)*b, -h/2+b+Math.sin(a)*b)); }
  for (let i=0;i<=A;i++){ const a=i/A*Math.PI/2;            P.push(new THREE.Vector2(R-b+Math.cos(a)*b,  h/2-b+Math.sin(a)*b)); }
  P.push(new THREE.Vector2(R-b-e,h/2), new THREE.Vector2(0,h/2));
  const g = new THREE.LatheGeometry(P, seg);             // bottom→top order gives outward normals (verified)
  const p = g.attributes.position, uv = g.attributes.uv, col = new Float32Array(p.count*3);
  for (let i=0;i<p.count;i++){
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i), r=Math.hypot(x,z);
    const face = Math.abs(Math.abs(y)-h/2) < 1e-5 && r < R-b-e*.5;
    uv.setXY(i, .5 + x/(2*R)*(face&&y<0?-1:1), .5 - z/(2*R));   // planar; mirror ONLY bottom-face verts
    col.set(face ? [1,1,1] : rim, i*3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
```

Planar UVs mean one square texture covers both faces and the rim samples the texture's outer ring (plain base colour). Physics stays `CANNON.Cylinder(R,R,h,10)`.

**Pusher, walls, prizes — `RoundedBoxGeometry(w, h, d, 4, radius)`.** It keeps BoxGeometry's six material groups and per-face UVs, so the existing 6-material arrays still work, and its normals are smooth so the hull works unchanged. Verified radii: pusher `.16` (h = .7), walls/backboard `.12`, pillow prize `.15` (h = .36). Radius must be ≤ half the smallest dimension. Segments 4 looked smooth at 2× in the screenshots (other values not tested). Keep the bed slab a plain `BoxGeometry` (its top must be flat edge to edge; hull works acceptably on it because only the outer silhouette shows).

Cylinder prizes (clock, monster): reuse `coinGeo(R, h, .05, 32)`. Cones/spheres: `SphereGeometry(r, 20, 14)`; for cones use a lathe with a rounded tip so normals are smooth.

Note on the pusher face: the front face is only 0.7 tall and is seen at 52° from above, so a face drawn there is ~15 CSS px high (visible in `new.png` — too small). Draw the face on the **top** texture near the front edge, or raise the pusher front. That is a design call for whoever owns the pusher.

---

## 5. Camera, crispness, textures

**Camera: perspective, FOV 22°, elevation 52°, distance solved so the bed fits.** At 22° the line art stays nearly parallel (no keystone "tunnel" like the current 50°, compare `before_after.png` left vs middle) while the pusher still reads as moving in depth. Orthographic (right panel) is the purest flat-illustration look and fills a portrait canvas best; it is a valid alternative if the team prefers it — the outline shader handles both. The plane-raycast aiming code works with either.

```js
const ELEV = 52*Math.PI/180, TARGET = new THREE.Vector3(0,.3,.9);
const DIR = new THREE.Vector3(0, Math.sin(ELEV), Math.cos(ELEV));
const FIT = []; for (const x of [-BED_W/2-.5, BED_W/2+.5])            // points that must stay in frame
  for (const [y,z] of [[0,FRONT+.1],[-.6,FRONT+.1],[.8,-2.2],[4,-2.6]]) FIT.push(new THREE.Vector3(x,y,z));
camera = new THREE.PerspectiveCamera(22, 1, 1, 200);

function resize(){
  const w = st.clientWidth, h = st.clientHeight; if(!w||!h) return;
  renderer.setSize(w, h, false); outlineUniforms.uResY.value = h*DPR;
  camera.aspect = w/h; const v = new THREE.Vector3(); let lo = 5, hi = 120;
  for (let i=0;i<24;i++){ const d=(lo+hi)/2;
    camera.position.copy(TARGET).addScaledVector(DIR,d); camera.lookAt(TARGET);
    camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    let ok = true; for (const p of FIT){ v.copy(p).project(camera); if (Math.abs(v.x)>.97||Math.abs(v.y)>.97) ok=false; }
    ok ? hi=d : lo=d; }
  camera.position.copy(TARGET).addScaledVector(DIR,hi); camera.lookAt(TARGET);
  camera.near = hi-12; camera.far = hi+14; camera.updateProjectionMatrix();   // tight range = precise depth for the hull bias
}
```

Trim the `[4,-2.6]` fit point (backboard top) if the bed should fill more of the canvas; the backboard is the tallest thing in frame.

**Anti-aliasing / DPR:** `antialias:true` on the default framebuffer, DPR capped at 2, no post-processing (so MSAA is free and lines stay crisp). `uPx = cssWidth × DPR` keeps the ink the same CSS width on every phone. Do not go to DPR 3: 2.25× the fill for no visible gain with 2.5 px lines.

**Textures:**

```js
const MAXA = renderer.capabilities.getMaxAnisotropy();
function tex(draw, size = 512){
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, MAXA); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
```

- Coin faces 512² (a coin is ~80–130 device px across; 512 leaves headroom for tilt and anisotropy). Pusher top/front and backboard sign 1024². Bed cloth 512², repeat 3×4. Power-of-two sizes so mipmaps work.
- Build textures after `await document.fonts.ready`, otherwise glyphs are drawn in the fallback font and never update.

**One stitch weight.** Size texture strokes in world units so they match across pieces: `STITCH_WORLD = 0.033` (≈ 0.73 × the outline, the same ratio as the mock's `.thin` to `.stitch`). Round caps, dash ≈ 2.3 w, gap ≈ 2.2 w, and on closed rings round the dash count so the ring closes cleanly:

```js
const STITCH_WORLD = .033;
function coinFace(bg, fg, glyph, R){ return tex((g,s)=>{
  g.fillStyle = bg; g.fillRect(0,0,s,s);                           // fill the whole square: the rim samples the edge
  const w = s*STITCH_WORLD/(2*R);
  g.strokeStyle = fg; g.lineWidth = w; g.lineCap = 'round';
  const r = s*(.5-(.028+.055)/(2*R)), per = 2*Math.PI*r, n = Math.round(per/(w*4.5)), u = per/n;
  g.setLineDash([u*.52, u*.48]); g.beginPath(); g.arc(s/2,s/2,r,0,Math.PI*2); g.stroke(); g.setLineDash([]);
  g.fillStyle = fg; g.font = '900 '+s*.4+'px "Baloo 2","Noto Sans TC",system-ui,sans-serif';
  g.textAlign='center'; g.textBaseline='middle'; g.fillText(glyph, s/2, s*.53); }, 512); }
```

For box textures the same rule: `lineWidth = size × STITCH_WORLD / faceWorldWidth`; on non-square faces draw at the face's aspect (or pre-scale the context) so dashes are not stretched. Test palette for coins: normal `#F6CE6B` bg / ink glyph; big `#E8869B` / `#FFF9EE`; bomb `#5A3A2E` / `#F6A6B5`; magnet `#FFF9EE` / ink.

---

## 6. Performance budget

**Yes, make coins `InstancedMesh` — one per coin type (4), capacity ~200 each, plus one hull InstancedMesh per type sharing the same `instanceMatrix`.**

```js
const im = new THREE.InstancedMesh(coinGeo(T.r,T.h), new THREE.MeshBasicMaterial({map:coinFace(T.c,T.fg,T.g,T.r), vertexColors:true}), 200);
im.count = 0; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(im); withOutline(im);
// per frame per type: for each live coin k → dummy.position.copy(body.position); dummy.quaternion.copy(body.quaternion);
//   dummy.updateMatrix(); im.setMatrixAt(k, dummy.matrix);
// then: im.count = n; im.userData.hull.count = n; im.instanceMatrix.needsUpdate = true;
// removal: swap the last live coin into the freed slot (keep coin.slot in the coins[] record).
```

Budget (test page measured 33 draw calls and 146k triangles with 100 coins and unmerged scenery):

| item | draw calls |
|---|---|
| coins: 4 types × (body + hull) | 8 |
| shadows | 1 |
| bed, 2 walls, backboard (+ hulls) | ~10 (bed uses a material array → several calls; merge to one texture if you want fewer) |
| pusher (6 groups) + hull | 7 → 2 if the top/front share one atlas texture |
| prizes, ≤6 × (body + hull) | ≤12 |
| **total** | **~30–40** |

From knowledge: mid-range phones are comfortable below ~100 draw calls and ~300k triangles for unlit materials; the current game is already at 60–170 calls from coins alone, each with a PBR fragment shader. Worst case here is 170 coins × 576 tris × 2 = 196k triangles, vertex-bound and cheap. If needed, drop coin `seg` to 24 (432 tris; still round at this size). Overdraw is low: everything is opaque except the shadow layer. Physics (cannon-es, 170 cylinders) will remain the dominant cost, not rendering.

---

## Pitfalls

- **Two copies of three**: after adding the importmap, every import must use `'three'`, not the full URL.
- **Hull on hard-normal geometry** (`BoxGeometry`, `CylinderGeometry`, low-poly `ConeGeometry`) splits at edges. Use lathe / rounded box, or accept it only where edges are never on the silhouette.
- **Do not use world-normal expansion** for pieces that rest on surfaces — the near edge loses its line (see `sink` panel). Use the view-space shader above as is.
- **Planar coin UVs**: mirror only bottom-*face* vertices. Mirroring by `y<0` makes the side wall interpolate across the whole texture and smears glyph colours along the rim (I hit this; it shows as faint streaks).
- **Float tolerance** when classifying face vs rim vertices (`r < R-b-e*.5`), otherwise random rim vertices stay white.
- Hull `InstancedMesh.count` must follow the body's `count`; both need `frustumCulled = false` (bounding sphere is that of one coin at the origin).
- `uResY` must be the drawing-buffer height (`cssHeight × DPR`) and be updated on every resize, or the line width drifts.
- Stencil: nothing else in the scene should write stencil; the buffer is cleared each frame by default (`autoClearStencil`).
- The hull's toward-camera bias (≈ 0.6–1.2 line widths in depth) can put a sliver of ink over a neighbouring piece it touches; that reads as a contact line and is fine, but do not raise the `.15` constant much (at `.6` the near edge got visibly heavier).
- Canvas text before fonts load; non-power-of-two canvases (no mipmaps → shimmering stitches); forgetting `colorSpace = SRGBColorSpace` (washed-out colours).
- `MeshBasicMaterial({color})` with a map multiplies; use white (`0xffffff`) for textured materials.
- Outline colour uses `#include <colorspace_fragment>`; without it the ink renders too dark/wrong.
- Perspective at 22° sits much farther from the bed than the current camera (distance is solved per aspect); anything that assumed the old camera distance (pop positions, raycast plane is fine) should be rechecked.
