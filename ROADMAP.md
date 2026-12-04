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

## Future Phases (Post-v1.0)

### Phase 2 — Content & Level Expansion
- **Campaign Worlds 06–07**: 10+ additional chambers exploring multi-level vertical elevators, chained `XOR`/`TIMED_HOLD` gates, dual-processor automation lines, and 6+ echo symphonies.
- **Expanded Paradox Pack**: 7 additional pre-seeded broken-timeline puzzles where players spawn with pre-recorded conflicting echoes and solve strictly by editing delays/slots inside the Timeline Editor.
- **Daily Loop Template Variety**: Expand procedural UTC templates from 3 to 10+ distinct architectural layouts with automated solvability verification on generation.

### Phase 3 — Creator & Community Sharing
- **In-Editor Logic Gate Nodes**: Visual placement and wiring of `NOT`, `XOR`, `SEQUENTIAL`, `SIMULTANEOUS`, and `TIMED_HOLD` gates, plus generators, processors, teleporters, and moving platform endpoints directly inside the 3D Level Creator.
- **Compact Shareable Level Codes**: Base64url + deflate URL hash export so players can share validated custom levels without requiring a backend server.
- **Optional Verified Backend Adapter**: Plug-in implementation of the existing `LeaderboardAdapter` interface for verified replay-backed global rankings while keeping full offline play free and anonymous.

### Phase 4 — Visual & Audio Polish
- **Post-Processing Pass**: Optional subtle bloom and screen-space ambient occlusion (SSAO) on `high`/`ultra` graphics presets.
- **WebM Replay Export**: Client-side `MediaRecorder` capture inside Replay Theatre for sharing 60-second synchronized solves.
- **Dynamic Audio Stems**: Additional harmonic voices that swell smoothly with each active Afterimage in the chamber.
- **Gamepad Support**: Native `navigator.getGamepads()` polling integrated into `InputManager` with vibration feedback.

### Phase 5 — PWA & Performance
- **Offline Service Worker**: Cache-first static asset worker for full offline play on desktop, iPad, and mobile Safari.
- **Instanced Geometry & Shadow Atlas Optimization**: Further reduce draw calls when running 24 concurrent Afterimages on lower-powered mobile GPUs.
