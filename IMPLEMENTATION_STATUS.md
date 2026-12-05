# AFTERIMAGE — Implementation Status

**Repository**: `arhat2303-cpu/AFTERIMAGE`  
**Active Branch**: `arena/bcdfdb24-afterimage`  
**Date**: 2026-12-04  

---

## Completed Features Matrix

| Area | Status | Primary Modules |
| --- | --- | --- |
| Fixed 60 Hz Timestep Clock & Pause Reasons | Complete | `src/game/core/clock.ts` |
| Deterministic 3D Capsule / OBB / Platform Physics | Complete | `src/game/physics/collision.ts` |
| 30 Hz Pose & 60 Hz Event Recorder | Complete | `src/game/recording/recorder.ts` |
| Interpolated Kinematic Playback Sampler | Complete | `src/game/playback/playback.ts` |
| Deterministic Conflict Ordering & Reporting | Complete | `src/game/core/simulation.ts` |
| 20+ Puzzle & Automation Mechanics | Complete | `src/game/core/simulation.ts`, `src/game/puzzles/logicEvaluator.ts` |
| 8-Operator Logic Gates w/ Cycle Guard | Complete | `src/game/puzzles/logicEvaluator.ts` |
| Timeline Manager (40-step Undo/Redo, Groups, Delay) | Complete | `src/game/timeline/timelineManager.ts` |
| NLE Timeline Editor UI Dock (`Q`) w/ Isolated Scrub | Complete | `src/components/TimelineEditor.tsx`, `src/game/core/engineController.ts` |
| 7 Worlds & 20 Verified Campaign Levels | Complete | `src/data/worlds.ts`, `src/game/levels/campaignLevels.ts`, `src/game/levels/expansionLevels.ts` |
| Opening Cinematic (Skippable & Replayable) | Complete | `src/screens/OpeningCinematicScreen.tsx` |
| 12 AURA Lore Terminals & Dialogue Beats | Complete | `src/game/levels/campaignLevels.ts`, `src/game/levels/expansionLevels.ts`, `src/screens/GameplayScreen.tsx`, `src/components/ToastLayer.tsx` |
| Daily Loop (10 Deterministic UTC Templates, 7 Worlds) | Complete | `src/game/levels/specialLevels.ts`, `src/game/levels/dailyTemplates.ts`, `src/screens/ModesScreen.tsx` |
| Sandbox Courtyard & Infinite Factory | Complete | `src/game/levels/specialLevels.ts`, `src/screens/ModesScreen.tsx` |
| Paradox Mode (10 Trials; 7 Pre-Seeded Broken Timelines) & Speedrun | Complete | `src/game/levels/specialLevels.ts`, `src/game/levels/paradoxExpansion.ts`, `src/screens/CampaignScreen.tsx`, `src/screens/ModesScreen.tsx` |
| Cinematic Replay Theatre (4 Cameras, Speed, Scrub, WebM Export) | Complete | `src/screens/ReplayTheatreScreen.tsx`, `src/game/camera/cameraController.ts` |
| 3D Grid Level Creator (26 Tools, Logic Gate Nodes, Visual Wiring) | Complete | `src/screens/LevelCreatorScreen.tsx` |
| Compact Shareable Level Codes (`#level=AI1_...`) | Complete | `src/game/levels/shareCode.ts`, `src/screens/LevelCreatorScreen.tsx`, `src/app/App.tsx` |
| Strict Whitelisted Level JSON Validator (No Code Exec) | Complete | `src/game/levels/schema.ts` |
| Direct Three.js Renderer, GLSL Shaders, Instanced Decor & Optional Bloom | Complete | `src/game/rendering/*`, `src/game/effects/particleSystem.ts` |
| Articulated Humanoid Robot Rig & Procedural Animator | Complete | `src/game/rendering/characterMesh.ts`, `src/game/animation/characterAnimator.ts` |
| Live 3D Animated Main Menu Showcase (5 Echoes) | Complete | `src/components/MenuBackground3D.tsx`, `src/screens/MainMenuScreen.tsx` |
| 12 Skins + Cosmetic Shop + 360° 3D Preview | Complete | `src/data/cosmetics.ts`, `src/components/CharacterPreview3D.tsx`, `src/screens/CollectionScreen.tsx` |
| 32 Achievements & 8 Player Ranks | Complete | `src/data/achievements.ts`, `src/screens/AchievementsScreen.tsx` |
| Local Rankings + Optional `HttpLeaderboardAdapter` | Complete | `src/storage/saveSystem.ts`, `src/screens/LeaderboardsScreen.tsx` |
| Procedural Web Audio Synthesizer w/ Dynamic Echo Stems | Complete | `src/game/audio/soundEngine.ts` |
| Desktop + Native Gamepad API + Multi-Touch Controls & Rebinding | Complete | `src/game/input/inputManager.ts`, `src/components/TouchControls.tsx`, `src/screens/SettingsScreen.tsx` |
| Offline Caching Service Worker (Prod PWA) | Complete | `public/sw.js`, `public/manifest.webmanifest`, `src/main.tsx` |
| Versioned LocalStorage + IndexedDB Persistence & Backups | Complete | `src/storage/saveSystem.ts`, `src/storage/indexedDb.ts` |
| Accessibility, Graphics, Audio & Touch Settings | Complete | `src/screens/SettingsScreen.tsx` |
| Vitest Unit, 20-Level & 7 Pre-Seeded Paradox Headless Solvers (61 tests) | Complete | `tests/unit/*.test.ts` |
| Playwright E2E Spec (CI-configured) | Authored (not executed in sandbox; see Limitations) | `tests/e2e/afterimage.spec.ts`, `playwright.config.ts` |
| Netlify SPA Config & GitHub Actions CI | Complete | `netlify.toml`, `.nvmrc`, `.github/workflows/ci.yml` |

---

## Key Technical Decisions

1. **Direct Three.js over React Three Fiber**: Eliminates per-frame React reconciliation overhead, provides explicit resource disposal (`dispose()`), gives direct control over custom GLSL shaders (`shaders.ts`), and enforces strict separation between the 60 Hz simulation (`WorldSimulation`) and throttled ~15 Hz HUD updates (`GameEngineController`).
2. **Deterministic TypeScript 3D Physics Kernel over WASM Engines**: Guarantees bit-deterministic resets across dozens of consecutive loops, clean non-blocking overlapping kinematic Afterimages, smooth low-curb step-up onto conveyors/bridges (`STEP_UP_HEIGHT = 0.32m`), zero WASM loading issues on iOS Safari or Netlify static hosting, and fast headless Vitest playthrough verification of all 10 campaign levels.
3. **Interpolated Kinematic Playback + Exact-Tick Events**: Recordings capture 30 Hz world transforms (`RECORD_INTERVAL = 2`) plus 60 Hz exact-tick discrete interaction events with deterministic priority (`EVENT_PRIORITY`) and once-per-loop `executedEventIds` guards. This prevents input drift across devices and allows clean delay-shifting of movement and events together.
4. **Native Typed IndexedDB Wrapper with Memory Fallback**: Stores completion replays (capped at 40), custom levels, and draft timelines without extra third-party database dependencies, degrading gracefully in `jsdom` or restricted private-browsing contexts.
5. **Procedural Canvas Textures & Web Audio API**: Avoids large external texture/audio downloads so production bundles deploy cleanly to static hosting with zero broken asset links.
6. **Strict Whitelisted JSON Schema Validation**: `validateLevelData()` / `parseAndValidateLevelJson()` enforces coordinate bounds (`|coord| <= 500`), schema version, array caps (`<= 300`), 512 KB file cap, and explicitly copies only whitelisted `LevelDefinition` keys so arbitrary properties (e.g., `onLoad`) are stripped and no imported code is ever executed.

---

## Verification & Bugs Caught During Testing

- **Fixed `typecheck` script**: Updated `package.json` so `npm run typecheck` runs both `tsconfig.app.json` and `tsconfig.node.json` (instead of a solution root no-op `tsc --noEmit`), and installed `@types/node`.
- **Fixed teleporter visual condition** (`src/game/rendering/sceneRenderer.ts`): Replaced a placeholder `|| true` check with real `evaluateCondition(def.condition, ...)` so unpowered teleporter rings visibly dim until their linked trigger activates.
- **Fixed low-curb step-up physics** (`src/game/physics/collision.ts`): Automated Level 06 headless solver revealed the capsule side-push blocked walking directly onto the 7.5 cm raised conveyor edge (`conv_06_out`). Added `isLowCurbStep` (`penTop <= STEP_UP_HEIGHT`) so players smoothly step onto conveyors and flush bridges without jumping while still colliding with planters (`0.56m`), stoppers (`1.1m`), and walls.
- **Hardened level import & save backup validation** (`src/game/levels/schema.ts`, `src/storage/saveSystem.ts`): Enforced coordinate bounds (`<= 500`), `schemaVersion` checks, explicit property whitelisting (stripping unknown keys), and explicit backup `format` validation.
- **Tightened pre-seeded Paradox trial switch timings** (`src/game/levels/paradoxExpansion.ts`): 60 Hz headless verification caught that long 28–30s timed switches allowed `px_06_out_of_order` to satisfy `SEQUENTIAL` while all switches overlapped simultaneously, and that `px10_alpha` triggered its switch on the exact final tick where `vanish` cleared the actor. Converted `px6` and `px10` switches to crisp 1.4–1.5s pulse timers and padded `endTick` past the event tick so every trial strictly fails untouched and solves via Timeline Editor edits.

---

## Known Limitations & Environment Notes

- **Playwright Browser Execution in Sandbox**: No Chromium/Chrome binary or pre-cached Playwright browser exists in the build sandbox, and Playwright CDN downloads are blocked by sandbox network rules. The E2E spec (`tests/e2e/afterimage.spec.ts`) and `playwright.config.ts` are configured to run automatically in GitHub Actions CI (`.github/workflows/ci.yml`) or any local environment after `npx playwright install chromium`.
- **Live Browser Manual Visual QA**: While WebGL rendering, GLSL shaders, optional Bloom post-processing, articulated rigs, and all React screens compile cleanly with strict TypeScript and headless simulation passes all 61 checks, visual appearance across real desktop/iOS Safari GPUs should be inspected via the live preview or Netlify deploy preview.
- **SSAO Omitted**: Optional subtle Bloom (`EffectComposer` / `UnrealBloomPass`) is shipped; SSAO is intentionally omitted to protect 60 FPS performance on mobile WebGL GPUs.
- **No Hosted Global Leaderboard Server**: Rankings default strictly to genuine local browser storage with zero fabricated scores. `HttpLeaderboardAdapter` / `createLeaderboardAdapter()` is ready for any optional user-hosted endpoint via `VITE_LEADERBOARD_API_URL` and automatically falls back to local storage when offline.
