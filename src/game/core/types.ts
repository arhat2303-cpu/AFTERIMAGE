import type { PatternShape } from './constants';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type WorldThemeId = 'vault' | 'sky' | 'factory' | 'city' | 'void' | 'mirror' | 'foundry';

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
}

export type InteractionEventType =
  | 'interact_switch'
  | 'hold_switch_start'
  | 'hold_switch_end'
  | 'grab'
  | 'release'
  | 'insert_socket'
  | 'activate_generator'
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

export type DynamicItemKind = 'crate' | 'energy_cube' | 'raw_material' | 'refined_core';

export interface PressurePlateDef {
  id: string;
  position: Vec3;
  size?: number;
  label?: string;
  color?: string;
  requireItem?: boolean;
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

export interface LevelDefinition {
  schemaVersion: number;
  id: string;
  number?: number;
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
    | 'quota_up';
  position?: Vec3;
  detail?: string;
  value?: number;
}

export interface InteractionPrompt {
  action: 'interact' | 'grab' | 'release' | 'insert' | 'terminal' | 'generator';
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
}
