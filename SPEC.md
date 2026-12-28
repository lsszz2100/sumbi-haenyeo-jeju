# SUMBI — The Breath of Jeju · Design & Build Spec (v1)

A single-file, dependency-free-at-runtime WebGL 3D browser game for the **12 Days of Astra** contest
(astra-games.ycombinator.com, deadline EOD Jan 5 2027; judged on technical work + open code & prompts).

**One-line pitch:** You are a Jeju haenyeo — a Korean free-diving woman of the sea. One breath per dive,
no tanks. Pry abalone, conch and sea urchin from basalt reefs before your breath runs out, then break
the surface at the edge of your lungs and blow the *sumbi* — the whistle of the haenyeo.

**Why it is unique:** no other entry is a Korean *haenyeo* (UNESCO Intangible Cultural Heritage)
freediving game; its core mechanic is **breath-timing**: surfacing inside the "golden sumbi" zone
(20–40 % breath left) multiplies your haul ×1.5, and you must leave juvenile shells in the sea
(taking one costs points) so the reef feeds tomorrow's tide.

Everything is procedural (geometry, textures, audio) except the MIT-licensed **three.js** library,
bundled into ONE html file (target < 1.5 MB). No network calls at runtime.

---

## 0. Non-negotiables
- Runtime: modern desktop & mobile browsers, WebGL2, **keyboard + mouse (pointer lock) and touch**.
- Single-file build: `dist/index.html` (all JS/CSS inlined; no external fonts, images, scripts, fetches).
- Deterministic world: seeded PRNG so tests are repeatable.
- No personal data, no analytics, no cookies, no external URLs in the game page except the MIT/three.js credit.
- 60 fps target on integrated GPUs; a Quality setting (Auto/Low/High) caps `pixelRatio` (1 / 1 / min(dpr,2)).
- Pause when the tab is hidden; the game must never crash on lost pointer lock.
- Full bilingual UI: **English primary + Korean secondary** (toggle EN / 한국어; auto from `navigator.language`).

---

## 1. Controls
| Action | Desktop | Touch |
|---|---|---|
| Look | mouse (pointer lock) | drag on right half |
| Swim forward / back | W / S (along view direction incl. pitch) | left joystick Y |
| Strafe | A / D | left joystick X |
| Ascend / descend | Space / C | ▲ / ▼ buttons |
| Sprint (kick) | Shift (drains breath ×1.6) | SPRINT toggle button |
| Pry / interact / rest at tewak | hold **E** | PRY button (hold) |
| Blow sumbi whistle (at surface) | F (cosmetic + score flourish) | WHISTLE button |
| Pause | Esc / P | ‖ button |

Arrow keys also turn the view (yaw/pitch) so keyboard-only play and automation work without pointer lock.

---

## 2. World
Coordinate space: **y = 0 is mean sea level**; the cove opens toward −z; the shore is at +z.
- Play area: roughly x ∈ [−60, 60], z ∈ [−70, 48], depth 0 to −30 m.
- **Sea floor**: one 150×150 plane, ~140×140 segments, displaced by `floorHeight(x, z)`:
  - shore rises for z > 30 (rocky basalt headland, up to +7 m above sea level at z ≈ 46),
  - gentle sand shelf 0 → −5 m between z = 30 → 8,
  - slope down to −9 m around z = −5, −17 m at z = −28, −27 m far reef at z = −55,
  - low-frequency value-noise bumps (±1.2 m) + a sandy channel near x = 0.
  - Vertex-coloured: pale wet sand (shallow) → grey-green rubble → dark basalt reef (deep).
  - `floorHeight(x,z)` is exported and used for camera collision (camera y ≥ floor + 0.55) and item anchoring.
- **Shore dressing (above water, z > 34)**: clusters of hexagonal **basalt columns** (5–9 m tall), a
  **bulteok 불턱** (crescent dry-stone shelter, radius ~3 m, 1.4 m wall) with a small flickering fire
  (warm point light + ember particles), a rack of spare tewaks. Simple, low-poly, moody dawn lighting.
- **Reef boulders**: ~130 displaced icosahedron rocks (3 base geometries, InstancedMesh, per-instance
  scale/rotation/colour variation) placed by seeded PRNG across z ∈ [−55, 22]; ~40 of them are registered
  as **item anchors** (top surface point = centre + (0, r·0.55, 0)).
- **Kelp forest**: ~110 kelp ribbons (each 7 segments tall, 4–11 m), swaying in the vertex shader
  (bend grows with height; phase per plant); dark olive with golden-lit edges under caustics.
- **Fish schools**: 3 schools × 36 fish via InstancedMesh (simple tapered body + tail), looping on
  elliptical paths with sinusoidal bob; the school scatters when the player comes within 6 m.
- **Ambient particles**: marine snow (floating specks, Points, additive), bubbles from the player.
- **Sea surface**: 220×220 m plane (160×160 segments) at y = `seaLevel`, custom ShaderMaterial, 4
  Gerstner waves computed in the vertex shader + analytic normals in the fragment shader; `DoubleSide`.
  - From **above**: deep teal gradient by facing angle, fresnel sky reflection, sharp sun glints
    (Blinn–Phong, sun direction), thin white foam on crests and near the shoreline rocks.
  - From **below**: **Snell's window** — a bright refracted sky+sun disc overhead (critical angle
    ≈ 48.6°, i.e. `refract()` with eta = 1/1.333), animated; outside the window, total internal
    reflection = dark shimmering teal mirror of the deep. This is the signature underwater shot.
  - Uniform `uUnderwater` (0/1) switches look; the surface also acts as the dive/surface boundary
    (player crosses y = seaLevel).
- **Sky** (seen above water, and through Snell's window): gradient dome (dawn winter morning: peach
  horizon → pale blue zenith), sun disc + glow low over the sea at −z, drifting procedural cloud bands.
- **Lighting**: hemisphere light (sky #bfe3ff / ground #1d3b3a), directional sun (warm #ffe2b8, from
  the horizon side), ACES tone mapping, exposure ≈ 1.05. **Caustics**: procedural (no texture file)
  animated caustic function added via `onBeforeCompile` to terrain + rock + item materials, weighted by
  `max(0, worldNormal.y)`, switched on underwater (uniform strength 0 → 1).
- **God rays**: ~10 large additive quads/cones slanting down from the surface with a soft gradient +
  noise shader, slowly drifting; only visible underwater.
- **Underwater fog/absorption**: `scene.fog` = `FogExp2` — above water light haze (density 0.0035,
  colour #cfe4ee); underwater switches to deep teal (#0a4e63) at density 0.022 (high tide: 0.030
  murkier) — lerp over 0.35 s when crossing the surface. Also a CSS full-screen overlay: subtle blue
  tint + vignette underwater, and a **breath vignette** that closes in below 30 % breath.

---

## 3. Game loop
**A day = 5 dives.** Tide changes every dive.

Tide table (`TIDES[diveIndex]`, 0-based):
| Dive | EN | 한국어 | seaLevel offset | current | fog density |
|---|---|---|---|---|---|
| 0 | Low Tide | 조금 | −0.6 m | 0.05 | 0.020 |
| 1 | Rising Tide | 오름 | +0.3 m | 0.55 | 0.024 |
| 2 | High Tide | 만조 | +1.0 m | 0.30 | 0.028 |
| 3 | Ebb | 지는 물 | +0.2 m | 0.70 | 0.026 |
| 4 | Great High | 큰 만조 | +1.2 m | 0.45 | 0.030 |

The current is a horizontal push vector (direction rotates per tide) added to the player's velocity while underwater.

### State machine
`TITLE → DIVING ⇄ SURFACED(rest at tewak) → … → SUMMARY → TITLE` (plus `BLACKOUT` inside a dive, and `PAUSED` overlay).

- **Start** at the tewak: player at surface (eye y ≈ seaLevel + 0.35), at `(0, ·, 8)`; the **tewak** (orange
  pumpkin-shaped buoy, 0.9 m wide, with a rope and a net **mangsari 망사리** hanging under it) floats 2 m away.
- **DIVING**: breath (0–100 %) drains: `2.1 %/s + 0.045 %/s per metre below 4 m`, ×1.6 while sprinting.
  Depth = `seaLevel − camera.y`.
- **Items** (respawn every dive, seeded by dive index): 28 items anchored on reef rocks / floor:
  - **Abalone 전복** — value 10, pry 0.8 s, shallow & mid (depth ≤ 20 m)
  - **Conch 소라** — value 7, pry 0.9 s, shallow & mid (depth ≤ 16 m)
  - **Sea urchin 성게** — value 14, pry 1.4 s, deep only (−12 m and deeper)
  - ~30 % are **juveniles** (0.55× scale, slightly greener). Aiming at one shows
    “Juvenile — leave it for the next tide · 어린 것 — 남겨 주세요”. Successfully prying a juvenile
    gives **−5** and the toast “The sea says thank you… and takes 5 points · 바다가 고맙다고 인사합니다 (−5)”.
  - Adult / juvenile is conveyed by size, a small label when aimed, and a tiny shell mark (juvenile has a
    pale ring around the shell lip) — fair, no gotchas.
- **Aiming & prying**: a target is valid when within 2.7 m of the camera and within 13° of the view
  ray; nearest valid target wins. Hold **E**: a pry ring fills over the item's pry time (releasing cancels;
  progress decays 3× fast). On completion: clack + particle burst + floating “+10”; item disappears;
  it is added to the **pending haul** (count + points).
- **Sumbi rating at the surface break**: the first time the camera crosses upward through
  `seaLevel + 0.1` during a dive, record `breathLeft`:
  - `breathLeft ≥ 40 %` → **Leisurely · 여유** ×1.00
  - `20 % ≤ breathLeft < 40 %` → **Golden Sumbi · 황금 숨비** ×1.50  (the sweet spot — ring HUD marks this arc in gold)
  - `breathLeft < 20 %` → **Razor's Edge · 아슬아슬** ×1.25  (and heartbeat audio was pounding)
  - breath reaching 0 → **BLACKOUT 흑잠**: fade to near-black over 1.2 s, “Your fellow haenyeo pulled you
    up. The sea keeps today's haul. · 동료 해녀가 끌어올렸습니다. 오늘 몫은 바다가 가져갑니다”, pending haul lost,
    advance to the next tide, respawn at the tewak with full breath.
  The rating is applied when the haul is **banked**; the HUD shows the rating badge as soon as you surface.
- **Banking / rest**: while surfaced, swim to the tewak (within 4.5 m, camera above water): the haul is
  banked — `diveScore = round(pendingPoints × multiplier)` added to the day total — a chime plays, the
  net dips, “+45 banked (×1.5 Golden Sumbi)” floats. Breath refills at 45 %/s at the surface.
  When breath is full (or after 1.2 s at the tewak), pressing **Space** (or automatically after 1.5 s
  of full breath) begins the next dive: tide advances, new items respawn, dive counter +1
  (after dive 5 → SUMMARY). At the surface, **F** blows the sumbi whistle (cosmetic: ring ripple +
  whistle sound; first whistle of a dive also stamps the rating toast).
- **SUMMARY**: “Today's Muljil · 오늘의 물질” — table of the 5 dives (rating, items, banked points),
  total, rank title, personal best (localStorage `sumbi-best-v1` = {score, date}), buttons
  “Dive Again · 다시 잠수” and “Title · 처음으로”.
  Rank titles: < 80 **First Breath · 첫 숨**, < 180 **Reef Runner · 물질꾼**, < 320 **Skilled Haenyeo · 상군 해녀**,
  < 480 **Master of the Tide · 물때의 달인**, ≥ 480 **Legend of Sumbi · 숨비의 전설**.
- **Scoring safety**: pending points never go below 0 on a juvenile penalty; banked score is final.

### Camera / feel
- Eye height 1.65 m at the surface. FOV 68 above → 78 underwater (lerp). Slight roll (±2°) from strafing.
- Water drag: `v += (target − v) · (1 − exp(−k·dt))` k ≈ 3.2; surface bobbing `sin(t·1.3)·0.06`.
- Swimming through the surface: crossing y = seaLevel plays a splash sound + brief white flash overlay;
  crossing down starts the underwater fog/caustic/god-ray transition.
- Out-of-bounds: soft radial clamp at 65 m from origin with a toast “Stay near the cove · 외항으로 나가면
  위험합니다”; floor collision keeps camera ≥ floor + 0.55.

---

## 4. HUD & UI (DOM overlay on the canvas, CSS only, no frameworks)
- **Title screen** (over the live 3D scene, camera slowly orbiting the cove above the surface):
  - logotype **SUMBI** (wide letter-spacing, serif display + fallback to Georgia), sub “The Breath of Jeju · 제주 해녀의 숨”
  - one-line pitch (EN + KO), big **Dive · 물질 시작** button, “How to Play · 놀이 방법”, settings row
    (Quality Auto/Low/High · Language EN/한국어 · Sound On/Off), “Best: 000 · 최고 기록”.
- **HUD** (only while diving/surfaced):
  - top-left: Dive 2 / 5 · Rising Tide · 오름 ; top-right: day score
  - bottom-centre: circular **breath ring** (SVG, r≈34) — the arc from 20 % to 40 % is gold (the sweet
    spot); ring colour shifts green → amber → red as breath falls; centre text “Breath 62 %”; below
    “Depth 12.4 m · 깊이”
  - bottom-left: pending haul “3 · 32 pts” (and the rating badge after surfacing); bottom-right:
    control hints (fade out after first harvest)
  - centre reticle (dot; becomes a ring while a target is aimed; fills during prying) + prompt text
    under it: `[E] Pry abalone +10 · 전복 캐기` / juvenile warning in amber.
  - toasts top-centre (queue, 2.4 s each): ratings, penalties, banking, tide change.
- **Pause overlay**: Resume · 다시 시작(restart day) · How to Play · settings.
- **How to Play**: compact bilingual card: objective, controls table, the sumbi zone, juvenile rule.
- Accessibility: buttons are real `<button>`s with aria-labels; `prefers-reduced-motion` reduces camera
  bobbing/shake; canvas `role="img" aria-label`. All copy via `i18n.js` `t(key)`; never innerHTML user data.

---

## 5. Audio — WebAudio synthesis only (no files)
`audio.js` with a lazily created `AudioContext` resumed on the first click/key.
- **Above water bed**: brown-noise waves through a lowpass (LFO 300→900 Hz), gentle wind.
- **Underwater bed**: same noise low-passed at 160 Hz + slow amplitude swell + sparse bubble blips.
  Crossfade over 0.4 s on surface/dive transitions.
- **Sumbi whistle** (surfacing, F): breathy noise + sine glide 950 → 1550 → 1150 Hz over 0.9 s with vibrato;
  splash burst before it.
- **Pry clack**: bandpass noise click + short resonant sine (~520 Hz abalone, 380 Hz conch, 260 Hz urchin).
- **Harvest success**: soft pentatonic chime (two notes).
- **Bank chime**: rising arpeggio. **Blackout**: low pitch drop + muffled cut.
- **Heartbeat** under 25 % breath: two 55 Hz sine thumps every 0.9 s, gain ∝ (25 − breath)/25.
- Master gain + Sound On/Off toggle; all audio must be created after a user gesture.

---

## 6. Code architecture (files under `game/`)
```
package.json          three@0.188.0, esbuild (devDeps). scripts: build, test
build.mjs             esbuild bundle (iife, minify, es2020) → inline into dist/index.html; prints size; fails if > 15 MB
src/index.html        template: SEO meta, OG, JSON-LD, inline CSS, <canvas>, DOM UI, __BUNDLE__ placeholder
src/main.js           bootstrap, renderer, resize, loop, state machine, wiring
src/config.js         all tuning constants (tides, items, breath, colors, controls)
src/util.js           seeded PRNG (mulberry32), noise, clamp/lerp/damp, formatting
src/i18n.js           EN/KO string table + t(), language detect/toggle
src/audio.js          WebAudio synth engine
src/world.js          sky, terrain, shore (columns, bulteok, fire), boulders, kelp, anchors
src/water.js          sea-surface ShaderMaterial (Gerstner + Snell's window), caustic injector, god rays, fog control
src/items.js          item meshes (abalone/conch/urchin, adult/juvenile), spawn per dive, aim/harvest logic
src/creatures.js      fish schools (instanced), marine snow, bubbles, embers
src/player.js         pointer-lock look, keyboard/touch controller, swim physics, breath model, collision
src/ui.js             title, HUD updates, prompts, toasts, pause, how-to, summary (DOM only)
src/debug.js          window.__SUMBI debug API (only when ?debug is in the URL)
dist/index.html       built single file (generated; copy to repo root index.html when publishing)
```

### Debug API (for Playwright tests; guarded by `?debug`)
```
window.__SUMBI = {
  ready, state(),                 // {mode, dive, tide, breath, depth, pending:{count,points}, total, rating, seaLevel, playerPos:[x,y,z], items: n, fps}
  start(),                         // start a day (skip title)
  teleport(x, y, z),               // set camera position
  teleportToItem(kind, opts),      // move camera 1.6 m in front of nearest unharvested item of kind ('abalone'|'conch'|'urchin'|'juvenile'), facing it
  aimAtItem(id),                   // aim the camera exactly at an item
  setBreath(n), setSeaLevel? (not needed)
  harvest(id),                     // force-complete prying an item (for tests)
  surfaceNow(), bankNow(),         // helpers
  setTimeScale(x),                 // for fast-forward in tests
  setInput({forward, up, ...})     // optional scripted input
}
```

## 7. Build & verification
- `npm run build` → `dist/index.html` (verify size < 15 MB, expect ~0.9–1.3 MB).
- Headless test with Playwright (Python) + Chromium (SwiftShader WebGL): load `dist/index.html?debug=1`,
  wait for `__SUMBI.ready`, assert: title visible → click Dive → state mode 'diving' → teleport to an
  abalone → aim → hold E → points increase → setBreath(30) → surface → rating 'golden' → bank →
  dive 2 starts with new tide → setBreath(0.4) and wait → blackout → summary after dive 5; no console
  errors / page errors; take screenshots (title, underwater, surface Snell window, HUD low breath, summary).
- CSP meta tag: `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none'; font-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'`.
- No `eval`, no `new Function` in our code, no external links in scripts; only THREE.js bundled.

## 7b. DOM contract (stable hooks for automated tests & capture)
Every screen/element below must exist with exactly this id, and UI state must be readable without pixel-peeping:
- `document.body.dataset.mode` ∈ `title | diving | surfaced | blackout | paused | summary` (set on every state change).
- Title screen (`#screen-title`): `#btn-dive`, `#btn-howto`, `#btn-quality` (cycles Auto→Low→High), `#btn-lang` (EN/한국어), `#btn-sound`, `#best`.
- HUD (`#hud`, hidden unless diving/surfaced/blackout): `#hud-dive`, `#hud-score`, `#hud-haul`, `#hud-breath` (number text), `#breath-arc` (SVG circle with `stroke-dasharray` reflecting breath),
  `#hud-depth`, `#reticle`, `#prompt`, `#pry-bar` (inner fill width 0–100 %), `#toast`, `#badge` (sumbi rating badge after surfacing), `#hud-hints`.
- Pause (`#screen-pause`): `#btn-resume`, `#btn-restart`, `#btn-pause-howto`.
- How to Play (`#screen-howto`): `#btn-howto-close`.
- Summary (`#screen-summary`): `#summary-table` (rows per dive), `#summary-total`, `#summary-rank`, `#btn-again`, `#btn-home`.
- Touch controls container `#touch` with buttons `#t-up`, `#t-down`, `#t-pry`, `#t-sprint`, `#t-whistle`.
- All buttons real `<button type="button">` with visible text from `i18n` (EN default unless Korean browser).
- Input must also work without pointer lock: arrow keys turn, WASD moves, Space/C vertical, Shift sprint, E pry (use `keydown` code, e.g. `KeyW`, `Space`, `KeyC`, `ShiftLeft`, `KeyE`, `KeyF`, `Escape`, `KeyP`).
- Touch: left half drag = virtual joystick (move), right half drag = look, plus the `#touch` buttons.
- Expose `window.__SUMBI.getState()` synchronously (same as `state()`), and `window.__SUMBI.forceSurface()`, `window.__SUMBI.forceBank()`, `window.__SUMBI.skipToSummary()`, `window.__SUMBI.resetDay()` for tests.
- `window.__SUMBI.teleport(x, y, z, yaw?, pitch?)` — yaw/pitch in radians (pitch positive = look up), optional.
- `window.__SUMBI.setLook(yaw, pitch)` — set camera yaw/pitch in radians (pitch>0 looks up).
- `window.__SUMBI.items()` returns array of `{id, kind, juvenile, value, alive, pos:[x,y,z]}`.
- `window.__SUMBI.aimAtItem(id)` places the camera 1.8 m from the item, looking at it (works regardless of current state except title/summary).
- `window.__SUMBI.setBreath(n)` sets breath and keeps it (tests can freeze breath drain with `setTimeScale(0.0001)` or `freezeBreath(true)`).
- `window.__SUMBI.ready === true` once the title screen is interactive and at least one frame rendered.
- Add `window.__SUMBI.config` echoing `{seaLevel, tides}` for assertions.

## 7c. Provided CC0 assets (Poly Haven, CC0 1.0) — already in `assets/`
Use esbuild's data-URL loader (`loader: { '.jpg': 'dataurl' }` in build.mjs) and import them directly, e.g. `import skyUrl from '../assets/sky_1024.jpg'`. Runtime loads them with `THREE.TextureLoader` from the data URL (no network; CSP allows `img-src data:`).
- `sky_1024.jpg` — equirect sky (1024×512). Use `texture.mapping = THREE.EquirectangularReflectionMapping`, `colorSpace = SRGBColorSpace`; set `scene.background = skyTex` **above water** and `scene.environment = skyTex` for PBR reflections; swap `scene.background` to a deep-teal colour while underwater (or leave it, hidden by the sea plane).
- `coast_sand_01_diff_512.jpg` + `coast_sand_01_nor_gl_512.jpg` — sand floor map + normal map (repeat ≈ 22×22, anisotropy 4, `normalScale` ~0.6).
- `seaside_rock_diff_512.jpg` + `seaside_rock_nor_gl_512.jpg` — reef boulder map + normal map.
- `dark_rock_diff_512.jpg` + `dark_rock_nor_gl_512.jpg` — basalt columns / shore rocks.
Vertex colours still multiply the map (use `vertexColors: true` plus `map`) for depth/sand gradients. If a texture fails to load, the game must still run (procedural fallback colour).

## 7d. Code style
Write **readable, well-commented code** (clear names, small functions, section headers). Do NOT golf or minify the source — esbuild minifies for `dist/`. Keep each module self-contained and under ~600 lines where practical.

## 8. Copy (SEO)
- `<title>`: `SUMBI — The Breath of Jeju · 3D Haenyeo Freediving Game`
- meta description (≤ 158 chars): `Dive as a Jeju haenyeo: one breath, one haul. Pry abalone and sea urchin from
  basalt reefs, nail the golden sumbi zone, and leave the young shells behind. Free 3D WebGL game.`
- OG/Twitter cards, canonical `https://lsszz2100.github.io/sumbi-haenyeo-jeju/`, JSON-LD `VideoGame`.
- README.md (English + Korean) with H1 “SUMBI — The Breath of Jeju”, pitch, how to play, controls,
  features, technical notes (shaders, audio, single-file), run/build instructions, license (MIT),
  screenshot links, and a “How it was made” section referencing GPT‑6.3 Astra in Codex + three.js.
