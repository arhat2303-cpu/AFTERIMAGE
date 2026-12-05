# AFTERIMAGE — Roadmap

This document tracks completed milestones and optional future enhancements beyond the initial playable release of **AFTERIMAGE** (by GlitchWorks).

---

## Completed Foundation & Playable Release (v1.0)

- **Core Engine & Determinism**
  - Fixed 60 Hz simulation kernel decoupled from React UI state.
  - 30 Hz interpolated kinematic pose recording + exact-tick interaction event replay.
  - Non-blocking overlapping Afterimages, deterministic conflict ordering, and visible `TimelineConflict` reporting.
  - Isolated scrub preview simulation (`WorldSimulation.createIsolatedPreview`).
  - Deterministic resets verified across 25 consecutive loops.
- **Advanced Timeline Editor (`Q`)**
  - Horizontal lanes, scrubbing ruler, drag/nudge start delay (joint movement + event shifting), inline rename, recolour, enable/disable, solo, delete, replace slot, hold/vanish after-end toggle, restore original timing, 40-step undo/redo, A/B/C grouping, and event/conflict inspection.
- **Content & Modes**
  - Opening black-screen cinematic (skippable + replayable) & 8 lore terminals revealing AURA and the CHRONOS Institute story.
  - 5 distinct architectural worlds and 10 handcrafted campaign levels (all verified solvable at 60 Hz via automated solver tests).
  - Daily Loop (deterministic UTC date seed), Sandbox Courtyard, Infinite Factory, Paradox Mode (3 levels), and Speedrun Mode.
  - Cinematic Replay Theatre (4 camera modes, speed controls, scrub, per-echo visibility).
  - 3D Grid Level Creator (18 tools, grid snapping, visual signal wiring, undo/redo, save/load, Test Level, strict JSON export/import).
- **Visuals, Audio & Meta**
  - Direct Three.js WebGL renderer with custom GLSL shaders, procedural textures, articulated humanoid robot rig, procedural animations, pooled particles, and live 3D menu showcase.
  - Procedural Web Audio synthesizer with per-world ambient drones/arpeggios and event SFX.
  - 12 original skins + cosmetic categories, GlitchCoins, XP, 8 ranks, 32 achievements, local rankings, full accessibility & settings, key rebinding, versioned LocalStorage + IndexedDB persistence with backup export/import.
- **Tooling & Deployment**
  - Vitest unit & headless simulation suite, Playwright E2E spec, GitHub Actions CI workflow, and Netlify SPA configuration (`netlify.toml`).

---

## Completed Post-v1.0 Expansion (Phases 2–5)

### Phase 2 — Content & Level Expansion ✅
- **Campaign Worlds 06–07**: 10 handcrafted expansion levels (`lvl_11_parity_shift` – `lvl_20_second_sixty_one`) across *The Mirror Spire* (`mirror`) and *The Chrono Foundry* (`foundry`) + 4 additional AURA lore terminals (`term_11`, `term_14`, `term_16`, `term_20`). All 20 campaign levels verified solvable at 60 Hz (`tests/unit/campaignSolver.test.ts` + `tests/unit/expansionVerification.test.ts`).
- **Expanded Paradox Pack**: 7 pre-seeded broken-timeline Paradox trials (`px_04_double_flip` – `px_10_grand_desync`, expanding Paradox Mode to 10 total) where players spawn with pre-recorded conflicting echoes and resolve them via Timeline Editor edits (mute, delay shift, vanish toggle). Verified to fail untouched and pass once edited.
- **Daily Loop Template Variety**: Expanded deterministic UTC templates from 3 to **10** distinct architectural layouts across all 7 worlds (`src/game/levels/dailyTemplates.ts`), verified across 90 dates for determinism and schema validity.

### Phase 3 — Creator & Community Sharing ✅
- **In-Editor Logic Gate Nodes & Advanced Tools**: Expanded Level Creator from 18 to 26 tools (`moving_platform` w/ start/end controls, `rotating_platform`, `teleporter_pair`, `generator_cube`, `generator_raw`, `processor`, `socket`, `raw_material`), added standalone in-editor `NOT`, `XOR`, `SEQUENTIAL`, `SIMULTANEOUS`, and `TIMED_HOLD` gate nodes, plus `AND`/`OR` operator toggling.
- **Compact Shareable Level Codes**: Base64url + deflate-raw (`CompressionStream`, with raw `AI0_` fallback) URL hash export/import (`src/game/levels/shareCode.ts`) with automatic `#level=...` detection on app load and strict `parseAndValidateLevelJson` validation (zero code execution).
- **Optional Verified Backend Adapter**: Added `HttpLeaderboardAdapter` and `createLeaderboardAdapter()` implementing `LeaderboardAdapter` with automatic local offline fallback; defaults strictly to local-only storage unless an API URL is explicitly supplied.

### Phase 4 — Visual & Audio Polish ✅
- **Optional Bloom Post-Processing**: Added `EffectComposer` + `RenderPass` + `UnrealBloomPass` + `OutputPass` toggled via `settings.postProcessing` (default `false`, enabled on `ultra`, automatically disabled when `reducedFlashing` is active). *(Note: SSAO is intentionally omitted to preserve crisp 60 FPS performance on mobile WebGL GPUs.)*
- **WebM Replay Export**: Client-side `canvas.captureStream(30)` + `MediaRecorder` export inside Replay Theatre with codec detection and graceful fallback toast.
- **Dynamic Audio Stems**: `SoundEngine.setActiveEchoCount()` smoothly swells upper harmonic pad voices and lowpass filter cutoff as more Afterimages cooperate.
- **Gamepad Support**: Native `navigator.getGamepads()` polling in `InputManager` with stick deadzone normalization, standard dual-stick button mapping, and dual-rumble haptic pulses.

### Phase 5 — PWA & Performance ✅
- **Offline Service Worker**: Static asset caching worker (`public/sw.js`, `afterimage-static-v1`) registered strictly in production builds (`src/main.tsx`).
- **Instanced Geometry Optimization**: Background spires and foundry monoliths for Worlds 06–07 rendered via `THREE.InstancedMesh` (single draw call per world).

---

## Optional Future Ideas (Beyond Current Release)

- Real-browser visual QA pass across desktop Chrome, Firefox, and iOS Safari GPUs (Playwright E2E runs automatically in GitHub Actions CI).
- Optional hosted server implementing the `HttpLeaderboardAdapter` REST contract (`GET /entries`, `POST /entries`) if global verified leaderboards are desired later.
- Optional SSAO / instanced Afterimage batching for extreme 24+ echo mobile scenarios.
