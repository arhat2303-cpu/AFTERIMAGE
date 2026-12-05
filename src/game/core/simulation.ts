import {
  AFTERIMAGE_COLORS,
  COYOTE_TICKS,
  DYNAMIC_OBJ_GRAVITY,
  DYNAMIC_OBJ_HALF,
  FIXED_DT,
  GRAB_HOLD_FORWARD,
  GRAB_HOLD_HEIGHT,
  JUMP_BUFFER_TICKS,
  MAX_INTERACT_REACH,
  MAX_PLAYBACK_REACH,
  PLAYER_ACCEL_AIR,
  PLAYER_ACCEL_GROUND,
  PLAYER_CARRY_SPEED,
  PLAYER_DECEL_GROUND,
  PLAYER_GRAVITY,
  PLAYER_HEIGHT,
  PLAYER_JUMP_VELOCITY,
  PLAYER_MAX_FALL_SPEED,
  PLAYER_RADIUS,
  PLAYER_SPRINT_SPEED,
  PLAYER_WALK_SPEED,
  SIM_HZ,
} from '@/game/core/constants';
import type {
  ActorRuntimeState,
  AnimationState,
  BarrierRuntimeState,
  BridgeRuntimeState,
  DoorRuntimeState,
  DynamicItemKind,
  DynamicItemRuntimeState,
  ElevatorRuntimeState,
  GameMode,
  GeneratorRuntimeState,
  InputState,
  InteractionPrompt,
  LevelDefinition,
  LogicGateRuntimeState,
  MovingPlatformRuntimeState,
  PlateRuntimeState,
  ProcessorRuntimeState,
  ReceiverRuntimeState,
  RecordedEvent,
  RotatingPlatformRuntimeState,
  SimulationAudioVisualEvent,
  SocketRuntimeState,
  SwitchRuntimeState,
  TimelineConflict,
  TimelineConflictCode,
  TimelineRecording,
  Vec3,
  WorldHudSnapshot,
} from '@/game/core/types';
import {
  resolveCapsuleCollisions,
  resolveCubeCollisions,
  type SolidBoxCollider,
} from '@/game/physics/collision';
import { collectEventsForTick, sampleTimelinePose } from '@/game/playback/playback';
import { evaluateCondition, stepLogicGates } from '@/game/puzzles/logicEvaluator';
import { TimelineRecorder, cloneRecording } from '@/game/recording/recorder';
import { TimelineManager } from '@/game/timeline/timelineManager';
import { clamp, cloneVec3, dist3, distXZ, lerpAngle } from '@/utils/math';

export interface SimulationOptions {
  mode: GameMode;
  maxAfterimages?: number;
  paletteColors?: string[];
  replayOnly?: boolean;
  initialTimelines?: TimelineRecording[];
}

export interface ConflictSummary {
  conflicts: TimelineConflict[];
}

export class WorldSimulation {
  public readonly level: LevelDefinition;
  public readonly mode: GameMode;
  public readonly maxTicks: number;
  public readonly maxAfterimages: number;
  public readonly replayOnly: boolean;
  public paletteColors: string[];

  public tick = 0;
  public loopNumber = 1;
  public exitUnlocked = false;
  public completed = false;
  public completionTick = 0;
  public speedrunElapsedMs = 0;
  public replacingTimelineId: string | null = null;

  // Infinite Factory wave progression
  public infiniteScore = 0;
  public infiniteQuota = 2;
  public infiniteTier = 1;

  public timelineManager: TimelineManager;
  public recorder: TimelineRecorder;
  public player: ActorRuntimeState;
  public afterimages: Map<string, ActorRuntimeState> = new Map();

  public plates: Map<string, PlateRuntimeState> = new Map();
  public switches: Map<string, SwitchRuntimeState> = new Map();
  public doors: Map<string, DoorRuntimeState> = new Map();
  public movingPlatforms: Map<string, MovingPlatformRuntimeState> = new Map();
  public elevators: Map<string, ElevatorRuntimeState> = new Map();
  public rotatingPlatforms: Map<string, RotatingPlatformRuntimeState> = new Map();
  public bridges: Map<string, BridgeRuntimeState> = new Map();
  public receivers: Map<string, ReceiverRuntimeState> = new Map();
  public barriers: Map<string, BarrierRuntimeState> = new Map();
  public logicGates: Map<string, LogicGateRuntimeState> = new Map();
  public generators: Map<string, GeneratorRuntimeState> = new Map();
  public processors: Map<string, ProcessorRuntimeState> = new Map();
  public sockets: Map<string, SocketRuntimeState> = new Map();
  public items: Map<string, DynamicItemRuntimeState> = new Map();

  public conflicts: TimelineConflict[] = [];
  public avEvents: SimulationAudioVisualEvent[] = [];
  public currentPrompt: InteractionPrompt | null = null;
  public colliders: SolidBoxCollider[] = [];
  public activeTerminalId: string | null = null;

  // Stats counters captured since last flush
  public lastLoopStats = {
    switchesFlipped: 0,
    itemsGrabbed: 0,
    structuresBuilt: 0,
    conflictsTriggered: 0,
  };

  private executedEventIds: Set<string> = new Set();
  private lastFootstepCycle = 0;
  private lastCountdownSec = -1;
  private prevExitUnlocked = false;
  private lastSignalSnapshot: Map<string, boolean> = new Map();
  private conflictSeq = 0;
  private lastInteractKeyLabel = 'E';
  private lastGrabKeyLabel = 'F';

  // Keep reference to live player's final recording on victory for Replay Theatre
  public winningRunRecording: TimelineRecording | null = null;

  constructor(level: LevelDefinition, options: SimulationOptions) {
    this.level = level;
    this.mode = options.mode;
    this.maxTicks = Math.max(SIM_HZ * 10, Math.round(level.loopSeconds * SIM_HZ));
    this.maxAfterimages = options.maxAfterimages ?? 24;
    this.paletteColors = options.paletteColors ?? AFTERIMAGE_COLORS.map((c) => c.hex);
    this.replayOnly = Boolean(options.replayOnly);

    const seeded = options.initialTimelines ?? level.initialTimelines ?? [];
    this.timelineManager = new TimelineManager(
      this.maxTicks,
      seeded.map((t) => cloneRecording(t))
    );
    this.recorder = new TimelineRecorder(this.maxTicks);
    this.player = this.createInitialPlayerState();

    this.resetWorld(false);
  }

  setKeyLabels(interactLabel: string, grabLabel: string): void {
    this.lastInteractKeyLabel = interactLabel;
    this.lastGrabKeyLabel = grabLabel;
  }

  private createInitialPlayerState(): ActorRuntimeState {
    return {
      id: 'player',
      isPlayer: true,
      name: 'You',
      color: '#22D3EE',
      shape: 'circle',
      order: 0,
      position: cloneVec3(this.level.spawn),
      velocity: { x: 0, y: 0, z: 0 },
      yaw: this.level.spawnYaw,
      grounded: true,
      animState: 'idle',
      animPhase: 0,
      carryingId: null,
      visible: !this.replayOnly,
      standby: false,
      holdingSwitchId: null,
      teleportCooldown: 0,
      coyoteTicks: 0,
      jumpBufferTicks: 0,
      landTimer: 0,
      interactTimer: 0,
      platformId: null,
      materializeProgress: 0,
    };
  }

  /**
   * Deterministic full world reset from immutable LevelDefinition snapshot.
   * Preserves valid recordings, timeline manager configuration, and loop counter.
   */
  resetWorld(emitResetEvent = true): void {
    this.tick = 0;
    this.exitUnlocked = false;
    this.prevExitUnlocked = false;
    this.completed = false;
    this.completionTick = 0;
    this.activeTerminalId = null;
    this.currentPrompt = null;
    this.conflicts = [];
    this.conflictSeq = 0;
    this.executedEventIds.clear();
    this.lastFootstepCycle = 0;
    this.lastCountdownSec = -1;
    this.lastSignalSnapshot.clear();
    if (this.level.isInfiniteFactory) {
      this.infiniteScore = 0;
    }

    this.player = this.createInitialPlayerState();
    this.recorder.reset();

    // Reset all puzzle entity maps from immutable level definitions
    this.plates.clear();
    for (const p of this.level.plates) {
      this.plates.set(p.id, { id: p.id, pressed: false, occupants: 0, depression: 0 });
    }

    this.switches.clear();
    for (const s of this.level.switches) {
      this.switches.set(s.id, {
        id: s.id,
        active: Boolean(s.initialState),
        remainingTicks: 0,
        heldByCount: 0,
      });
    }

    this.doors.clear();
    for (const d of this.level.doors) {
      this.doors.set(d.id, { id: d.id, open: false, progress: 0 });
    }

    this.movingPlatforms.clear();
    for (const mp of this.level.movingPlatforms) {
      this.movingPlatforms.set(mp.id, {
        id: mp.id,
        position: cloneVec3(mp.start),
        prevPosition: cloneVec3(mp.start),
        t: 0,
        direction: 1,
        pauseTicks: 0,
        active: false,
      });
    }

    this.elevators.clear();
    for (const el of this.level.elevators) {
      this.elevators.set(el.id, {
        id: el.id,
        position: cloneVec3(el.position),
        prevPosition: cloneVec3(el.position),
        t: 0,
        active: false,
      });
    }

    this.rotatingPlatforms.clear();
    for (const rp of this.level.rotatingPlatforms) {
      this.rotatingPlatforms.set(rp.id, {
        id: rp.id,
        angle: 0,
        prevAngle: 0,
        active: false,
      });
    }

    this.bridges.clear();
    for (const b of this.level.bridges) {
      this.bridges.set(b.id, { id: b.id, extended: false, progress: 0 });
    }

    this.receivers.clear();
    for (const r of this.level.receivers) {
      this.receivers.set(r.id, { id: r.id, active: false, itemId: null });
    }

    this.barriers.clear();
    for (const b of this.level.barriers) {
      this.barriers.set(b.id, { id: b.id, active: true, opacity: 1 });
    }

    this.logicGates.clear();
    for (const g of this.level.logicGates) {
      this.logicGates.set(g.id, {
        id: g.id,
        output: false,
        seqProgress: 0,
        holdTicks: 0,
        lastActivatedTicks: {},
      });
    }

    this.generators.clear();
    for (const gen of this.level.generators) {
      this.generators.set(gen.id, {
        id: gen.id,
        spawnedCount: 0,
        cooldownTicks: 0,
        active: false,
      });
    }

    this.processors.clear();
    for (const proc of this.level.processors) {
      this.processors.set(proc.id, {
        id: proc.id,
        processing: false,
        progressTicks: 0,
        inputItemId: null,
        completedCount: 0,
        powered: false,
      });
    }

    this.sockets.clear();
    for (const sock of this.level.sockets) {
      this.sockets.set(sock.id, {
        id: sock.id,
        built: false,
        buildProgress: 0,
        itemId: null,
      });
    }

    this.items.clear();
    for (const it of this.level.items) {
      this.items.set(it.id, {
        id: it.id,
        kind: it.kind,
        position: cloneVec3(it.position),
        velocity: { x: 0, y: 0, z: 0 },
        rotationY: 0,
        ownerId: null,
        lockedInId: null,
        visible: true,
        spawnedRuntime: false,
        teleportCooldown: 0,
      });
    }

    // Spawn kinematic Afterimage actors synced to tick 0
    this.syncAfterimagesList();
    this.updateAfterimagesAtTick(0);

    // Evaluate initial world signals & build colliders
    this.evaluatePlatesAndSignals(false);
    this.rebuildColliders();

    // Capture player spawn snapshot at tick 0
    if (!this.replayOnly) {
      this.recorder.captureFrame(
        {
          tick: 0,
          position: this.player.position,
          yaw: this.player.yaw,
          animState: this.player.animState,
          animPhase: this.player.animPhase,
          grounded: this.player.grounded,
          carryingId: this.player.carryingId,
        },
        true
      );
    }

    if (emitResetEvent) {
      this.emitAV({ type: 'reset_start', position: cloneVec3(this.level.spawn) });
      if (this.timelineManager.getActiveCount() > 0) {
        this.emitAV({ type: 'materialize', position: cloneVec3(this.level.spawn) });
      }
    }
  }

  /**
   * Finalizes current player recording (into a new timeline or replacing armed slot) and resets loop.
   */
  finishLoopAndReset(): { saved: TimelineRecording | null; limitReached: boolean } {
    let saved: TimelineRecording | null = null;
    let limitReached = false;

    if (!this.replayOnly) {
      const replacingId = this.replacingTimelineId;
      const canAdd =
        replacingId !== null || this.timelineManager.getAll().length < this.maxAfterimages;

      if (!canAdd) {
        limitReached = true;
      } else {
        const order = replacingId
          ? (this.timelineManager.getById(replacingId)?.order ?? this.timelineManager.getNextOrder())
          : this.timelineManager.getNextOrder();

        saved = this.recorder.finalize({
          order,
          endTick: this.tick,
          finalState: {
            tick: this.tick,
            position: this.player.position,
            yaw: this.player.yaw,
            animState: this.player.animState,
            animPhase: this.player.animPhase,
            grounded: this.player.grounded,
            carryingId: this.player.carryingId,
          },
          paletteColors: this.paletteColors,
          reuseId: replacingId ?? undefined,
        });

        if (saved) {
          if (replacingId) {
            this.timelineManager.replace(replacingId, saved);
            this.replacingTimelineId = null;
          } else {
            this.timelineManager.add(saved);
          }
        }
      }
    }

    this.loopNumber += 1;
    this.resetWorld(true);
    return { saved, limitReached };
  }

  /**
   * Discards the current attempt without creating an Afterimage and resets the loop cleanly.
   */
  discardLoopAndReset(): void {
    this.replacingTimelineId = null;
    this.resetWorld(true);
  }

  /**
   * Resets the entire level including clearing all recorded timelines.
   */
  restartLevelCompletely(): void {
    const seeded = (this.level.initialTimelines ?? []).map((t) => cloneRecording(t));
    this.timelineManager.load(seeded);
    this.loopNumber = 1;
    this.speedrunElapsedMs = 0;
    this.replacingTimelineId = null;
    this.infiniteTier = 1;
    this.infiniteQuota = 2;
    this.infiniteScore = 0;
    this.winningRunRecording = null;
    this.resetWorld(true);
  }

  armReplaceTimeline(timelineId: string | null): void {
    this.replacingTimelineId = timelineId;
  }

  syncAfterimagesList(): void {
    const tls = this.timelineManager.getAll();
    const keepIds = new Set<string>();
    for (const tl of tls) {
      // If replacing this slot, temporarily hide its old ghost while recording replacement
      const mutedForReplace = this.replacingTimelineId === tl.id;
      keepIds.add(tl.id);
      const existing = this.afterimages.get(tl.id);
      if (existing) {
        existing.name = tl.name;
        existing.color = tl.color;
        existing.shape = tl.shape;
        existing.order = tl.order;
        if (!tl.enabled || mutedForReplace) {
          existing.visible = false;
          existing.standby = false;
        }
      } else {
        this.afterimages.set(tl.id, {
          id: tl.id,
          isPlayer: false,
          name: tl.name,
          color: tl.color,
          shape: tl.shape,
          order: tl.order,
          position: cloneVec3(this.level.spawn),
          velocity: { x: 0, y: 0, z: 0 },
          yaw: this.level.spawnYaw,
          grounded: true,
          animState: 'idle',
          animPhase: 0,
          carryingId: null,
          visible: tl.enabled && !mutedForReplace,
          standby: false,
          holdingSwitchId: null,
          teleportCooldown: 0,
          coyoteTicks: 0,
          jumpBufferTicks: 0,
          landTimer: 0,
          interactTimer: 0,
          platformId: null,
          materializeProgress: 0,
        });
      }
    }
    for (const id of Array.from(this.afterimages.keys())) {
      if (!keepIds.has(id)) this.afterimages.delete(id);
    }
  }

  /**
   * Authoritative 60 Hz simulation step.
   */
  step(input: InputState): { loopExpired: boolean; completedNow: boolean } {
    if (this.completed) {
      return { loopExpired: false, completedNow: false };
    }

    this.tick += 1;
    if (this.mode === 'speedrun') {
      this.speedrunElapsedMs += FIXED_DT * 1000;
    }

    // 1. Update animated mechanical platforms (moving platforms, elevators, rotating platforms)
    this.stepPlatforms();

    // 2. Rebuild solid collision geometry for current tick
    this.rebuildColliders();

    // 3. Update kinematic Afterimage poses FIRST so positions match event ticks
    this.updateAfterimagesAtTick(this.tick);

    // 4. Advance live player capsule physics (if not replay-only)
    if (!this.replayOnly) {
      this.stepLivePlayer(input);
    }

    // 5. Dispatch deterministic interaction events (live player + enabled Afterimages)
    this.dispatchTickInteractions(input);

    // 6. Step timers on timed switches, generators, and processor machines
    this.stepTimersAndMachines();

    // 7. Step dynamic items (crates, energy cubes, raw materials, refined cores)
    this.stepDynamicItems();

    // 8. Evaluate pressure plates, logic gates, doors, bridges, barriers, exit portal
    this.evaluatePlatesAndSignals(true);

    // 9. Update Infinite Factory quota if applicable
    if (this.level.isInfiniteFactory) {
      this.updateInfiniteFactory();
    }

    // 10. Capture live player recorded transform frame (30 Hz)
    if (!this.replayOnly) {
      this.recorder.captureFrame({
        tick: this.tick,
        position: this.player.position,
        yaw: this.player.yaw,
        animState: this.player.animState,
        animPhase: this.player.animPhase,
        grounded: this.player.grounded,
        carryingId: this.player.carryingId,
      });
      this.currentPrompt = this.computeInteractionPrompt();
    }

    // 11. Countdown audio cues in final 10 seconds
    const remainingSec = Math.ceil((this.maxTicks - this.tick) / SIM_HZ);
    if (remainingSec <= 10 && remainingSec >= 1 && remainingSec !== this.lastCountdownSec) {
      this.lastCountdownSec = remainingSec;
      this.emitAV({ type: 'countdown_tick', value: remainingSec });
    }

    // 12. Check victory condition (stepping into unlocked Exit Portal)
    if (!this.replayOnly && !this.level.isSandbox && !this.level.isInfiniteFactory && this.exitUnlocked) {
      const ex = this.level.exit.position;
      const dXZ = distXZ(this.player.position, ex);
      const dY = Math.abs(this.player.position.y - ex.y);
      if (dXZ <= 1.45 && dY <= 1.8) {
        this.completed = true;
        this.completionTick = this.tick;
        this.winningRunRecording = this.recorder.finalize({
          order: this.timelineManager.getNextOrder(),
          endTick: this.tick,
          finalState: {
            tick: this.tick,
            position: this.player.position,
            yaw: this.player.yaw,
            animState: 'idle',
            animPhase: this.player.animPhase,
            grounded: true,
            carryingId: this.player.carryingId,
          },
          name: 'Final Run',
          color: '#22D3EE',
          shape: 'star',
        });
        this.emitAV({ type: 'level_complete', position: cloneVec3(ex) });
        return { loopExpired: false, completedNow: true };
      }
    }

    // 13. Check 60-second timer expiration
    if (this.tick >= this.maxTicks) {
      return { loopExpired: true, completedNow: false };
    }

    return { loopExpired: false, completedNow: false };
  }

  private updateAfterimagesAtTick(worldTick: number): void {
    const timelines = this.timelineManager.getAll();
    for (const tl of timelines) {
      const actor = this.afterimages.get(tl.id);
      if (!actor) continue;
      if (!tl.enabled || this.replacingTimelineId === tl.id) {
        actor.visible = false;
        actor.standby = false;
        continue;
      }

      const pose = sampleTimelinePose(tl, worldTick);
      actor.visible = pose.visible;
      actor.standby = pose.standby;
      actor.position.x = pose.position.x;
      actor.position.y = pose.position.y;
      actor.position.z = pose.position.z;
      actor.yaw = pose.yaw;
      actor.grounded = pose.grounded;
      // Reflect TRUE owned carrying state (so if a grab conflicted, ghost animates honestly!)
      const actuallyCarrying = actor.carryingId !== null;
      if (!actuallyCarrying && pose.animState.startsWith('carry_')) {
        actor.animState = pose.animState.replace('carry_', '') as AnimationState;
      } else if (actuallyCarrying && (pose.animState === 'idle' || pose.animState === 'walk' || pose.animState === 'run')) {
        actor.animState = `carry_${pose.animState}` as AnimationState;
      } else {
        actor.animState = pose.animState;
      }
      actor.animPhase = pose.animPhase;
      actor.materializeProgress = pose.standby
        ? 0.25
        : clamp((worldTick - tl.delayTicks) / 24, 0, 1);
      if (actor.interactTimer > 0) actor.interactTimer = Math.max(0, actor.interactTimer - FIXED_DT);
    }
  }

  private stepLivePlayer(input: InputState): void {
    const p = this.player;
    p.materializeProgress = clamp(this.tick / 18, 0, 1);
    if (p.teleportCooldown > 0) p.teleportCooldown--;
    if (p.landTimer > 0) p.landTimer = Math.max(0, p.landTimer - FIXED_DT);
    if (p.interactTimer > 0) p.interactTimer = Math.max(0, p.interactTimer - FIXED_DT);

    // Carry player with moving / rotating support platform from previous tick
    let conveyorVx = 0;
    let conveyorVz = 0;
    if (p.grounded && p.platformId) {
      const sup = this.colliders.find((c) => c.id === p.platformId);
      if (sup) {
        if (sup.deltaX) p.position.x += sup.deltaX;
        if (sup.deltaY) p.position.y += sup.deltaY;
        if (sup.deltaZ) p.position.z += sup.deltaZ;
        if (sup.deltaAngle) {
          const rx = p.position.x - sup.cx;
          const rz = p.position.z - sup.cz;
          const c = Math.cos(sup.deltaAngle);
          const s = Math.sin(sup.deltaAngle);
          p.position.x = sup.cx + rx * c - rz * s;
          p.position.z = sup.cz + rx * s + rz * c;
        }
        if (sup.conveyorVx) conveyorVx = sup.conveyorVx;
        if (sup.conveyorVz) conveyorVz = sup.conveyorVz;
      }
    }

    // Normalized camera-relative horizontal input
    let ix = input.moveX;
    let iz = input.moveZ;
    const len = Math.sqrt(ix * ix + iz * iz);
    if (len > 1) {
      ix /= len;
      iz /= len;
    }

    // Forward vector from cameraYaw: ( -sin(yaw), -cos(yaw) ) so yaw=0 looks toward -Z
    const sinY = Math.sin(input.cameraYaw);
    const cosY = Math.cos(input.cameraYaw);
    const moveWorldX = ix * cosY - iz * sinY;
    const moveWorldZ = -ix * sinY - iz * cosY;
    const moveMag = Math.sqrt(moveWorldX * moveWorldX + moveWorldZ * moveWorldZ);

    const isCarrying = p.carryingId !== null;
    const isSprinting = input.sprint && !isCarrying && moveMag > 0.15;
    const targetSpeed = isCarrying
      ? PLAYER_CARRY_SPEED
      : isSprinting
        ? PLAYER_SPRINT_SPEED
        : PLAYER_WALK_SPEED;

    const targetVx = moveWorldX * targetSpeed + conveyorVx;
    const targetVz = moveWorldZ * targetSpeed + conveyorVz;

    const accel = p.grounded
      ? moveMag > 0.05
        ? PLAYER_ACCEL_GROUND
        : PLAYER_DECEL_GROUND
      : PLAYER_ACCEL_AIR;

    const maxStep = accel * FIXED_DT;
    const dvx = targetVx - p.velocity.x;
    const dvz = targetVz - p.velocity.z;
    const dLen = Math.sqrt(dvx * dvx + dvz * dvz);
    if (dLen <= maxStep) {
      p.velocity.x = targetVx;
      p.velocity.z = targetVz;
    } else if (dLen > 1e-6) {
      p.velocity.x += (dvx / dLen) * maxStep;
      p.velocity.z += (dvz / dLen) * maxStep;
    }

    // Face movement direction smoothly
    if (moveMag > 0.08) {
      const desiredYaw = Math.atan2(moveWorldX, moveWorldZ);
      p.yaw = lerpAngle(p.yaw, desiredYaw, 1 - Math.exp(-15 * FIXED_DT));
    }

    // Coyote time & jump buffer
    if (p.grounded) {
      p.coyoteTicks = COYOTE_TICKS;
    } else if (p.coyoteTicks > 0) {
      p.coyoteTicks--;
    }

    if (input.jumpPressed) {
      p.jumpBufferTicks = JUMP_BUFFER_TICKS;
    } else if (p.jumpBufferTicks > 0) {
      p.jumpBufferTicks--;
    }

    if (p.jumpBufferTicks > 0 && p.coyoteTicks > 0) {
      p.velocity.y = PLAYER_JUMP_VELOCITY;
      p.grounded = false;
      p.coyoteTicks = 0;
      p.jumpBufferTicks = 0;
      p.platformId = null;
      this.recorder.recordEvent(this.tick, 'jump', undefined, p.position);
      this.emitAV({ type: 'jump', position: cloneVec3(p.position) });
    }

    // Gravity
    p.velocity.y = Math.max(-PLAYER_MAX_FALL_SPEED, p.velocity.y - PLAYER_GRAVITY * FIXED_DT);

    // Integrate tentative position
    const wasGrounded = p.grounded;
    const preVy = p.velocity.y;
    const nextPos: Vec3 = {
      x: p.position.x + p.velocity.x * FIXED_DT,
      y: p.position.y + p.velocity.y * FIXED_DT,
      z: p.position.z + p.velocity.z * FIXED_DT,
    };

    // Resolve capsule collisions against level geometry & platforms
    const resolved = resolveCapsuleCollisions(
      nextPos,
      p.velocity,
      PLAYER_RADIUS,
      PLAYER_HEIGHT,
      this.colliders
    );

    p.position = resolved.position;
    p.velocity = resolved.velocity;
    p.grounded = resolved.grounded;
    p.platformId = resolved.supportId;

    if (!wasGrounded && p.grounded && preVy < -3.5) {
      p.landTimer = 0.16;
      this.emitAV({ type: 'land', position: cloneVec3(p.position), value: Math.abs(preVy) });
    }

    // Fall safety rescue back to spawn without breaking loop
    if (p.position.y < this.level.fallResetY) {
      p.position = cloneVec3(this.level.spawn);
      p.velocity = { x: 0, y: 0, z: 0 };
      p.grounded = false;
      p.platformId = null;
      this.emitAV({ type: 'teleport', position: cloneVec3(p.position) });
    }

    // Check teleporter pads
    if (p.teleportCooldown === 0) {
      for (const tp of this.level.teleporters) {
        if (tp.condition && !evaluateCondition(tp.condition, this.getSignalBound, this.logicGates, undefined, this.tick)) {
          continue;
        }
        if (distXZ(p.position, tp.position) <= 1.0 && Math.abs(p.position.y - tp.position.y) <= 1.2) {
          const dest = this.level.teleporters.find((d) => d.id === tp.targetId);
          if (dest) {
            p.position = { x: dest.position.x, y: dest.position.y + 0.15, z: dest.position.z };
            p.teleportCooldown = 45; // 0.75s cooldown
            this.emitAV({ type: 'teleport', position: cloneVec3(dest.position) });
            break;
          }
        }
      }
    }

    // Procedural animation state & stride phase
    const relVx = p.velocity.x - conveyorVx;
    const relVz = p.velocity.z - conveyorVz;
    const horizSpeed = Math.sqrt(relVx * relVx + relVz * relVz);

    if (!p.grounded) {
      p.animState = p.velocity.y > 0.5 ? 'jump' : 'fall';
      p.animPhase += FIXED_DT * 3.0;
    } else if (p.interactTimer > 0 && !isCarrying) {
      p.animState = 'interact';
      p.animPhase += FIXED_DT * 4.0;
    } else if (p.landTimer > 0 && horizSpeed < 1.2 && !isCarrying) {
      p.animState = 'land';
    } else if (horizSpeed > 0.4) {
      const running = isSprinting && horizSpeed > PLAYER_WALK_SPEED + 0.8;
      p.animState = isCarrying ? (running ? 'carry_run' : 'carry_walk') : running ? 'run' : 'walk';
      p.animPhase += FIXED_DT * (horizSpeed * 1.65);

      const stepIndex = Math.floor(p.animPhase / Math.PI);
      if (stepIndex !== this.lastFootstepCycle) {
        this.lastFootstepCycle = stepIndex;
        this.emitAV({ type: 'footstep', position: cloneVec3(p.position), value: running ? 1 : 0.65 });
      }
    } else {
      p.animState = isCarrying ? 'carry_idle' : 'idle';
      p.animPhase += FIXED_DT * 2.1;
    }
  }

  private dispatchTickInteractions(input: InputState): void {
    const toggledThisTick = new Map<string, string>();

    // Collect live player interaction requests first (priority: live player executes at same tick)
    if (!this.replayOnly) {
      // Handle hold switch release when player releases E or walks out of range
      if (this.player.holdingSwitchId) {
        const swDef = this.level.switches.find((s) => s.id === this.player.holdingSwitchId);
        const outOfRange = !swDef || dist3(this.player.position, swDef.position) > MAX_INTERACT_REACH + 0.5;
        if (!input.interactHeld || outOfRange) {
          const swId = this.player.holdingSwitchId;
          this.player.holdingSwitchId = null;
          this.releaseHoldSwitch(swId);
          this.recorder.recordEvent(this.tick, 'hold_switch_end', swId, this.player.position);
        }
      }

      if (input.grabPressed) {
        this.handleLiveGrabOrDrop();
      }

      if (input.interactPressed) {
        this.handleLiveInteract(toggledThisTick);
      }
    }

    // Collect & execute Afterimage recorded events deterministically
    const activeTimelines = this.timelineManager
      .getAll()
      .filter((t) => t.enabled && t.id !== this.replacingTimelineId);
    const shiftedEvents = collectEventsForTick(activeTimelines, this.tick);

    for (const item of shiftedEvents) {
      const { timeline, event } = item;
      // Guarantee every recorded event occurs AT MOST ONCE per loop
      if (this.executedEventIds.has(event.id)) continue;
      this.executedEventIds.add(event.id);

      const actor = this.afterimages.get(timeline.id);
      if (!actor || !actor.visible) continue;

      this.executeRecordedEvent(actor, timeline, event, toggledThisTick);
    }
  }

  private handleLiveGrabOrDrop(): void {
    const p = this.player;
    if (p.carryingId) {
      // Check if standing close to a matching open receiver / processor / socket for ergonomic insert
      const insertTarget = this.findNearestInsertTarget(p.position, p.carryingId, MAX_INTERACT_REACH);
      if (insertTarget) {
        if (this.performInsert(p, p.carryingId, insertTarget.id)) {
          this.recorder.recordEvent(this.tick, 'insert_socket', insertTarget.id, p.position);
          return;
        }
      }

      // Drop carried item in front of player
      const dropPos = this.computeDropPosition(p);
      const itemId = p.carryingId;
      this.performRelease(p, itemId, dropPos);
      this.recorder.recordEvent(this.tick, 'release', itemId, dropPos);
      return;
    }

    // Otherwise grab nearest available dynamic item
    const nearest = this.findNearestGrabbableItem(p.position, MAX_INTERACT_REACH);
    if (nearest) {
      this.performGrab(p, nearest.id);
      this.lastLoopStats.itemsGrabbed += 1;
      this.recorder.recordEvent(this.tick, 'grab', nearest.id, p.position);
    }
  }

  private handleLiveInteract(toggledThisTick: Map<string, string>): void {
    const p = this.player;

    // 1. If carrying an item and near a compatible socket/receiver/processor -> insert
    if (p.carryingId) {
      const insertTarget = this.findNearestInsertTarget(p.position, p.carryingId, MAX_INTERACT_REACH);
      if (insertTarget) {
        if (this.performInsert(p, p.carryingId, insertTarget.id)) {
          this.recorder.recordEvent(this.tick, 'insert_socket', insertTarget.id, p.position);
          return;
        }
      }
    }

    // 2. Nearest switch
    let bestSwitch: { id: string; dist: number; kind: 'toggle' | 'hold' | 'timed' } | null = null;
    for (const sw of this.level.switches) {
      const d = dist3({ x: p.position.x, y: p.position.y + 0.8, z: p.position.z }, sw.position);
      if (d <= MAX_INTERACT_REACH && (!bestSwitch || d < bestSwitch.dist)) {
        bestSwitch = { id: sw.id, dist: d, kind: sw.kind };
      }
    }
    if (bestSwitch) {
      p.interactTimer = 0.25;
      if (bestSwitch.kind === 'hold') {
        p.holdingSwitchId = bestSwitch.id;
        this.pressHoldSwitch(bestSwitch.id);
        this.lastLoopStats.switchesFlipped += 1;
        this.recorder.recordEvent(this.tick, 'hold_switch_start', bestSwitch.id, p.position);
      } else {
        this.activateSwitch(bestSwitch.id, p.id, toggledThisTick);
        this.lastLoopStats.switchesFlipped += 1;
        this.recorder.recordEvent(this.tick, 'interact_switch', bestSwitch.id, p.position);
      }
      return;
    }

    // 3. Nearest resource generator
    for (const gen of this.level.generators) {
      const d = dist3({ x: p.position.x, y: p.position.y + 0.8, z: p.position.z }, gen.position);
      if (d <= MAX_INTERACT_REACH) {
        p.interactTimer = 0.25;
        if (this.triggerGenerator(gen.id)) {
          this.recorder.recordEvent(this.tick, 'activate_generator', gen.id, p.position);
        }
        return;
      }
    }

    // 4. Nearest lore terminal (live player only opens modal; marker logged in timeline)
    for (const term of this.level.terminals) {
      const d = dist3({ x: p.position.x, y: p.position.y + 0.8, z: p.position.z }, term.position);
      if (d <= MAX_INTERACT_REACH) {
        p.interactTimer = 0.25;
        this.activeTerminalId = term.id;
        this.emitAV({ type: 'terminal_open', position: cloneVec3(term.position), detail: term.id });
        this.recorder.recordEvent(this.tick, 'terminal', term.id, p.position);
        return;
      }
    }
  }

  private executeRecordedEvent(
    actor: ActorRuntimeState,
    timeline: TimelineRecording,
    ev: RecordedEvent,
    toggledThisTick: Map<string, string>
  ): void {
    switch (ev.type) {
      case 'jump': {
        this.emitAV({ type: 'jump', position: cloneVec3(actor.position), value: 0.45 });
        break;
      }
      case 'terminal': {
        actor.interactTimer = 0.25;
        break;
      }
      case 'interact_switch': {
        if (!ev.targetId) return;
        const swDef = this.level.switches.find((s) => s.id === ev.targetId);
        if (!swDef) {
          this.recordConflict(timeline, ev, 'TARGET_UNAVAILABLE', `Switch "${ev.targetId}" not found.`);
          return;
        }
        const d = dist3({ x: actor.position.x, y: actor.position.y + 0.8, z: actor.position.z }, swDef.position);
        if (d > MAX_PLAYBACK_REACH) {
          this.recordConflict(
            timeline,
            ev,
            'TARGET_UNAVAILABLE',
            `${timeline.name} could not reach switch ${swDef.label ?? swDef.id}.`
          );
          return;
        }
        if (swDef.kind === 'toggle' && toggledThisTick.has(swDef.id)) {
          const otherId = toggledThisTick.get(swDef.id);
          this.recordConflict(
            timeline,
            ev,
            'SIMULTANEOUS_TOGGLE',
            `${timeline.name} toggled ${swDef.label ?? swDef.id} on the exact same tick as another timeline.`,
            otherId
          );
          return;
        }
        actor.interactTimer = 0.25;
        this.activateSwitch(swDef.id, timeline.id, toggledThisTick);
        break;
      }
      case 'hold_switch_start': {
        if (!ev.targetId) return;
        const swDef = this.level.switches.find((s) => s.id === ev.targetId);
        if (!swDef) return;
        const d = dist3({ x: actor.position.x, y: actor.position.y + 0.8, z: actor.position.z }, swDef.position);
        if (d > MAX_PLAYBACK_REACH) {
          this.recordConflict(
            timeline,
            ev,
            'TARGET_UNAVAILABLE',
            `${timeline.name} could not reach hold switch ${swDef.label ?? swDef.id}.`
          );
          return;
        }
        actor.holdingSwitchId = swDef.id;
        actor.interactTimer = 0.25;
        this.pressHoldSwitch(swDef.id);
        break;
      }
      case 'hold_switch_end': {
        if (!ev.targetId) return;
        if (actor.holdingSwitchId === ev.targetId) {
          actor.holdingSwitchId = null;
          this.releaseHoldSwitch(ev.targetId);
        }
        break;
      }
      case 'grab': {
        if (!ev.targetId) return;
        const item = this.items.get(ev.targetId);
        if (!item || !item.visible) {
          this.recordConflict(
            timeline,
            ev,
            'TARGET_UNAVAILABLE',
            `${timeline.name} tried to grab "${ev.targetId}", but it was unavailable.`
          );
          return;
        }
        if (item.ownerId !== null && item.ownerId !== actor.id) {
          this.recordConflict(
            timeline,
            ev,
            'OBJECT_ALREADY_HELD',
            `${timeline.name} attempted to grab "${ev.targetId}", already held by ${this.getActorName(item.ownerId)}.`,
            item.ownerId
          );
          return;
        }
        if (item.lockedInId !== null) {
          this.recordConflict(
            timeline,
            ev,
            'TARGET_UNAVAILABLE',
            `${timeline.name} tried to grab "${ev.targetId}", already locked inside "${item.lockedInId}".`
          );
          return;
        }
        const d = dist3({ x: actor.position.x, y: actor.position.y + 0.8, z: actor.position.z }, item.position);
        if (d > MAX_PLAYBACK_REACH) {
          this.recordConflict(
            timeline,
            ev,
            'OBJECT_OUT_OF_RANGE',
            `${timeline.name} tried to grab "${ev.targetId}", but the object moved away (${d.toFixed(1)}m).`
          );
          return;
        }
        this.performGrab(actor, item.id);
        break;
      }
      case 'release': {
        if (!ev.targetId) return;
        if (actor.carryingId !== ev.targetId) {
          this.recordConflict(
            timeline,
            ev,
            'NOT_HOLDING_OBJECT',
            `${timeline.name} tried to release "${ev.targetId}", but was not holding it.`
          );
          return;
        }
        const dropPos = ev.position ? cloneVec3(ev.position) : this.computeDropPosition(actor);
        this.performRelease(actor, ev.targetId, dropPos);
        break;
      }
      case 'insert_socket': {
        if (!ev.targetId) return;
        if (!actor.carryingId) {
          this.recordConflict(
            timeline,
            ev,
            'NOT_HOLDING_OBJECT',
            `${timeline.name} tried to insert into "${ev.targetId}", but held nothing.`
          );
          return;
        }
        const result = this.checkInsertTarget(actor.carryingId, ev.targetId);
        if (result !== 'ok') {
          this.recordConflict(
            timeline,
            ev,
            result,
            `${timeline.name} could not insert into "${ev.targetId}" (${result.replace(/_/g, ' ').toLowerCase()}).`
          );
          return;
        }
        this.performInsert(actor, actor.carryingId, ev.targetId);
        break;
      }
      case 'activate_generator': {
        if (!ev.targetId) return;
        const ok = this.triggerGenerator(ev.targetId);
        if (!ok) {
          this.recordConflict(
            timeline,
            ev,
            'TARGET_UNAVAILABLE',
            `${timeline.name} could not dispense from generator "${ev.targetId}" (cooldown, limit, or unpowered).`
          );
        } else {
          actor.interactTimer = 0.25;
        }
        break;
      }
    }
  }

  private recordConflict(
    timeline: TimelineRecording,
    event: RecordedEvent,
    code: TimelineConflictCode,
    message: string,
    otherTimelineId?: string
  ): void {
    this.conflictSeq += 1;
    const conflict: TimelineConflict = {
      id: `cf_${this.tick}_${this.conflictSeq}`,
      tick: this.tick,
      timelineId: timeline.id,
      timelineName: timeline.name,
      otherTimelineId,
      targetId: event.targetId,
      eventType: event.type,
      code,
      message,
    };
    this.conflicts.push(conflict);
    this.lastLoopStats.conflictsTriggered += 1;
    this.emitAV({ type: 'conflict', detail: message });
  }

  private getActorName(actorId: string): string {
    if (actorId === 'player') return 'You';
    return this.afterimages.get(actorId)?.name ?? actorId;
  }

  private activateSwitch(
    switchId: string,
    actorId: string,
    toggledThisTick: Map<string, string>
  ): void {
    const def = this.level.switches.find((s) => s.id === switchId);
    const st = this.switches.get(switchId);
    if (!def || !st) return;

    if (def.kind === 'toggle') {
      st.active = !st.active;
      toggledThisTick.set(switchId, actorId);
      this.emitAV({
        type: st.active ? 'switch_on' : 'switch_off',
        position: cloneVec3(def.position),
        detail: switchId,
      });
    } else if (def.kind === 'timed') {
      st.active = true;
      st.remainingTicks = Math.max(1, Math.round((def.durationSeconds ?? 6) * SIM_HZ));
      this.emitAV({ type: 'switch_on', position: cloneVec3(def.position), detail: switchId });
    }
  }

  private pressHoldSwitch(switchId: string): void {
    const def = this.level.switches.find((s) => s.id === switchId);
    const st = this.switches.get(switchId);
    if (!def || !st) return;
    const was = st.active;
    st.heldByCount += 1;
    st.active = st.heldByCount > 0;
    if (!was && st.active) {
      this.emitAV({ type: 'switch_on', position: cloneVec3(def.position), detail: switchId });
    }
  }

  private releaseHoldSwitch(switchId: string): void {
    const def = this.level.switches.find((s) => s.id === switchId);
    const st = this.switches.get(switchId);
    if (!def || !st) return;
    const was = st.active;
    st.heldByCount = Math.max(0, st.heldByCount - 1);
    st.active = st.heldByCount > 0;
    if (was && !st.active) {
      this.emitAV({ type: 'switch_off', position: cloneVec3(def.position), detail: switchId });
    }
  }

  private performGrab(actor: ActorRuntimeState, itemId: string): void {
    const item = this.items.get(itemId);
    if (!item) return;
    item.ownerId = actor.id;
    item.velocity = { x: 0, y: 0, z: 0 };
    actor.carryingId = item.id;
    this.emitAV({ type: 'grab', position: cloneVec3(item.position), detail: item.id });
  }

  private performRelease(actor: ActorRuntimeState, itemId: string, dropPos: Vec3): void {
    const item = this.items.get(itemId);
    if (!item) return;
    item.ownerId = null;
    item.position = cloneVec3(dropPos);
    item.velocity = { x: 0, y: -0.5, z: 0 };
    actor.carryingId = null;
    this.emitAV({ type: 'release', position: cloneVec3(dropPos), detail: item.id });
  }

  private computeDropPosition(actor: ActorRuntimeState): Vec3 {
    return {
      x: actor.position.x + Math.sin(actor.yaw) * 0.95,
      y: actor.position.y + DYNAMIC_OBJ_HALF + 0.14,
      z: actor.position.z + Math.cos(actor.yaw) * 0.95,
    };
  }

  private checkInsertTarget(
    itemId: string,
    targetId: string
  ): 'ok' | 'SOCKET_OCCUPIED' | 'WRONG_ITEM_TYPE' | 'TARGET_UNAVAILABLE' {
    const item = this.items.get(itemId);
    if (!item) return 'TARGET_UNAVAILABLE';

    const recDef = this.level.receivers.find((r) => r.id === targetId);
    if (recDef) {
      const st = this.receivers.get(targetId)!;
      if (st.active && !this.level.isInfiniteFactory) return 'SOCKET_OCCUPIED';
      const accepts = recDef.accepts ?? ['energy_cube', 'refined_core'];
      if (!accepts.includes(item.kind)) return 'WRONG_ITEM_TYPE';
      return 'ok';
    }

    const sockDef = this.level.sockets.find((s) => s.id === targetId);
    if (sockDef) {
      const st = this.sockets.get(targetId)!;
      if (st.built) return 'SOCKET_OCCUPIED';
      if (!sockDef.accepts.includes(item.kind)) return 'WRONG_ITEM_TYPE';
      return 'ok';
    }

    const procDef = this.level.processors.find((p) => p.id === targetId);
    if (procDef) {
      const st = this.processors.get(targetId)!;
      if (st.processing) return 'SOCKET_OCCUPIED';
      if (item.kind !== procDef.inputKind) return 'WRONG_ITEM_TYPE';
      return 'ok';
    }

    return 'TARGET_UNAVAILABLE';
  }

  private performInsert(actor: ActorRuntimeState, itemId: string, targetId: string): boolean {
    const item = this.items.get(itemId);
    if (!item) return false;

    const recDef = this.level.receivers.find((r) => r.id === targetId);
    if (recDef) {
      const st = this.receivers.get(targetId)!;
      if (this.level.isInfiniteFactory) {
        // Infinite Factory delivery chute consumes item and awards score!
        item.ownerId = null;
        item.lockedInId = targetId;
        item.visible = false;
        actor.carryingId = null;
        this.infiniteScore += item.kind === 'refined_core' ? 2 : 1;
        st.active = true;
        this.emitAV({ type: 'socket_insert', position: cloneVec3(recDef.position), detail: targetId });
        return true;
      }
      if (st.active) return false;
      item.ownerId = null;
      item.lockedInId = targetId;
      item.position = { x: recDef.position.x, y: recDef.position.y + 0.72, z: recDef.position.z };
      item.velocity = { x: 0, y: 0, z: 0 };
      actor.carryingId = null;
      st.active = true;
      st.itemId = item.id;
      this.emitAV({ type: 'socket_insert', position: cloneVec3(recDef.position), detail: targetId });
      return true;
    }

    const sockDef = this.level.sockets.find((s) => s.id === targetId);
    if (sockDef) {
      const st = this.sockets.get(targetId)!;
      if (st.built) return false;
      item.ownerId = null;
      item.lockedInId = targetId;
      item.visible = false;
      actor.carryingId = null;
      st.built = true;
      st.itemId = item.id;
      this.lastLoopStats.structuresBuilt += 1;
      this.emitAV({ type: 'structure_built', position: cloneVec3(sockDef.position), detail: targetId });
      return true;
    }

    const procDef = this.level.processors.find((p) => p.id === targetId);
    if (procDef) {
      const st = this.processors.get(targetId)!;
      if (st.processing) return false;
      item.ownerId = null;
      item.lockedInId = targetId;
      item.visible = false;
      actor.carryingId = null;
      st.processing = true;
      st.progressTicks = 0;
      st.inputItemId = item.id;
      this.emitAV({ type: 'machine_start', position: cloneVec3(procDef.position), detail: targetId });
      return true;
    }

    return false;
  }

  private triggerGenerator(genId: string): boolean {
    const def = this.level.generators.find((g) => g.id === genId);
    const st = this.generators.get(genId);
    if (!def || !st) return false;
    if (st.cooldownTicks > 0 || st.spawnedCount >= def.maxSpawn) return false;
    if (def.condition && !evaluateCondition(def.condition, this.getSignalBound, this.logicGates, undefined, this.tick)) {
      return false;
    }

    st.spawnedCount += 1;
    st.cooldownTicks = Math.max(15, Math.round(def.cooldownSeconds * SIM_HZ));
    // Deterministic stable ID so Afterimages can grab dispensed items cleanly!
    const newId = `${def.id}_item_${st.spawnedCount}`;
    const spawnPos: Vec3 = {
      x: def.position.x + def.spawnOffset.x,
      y: def.position.y + def.spawnOffset.y,
      z: def.position.z + def.spawnOffset.z,
    };

    this.items.set(newId, {
      id: newId,
      kind: def.itemKind,
      position: spawnPos,
      velocity: { x: 0, y: 0, z: 0 },
      rotationY: 0,
      ownerId: null,
      lockedInId: null,
      visible: true,
      spawnedRuntime: true,
      teleportCooldown: 0,
    });
    this.emitAV({ type: 'generator_spawn', position: cloneVec3(spawnPos), detail: newId });
    return true;
  }

  private stepTimersAndMachines(): void {
    // Timed switches countdown
    for (const def of this.level.switches) {
      if (def.kind !== 'timed') continue;
      const st = this.switches.get(def.id)!;
      if (st.active && st.remainingTicks > 0) {
        st.remainingTicks -= 1;
        if (st.remainingTicks === 0) {
          st.active = false;
          this.emitAV({ type: 'switch_off', position: cloneVec3(def.position), detail: def.id });
        }
      }
    }

    // Resource generators cooldown & optional auto-spawn
    for (const def of this.level.generators) {
      const st = this.generators.get(def.id)!;
      if (st.cooldownTicks > 0) st.cooldownTicks -= 1;
      const powered = !def.condition || evaluateCondition(def.condition, this.getSignalBound, this.logicGates, undefined, this.tick);
      st.active = powered;
      if (def.autoSpawn && powered && st.cooldownTicks === 0 && st.spawnedCount < def.maxSpawn) {
        this.triggerGenerator(def.id);
      }
    }

    // Processor machines (Assembly Error & Infinite Factory)
    for (const def of this.level.processors) {
      const st = this.processors.get(def.id)!;
      const powered = !def.powerCondition || evaluateCondition(def.powerCondition, this.getSignalBound, this.logicGates, undefined, this.tick);
      st.powered = powered;
      if (st.processing && powered) {
        st.progressTicks += 1;
        const needed = Math.max(10, Math.round(def.processSeconds * SIM_HZ));
        if (st.progressTicks >= needed) {
          st.processing = false;
          st.progressTicks = 0;
          st.completedCount += 1;
          const outId = `${def.id}_out_${st.completedCount}`;
          const outPos: Vec3 = {
            x: def.position.x + def.outputOffset.x,
            y: def.position.y + def.outputOffset.y,
            z: def.position.z + def.outputOffset.z,
          };
          this.items.set(outId, {
            id: outId,
            kind: def.outputKind,
            position: outPos,
            velocity: { x: 0, y: 0, z: 0 },
            rotationY: 0,
            ownerId: null,
            lockedInId: null,
            visible: true,
            spawnedRuntime: true,
            teleportCooldown: 0,
          });
          this.emitAV({ type: 'machine_done', position: cloneVec3(outPos), detail: outId });
        }
      }
    }

    // Construction socket rise animation
    for (const sock of this.level.sockets) {
      const st = this.sockets.get(sock.id)!;
      if (st.built && st.buildProgress < 1) {
        st.buildProgress = Math.min(1, st.buildProgress + FIXED_DT * 2.2);
      }
    }
  }

  private stepDynamicItems(): void {
    for (const item of this.items.values()) {
      if (!item.visible || item.lockedInId !== null) continue;
      if (item.teleportCooldown > 0) item.teleportCooldown--;

      if (item.ownerId !== null) {
        const owner = item.ownerId === 'player' ? this.player : this.afterimages.get(item.ownerId);
        if (owner && owner.visible) {
          item.position.x = owner.position.x + Math.sin(owner.yaw) * GRAB_HOLD_FORWARD;
          item.position.y = owner.position.y + GRAB_HOLD_HEIGHT;
          item.position.z = owner.position.z + Math.cos(owner.yaw) * GRAB_HOLD_FORWARD;
          item.rotationY = owner.yaw;
          item.velocity = { x: 0, y: 0, z: 0 };
          continue;
        } else {
          // Owner vanished (e.g., disabled); release smoothly
          item.ownerId = null;
        }
      }

      // Gravity + damping
      item.velocity.y = Math.max(-PLAYER_MAX_FALL_SPEED, item.velocity.y - DYNAMIC_OBJ_GRAVITY * FIXED_DT);
      item.velocity.x *= 0.85;
      item.velocity.z *= 0.85;

      const next: Vec3 = {
        x: item.position.x + item.velocity.x * FIXED_DT,
        y: item.position.y + item.velocity.y * FIXED_DT,
        z: item.position.z + item.velocity.z * FIXED_DT,
      };

      const res = resolveCubeCollisions(next, item.velocity, DYNAMIC_OBJ_HALF, this.colliders);
      item.position = res.position;
      item.velocity = res.velocity;

      // Apply conveyor / moving platform riding to dynamic items!
      if (res.grounded && res.support) {
        if (res.support.conveyorVx) item.position.x += res.support.conveyorVx * FIXED_DT;
        if (res.support.conveyorVz) item.position.z += res.support.conveyorVz * FIXED_DT;
        if (res.support.deltaX) item.position.x += res.support.deltaX;
        if (res.support.deltaY) item.position.y += res.support.deltaY;
        if (res.support.deltaZ) item.position.z += res.support.deltaZ;
        if (res.support.deltaAngle) {
          const rx = item.position.x - res.support.cx;
          const rz = item.position.z - res.support.cz;
          const c = Math.cos(res.support.deltaAngle);
          const s = Math.sin(res.support.deltaAngle);
          item.position.x = res.support.cx + rx * c - rz * s;
          item.position.z = res.support.cz + rx * s + rz * c;
          item.rotationY += res.support.deltaAngle;
        }
      }

      // Auto-feed processor if a conveyor drops a matching raw material right onto its intake zone!
      for (const proc of this.level.processors) {
        const pst = this.processors.get(proc.id)!;
        if (pst.processing || item.kind !== proc.inputKind) continue;
        if (distXZ(item.position, proc.position) <= 1.25 && Math.abs(item.position.y - proc.position.y) <= 1.5) {
          item.lockedInId = proc.id;
          item.visible = false;
          pst.processing = true;
          pst.progressTicks = 0;
          pst.inputItemId = item.id;
          this.emitAV({ type: 'machine_start', position: cloneVec3(proc.position), detail: proc.id });
          break;
        }
      }

      // Fall reset for initial items
      if (item.position.y < this.level.fallResetY) {
        const orig = this.level.items.find((d) => d.id === item.id);
        if (orig) {
          item.position = cloneVec3(orig.position);
          item.velocity = { x: 0, y: 0, z: 0 };
        } else {
          item.visible = false;
        }
      }
    }
  }

  private stepPlatforms(): void {
    // Moving platforms
    for (const def of this.level.movingPlatforms) {
      const st = this.movingPlatforms.get(def.id)!;
      st.prevPosition = cloneVec3(st.position);
      const active =
        !def.condition ||
        evaluateCondition(def.condition, this.getSignalBound, this.logicGates, undefined, this.tick);
      st.active = active;

      const dist = Math.max(0.01, dist3(def.start, def.end));
      const dtT = (def.speed * FIXED_DT) / dist;

      if (def.mode === 'powered_destination') {
        const target = active ? 1 : 0;
        if (st.t < target) st.t = Math.min(target, st.t + dtT);
        else if (st.t > target) st.t = Math.max(target, st.t - dtT);
      } else if (active) {
        if (st.pauseTicks > 0) {
          st.pauseTicks--;
        } else {
          st.t += dtT * st.direction;
          if (st.t >= 1) {
            st.t = 1;
            st.direction = -1;
            st.pauseTicks = Math.round((def.pauseSeconds ?? 0.8) * SIM_HZ);
          } else if (st.t <= 0) {
            st.t = 0;
            st.direction = 1;
            st.pauseTicks = Math.round((def.pauseSeconds ?? 0.8) * SIM_HZ);
          }
        }
      }

      // Smooth ease slightly near ends for pingpong feel without breaking determinism
      const e = def.mode === 'powered_destination' ? st.t : st.t * st.t * (3 - 2 * st.t);
      st.position.x = def.start.x + (def.end.x - def.start.x) * e;
      st.position.y = def.start.y + (def.end.y - def.start.y) * e;
      st.position.z = def.start.z + (def.end.z - def.start.z) * e;
    }

    // Elevators
    for (const def of this.level.elevators) {
      const st = this.elevators.get(def.id)!;
      st.prevPosition = cloneVec3(st.position);
      const active =
        !def.condition ||
        evaluateCondition(def.condition, this.getSignalBound, this.logicGates, undefined, this.tick);
      st.active = active;
      const span = Math.max(0.01, Math.abs(def.topY - def.position.y));
      const dtT = (def.speed * FIXED_DT) / span;
      const target = active ? 1 : 0;
      if (st.t < target) st.t = Math.min(target, st.t + dtT);
      else if (st.t > target) st.t = Math.max(target, st.t - dtT);
      st.position.y = def.position.y + (def.topY - def.position.y) * st.t;
    }

    // Rotating platforms
    for (const def of this.level.rotatingPlatforms) {
      const st = this.rotatingPlatforms.get(def.id)!;
      st.prevAngle = st.angle;
      const active =
        !def.condition ||
        evaluateCondition(def.condition, this.getSignalBound, this.logicGates, undefined, this.tick);
      st.active = active;
      if (active) {
        st.angle += def.angularSpeed * FIXED_DT;
      }
    }
  }

  private getSignalBound = (id: string): boolean => {
    const p = this.plates.get(id);
    if (p) return p.pressed;
    const sw = this.switches.get(id);
    if (sw) return sw.active;
    const rec = this.receivers.get(id);
    if (rec) return rec.active;
    const sock = this.sockets.get(id);
    if (sock) return sock.built;
    const gate = this.logicGates.get(id);
    if (gate) return gate.output;
    const proc = this.processors.get(id);
    if (proc) return proc.completedCount > 0;
    return false;
  };

  public getSignal(id: string): boolean {
    return this.getSignalBound(id);
  }

  private evaluatePlatesAndSignals(emitAudio: boolean): void {
    // 1. Pressure plates — multiple simultaneous occupants explicitly allowed
    for (const def of this.level.plates) {
      const st = this.plates.get(def.id)!;
      const half = (def.size ?? 1.9) * 0.5 + 0.16;
      let count = 0;

      if (!def.requireItem) {
        if (
          !this.replayOnly &&
          this.player.visible &&
          Math.abs(this.player.position.x - def.position.x) <= half &&
          Math.abs(this.player.position.z - def.position.z) <= half &&
          Math.abs(this.player.position.y - def.position.y) <= 0.75
        ) {
          count += 1;
        }
        for (const ghost of this.afterimages.values()) {
          if (!ghost.visible || ghost.standby) continue;
          if (
            Math.abs(ghost.position.x - def.position.x) <= half &&
            Math.abs(ghost.position.z - def.position.z) <= half &&
            Math.abs(ghost.position.y - def.position.y) <= 0.75
          ) {
            count += 1;
          }
        }
      }

      for (const item of this.items.values()) {
        if (!item.visible || item.ownerId !== null || item.lockedInId !== null) continue;
        if (
          Math.abs(item.position.x - def.position.x) <= half &&
          Math.abs(item.position.z - def.position.z) <= half &&
          Math.abs(item.position.y - DYNAMIC_OBJ_HALF - def.position.y) <= 0.75
        ) {
          count += 1;
        }
      }

      const wasPressed = st.pressed;
      st.occupants = count;
      st.pressed = count > 0;
      const targetDep = st.pressed ? 1 : 0;
      st.depression += (targetDep - st.depression) * (emitAudio ? 0.3 : 1);

      if (emitAudio && wasPressed !== st.pressed) {
        this.emitAV({
          type: st.pressed ? 'plate_on' : 'plate_off',
          position: cloneVec3(def.position),
          detail: def.id,
        });
      }
    }

    // 2. Logic gates (AND, OR, NOT, XOR, SEQUENTIAL, SIMULTANEOUS, TIMED_HOLD)
    stepLogicGates(this.level.logicGates, this.logicGates, this.getSignalBound, this.tick);

    // 3. Doors
    for (const def of this.level.doors) {
      const st = this.doors.get(def.id)!;
      const shouldOpen = evaluateCondition(
        def.condition,
        this.getSignalBound,
        this.logicGates,
        undefined,
        this.tick
      );
      if (emitAudio && shouldOpen !== st.open) {
        this.emitAV({
          type: shouldOpen ? 'door_open' : 'door_close',
          position: cloneVec3(def.position),
          detail: def.id,
        });
      }
      st.open = shouldOpen;
      const speed = FIXED_DT * 3.8;
      if (st.open) st.progress = Math.min(1, st.progress + speed);
      else st.progress = Math.max(0, st.progress - speed);
    }

    // 4. Extendable bridges
    for (const def of this.level.bridges) {
      const st = this.bridges.get(def.id)!;
      const ext = evaluateCondition(
        def.condition,
        this.getSignalBound,
        this.logicGates,
        undefined,
        this.tick
      );
      st.extended = ext;
      const speed = FIXED_DT * 3.4;
      if (ext) st.progress = Math.min(1, st.progress + speed);
      else st.progress = Math.max(0, st.progress - speed);
    }

    // 5. Energy barriers
    for (const def of this.level.barriers) {
      const st = this.barriers.get(def.id)!;
      const deactivated = evaluateCondition(
        def.deactivateCondition,
        this.getSignalBound,
        this.logicGates,
        undefined,
        this.tick
      );
      st.active = !deactivated;
      const speed = FIXED_DT * 4.5;
      st.opacity = st.active ? Math.min(1, st.opacity + speed) : Math.max(0, st.opacity - speed);
    }

    // 6. Exit portal condition
    this.exitUnlocked = evaluateCondition(
      this.level.exit.condition,
      this.getSignalBound,
      this.logicGates,
      undefined,
      this.tick
    );
    if (emitAudio && this.exitUnlocked && !this.prevExitUnlocked) {
      this.emitAV({ type: 'exit_unlock', position: cloneVec3(this.level.exit.position) });
    }
    this.prevExitUnlocked = this.exitUnlocked;
  }

  private updateInfiniteFactory(): void {
    if (this.infiniteScore >= this.infiniteQuota) {
      this.infiniteTier += 1;
      this.infiniteQuota = Math.round(this.infiniteQuota + 2 + Math.floor(this.infiniteTier * 0.5));
      this.emitAV({ type: 'quota_up', value: this.infiniteTier });
    }
  }

  private rebuildColliders(): void {
    const list: SolidBoxCollider[] = [];

    for (const b of this.level.blocks) {
      if (b.kind === 'accent' || b.kind === 'arch') continue;
      list.push({
        id: b.id,
        cx: b.position.x,
        cy: b.position.y,
        cz: b.position.z,
        hx: b.size.x * 0.5,
        hy: b.size.y * 0.5,
        hz: b.size.z * 0.5,
        rotationY: b.rotationY ?? 0,
        kind: 'static',
        blocksCamera:
          b.kind === 'wall' ||
          b.kind === 'pillar' ||
          b.kind === 'floor' ||
          b.kind === 'platform' ||
          b.kind === 'glass',
      });
    }

    for (const c of this.level.conveyors) {
      const active =
        !c.condition ||
        evaluateCondition(c.condition, this.getSignalBound, this.logicGates, undefined, this.tick);
      const len = Math.sqrt(c.direction.x * c.direction.x + c.direction.z * c.direction.z) || 1;
      list.push({
        id: c.id,
        cx: c.position.x,
        cy: c.position.y,
        cz: c.position.z,
        hx: c.size.x * 0.5,
        hy: c.size.y * 0.5,
        hz: c.size.z * 0.5,
        rotationY: 0,
        kind: 'conveyor',
        conveyorVx: active ? (c.direction.x / len) * c.speed : 0,
        conveyorVz: active ? (c.direction.z / len) * c.speed : 0,
      });
    }

    for (const mp of this.level.movingPlatforms) {
      const st = this.movingPlatforms.get(mp.id)!;
      list.push({
        id: mp.id,
        cx: st.position.x,
        cy: st.position.y,
        cz: st.position.z,
        hx: mp.size.x * 0.5,
        hy: mp.size.y * 0.5,
        hz: mp.size.z * 0.5,
        rotationY: 0,
        kind: 'platform',
        deltaX: st.position.x - st.prevPosition.x,
        deltaY: st.position.y - st.prevPosition.y,
        deltaZ: st.position.z - st.prevPosition.z,
        blocksCamera: true,
      });
    }

    for (const el of this.level.elevators) {
      const st = this.elevators.get(el.id)!;
      list.push({
        id: el.id,
        cx: st.position.x,
        cy: st.position.y,
        cz: st.position.z,
        hx: el.size.x * 0.5,
        hy: el.size.y * 0.5,
        hz: el.size.z * 0.5,
        rotationY: 0,
        kind: 'elevator',
        deltaX: 0,
        deltaY: st.position.y - st.prevPosition.y,
        deltaZ: 0,
        blocksCamera: true,
      });
    }

    for (const rp of this.level.rotatingPlatforms) {
      const st = this.rotatingPlatforms.get(rp.id)!;
      list.push({
        id: rp.id,
        cx: rp.position.x,
        cy: rp.position.y,
        cz: rp.position.z,
        hx: rp.size.x * 0.5,
        hy: rp.size.y * 0.5,
        hz: rp.size.z * 0.5,
        rotationY: st.angle,
        kind: 'rotating',
        deltaAngle: st.angle - st.prevAngle,
        blocksCamera: true,
      });
    }

    for (const br of this.level.bridges) {
      const st = this.bridges.get(br.id)!;
      if (st.progress < 0.45) continue;
      list.push({
        id: br.id,
        cx: br.position.x,
        cy: br.position.y,
        cz: br.position.z,
        hx: br.size.x * 0.5,
        hy: br.size.y * 0.5,
        hz: br.size.z * 0.5,
        rotationY: br.rotationY ?? 0,
        kind: 'bridge',
        blocksCamera: true,
      });
    }

    // Built bridge segments from construction sockets become solid walkable geometry!
    for (const sock of this.level.sockets) {
      if (sock.structureKind !== 'bridge_segment') continue;
      const st = this.sockets.get(sock.id)!;
      if (!st.built || st.buildProgress < 0.25) continue;
      const off = sock.structureOffset ?? { x: 0, y: -0.2, z: 0 };
      const sz = sock.structureSize ?? { x: 4, y: 0.4, z: 3.4 };
      list.push({
        id: `${sock.id}_bridge`,
        cx: sock.position.x + off.x,
        cy: sock.position.y + off.y,
        cz: sock.position.z + off.z,
        hx: sz.x * 0.5,
        hy: sz.y * 0.5,
        hz: sz.z * 0.5,
        rotationY: 0,
        kind: 'bridge',
        blocksCamera: true,
      });
    }

    for (const d of this.level.doors) {
      const st = this.doors.get(d.id)!;
      if (st.progress >= 0.72) continue;
      list.push({
        id: d.id,
        cx: d.position.x,
        cy: d.position.y,
        cz: d.position.z,
        hx: d.size.x * 0.5,
        hy: d.size.y * 0.5,
        hz: d.size.z * 0.5,
        rotationY: d.rotationY ?? 0,
        kind: 'door',
        blocksCamera: true,
      });
    }

    for (const bar of this.level.barriers) {
      const st = this.barriers.get(bar.id)!;
      if (!st.active && st.opacity < 0.3) continue;
      list.push({
        id: bar.id,
        cx: bar.position.x,
        cy: bar.position.y,
        cz: bar.position.z,
        hx: bar.size.x * 0.5,
        hy: bar.size.y * 0.5,
        hz: bar.size.z * 0.5,
        rotationY: bar.rotationY ?? 0,
        kind: 'barrier',
      });
    }

    this.colliders = list;
  }

  private findNearestGrabbableItem(pos: Vec3, maxDist: number): DynamicItemRuntimeState | null {
    const origin = { x: pos.x, y: pos.y + 0.8, z: pos.z };
    let best: DynamicItemRuntimeState | null = null;
    let bestD = maxDist;
    for (const it of this.items.values()) {
      if (!it.visible || it.ownerId !== null || it.lockedInId !== null) continue;
      const d = dist3(origin, it.position);
      if (d <= bestD) {
        bestD = d;
        best = it;
      }
    }
    return best;
  }

  private findNearestInsertTarget(
    pos: Vec3,
    itemId: string,
    maxDist: number
  ): { id: string; label: string; dist: number } | null {
    const origin = { x: pos.x, y: pos.y + 0.8, z: pos.z };
    let best: { id: string; label: string; dist: number } | null = null;

    for (const r of this.level.receivers) {
      if (this.checkInsertTarget(itemId, r.id) !== 'ok') continue;
      const d = dist3(origin, r.position);
      if (d <= maxDist && (!best || d < best.dist)) {
        best = { id: r.id, label: r.label ?? 'Energy Receiver', dist: d };
      }
    }
    for (const s of this.level.sockets) {
      if (this.checkInsertTarget(itemId, s.id) !== 'ok') continue;
      const d = dist3(origin, s.position);
      if (d <= maxDist && (!best || d < best.dist)) {
        best = { id: s.id, label: s.label ?? 'Build Socket', dist: d };
      }
    }
    for (const p of this.level.processors) {
      if (this.checkInsertTarget(itemId, p.id) !== 'ok') continue;
      const d = dist3(origin, p.position);
      if (d <= maxDist && (!best || d < best.dist)) {
        best = { id: p.id, label: p.label ?? 'Processor', dist: d };
      }
    }
    return best;
  }

  private computeInteractionPrompt(): InteractionPrompt | null {
    const p = this.player;
    const origin = { x: p.position.x, y: p.position.y + 0.8, z: p.position.z };

    if (p.carryingId) {
      const ins = this.findNearestInsertTarget(p.position, p.carryingId, MAX_INTERACT_REACH);
      if (ins) {
        return {
          action: 'insert',
          keyLabel: `${this.lastInteractKeyLabel} / ${this.lastGrabKeyLabel}`,
          label: `Insert into ${ins.label}`,
          targetId: ins.id,
        };
      }
      return {
        action: 'release',
        keyLabel: this.lastGrabKeyLabel,
        label: 'Drop Object',
        targetId: p.carryingId,
      };
    }

    for (const sw of this.level.switches) {
      if (dist3(origin, sw.position) <= MAX_INTERACT_REACH) {
        const verb =
          sw.kind === 'hold' ? 'Hold' : sw.kind === 'timed' ? 'Trigger' : 'Toggle';
        return {
          action: 'interact',
          keyLabel: this.lastInteractKeyLabel,
          label: `${verb} ${sw.label ?? 'Switch'}`,
          targetId: sw.id,
        };
      }
    }

    for (const gen of this.level.generators) {
      if (dist3(origin, gen.position) <= MAX_INTERACT_REACH) {
        const st = this.generators.get(gen.id)!;
        const left = gen.maxSpawn - st.spawnedCount;
        return {
          action: 'generator',
          keyLabel: this.lastInteractKeyLabel,
          label: left > 0 ? `Dispense ${gen.label ?? 'Module'} (${left} left)` : 'Generator Empty',
          targetId: gen.id,
        };
      }
    }

    const grab = this.findNearestGrabbableItem(p.position, MAX_INTERACT_REACH);
    if (grab) {
      const names: Record<DynamicItemKind, string> = {
        crate: 'Crate',
        energy_cube: 'Energy Cube',
        raw_material: 'Raw Module',
        refined_core: 'Refined Core',
      };
      return {
        action: 'grab',
        keyLabel: this.lastGrabKeyLabel,
        label: `Grab ${names[grab.kind]}`,
        targetId: grab.id,
      };
    }

    for (const term of this.level.terminals) {
      if (dist3(origin, term.position) <= MAX_INTERACT_REACH) {
        return {
          action: 'terminal',
          keyLabel: this.lastInteractKeyLabel,
          label: `Read ${term.code}: ${term.title}`,
          targetId: term.id,
        };
      }
    }

    return null;
  }

  private emitAV(ev: SimulationAudioVisualEvent): void {
    this.avEvents.push(ev);
  }

  public drainAVEvents(): SimulationAudioVisualEvent[] {
    if (this.avEvents.length === 0) return [];
    const copy = this.avEvents;
    this.avEvents = [];
    return copy;
  }

  public drainLoopStats() {
    const out = { ...this.lastLoopStats };
    this.lastLoopStats.switchesFlipped = 0;
    this.lastLoopStats.itemsGrabbed = 0;
    this.lastLoopStats.structuresBuilt = 0;
    this.lastLoopStats.conflictsTriggered = 0;
    return out;
  }

  public getObjectiveProgressText(): string {
    if (this.level.isInfiniteFactory) {
      return `Tier ${this.infiniteTier} · Delivered ${this.infiniteScore} / ${this.infiniteQuota}`;
    }
    if (this.level.isSandbox) {
      const activePlates = Array.from(this.plates.values()).filter((p) => p.pressed).length;
      return `Sandbox · ${this.timelineManager.getActiveCount()} active Afterimages · ${activePlates}/${this.level.plates.length} plates`;
    }
    if (this.level.sockets.length > 0) {
      const built = Array.from(this.sockets.values()).filter((s) => s.built).length;
      return `Built ${built} / ${this.level.sockets.length}`;
    }
    if (this.level.receivers.length > 0) {
      const powered = Array.from(this.receivers.values()).filter((r) => r.active).length;
      return `Receivers ${powered} / ${this.level.receivers.length}`;
    }
    const seqGate = this.level.logicGates.find((g) => g.condition.op === 'SEQUENTIAL');
    if (seqGate) {
      const st = this.logicGates.get(seqGate.id)!;
      const total = seqGate.condition.inputs?.length ?? 0;
      return `Sequence ${st.seqProgress} / ${total}`;
    }
    if (this.level.plates.length > 0) {
      const pressed = Array.from(this.plates.values()).filter((p) => p.pressed).length;
      return `Plates ${pressed} / ${this.level.plates.length}`;
    }
    return this.exitUnlocked ? 'Exit Portal Unlocked' : 'Solve Chamber';
  }

  public getHudSnapshot(fps = 60): WorldHudSnapshot {
    const carryingItem = this.player.carryingId ? this.items.get(this.player.carryingId) : undefined;
    return {
      tick: this.tick,
      maxTicks: this.maxTicks,
      secondsRemaining: Math.max(0, (this.maxTicks - this.tick) / SIM_HZ),
      loopNumber: this.loopNumber,
      activeAfterimages: this.timelineManager.getActiveCount(),
      totalTimelines: this.timelineManager.getAll().length,
      exitUnlocked: this.exitUnlocked,
      completed: this.completed,
      prompt: this.currentPrompt,
      carryingKind: carryingItem?.kind ?? null,
      conflictCount: this.conflicts.length,
      latestConflict: this.conflicts.length > 0 ? this.conflicts[this.conflicts.length - 1] : null,
      infiniteScore: this.infiniteScore,
      infiniteQuota: this.infiniteQuota,
      infiniteTier: this.infiniteTier,
      objectiveProgressText: this.getObjectiveProgressText(),
      replacingTimelineId: this.replacingTimelineId,
      fps,
      speedrunElapsedMs: this.speedrunElapsedMs,
    };
  }

  /**
   * Builds a completely isolated deterministic preview simulation stepped from tick 0..targetTick.
   * Never mutates active gameplay state! Used by Timeline Editor scrubbing & full conflict scan.
   */
  public static createIsolatedPreview(
    level: LevelDefinition,
    timelines: TimelineRecording[],
    targetTick: number
  ): WorldSimulation {
    const preview = new WorldSimulation(level, {
      mode: 'replay',
      replayOnly: true,
      initialTimelines: timelines,
    });
    const clamped = clamp(Math.round(targetTick), 0, preview.maxTicks);
    const emptyInput: InputState = {
      moveX: 0,
      moveZ: 0,
      sprint: false,
      jumpPressed: false,
      jumpHeld: false,
      interactPressed: false,
      interactHeld: false,
      grabPressed: false,
      cameraYaw: 0,
    };
    for (let t = 0; t < clamped; t++) {
      preview.step(emptyInput);
      preview.avEvents.length = 0;
    }
    return preview;
  }

  /**
   * Scans the entire loop with the given timelines to report all predicted conflicts for the Timeline Editor.
   */
  public static scanTimelineConflicts(
    level: LevelDefinition,
    timelines: TimelineRecording[]
  ): TimelineConflict[] {
    if (timelines.length === 0) return [];
    const maxEventTick = timelines.reduce((acc, tl) => {
      if (!tl.enabled) return acc;
      for (const e of tl.events) {
        const st = e.tick + tl.delayTicks;
        if (st > acc) acc = st;
      }
      return acc;
    }, 0);
    if (maxEventTick <= 0) return [];
    const cap = Math.min(Math.round(level.loopSeconds * SIM_HZ), maxEventTick + 5);
    const sim = WorldSimulation.createIsolatedPreview(level, timelines, cap);
    return sim.conflicts;
  }
}

export function createIdleInput(cameraYaw = 0): InputState {
  return {
    moveX: 0,
    moveZ: 0,
    sprint: false,
    jumpPressed: false,
    jumpHeld: false,
    interactPressed: false,
    interactHeld: false,
    grabPressed: false,
    cameraYaw,
  };
}
