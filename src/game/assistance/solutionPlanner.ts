import { SIM_HZ } from '@/game/core/constants';
import { WorldSimulation, createIdleInput } from '@/game/core/simulation';
import type {
  GameMode,
  InputState,
  LevelDefinition,
  TimelineRecording,
  Vec3,
} from '@/game/core/types';

/**
 * AFTERIMAGE — VERIFIED SOLUTION PLANNER
 *
 * A deterministic, replayable description of a genuine chamber solution. Plans are plain
 * TypeScript step arrays (walk / wait / interact / grab), transcribed from the proven
 * 60 Hz solver suites. The exact same interpreter is used by:
 *
 *   1. `tests/unit/temporalAssistance.test.ts` — executes every plan against the real
 *      WorldSimulation and asserts the chamber is genuinely completed with zero conflicts.
 *   2. `buildGuideDemonstration()` — produces the recorded Afterimage timelines that the
 *      golden Guide Echo plays back inside the Echo Guide screen.
 *
 * A guide can therefore never be sold for a chamber whose plan does not provably solve it.
 */

export type SolutionCondition = (sim: WorldSimulation) => boolean;

export interface SolutionStep {
  /** Waypoint the live player must reach (world XZ). */
  at?: [number, number];
  /** Waypoint tolerance in metres (matches the solver suite value). */
  tol?: number;
  /** Maximum ticks allowed to reach the waypoint. */
  maxTicks?: number;
  /** Jump on the first tick of the walk (low-gravity hops). */
  jump?: boolean;
  /** Stop the walk early as soon as this is true (teleporters). */
  stopWhen?: SolutionCondition;
  /** Block until this is true (before any walking in this step). */
  until?: SolutionCondition;
  /** Max ticks to wait for `until`. */
  untilTicks?: number;
  /** Interaction pressed after arriving (press + release frame). */
  action?: 'interact' | 'grab';
  /** Whole waiting ticks after the action. */
  holdTicks?: number;
  /** Grab the nearest free item of this kind instead of pressing grab in place. */
  grabKind?: string;
}

export interface ChamberSolutionPlan {
  levelId: string;
  /**
   * Ordered attempts. Every attempt except the last is recorded as a real Afterimage
   * timeline via `finishLoopAndReset()`; the last one must clear the chamber.
   */
  attempts: SolutionStep[][];
  /** Title for each attempt's staged guide step. */
  stageTitles: string[];
  /** Explanations for each attempt's staged guide step. */
  stageDetails: string[];
  /** Chamber object ids highlighted in cyan during each stage. */
  stageTargets: string[][];
  /** Deterministic waypoint the spectator camera frames for each stage. */
  stageFocus?: Array<[number, number, number]>;
}

export interface PlannedAttemptLog {
  attemptIndex: number;
  inputs: InputState[];
  /** Timeline this attempt produced (null for the final live attempt). */
  recording: TimelineRecording | null;
  completed: boolean;
  startTick: number;
  endTick: number;
}

export interface PlannedSolution {
  levelId: string;
  completed: boolean;
  timelines: TimelineRecording[];
  winningRun: TimelineRecording | null;
  /** Loop-window duration covered by the staged solution (max end tick of all loops). */
  durationTicks: number;
  attempts: PlannedAttemptLog[];
  conflicts: number;
  totalTicksPlayed: number;
}

const EPS = 1e-6;

export interface PlanExecutionOptions {
  mode?: GameMode;
}

export function executeSolutionPlan(
  level: LevelDefinition,
  plan: ChamberSolutionPlan,
  options: PlanExecutionOptions = {}
): PlannedSolution {
  const sim = new WorldSimulation(level, { mode: options.mode ?? 'campaign' });
  const attempts: PlannedAttemptLog[] = [];
  let cumulativeTick = 0;
  let conflicts = 0;

  for (let attemptIndex = 0; attemptIndex < plan.attempts.length; attemptIndex++) {
    const steps = plan.attempts[attemptIndex];
    const isFinal = attemptIndex === plan.attempts.length - 1;
    const startTick = cumulativeTick;
    const inputs: InputState[] = [];
    const step = (input: InputState) => {
      const res = sim.step(input);
      inputs.push(input);
      cumulativeTick += 1;
      return res;
    };
    const idle = () => step(createIdleInput());

    for (const s of steps) {
      if (sim.completed) break;

      if (s.until) {
        const limit = s.untilTicks ?? 1200;
        for (let i = 0; i < limit; i++) {
          if (s.until(sim) || sim.completed) break;
          idle();
        }
        if (sim.completed) break;
      }

      if (s.at) {
        const ok = walkTo(sim, s.at[0], s.at[1], {
          maxTicks: s.maxTicks ?? 1100,
          tol: s.tol ?? planTolerance(plan.levelId),
          jump: Boolean(s.jump),
          stopIf: s.stopWhen,
          step,
        });
        if (!ok && !sim.completed) {
          conflicts = Math.max(conflicts, 1);
          throw new Error(
            `[solution ${plan.levelId}] attempt ${String(attemptIndex + 1)} could not reach (${s.at[0]}, ${s.at[1]}) — standing at (${sim.player.position.x.toFixed(2)}, ${sim.player.position.y.toFixed(2)}, ${sim.player.position.z.toFixed(2)}) on tick ${sim.tick}`
          );
        }
      }

      if (s.grabKind) {
        grabNearestKind(sim, s.grabKind, step);
        if (sim.completed) break;
      }

      if (s.action === 'interact') {
        step({ ...createIdleInput(), interactPressed: true, interactHeld: true });
        idle();
      } else if (s.action === 'grab') {
        step({ ...createIdleInput(), grabPressed: true });
        idle();
      }

      if (s.holdTicks && s.holdTicks > 0) {
        for (let i = 0; i < s.holdTicks; i++) {
          if (sim.completed) break;
          idle();
        }
      }
      if (sim.completed) break;
    }

    const endTick = cumulativeTick;
    let recording: TimelineRecording | null = null;
    if (!isFinal) {
      const res = sim.finishLoopAndReset();
      recording = res.saved;
      if (!recording) {
        throw new Error(
          `[solution ${plan.levelId}] attempt ${String(attemptIndex + 1)} produced no Afterimage recording (limit reached or empty recording)`
        );
      }
    }

    attempts.push({
      attemptIndex,
      inputs,
      recording,
      completed: sim.completed,
      startTick,
      endTick,
    });

    if (isFinal && !sim.completed) {
      throw new Error(
        `[solution ${plan.levelId}] final attempt ended without clearing the chamber on tick ${sim.tick}`
      );
    }
  }

  const recorded = attempts
    .map((a) => a.recording)
    .filter((r): r is TimelineRecording => Boolean(r))
    .map((tl, idx) => ({ ...tl, order: idx + 1 }));

  const allEndTicks = [
    ...recorded.map((tl) => tl.frames[tl.frames.length - 1]?.tick ?? 0),
    ...(sim.winningRunRecording
      ? [sim.winningRunRecording.frames[sim.winningRunRecording.frames.length - 1]?.tick ?? 0]
      : []),
  ];

  return {
    levelId: plan.levelId,
    completed: sim.completed,
    timelines: recorded,
    winningRun: sim.winningRunRecording,
    durationTicks: Math.min(
      level.loopSeconds * SIM_HZ,
      Math.max(1, ...allEndTicks.map((n) => Math.ceil(n)))
    ),
    attempts,
    conflicts: sim.conflicts.length + (conflicts > 1 ? conflicts - 1 : 0),
    totalTicksPlayed: cumulativeTick,
  };
}

/** Approach tolerance per chamber; defaults match the chapter-two solver suite. */
export function planTolerance(_levelId: string): number {
  return 0.42;
}

function walkTo(
  sim: WorldSimulation,
  tx: number,
  tz: number,
  opts: {
    maxTicks: number;
    tol: number;
    jump: boolean;
    stopIf?: SolutionCondition;
    step: (input: InputState) => { loopExpired: boolean; completedNow: boolean };
  }
): boolean {
  for (let i = 0; i < opts.maxTicks; i++) {
    if (opts.stopIf?.(sim) || sim.completed) return true;
    const dx = tx - sim.player.position.x;
    const dz = tz - sim.player.position.z;
    const d = Math.hypot(dx, dz);
    if (d <= opts.tol) return true;
    const input: InputState = {
      ...createIdleInput(),
      moveX: dx / Math.max(EPS, d),
      moveZ: -dz / Math.max(EPS, d),
      sprint: d > 1.2,
      jumpPressed: opts.jump && i === 0,
    };
    opts.step(input);
    if (opts.stopIf?.(sim) || sim.completed) return true;
  }
  return (
    Boolean(opts.stopIf?.(sim)) ||
    sim.completed ||
    Math.hypot(tx - sim.player.position.x, tz - sim.player.position.z) <= opts.tol
  );
}

function grabNearestKind(
  sim: WorldSimulation,
  kind: string,
  step: (input: InputState) => { loopExpired: boolean; completedNow: boolean }
): void {
  for (let attempt = 0; attempt < 12; attempt++) {
    const it = Array.from(sim.items.values()).find(
      (x) => x.kind === kind && !x.lockedInId && !x.ownerId && x.visible
    );
    if (!it) return;
    walkTo(sim, it.position.x, it.position.z, {
      maxTicks: 200,
      tol: 0.9,
      jump: false,
      step,
    });
    step({ ...createIdleInput(), grabPressed: true });
    step(createIdleInput());
    if (sim.player.carryingId) return;
  }
}

export interface GuideStage {
  id: string;
  loop: number;
  title: string;
  detail: string;
  /** Number of solution timelines revealed at this stage (progressive staging). */
  revealCount: number;
  /** Loop-window tick range played for this stage. */
  startTick: number;
  endTick: number;
  focus: Vec3;
  targets: string[];
  camera?: { yaw: number; pitch: number; distance: number };
}

export interface GuideDemonstrationData {
  levelId: string;
  /** Every recorded loop of the verified solution, in order, plus the final run. */
  timelines: TimelineRecording[];
  /** Count of genuine Afterimage loops (stars) — the final run is additional. */
  timelinesUsed: number;
  /** Playable loop-window length for the guided playback. */
  durationTicks: number;
  stages: GuideStage[];
  conflicts: number;
  /** Input traces per attempt (used by determinism tests, never by the renderer). */
  attemptInputs: InputState[][];
}

/**
 * Builds the Echo Guide demonstration from a verified plan.
 * The demonstration is derived from real recorded timelines, so what the player watches is
 * literally the same puzzle solution that the test-suite proves clears the chamber.
 */
export function buildGuideDemonstration(
  level: LevelDefinition,
  plan: ChamberSolutionPlan
): GuideDemonstrationData {
  const planned = executeSolutionPlan(level, plan);
  const finalRun = planned.winningRun;
  const timelines = finalRun ? [...planned.timelines, finalRun] : [...planned.timelines];
  if (!planned.completed) {
    throw new Error(`[guide ${plan.levelId}] demonstration did not clear the chamber`);
  }
  if (planned.conflicts > 0) {
    throw new Error(`[guide ${plan.levelId}] demonstration triggered timeline conflicts`);
  }

  const loopEnds = planned.timelines.map(
    (tl) => tl.frames[tl.frames.length - 1]?.tick ?? Math.round(level.loopSeconds * SIM_HZ)
  );
  const finalEnd =
    finalRun?.frames[finalRun.frames.length - 1]?.tick ?? Math.round(level.loopSeconds * SIM_HZ);
  const maxWindow = Math.max(1, ...loopEnds, finalEnd);

  const stages: GuideStage[] = plan.attempts.map((_, idx) => {
    const isFinal = idx === plan.attempts.length - 1;
    const revealCount = isFinal ? timelines.length : idx + 1;
    const end = isFinal ? maxWindow : Math.max(1, loopEnds.slice(0, idx + 1).reduce((a, b) => Math.max(a, b), 0));
    const focus = plan.stageFocus?.[idx]
      ? { x: plan.stageFocus[idx][0], y: plan.stageFocus[idx][1], z: plan.stageFocus[idx][2] }
      : focusForAttempt(level, plan, idx);
    return {
      id: `${plan.levelId}_stage_${idx + 1}`,
      loop: idx + 1,
      title: plan.stageTitles[idx] ?? `Loop ${idx + 1}`,
      detail: plan.stageDetails[idx] ?? '',
      revealCount,
      startTick: 0,
      endTick: Math.min(maxWindow, Math.max(1, Math.ceil(end))),
      focus,
      targets: plan.stageTargets[idx] ?? [],
      camera: { yaw: idx % 2 === 0 ? 0.55 : -0.55, pitch: 0.5, distance: 12 },
    };
  });

  return {
    levelId: plan.levelId,
    timelines,
    timelinesUsed: planned.timelines.length,
    durationTicks: Math.min(Math.round(level.loopSeconds * SIM_HZ), Math.ceil(maxWindow)),
    stages,
    conflicts: planned.conflicts,
    attemptInputs: planned.attempts.map((a) => a.inputs),
  };
}

function focusForAttempt(
  level: LevelDefinition,
  plan: ChamberSolutionPlan,
  attemptIndex: number
): Vec3 {
  const steps = plan.attempts[attemptIndex] ?? [];
  const pts = steps
    .map((s) => s.at)
    .filter((p): p is [number, number] => Array.isArray(p));
  if (pts.length === 0) return { x: level.spawn.x, y: level.spawn.y, z: level.spawn.z };
  const targets = plan.stageTargets[attemptIndex] ?? [];
  const targetPoint = findTargetPosition(level, targets);
  if (targetPoint) return targetPoint;
  return {
    x: pts.reduce((a, p) => a + p[0], 0) / pts.length,
    y: 0.6,
    z: pts.reduce((a, p) => a + p[1], 0) / pts.length,
  };
}

/** Resolves an object id to its authored world position for camera framing/highlights. */
export function findTargetPosition(level: LevelDefinition, ids: string[]): Vec3 | null {
  const map = new Map<string, Vec3>();
  const push = (id: string, p: Vec3) => {
    if (!map.has(id)) map.set(id, { x: p.x, y: p.y, z: p.z });
  };
  level.plates?.forEach((p) => push(p.id, p.position));
  level.switches?.forEach((p) => push(p.id, p.position));
  level.items?.forEach((p) => push(p.id, p.position));
  level.receivers?.forEach((p) => push(p.id, p.position));
  level.sockets?.forEach((p) => push(p.id, p.position));
  level.doors?.forEach((p) => push(p.id, p.position));
  level.mirrors?.forEach((p) => push(p.id, p.position));
  level.temporalLocks?.forEach((p) => push(p.id, p.position));
  level.reconstructions?.forEach((p) => push(p.id, p.position));
  level.barriers?.forEach((p) => push(p.id, p.position));
  level.bridges?.forEach((p) => push(p.id, p.position));
  level.generators?.forEach((p) => push(p.id, p.position));
  level.processors?.forEach((p) => push(p.id, p.position));
  level.teleporters?.forEach((p) => push(p.id, p.position));
  level.beamReceivers?.forEach((p) => push(p.id, p.position));
  level.elevators?.forEach((p) => push(p.id, p.position));
  level.movingPlatforms?.forEach((p) => push(p.id, p.start));
  level.terminals?.forEach((p) => push(p.id, p.position));
  level.transformingBlocks?.forEach((p) =>
    p.states?.forEach((s) => push(p.id, s.position))
  );
  for (const id of ids) {
    const found = map.get(id);
    if (found) return found;
  }
  return null;
}
