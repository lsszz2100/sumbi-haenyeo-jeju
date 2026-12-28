# SUMBI — The Breath of Jeju · How it was made

**12 Days of Astra entry** · built with **GPT‑6.3 Astra in Codex CLI** + **three.js 0.188 (MIT)**.

- Play: https://lsszz2100.github.io/sumbi-haenyeo-jeju/
- Source: https://github.com/lsszz2100/sumbi-haenyeo-jeju
- Astra Games listing: https://astra-games.ycombinator.com/g/sumbi-the-breath-of-jeju-2bg
- Size: one self-contained HTML file (no external requests, no CDN, no fonts, no images fetched at runtime).

---

## The idea (the prompt I gave Codex)

> Build **SUMBI — The Breath of Jeju**, a 3D browser game about a Jeju *haenyeo* — one of the
> Korean free-diving women of the sea. No tanks, no scuba: **one breath per dive**.
>
> You start at the surface beside your *tewak* (the orange buoy with a net basket). Dive down the
> basalt reef, find abalone (전복), conch (소라) and sea urchins (성게) on the rocks, and pry them
> loose with your *bitchang* (diving tool). The deeper you go, the rarer the catch — and the faster
> your breath runs out.
>
> **The hook is how you come back up.** When you break the surface, your remaining breath decides
> your *sumbi* rating: come up with 20–40 % left and you nail the **Golden Sumbi ×1.5**; scrape up
> under 20 % for a **Razor's Edge ×1.25**; pop up early and it's a plain **Leisurely ×1.0**. Run
> out of breath and you black out (흑잠) — your long-suffering fellow haenyeo drag you up, and the
> sea keeps today's haul. Then swim to the tewak to bank it, blow the *sumbi* whistle, breathe, and
> go again. A day is **5 dives**, and the tide changes every single dive — *Low Tide, Rising Tide,
> High Tide, Ebb, Great High* — with different sea level, current and murk that open the deep
> urchin grounds.
>
> One more rule: **leave the juveniles**. About a third of the shells are young — smaller, paler,
> labelled when you aim at them. Pry one and it costs you 5 points. The reef has to feed tomorrow's
> tide.
>
> Make it look like a place you would want to dive in: a dawn sky over a basalt headland, a dry-stone
> *bulteok* shelter with a small fire, kelp bending in the swell, fish scattering from you, sunlight
> in shafts, caustics crawling over the rocks and the **Snell's window** when you look up from the
> deep. Synthesize all sound with WebAudio (waves, bubbles, heartbeat at low breath, the surfacing
> whistle). Build the whole thing as **one single HTML file** with three.js, procedural geometry and
> only a handful of CC0 Poly Haven textures. It must run on desktop and mobile, at 60 fps, bilingual
> English / Korean, and never make a network request.

The full engineering brief given to Codex is in [`SPEC.md`](SPEC.md).

## How it was built

1. **Competition analysis** — scraped the Astra Games gallery (public MCP endpoint) for the top 20
   liked entries and the prompts of the top games. The pattern: one-sentence unique idea,
   authentic real-world place, high production value, share prompt + code. Nothing on the board was
   Korean — so the Jeju haenyeo was the gap to fill.
2. **Design** — wrote `SPEC.md` (mechanics numbers, tide table, HUD contract, SEO copy, debug API
   for automated tests).
3. **First playable** — the brief was turned into working code module by module: the Gerstner +
   Snell's window water shader, procedural caustics injected through `onBeforeCompile`, god rays,
   vertex-shader kelp, instanced fish schools, the basalt shore and bulteok fire, the tewak, the
   three harvest species (adult/juvenile), the breath model, the WebAudio synth, the DOM HUD in
   EN + KO, and the debug API. (Codex's 5-hour usage window was exhausted at first, so this first
   pass was written directly against `SPEC.md` while waiting for the reset.)
4. **Codex review & refactor pass** — once the Codex window reset, **GPT‑6.3 Astra in Codex CLI
   (0.179.0)** was given the whole repository and ran a full review pass: it fixed state-machine
   edge cases (resurfacing, tide advance, blackout, banking safeguards, pause navigation,
   pointer-lock rejection, input cleanup, resize), floor/boundary collision ordering, non-uniform
   instanced normals and undefined GLSL operations in the water shader, kelp shader math,
   per-frame allocations, audio gain scheduling, redundant DOM writes and mobile UI wrapping
   (+438 / −327 lines across 11 files), rebuilt the bundle and verified the physics numerically.
5. **Single-file build** — `build.mjs` bundles with esbuild (IIFE, minified) and inlines the JS + CSS
   into `dist/index.html`; the CC0 textures are inlined as data URLs by esbuild's dataurl loader.
6. **Automated verification** — Playwright + headless Chromium (SwiftShader WebGL2) drives the
   whole game loop through `window.__SUMBI` (`?debug=1`): title → dive → aim → hold E to pry →
   juvenile penalty → surface in the golden zone → bank at the tewak → next tide → blackout →
   urchin → pause → summary → restart — 39/39 checks — plus SEO/meta checks, console-error checks
   and a network-request audit, re-run after the Codex pass.
7. **Security & privacy review** — no network APIs, CSP `default-src 'none'`, no `eval`, no
   `innerHTML` from data, no personal data, localStorage holds only the best score. Dependency:
   three.js 0.188 (MIT, ~123k★) scanned from the official npm tarball; textures are CC0 from Poly Haven.

## Tech notes

- **Water**: 4 Gerstner waves in the vertex shader, analytic normals in the fragment shader; above
  water it mixes deep teal + sky reflection + sun glints + crest foam; below water it computes
  `refract()` against the up vector and draws Snell's window (critical angle 48.6°) around the
  bright sky, total internal reflection elsewhere.
- **Caustics**: a procedural `abs(sin)`-field animated in time, injected into terrain / rock / item
  materials, weighted by the world normal's Y and faded in underwater.
- **Underwater look**: `FogExp2` absorption lerped between air haze and deep teal, additive god-ray
  planes, floating marine snow, rising bubble particles, CSS breath vignette below 30 % breath.
- **Audio**: every sound is synthesized (oscillators + filtered noise): waves above, low rumble
  below, bubble blips, pry clacks, harvest chimes, a surfacing whistle (950→1550→1150 Hz) and a
  55 Hz heartbeat under 25 % breath.
- **Fairness**: aiming at a juvenile shows “Juvenile — leave it for the next tide · 어린 것 — 남겨
  주세요” in amber; prying it is always a choice.

## Controls

| Action | Desktop | Touch |
|---|---|---|
| Look | mouse (click to capture) / arrow keys | drag right half |
| Swim | W A S D | left joystick |
| Ascend / descend | Space / C | ▲ / ▼ |
| Sprint (burns breath ×1.6) | Shift | SPRINT |
| Pry / bank | hold E | PRY |
| Sumbi whistle | F | WHISTLE |
| Pause | Esc / P | ‖ |

## Licence

Code: MIT. Textures & sky: Poly Haven CC0. three.js: MIT.
