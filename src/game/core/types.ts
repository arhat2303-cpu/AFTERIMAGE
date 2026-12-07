import type { PatternShape } from './constants';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type WorldThemeId =
  | 'vault'
  | 'sky'
  | 'factory'
  | 'city'
  | 'void'
  | 'mirror'
  | 'foundry'
  | 'gravity_nexus'
  | 'chrono_reactor'
  | 'quantum_mirage'
  | 'fractured_archive'
  | 'temporal_frontier';

export type DifficultyTier =
  | 'introduction'
  | 'intermediate'
  | 'advanced'
  | 'expert'
  | 'master'
  | 'finale';

export type GameMode =
  | 'campaign'
  | 'daily'
  | 'sandbox'
  | 'infinite'
  | 'paradox'
  | 'speedrun'
  | 'custom'
  | 'replay';

export type AppScreen =
  | 'menu'
  | 'cinematic'
  | 'chapter_complete'
  | 'campaign'
  | 'modes'
  | 'play'
  | 'replay'
  | 'editor'
  | 'collection'
  | 'achievements'
  | 'leaderboards'
  | 'guide'
  | 'settings';

export type AnimationState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'fall'
  | 'land'
  | 'interact'
  | 'carry_idle'
  | 'carry_walk'
  | 'carry_run'
  | 'materialize';

export interface RecordedFrame {
  tick: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  animState: AnimationState;
  animPhase: number;
  grounded: boolean;
  carryingId: string | null;
  gravityFlipped?: boolean;
}

export type InteractionEventType =
  | 'interact_switch'
  | 'hold_switch_start'
  | 'hold_switch_end'
  | 'grab'
  | 'release'
  | 'insert_socket'
  | 'activate_generator'
  | 'rotate_mirror'
  | 'temporal_lock'
  | 'jump'
  | 'terminal';

export interface RecordedEvent {
  id: string;
  tick: number;
  type: InteractionEventType;
  targetId?: string;
  position?: Vec3;
  priority: number;
}

export type TimelineGroupId = 'none' | 'A' | 'B' | 'C';

export interface TimelineRecording {
  id: string;
  order: number;
  name: string;
  color: string;
  shape: PatternShape;
  enabled: boolean;
  groupId: TimelineGroupId;
  delayTicks: number;
  originalDelayTicks: number;
  durationTicks: number;
  afterEndBehavior: 'hold' | 'vanish';
  frames: RecordedFrame[];
  events: RecordedEvent[];
  createdAt: number;
}

export type TimelineConflictCode =
  | 'OBJECT_ALREADY_HELD'
  | 'OBJECT_OUT_OF_RANGE'
  | 'NOT_HOLDING_OBJECT'
  | 'SIMULTANEOUS_TOGGLE'
  | 'TARGET_UNAVAILABLE'
  | 'SOCKET_OCCUPIED'
  | 'WRONG_ITEM_TYPE';

export interface TimelineConflict {
  id: string;
  tick: number;
  timelineId: string;
  timelineName: string;
  otherTimelineId?: string;
  targetId?: string;
  eventType: InteractionEventType;
  code: TimelineConflictCode;
  message: string;
}

// ---------- Puzzle Conditions & Logic ----------

export type LogicOperator =
  | 'SIGNAL'
  | 'AND'
  | 'OR'
  | 'NOT'
  | 'XOR'
  | 'SEQUENTIAL'
  | 'SIMULTANEOUS'
  | 'TIMED_HOLD';

export interface ConditionDef {
  op: LogicOperator;
  targetId?: string; // for SIGNAL
  inputs?: Array<string | ConditionDef>;
  windowSeconds?: number; // for SIMULTANEOUS
  holdSeconds?: number; // for TIMED_HOLD
}

// ---------- Static & Decorative Geometry ----------

export interface StaticBlockDef {
  id: string;
  kind: 'floor' | 'wall' | 'platform' | 'pillar' | 'glass' | 'arch' | 'ramp' | 'planter' | 'accent';
  position: Vec3;
  size: Vec3;
  rotationY?: number;
  color?: string;
  emissive?: string;
  material?: 'porcelain' | 'metal' | 'stone' | 'glass' | 'obsidian' | 'gold' | 'emerald' | 'dark';
}

// ---------- Dynamic & Puzzle Entities ----------

export type DynamicItemKind =
  | 'crate'
  | 'energy_cube'
  | 'raw_material'
  | 'refined_core'
  | 'energy_cell'
  | 'memory_fragment';

export type RuneSymbolId = 'delta' | 'omega' | 'sigma' | 'phi' | 'alpha' | 'psi';

export interface PressurePlateDef {
  id: string;
  position: Vec3;
  size?: number;
  label?: string;
  color?: string;
  requireItem?: boolean;
  inverted?: boolean; // Mounted on ceiling for inverted-gravity walks
  dimension?: 'alpha' | 'beta' | 'shared';
}

export interface SwitchDef {
  id: string;
  kind: 'toggle' | 'hold' | 'timed';
  position: Vec3;
  rotationY?: number;
  durationSeconds?: number; // for timed
  initialState?: boolean;
  label?: string;
  color?: string;
  symbol?: RuneSymbolId;
  inverted?: boolean;
  dimension?: 'alpha' | 'beta' | 'shared';
}

export interface DoorDef {
  id: string;
  position: Vec3;
  size: Vec3;
  rotationY?: number;
  condition: ConditionDef;
  label?: string;
  color?: string;
}

export interface MovingPlatformDef {
  id: string;
  start: Vec3;
  end: Vec3;
  size: Vec3;
  speed: number; // units per second
  pauseSeconds?: number;
  condition?: ConditionDef; // if omitted, moves continuously
  mode?: 'pingpong' | 'powered_destination';
  color?: string;
}

export interface ElevatorDef {
  id: string;
  position: Vec3; // base position
  topY: number;
  size: Vec3;
  speed: number;
  condition?: ConditionDef;
  color?: string;
}

export interface RotatingPlatformDef {
  id: string;
  position: Vec3;
  size: Vec3;
  angularSpeed: number; // radians/sec
  condition?: ConditionDef;
  color?: string;
}

export interface BridgeDef {
  id: string;
  position: Vec3;
  size: Vec3;
  rotationY?: number;
  condition: ConditionDef;
  color?: string;
}

export interface ConveyorDef {
  id: string;
  position: Vec3;
  size: Vec3;
  direction: { x: number; z: number };
  speed: number;
  condition?: ConditionDef;
}

export interface TeleporterDef {
  id: string;
  position: Vec3;
  targetId: string;
  color?: string;
  condition?: ConditionDef;
}

export interface EnergyReceiverDef {
  id: string;
  position: Vec3;
  accepts?: DynamicItemKind[];
  label?: string;
  color?: string;
}

export interface BarrierDef {
  id: string;
  position: Vec3;
  size: Vec3;
  rotationY?: number;
  deactivateCondition: ConditionDef;
  color?: string;
}

export interface LogicGateDef {
  id: string;
  position?: Vec3;
  condition: ConditionDef;
  label?: string;
}

export interface ResourceGeneratorDef {
  id: string;
  position: Vec3;
  spawnOffset: Vec3;
  itemKind: DynamicItemKind;
  maxSpawn: number;
  cooldownSeconds: number;
  autoSpawn?: boolean;
  condition?: ConditionDef;
  label?: string;
}

export interface ProcessorMachineDef {
  id: string;
  position: Vec3;
  inputKind: DynamicItemKind;
  outputKind: DynamicItemKind;
  outputOffset: Vec3;
  processSeconds: number;
  powerCondition?: ConditionDef;
  label?: string;
}

export interface ConstructionSocketDef {
  id: string;
  position: Vec3;
  accepts: DynamicItemKind[];
  structureKind: 'bridge_segment' | 'solar_spire' | 'hydro_dome' | 'chrono_tower' | 'power_pylon';
  structureSize?: Vec3;
  structureOffset?: Vec3;
  label?: string;
  color?: string;
}

export interface DynamicItemDef {
  id: string;
  kind: DynamicItemKind;
  position: Vec3;
  label?: string;
}

export interface TerminalDef {
  id: string;
  position: Vec3;
  rotationY?: number;
  title: string;
  speaker: string;
  lines: string[];
  code: string;
}

export interface WireLinkDef {
  fromId: string;
  toId: string;
  color?: string;
}

export interface AuraBeat {
  id: string;
  trigger: 'start' | 'first_reset' | 'door_open' | 'complete' | 'conflict';
  text: string;
  speaker?: string;
}

export interface GravityZoneDef {
  id: string;
  position: Vec3; // center of 3D box zone
  size: Vec3;
  mode: 'inverted' | 'lift' | 'low_g';
  liftSpeed?: number; // units/sec upward for lift mode
  targetY?: number; // optional soft ceiling height for lift
  condition?: ConditionDef;
  label?: string;
  color?: string;
}

export interface BeamEmitterDef {
  id: string;
  position: Vec3;
  direction: { x: number; z: number };
  maxLength?: number;
  color?: string;
  condition?: ConditionDef;
  label?: string;
}

export interface MirrorDef {
  id: string;
  position: Vec3;
  /** Orientation index into anglesDeg (default [45, 135, 0, 90]) */
  initialAngleIndex?: number;
  /** Allowed mirror plane yaw angles in degrees relative to +X */
  anglesDeg?: number[];
  rotatable?: boolean;
  /** Optional powered sliding position (moves to slideEnd when slideCondition is true) */
  slideEnd?: Vec3;
  slideSpeed?: number;
  slideCondition?: ConditionDef;
  label?: string;
  color?: string;
}

export interface BeamReceiverDef {
  id: string;
  position: Vec3;
  radius?: number;
  color?: string;
  label?: string;
}

export interface PhaseBlockDef {
  id: string;
  position: Vec3;
  size: Vec3;
  rotationY?: number;
  phaseGroup: 'A' | 'B';
  /** Solid when evaluateCondition(condition) === !invert */
  condition?: ConditionDef;
  invert?: boolean;
  kind?: 'platform' | 'wall' | 'bridge';
  color?: string;
  label?: string;
}

export interface ReconstructPieceDef {
  id: string;
  position: Vec3;
  size: Vec3;
  rotationY?: number;
  kind: 'bridge' | 'stairs' | 'platform';
}

export interface ReconstructionStationDef {
  id: string;
  position: Vec3; // emitter pad location
  condition: ConditionDef;
  pieces: ReconstructPieceDef[];
  color?: string;
  label?: string;
}

export interface SymbolClueDef {
  id: string;
  position: Vec3;
  rotationY?: number;
  symbol: RuneSymbolId;
  orderNumber: number; // 1..6
  color?: string;
  revealCondition?: ConditionDef;
  label?: string;
}

export interface TemporalLockDef {
  id: string;
  position: Vec3;
  targetIds: string[];
  durationSeconds: number;
  /** If provided, also activates automatically while condition is true */
  condition?: ConditionDef;
  label?: string;
  color?: string;
}

export interface TransformingBlockStateDef {
  position: Vec3;
  size: Vec3;
  rotationY?: number;
  solid?: boolean;
}

export interface TransformingBlockDef {
  id: string;
  states: TransformingBlockStateDef[];
  intervalSeconds: number;
  phaseOffsetSeconds?: number;
  color?: string;
  label?: string;
}

export interface LevelDefinition {
  schemaVersion: number;
  id: string;
  number?: number;
  chapterId?: string;
  difficulty?: DifficultyTier;
  name: string;
  worldId: WorldThemeId;
  worldName: string;
  subtitle: string;
  objective: string;
  optionalObjective?: string;
  hints: string[];
  loopSeconds: number;
  parTimelines: number; // for 3 stars
  maxTimelinesTwoStar: number; // for 2 stars
  parSeconds: number;
  spawn: Vec3;
  spawnYaw: number;
  exit: {
    id: string;
    position: Vec3;
    condition: ConditionDef;
  };
  fallResetY: number;
  cameraPreset?: {
    yaw: number;
    pitch: number;
    distance: number;
  };
  blocks: StaticBlockDef[];
  plates: PressurePlateDef[];
  switches: SwitchDef[];
  doors: DoorDef[];
  movingPlatforms: MovingPlatformDef[];
  elevators: ElevatorDef[];
  rotatingPlatforms: RotatingPlatformDef[];
  bridges: BridgeDef[];
  conveyors: ConveyorDef[];
  teleporters: TeleporterDef[];
  receivers: EnergyReceiverDef[];
  barriers: BarrierDef[];
  logicGates: LogicGateDef[];
  generators: ResourceGeneratorDef[];
  processors: ProcessorMachineDef[];
  sockets: ConstructionSocketDef[];
  items: DynamicItemDef[];
  terminals: TerminalDef[];
  wires: WireLinkDef[];
  gravityZones?: GravityZoneDef[];
  beamEmitters?: BeamEmitterDef[];
  mirrors?: MirrorDef[];
  beamReceivers?: BeamReceiverDef[];
  phaseBlocks?: PhaseBlockDef[];
  reconstructions?: ReconstructionStationDef[];
  symbolClues?: SymbolClueDef[];
  temporalLocks?: TemporalLockDef[];
  transformingBlocks?: TransformingBlockDef[];
  auraBeats?: AuraBeat[];
  initialTimelines?: TimelineRecording[];
  isCustom?: boolean;
  isDaily?: boolean;
  isSandbox?: boolean;
  isInfiniteFactory?: boolean;
  isParadox?: boolean;
  author?: string;
  createdAt?: number;
}

// ---------- Live Runtime Simulation States ----------

export interface ActorRuntimeState {
  id: string;
  isPlayer: boolean;
  name: string;
  color: string;
  shape: PatternShape;
  order: number;
  position: Vec3;
  velocity: Vec3;
  yaw: number;
  grounded: boolean;
  animState: AnimationState;
  animPhase: number;
  carryingId: string | null;
  visible: boolean;
  standby: boolean;
  holdingSwitchId: string | null;
  teleportCooldown: number;
  coyoteTicks: number;
  jumpBufferTicks: number;
  landTimer: number;
  interactTimer: number;
  platformId: string | null;
  materializeProgress: number; // 0..1
  gravityFlipped?: boolean;
  inLowGravity?: boolean;
}

export interface PlateRuntimeState {
  id: string;
  pressed: boolean;
  occupants: number;
  depression: number; // 0..1
}

export interface SwitchRuntimeState {
  id: string;
  active: boolean;
  remainingTicks: number;
  heldByCount: number;
}

export interface DoorRuntimeState {
  id: string;
  open: boolean;
  progress: number; // 0 closed .. 1 open
}

export interface MovingPlatformRuntimeState {
  id: string;
  position: Vec3;
  prevPosition: Vec3;
  t: number; // 0..1
  direction: 1 | -1;
  pauseTicks: number;
  active: boolean;
}

export interface ElevatorRuntimeState {
  id: string;
  position: Vec3;
  prevPosition: Vec3;
  t: number; // 0..1
  active: boolean;
}

export interface RotatingPlatformRuntimeState {
  id: string;
  angle: number;
  prevAngle: number;
  active: boolean;
}

export interface BridgeRuntimeState {
  id: string;
  extended: boolean;
  progress: number; // 0..1
}

export interface ReceiverRuntimeState {
  id: string;
  active: boolean;
  itemId: string | null;
}

export interface BarrierRuntimeState {
  id: string;
  active: boolean;
  opacity: number;
}

export interface LogicGateRuntimeState {
  id: string;
  output: boolean;
  seqProgress: number; // for SEQUENTIAL
  holdTicks: number; // for TIMED_HOLD
  lastActivatedTicks: Record<string, number>; // for SIMULTANEOUS
}

export interface GeneratorRuntimeState {
  id: string;
  spawnedCount: number;
  cooldownTicks: number;
  active: boolean;
}

export interface ProcessorRuntimeState {
  id: string;
  processing: boolean;
  progressTicks: number;
  inputItemId: string | null;
  completedCount: number;
  powered: boolean;
}

export interface SocketRuntimeState {
  id: string;
  built: boolean;
  buildProgress: number; // 0..1
  itemId: string | null;
}

export interface DynamicItemRuntimeState {
  id: string;
  kind: DynamicItemKind;
  position: Vec3;
  velocity: Vec3;
  rotationY: number;
  ownerId: string | null; // actor id if carried
  lockedInId: string | null; // receiver / socket / processor id
  visible: boolean;
  spawnedRuntime: boolean;
  teleportCooldown: number;
}

export interface GravityZoneRuntimeState {
  id: string;
  active: boolean;
}

export interface MirrorRuntimeState {
  id: string;
  angleIndex: number;
  angleRad: number;
  position: Vec3;
  t: number; // 0..1 slide progress
  locked: boolean;
}

export interface BeamSegmentRuntime {
  emitterId: string;
  from: Vec3;
  to: Vec3;
  color: string;
}

export interface BeamReceiverRuntimeState {
  id: string;
  active: boolean;
}

export interface PhaseBlockRuntimeState {
  id: string;
  solid: boolean;
  opacity: number; // 0.16..1
  locked: boolean;
}

export interface ReconstructionRuntimeState {
  id: string;
  active: boolean;
  progress: number; // 0..1
  locked: boolean;
}

export interface TemporalLockRuntimeState {
  id: string;
  active: boolean;
  remainingTicks: number;
}

export interface TransformingBlockRuntimeState {
  id: string;
  stateIndex: number;
  position: Vec3;
  size: Vec3;
  rotationY: number;
  solid: boolean;
  warning: boolean; // true shortly before shifting
  locked: boolean;
  elapsedTicks: number;
}

export interface SimulationAudioVisualEvent {
  type:
    | 'footstep'
    | 'jump'
    | 'land'
    | 'plate_on'
    | 'plate_off'
    | 'switch_on'
    | 'switch_off'
    | 'door_open'
    | 'door_close'
    | 'grab'
    | 'release'
    | 'socket_insert'
    | 'structure_built'
    | 'teleport'
    | 'machine_start'
    | 'machine_done'
    | 'generator_spawn'
    | 'conflict'
    | 'countdown_tick'
    | 'reset_start'
    | 'materialize'
    | 'exit_unlock'
    | 'level_complete'
    | 'terminal_open'
    | 'quota_up'
    | 'gravity_shift'
    | 'cell_insert'
    | 'mirror_rotate'
    | 'beam_activate'
    | 'phase_shift'
    | 'memory_collect'
    | 'reconstruct_on'
    | 'temporal_lock_on'
    | 'temporal_lock_off'
    | 'reality_transform';
  position?: Vec3;
  detail?: string;
  value?: number;
}

export interface InteractionPrompt {
  action: 'interact' | 'grab' | 'release' | 'insert' | 'terminal' | 'generator' | 'mirror' | 'lock';
  keyLabel: string;
  label: string;
  targetId: string;
}

export interface InputState {
  moveX: number; // -1 left .. +1 right (relative to camera)
  moveZ: number; // -1 back .. +1 forward (relative to camera)
  sprint: boolean;
  jumpPressed: boolean; // edge-triggered
  jumpHeld: boolean;
  interactPressed: boolean; // edge-triggered (E)
  interactHeld: boolean;
  grabPressed: boolean; // edge-triggered (F)
  cameraYaw: number;
}

export interface WorldHudSnapshot {
  tick: number;
  maxTicks: number;
  secondsRemaining: number;
  loopNumber: number;
  activeAfterimages: number;
  totalTimelines: number;
  exitUnlocked: boolean;
  completed: boolean;
  prompt: InteractionPrompt | null;
  carryingKind: DynamicItemKind | null;
  conflictCount: number;
  latestConflict: TimelineConflict | null;
  infiniteScore: number;
  infiniteQuota: number;
  infiniteTier: number;
  objectiveProgressText: string;
  replacingTimelineId: string | null;
  fps: number;
  speedrunElapsedMs: number;
}

// ---------- Settings, Save, Progression ----------

export interface KeyBindings {
  forward: string;
  backward: string;
  left: string;
  right: string;
  jump: string;
  sprint: string;
  interact: string;
  grab: string;
  timeline: string;
  reset: string;
  discard: string;
  objectives: string;
  mute: string;
  cameraDistance: string;
}

export type GraphicsPreset = 'low' | 'medium' | 'high' | 'ultra';
export type PointerLockMode = 'auto' | 'manual' | 'off';
export type MouseDragMode = 'right' | 'left' | 'both';
export type ActiveInputMode = 'mouse' | 'touch' | 'gamepad';
export type CameraControlStatus =
  | 'locked'
  | 'click_to_lock'
  | 'drag_fallback'
  | 'drag_manual'
  | 'drag_only'
  | 'touch';

export interface SettingsData {
  graphicsPreset: GraphicsPreset;
  resolutionScale: number; // 0.5 .. 1.5
  shadows: boolean;
  postProcessing: boolean;
  particleDensity: number; // 0 .. 1
  fpsLimit: 0 | 30 | 60 | 120;
  masterVolume: number; // 0 .. 1
  musicVolume: number; // 0 .. 1
  sfxVolume: number; // 0 .. 1
  muted: boolean;
  cameraSensitivity: number; // 0.1 .. 2.0 (10% .. 200%)
  cameraVerticalSensitivity: number; // 0.1 .. 2.0 (10% .. 200%)
  invertCameraX: boolean;
  invertCameraY: boolean;
  cameraSmoothing: number; // 0 .. 1
  cameraFov: number; // 50 .. 100 degrees
  pointerLockMode: PointerLockMode;
  mouseDragMode: MouseDragMode;
  touchSensitivity: number; // 0.3 .. 2.5
  cameraZoom: number; // 3.0 .. 18.0
  afterimageOpacity: number; // 0.2 .. 1.0
  controlOpacity: number; // 0.25 .. 1.0
  joystickSize: number; // 0.75 .. 1.35
  alwaysShowTouchControls: boolean;
  reducedMotion: boolean;
  reducedFlashing: boolean;
  instantReset: boolean;
  colorIndependentIndicators: boolean;
  subtitles: boolean;
  showFps: boolean;
  keyBindings: KeyBindings;
}

export interface LevelProgressRecord {
  levelId: string;
  completed: boolean;
  stars: number; // 0..3
  bestTimelines: number;
  bestTimeSeconds: number;
  bestSpeedrunMs?: number;
  completions: number;
  noConflictClear: boolean;
  terminalsRead: string[];
  lastCompletedAt: number;
  /** Genuinely unsuccessful full-chamber attempts (never incremented by plain loop resets). */
  attempts?: number;
  /** True once Temporal Assistance is available for this chamber (attempt threshold met). */
  assistanceUnlocked?: boolean;
  /** Set when Temporal Bypass was purchased; strictly separate from `completed`. */
  bypassed?: boolean;
  bypassedAt?: number;
}

/**
 * Per-chamber Temporal Assistance ownership.
 * Purchases are permanent, independent of attempt counts, and synced to the account.
 */
export interface ChamberAssistanceState {
  /** Written Temporal Hint purchased (50 GC). */
  hintOwned?: boolean;
  hintPurchasedAt?: number;
  /** Interactive Echo Guide (golden Guide Echo demonstration) unlocked. */
  guideOwned?: boolean;
  guidePurchasedAt?: number;
  /** Highest step the player has reached in the guided demonstration. */
  guideStepReached?: number;
  /** GlitchCoins actually paid for the current entitlements (transaction ledger aid). */
  hintPaid?: number;
  guidePaid?: number;
  /** Timestamps of notable assistance lifecycle events, used by the five assistance achievements. */
  hintUsedWhileCompleting?: boolean;
  guideWatched?: boolean;
  guideWatchedAt?: number;
  /** Set when the chamber is genuinely cleared after watching its guide. */
  clearedAfterGuide?: boolean;
  /** Set when a previously bypassed chamber is genuinely completed. */
  reClearedAfterBypass?: boolean;
}

/** Reproducible, headless-validated demonstration of a genuine chamber solution. */
export interface GuideDemonstration {
  /** Chamber this demonstration provably solves. */
  levelId: string;
  /** Deterministic stage breakdown used by the guided player. */
  stages: GuideSolutionStage[];
  /** Recorded Afterimage timelines produced by the verified solver (world-tick authored). */
  timelines: TimelineRecording[];
  /** Total demonstrated world ticks (loop length of the final attempt). */
  durationTicks: number;
  /** Ticks at which the final live attempt begins, if the solution has multiple loops. */
  finalRunStartTick: number;
  /** Genuine timelines used (stars) in the validated solution. */
  timelinesUsed: number;
  /** Deterministic signature used to detect stale demonstrations after level rebalances. */
  signature: string;
}

export interface GuideSolutionStage {
  id: string;
  /** 1-based attempt/loop number the stage belongs to. */
  loop: number;
  title: string;
  detail: string;
  /** Absolute world tick window covered by this stage. */
  startTick: number;
  endTick: number;
  /** Deterministic waypoint the spectator camera frames for this stage. */
  focus: Vec3;
  /** Chamber object ids the stage interacts with (switches, plates, sockets, receivers…). */
  targets: string[];
  /** Camera hint used to orient the spectator at the start of the stage. */
  camera?: { yaw: number; pitch: number; distance: number };
}

export interface LocalLeaderboardEntry {
  id: string;
  levelId: string;
  levelName: string;
  mode: GameMode;
  timelinesUsed: number;
  timeSeconds: number;
  stars: number;
  noConflicts: boolean;
  score?: number;
  dateKey?: string;
  recordedAt: number;
}

export interface SavedReplay {
  id: string;
  levelId: string;
  levelName: string;
  worldId: WorldThemeId;
  mode: GameMode;
  timelines: TimelineRecording[];
  finalRun?: TimelineRecording;
  durationTicks: number;
  timelinesUsed: number;
  timeSeconds: number;
  stars: number;
  savedAt: number;
  customLevel?: LevelDefinition;
}

export interface EquippedCosmetics {
  skinId: string;
  afterimagePaletteId: string;
  trailId: string;
  resetEffectId: string;
  materializeId: string;
  badgeId: string;
  titleId: string;
}

export interface PlayerStats {
  totalLoops: number;
  totalAfterimagesCreated: number;
  totalResets: number;
  totalDiscards: number;
  totalSwitchesFlipped: number;
  totalItemsGrabbed: number;
  totalStructuresBuilt: number;
  totalLevelsCompleted: number;
  totalDailyCompleted: number;
  dailyStreak: number;
  lastDailyDate: string | null;
  totalConflictsTriggered: number;
  totalTimelineEdits: number;
  totalCustomLevelsSaved: number;
  totalReplaysWatched: number;
  bestInfiniteTier: number;
  bestInfiniteDeliveries: number;
  terminalsDiscovered: string[];
  paradoxCleared: string[];
  totalMemoryFragmentsDelivered?: number;
  totalReconstructions?: number;
  totalTemporalLocks?: number;
  totalMirrorsRotated?: number;
}

export interface SaveData {
  schemaVersion: number;
  seenCinematic: boolean;
  glitchCoins: number;
  xp: number;
  levelProgress: Record<string, LevelProgressRecord>;
  ownedCosmetics: string[];
  equipped: EquippedCosmetics;
  unlockedAchievements: Record<string, number>; // id -> timestamp
  leaderboard: LocalLeaderboardEntry[];
  stats: PlayerStats;
  dailyCompletedDates: string[];
  lastPlayedLevelId: string;
  updatedAt: number;
  /** Per-chamber Temporal Assistance entitlements & attempt-tracking state. */
  chamberAssistance?: Record<string, ChamberAssistanceState>;
  /** Serializable counters powering the five Temporal Assistance achievements. */
  assistanceStats?: AssistanceStats;
}

export interface AssistanceStats {
  hintsPurchased: number;
  guidesPurchased: number;
  guidesWatched: number;
  bypassesPurchased: number;
  chambersClearedAfterHint: number;
  chambersClearedAfterGuide: number;
  previouslyBypassedChambersCleared: number;
  /** Chapter ids whose entire chamber roster was cleared without any assistance purchase. */
  assistedFreeChaptersCleared: string[];
  /** Highest attempt count observed on any chamber without purchasing assistance. */
  lastAttemptChamberId?: string;
  totalAttemptsRecorded: number;
}
