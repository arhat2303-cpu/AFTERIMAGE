# AFTERIMAGE

**A GlitchWorks Original**  
*60 Seconds. Infinite Selves.* · *You are your own teammate.*

AFTERIMAGE is a free-to-play 3D third-person time-loop puzzle, automation, strategy, and adventure browser game built with **React 19**, **TypeScript**, **Three.js (WebGL)**, **Zustand**, and **Vite**.

> **100% Free to Play** — Zero ads, zero paid upgrades, zero loot boxes, zero real-money purchases, and zero required registration.

---

## Core Gameplay Loop

`PLAN → RECORD → RESET → COOPERATE → SYNCHRONIZE → SOLVE`

Inside the abandoned **CHRONOS Institute** temporal research facility, every chamber runs inside a locked **60-second time loop**. Record your movement and interactions, reset the loop (`R`), and cooperate with translucent holographic **Afterimages** of your previous runs—or discard unsuccessful attempts (`T`) without spawning a ghost.

---

## Key Features

- **Deterministic Recording & Playback Engine**
  - Fixed **60 Hz** simulation timestep (`FixedTimestepClock`) decoupled from display refresh rate, pausing automatically when paused, inside the Timeline Editor, viewing terminals, loading, or when the browser tab is hidden.
  - **30 Hz** keyframe transform recording (`TimelineRecorder`) with interpolated kinematic playback (`sampleTimelinePose`) rather than fragile raw keyboard-input replay.
  - Exact-tick interaction event replay with once-per-loop execution guards via stable IDs (`interact_switch`, `hold_switch_start/end`, `grab`, `release`, `insert_socket`, `activate_generator`, `terminal`, `jump`).
  - Non-blocking overlapping Afterimages that activate pressure plates identically to the live player.
  - Deterministic conflict resolution (`OBJECT_ALREADY_HELD`, `SIMULTANEOUS_TOGGLE`, `OBJECT_OUT_OF_RANGE`, `NOT_HOLDING_OBJECT`, `SOCKET_OCCUPIED`, `WRONG_ITEM_TYPE`, `TARGET_UNAVAILABLE`) logged visibly without teleporting objects.
  - Early-finish behavior defaults to holding final position (`hold`), toggleable per track to `vanish`.
- **Advanced NLE Timeline Editor (`Q`)**
  - Horizontal track lanes for every Afterimage with number, name, colour, pattern symbol, duration, start delay, and interaction/jump/conflict markers.
  - Ruler scrubbing with **isolated preview simulation** (`WorldSimulation.createIsolatedPreview`) that never mutates live loop state.
  - Drag or nudge start delay (shifts movement and interaction events together; pre-delay ghosts wait in non-activating `standby`).
  - Inline rename, recolour, enable/disable, solo, delete, replace recording slot, hold/vanish toggle, restore original timing, **40-step Undo/Redo**, and **A / B / C timeline groups**.
- **7 Architectural Worlds & 20 Handcrafted, Verified Campaign Levels**
  1. *World 01 — The Impossible Vault*: **First Echo**, **Double Take**, **Perfect Timing**
  2. *World 02 — Sky Factory*: **The Courier**, **Sky Bridge**
  3. *World 03 — Assembly Error*: **Assembly Line**, **Synchronization**
  4. *World 04 — One Minute Civilization*: **Power Grid**, **The City Within**
  5. *World 05 — The Final Loop*: **The Final Loop**
  6. *World 06 — The Mirror Spire*: **Parity Shift**, **Vertical Echo**, **Resonance Lock**, **Inverted Vault**, **Prism Crossing**
  7. *World 07 — The Chrono Foundry*: **Twin Refiners**, **Split Relay**, **Skyline Expansion**, **Harmonic Cascade**, **Second Sixty-One**
- **20+ Puzzle & Automation Mechanics**
  - Pressure plates, toggle / hold / timed switches, sliding & multi-lock doors, moving platforms, elevators, rotating cross-bridges, weighted crates, energy cubes, animated conveyor belts, light bridges, quantum teleporters, energy receivers, energy barriers, logic gates (`SIGNAL`, `AND`, `OR`, `NOT`, `XOR`, `SEQUENTIAL`, `SIMULTANEOUS`, `TIMED_HOLD` with cycle guard), resource generators, processor machines, construction sockets (with rising city monuments), exit portals, and 12 holographic AURA lore terminals.
- **Additional Playable Modes**
  - **Daily Loop**: deterministic puzzle generated from the current UTC date seed across **10 validated templates** and all **7 worlds**.
  - **Sandbox Courtyard**: open testing playground with every mechanic.
  - **Infinite Factory**: escalating multi-Afterimage refinement & delivery quota challenge.
  - **Paradox Mode**: **10 curated trials** (3 classic + **7 pre-seeded broken-timeline puzzles** solved via Timeline Editor delay/mute/vanish edits).
  - **Speedrun Mode**: millisecond stopwatch overlay per level.
  - **Cinematic Replay Theatre**: plays real saved completion replays (plus the 5-echo Chronos Grand Atrium showcase) with `Orbit`, `Isometric`, `Third-Person`, and `Free Cam` modes, `0.25x–2x` speed, scrubbing, per-echo visibility toggles, and client-side **WebM video export** (`MediaRecorder`).
  - **3D Grid Level Creator**: 26 interactive tools (`0.5m / 1m / 2m` snapping), moving platforms with start/end controls, rotating bridges, teleporter pairs, cube/raw dispensers, refiners, monument sockets, in-editor **Logic Gate nodes** (`NOT`, `XOR`, `SEQUENTIAL`, `SIMULTANEOUS`, `TIMED_HOLD`), `AND`/`OR` visual signal wiring, Undo/Redo, Test Level, IndexedDB save/load, JSON export/import, and **compact shareable `#level=...` URL codes** (deflate-raw base64url, strictly schema-validated with zero code execution).
- **Articulated 3D Character, Shaders, Post-Processing & Audio**
  - Custom articulated humanoid robot rig with procedural animation, Fresnel/scan-line holographic GLSL shaders, pooled particles, spherical temporal reset wave, instanced background architecture (`InstancedMesh`) for Worlds 06–07, optional **subtle Bloom post-processing** (`EffectComposer` / `UnrealBloomPass`, auto-disabled with Reduced Flashing), and live animated 3D main menu.
  - **12 original cosmetic skins** + palettes, trails, reset waves, materialization effects, badges, and titles with interactive 360° 3D turntable preview—bought strictly with gameplay-earned **GlitchCoins**.
  - **32 tracked achievements** (with duplicate-reward prevention), **8 player ranks** (`First Echo` → `Infinite Entity`), **local rankings** (explicitly labelled local, zero fabricated players, plus optional `HttpLeaderboardAdapter` / `createLeaderboardAdapter()`), and procedural **Web Audio API** world soundscapes with **dynamic echo harmonic stems** & SFX.
- **Desktop, Gamepad & Mobile Controls + Offline PWA**
  - Desktop: `WASD`/Arrows, mouse drag or pointer-lock camera, scroll zoom, `Space` jump, `Shift` sprint, `E` interact, `F` grab/release, `Q` timeline editor, `R` finish & reset, `T` discard & retry, `Tab` objectives & hints, `Esc` pause, `M` mute, full key rebinding.
  - Gamepad: native `navigator.getGamepads()` polling with stick deadzone normalization, standard dual-stick mapping, and subtle dual-rumble haptic feedback.
  - Mobile/Tablet: multi-touch virtual joystick, right-side camera drag, Sprint/Grab/Use/Jump buttons, configurable opacity/size/sensitivity, safe-area insets, portrait recommendation banner.
  - Offline PWA: `manifest.webmanifest` + production caching service worker (`public/sw.js`).
  - Accessibility: reduced motion, reduced flashing, instant loop reset, colour-independent Afterimage symbols, AURA dialogue subtitles, FPS counter, graphics presets, resolution scale, shadows, optional bloom, particle density, FPS cap, versioned save backup export/import.

---

## Local Development

**Requirements**: Node.js `>= 20` (LTS Node `22` specified in `.nvmrc` and `netlify.toml`).

```bash
npm install
npm run dev          # Starts Vite dev server at http://0.0.0.0:5173
```

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Run Vite dev server (`0.0.0.0:5173`) |
| `npm run typecheck` | Strict TypeScript checks across `tsconfig.app.json` and `tsconfig.node.json` |
| `npm test` | Run Vitest unit & 60 Hz headless simulation test suite (including 20-level & Paradox solvers) |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run build` | Type-check (`tsc -b`) and build optimized production bundle to `dist/` |
| `npm run preview` | Preview production bundle at `0.0.0.0:4173` |
| `npm run test:e2e` | Run Playwright E2E browser test suite against `dist/` (requires Playwright Chromium installed) |

---

## Netlify Deployment

Configured out of the box via `netlify.toml`:
- **Build command**: `npm run build`
- **Publish directory**: `dist`
- **Node version**: `22` (`.nvmrc` & `[build.environment]`)
- **SPA Redirect**: `/* → /index.html` (`200`)
- **Caching & security headers**: immutable hashed `/assets/*`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.

Connect the GitHub repository in Netlify with zero additional backend configuration or API keys required.

---

## Project Architecture

```text
src/
  app/App.tsx                   # Top-level screen router & audio unlock
  components/                   # MenuBackground3D, CharacterPreview3D, TimelineEditor, TouchControls, ToastLayer
  data/                         # Worlds, cosmetics/ranks, 32 achievements
  game/
    animation/                  # Procedural robot rig animator
    audio/                      # Procedural Web Audio synthesizer
    camera/                     # 3rd-person wall-avoiding & Replay Theatre cameras
    core/                       # constants, types, FixedTimestepClock, WorldSimulation, GameEngineController
    effects/                    # Pooled particle system & temporal reset wave dome
    input/                      # Unified desktop + Gamepad API + multi-touch InputManager
    levels/                     # Strict JSON schema validator, 20 campaign levels, 10 Daily templates, 10 Paradox trials, shareCode.ts
    physics/                    # Deterministic 3D capsule/OBB & cube collision solver
    playback/                   # Interpolated kinematic pose & exact-tick event sampler
    puzzles/                    # 8-operator logic gate evaluator with cycle protection
    recording/                  # 30 Hz pose / 60 Hz event TimelineRecorder
    rendering/                  # Textures, GLSL shaders, articulated RobotRig, SceneRenderer
    timeline/                   # TimelineManager (40-step undo/redo, groups, delay shifts)
  screens/                      # MainMenu, OpeningCinematic, Gameplay, Campaign, Modes, ReplayTheatre, LevelCreator, Collection, Achievements, Leaderboards, Settings
  state/useAppStore.ts          # Zustand UI & progression store (decoupled from 60 Hz simulation)
  storage/                      # Versioned LocalStorage saveSystem & IndexedDB wrapper (w/ memory fallback)
  styles/global.css             # Responsive architectural glassmorphic CSS theme
  utils/math.ts                 # Math, angle interp, Mulberry32 seeded RNG, UTC keys, formatters
tests/
  unit/                         # Vitest tests: Acceptance A–G, logic/timeline, storage/schema/daily, 10-level solver, modes/IndexedDB
  e2e/                          # Playwright E2E suite (desktop Chrome + mobile Pixel 7)
```

See [`IMPLEMENTATION_STATUS.md`](./IMPLEMENTATION_STATUS.md) and [`ROADMAP.md`](./ROADMAP.md) for detailed feature status, technical decisions, known limitations, and planned future expansions.
