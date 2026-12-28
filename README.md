# SUMBI — The Breath of Jeju · 숨비 — 제주 해녀의 숨

**A single-file 3D freediving game about the haenyeo of Jeju Island, Korea.**
One breath per dive. Pry abalone, conch and sea urchin from the basalt reef. Break the surface with
the right amount of breath left and blow the *sumbi* — the whistle of the haenyeo.

> **Play now (free, no install):** https://lsszz2100.github.io/sumbi-haenyeo-jeju/
> **Entry:** 12 Days of Astra (Y Combinator × OpenAI) — built with **GPT‑6.3 Astra in Codex CLI** + **three.js**.
> **Astra Games listing:** https://astra-games.ycombinator.com/g/sumbi-the-breath-of-jeju-2bg

[![SUMBI — The Breath of Jeju](screenshots/og.jpg)](https://lsszz2100.github.io/sumbi-haenyeo-jeju/)

![SUMBI gameplay — dive, pry, Golden Sumbi](screenshots/sumbi_gameplay.gif)

| Underwater reef | Snell's window | Golden Sumbi |
|---|---|---|
| ![](screenshots/underwater.jpg) | ![](screenshots/snell.jpg) | ![](screenshots/sumbi.jpg) |
| **Pry an abalone** | **Basalt shore & bulteok fire** | **Today's muljil** |
| ![](screenshots/aim.jpg) | ![](screenshots/shore.jpg) | ![](screenshots/summary.jpg) |

---

## What makes it different

- **One breath, no tanks.** The whole dive is a single lungful — a breath ring with a gold arc marks
  the **Golden Sumbi zone (20–40 % breath left)**. Surface inside it and your haul is multiplied ×1.5.
  Scrape up with under 20 % for ×1.25. Pop up early for ×1.0. Hit 0 and you black out (흑잠) — your
  fellow haenyeo pull you up and the sea keeps today's catch.
- **The tide changes every dive.** Five dives a day — *Low Tide, Rising Tide, High Tide, Ebb, Great
  High* — each with its own sea level, current and murk. Sea urchins only live in the deep, and the
  deep only pays when your lungs allow it.
- **Leave the juveniles.** A third of the shells are young — smaller, paler, flagged when you aim.
  Taking one costs 5 points. The reef has to feed tomorrow's tide.
- **A real place and a real culture.** Jeju *haenyeo* (UNESCO Intangible Cultural Heritage): *tewak*
  buoy, *mangsari* net, *bitchang* tool, *bulteok* fire shelter, and the *sumbi* whistle.
- **Technical showpiece in one HTML file.** Snell's window (total internal reflection + refraction),
  Gerstner waves with analytic normals, procedural caustics, god rays, vertex-shader kelp, instanced
  fish schools, completely synthesized WebAudio sound, bilingual EN/한국어 UI, touch + keyboard,
  no network calls at runtime.

## How to play

1. **Dive** from the surface beside your tewak (click *Dive* → click the scene to capture the mouse).
2. **Swim** down to the reef: `W A S D`, `Space` up, `C` down, `Shift` sprint (burns breath faster).
3. **Aim** at an adult shell — the reticle ring and a prompt appear (`[E] Pry abalone +10`).
   **Hold `E`** to pry it loose. Release cancels.
4. **Watch your breath ring.** When it enters the **gold arc (20–40 %)**, head for the surface.
   The moment you break the surface your **Sumbi rating** is stamped.
5. **Swim to the orange tewak** on the surface to bank the haul (`×1.5` for Golden Sumbi). Breath
   refills; the next tide begins.
6. Five dives make a day. Your best score is saved locally.

| Action | Desktop | Touch |
|---|---|---|
| Look | mouse (click to capture) / arrow keys | drag right half |
| Swim | W A S D | left joystick |
| Ascend / descend | Space / C | ▲ / ▼ |
| Sprint | Shift | SPRINT |
| Pry / bank | hold E | PRY |
| Sumbi whistle | F | WHISTLE |
| Pause | Esc / P | Ⅱ |

### Scoring

| Shell | Points | Pry time | Where |
|---|---|---|---|
| Abalone 전복 | 10 | 0.8 s | shallow – mid (≤ 20 m) |
| Conch 소라 | 7 | 0.9 s | shallow – mid (≤ 16 m) |
| Sea urchin 성게 | 14 | 1.4 s | deep only (≥ 12 m) |
| Juvenile (any) | −5 | — | leave it in the sea |

Ranks: First Breath → Reef Runner → Skilled Haenyeo → Master of the Tide → **Legend of Sumbi**.

## Tech

- **Rendering:** three.js 0.188 (WebGL2), custom GLSL for the sea surface, caustics, god rays and
  kelp sway; `FogExp2` absorption; ACES tone mapping; instanced rocks, fish and bubbles.
- **Assets:** geometry, creatures and audio are 100 % procedural; textures + sky are CC0 from
  Poly Haven (sand, seaside rock, dark rock, sky), inlined as data URLs at build time.
- **Audio:** WebAudio synthesis only — waves above, low rumble below, bubble blips, pry clacks,
  harvest chimes, heartbeat under 25 % breath, the surfacing *sumbi* whistle.
- **Build:** `npm install && npm run build` → esbuild bundles `src/` into a single `dist/index.html`
  (~1 MB, no external requests, strict CSP `default-src 'none'`).
- **Tests:** `python3 test/run_tests.py` drives the full game loop in headless Chromium (Playwright,
  SwiftShader WebGL2) through the `?debug=1` API, checks SEO/meta, console errors and network calls.

## Repository layout

```
index.html          built single-file game (same as dist/index.html)
src/                readable ES modules (main, world, water, items, player, audio, ui, i18n…)
assets/             CC0 textures + sky (Poly Haven)
build.mjs           esbuild single-file inliner
test/               Playwright headless test + media capture scripts
SPEC.md             engineering brief given to Codex
PROMPT.md           the idea, the prompt and how it was made
screenshots/        gameplay captures
```

## How it was made

Written against an engineering brief (`SPEC.md`) — world, shaders, mechanics, audio, UI, single-file
build and a debug API — and then **GPT‑6.3 Astra in Codex CLI** ran a full review/refactor pass over
every module (state machine, collision, shaders, performance, UI), after which the bundle was rebuilt
and the 39-check headless browser suite, security review and single-file audit were re-run.
Details: [`PROMPT.md`](PROMPT.md).

## 한국어 · 日本語 · Español

### 🇰🇷 한국어
**SUMBI — 제주 해녀의 숨**은 제주 해녀가 되어 **숨 한 모금**으로 바다에 내려가는 1인칭 3D 잠수 게임입니다.
수면의 주황색 테왁 곁에서 잠수해 기암(현무암) 암초의 전복(10점)·소라(7점)·성게(14점, 깊은 곳에만)를
빗창으로 캐세요. **숨이 20~40 % 남았을 때 수면을 박차고 올라오면 '황금 숨비 ×1.5'**, 20 % 미만이면
'아슬아슬 ×1.25', 일찍 올라오면 '여유 ×1.0'입니다. 숨이 다하면 흑잠 — 동료 해녀가 끌어올리고 오늘 몫은
바다가 가져갑니다. 어린 전복·소라·성게는 남겨 두세요(−5점). 하루는 5번의 잠수이며 잠수마다
물때가 바뀝니다(조금→오름→만조→지는 물→큰 만조).

**조작:** WASD 이동 · 마우스 시점 · Space 상승 · C 하강 · Shift 전력질주 · E 누르기(채취/저장) · F 숨비 휘슬 · Esc 일시정지.
**한 가지 파일**로 끝나는 무설치 무료 게임입니다(세 사진·효과음 모두 실시간 생성).
👉 https://lsszz2100.github.io/sumbi-haenyeo-jeju/

### 🇯🇵 日本語
**SUMBI — 済州（チェジュ）海女の息**は、済州の海女（ヘニョ）となり、**ひと息**で海にもぐる 3D 素潜りゲームです。
水面のオレンジのテワクから潜り、玄武岩の礁でアワビ・サザエ・ウニをトングで採ります。**残り息 20〜40 % で
水面に浮上すると「黄金のスンビ ×1.5」**。息が尽きると「黒潜」— 仲間の海女に引き上げられ、今日の獲物は海に
返ります。幼い貝は残しましょう（−5点）。一日 5 回の潜水で、潜水ごとに潮が変わります。
👉 https://lsszz2100.github.io/sumbi-haenyeo-jeju/

### 🇪🇸 Español
**SUMBI — El aliento de Jeju** es un juego 3D de buceo libre en el que eres una *haenyeo* de la isla de
Jeju (Corea): **una sola bocanada por inmersión**. Bucea desde tu boya *tewak* y arranca del arrecife de
basalto abulones, caracolas y erizos. Si salas a la superficie con **20–40 % de aire** logras el
**Sumbi Dorado ×1.5**; si te pasas, todo se vuelve negro (흑잠). Deja los ejemplares jóvenes en el mar
(−5 puntos). Cinco inmersiones por día, cada una con su marea.
👉 https://lsszz2100.github.io/sumbi-haenyeo-jeju/

## Licence

MIT © 2026 AI Innovation Studio. three.js — MIT. Textures and sky — CC0 (Poly Haven).
