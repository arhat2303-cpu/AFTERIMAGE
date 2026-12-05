import { DEFAULT_LOOP_SECONDS, LEVEL_SCHEMA_VERSION } from '@/game/core/constants';
import type { ConditionDef, LevelDefinition, Vec3, WorldThemeId } from '@/game/core/types';

export function baseLevel(
  partial: Pick<
    LevelDefinition,
    'id' | 'name' | 'worldId' | 'worldName' | 'subtitle' | 'objective' | 'spawn' | 'exit'
  > &
    Partial<LevelDefinition>
): LevelDefinition {
  return {
    schemaVersion: LEVEL_SCHEMA_VERSION,
    hints: [],
    loopSeconds: DEFAULT_LOOP_SECONDS,
    parTimelines: 2,
    maxTimelinesTwoStar: 4,
    parSeconds: 30,
    spawnYaw: Math.PI, // facing -Z
    fallResetY: -10,
    blocks: [],
    plates: [],
    switches: [],
    doors: [],
    movingPlatforms: [],
    elevators: [],
    rotatingPlatforms: [],
    bridges: [],
    conveyors: [],
    teleporters: [],
    receivers: [],
    barriers: [],
    logicGates: [],
    generators: [],
    processors: [],
    sockets: [],
    items: [],
    terminals: [],
    wires: [],
    gravityZones: [],
    beamEmitters: [],
    mirrors: [],
    beamReceivers: [],
    phaseBlocks: [],
    reconstructions: [],
    symbolClues: [],
    temporalLocks: [],
    transformingBlocks: [],
    ...partial,
  };
}

const VALID_WORLDS = new Set<WorldThemeId>([
  'vault',
  'sky',
  'factory',
  'city',
  'void',
  'mirror',
  'foundry',
  'gravity_nexus',
  'chrono_reactor',
  'quantum_mirage',
  'fractured_archive',
  'temporal_frontier',
]);
const VALID_OPS = new Set([
  'SIGNAL',
  'AND',
  'OR',
  'NOT',
  'XOR',
  'SEQUENTIAL',
  'SIMULTANEOUS',
  'TIMED_HOLD',
]);

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isVec3(v: unknown): v is Vec3 {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    isFiniteNum(o.x) &&
    isFiniteNum(o.y) &&
    isFiniteNum(o.z) &&
    Math.abs(o.x) <= 500 &&
    Math.abs(o.y) <= 500 &&
    Math.abs(o.z) <= 500
  );
}

function isCondition(v: unknown, depth = 0): v is ConditionDef {
  if (depth > 8 || !v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  if (typeof o.op !== 'string' || !VALID_OPS.has(o.op)) return false;
  if (o.targetId !== undefined && typeof o.targetId !== 'string') return false;
  if (o.inputs !== undefined) {
    if (!Array.isArray(o.inputs) || o.inputs.length > 32) return false;
    for (const inp of o.inputs) {
      if (typeof inp !== 'string' && !isCondition(inp, depth + 1)) return false;
    }
  }
  return true;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  level?: LevelDefinition;
}

/**
 * Strictly validates imported custom level JSON data without executing any code.
 */
export function validateLevelData(raw: unknown): ValidationResult {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, errors: ['Root level value must be a JSON object.'] };
  }

  const obj = raw as Record<string, unknown>;

  if (obj.schemaVersion !== undefined && obj.schemaVersion !== LEVEL_SCHEMA_VERSION) {
    errors.push(`Unsupported "schemaVersion" (expected ${LEVEL_SCHEMA_VERSION}).`);
  }
  if (typeof obj.id !== 'string' || obj.id.trim().length < 2 || obj.id.length > 80) {
    errors.push('Invalid or missing string field "id".');
  }
  if (typeof obj.name !== 'string' || obj.name.trim().length < 1 || obj.name.length > 64) {
    errors.push('Invalid or missing string field "name".');
  }
  if (typeof obj.worldId !== 'string' || !VALID_WORLDS.has(obj.worldId as WorldThemeId)) {
    errors.push('Field "worldId" must be one of: vault, sky, factory, city, void, mirror, foundry.');
  }
  if (!isVec3(obj.spawn)) {
    errors.push('Field "spawn" must be a valid {x, y, z} vector.');
  }
  if (!obj.exit || typeof obj.exit !== 'object') {
    errors.push('Field "exit" is required.');
  } else {
    const ex = obj.exit as Record<string, unknown>;
    if (!isVec3(ex.position)) errors.push('Field "exit.position" must be a valid {x, y, z}.');
    if (!isCondition(ex.condition)) errors.push('Field "exit.condition" is invalid.');
  }

  const loopSeconds = isFiniteNum(obj.loopSeconds) ? obj.loopSeconds : DEFAULT_LOOP_SECONDS;
  if (loopSeconds < 10 || loopSeconds > 180) {
    errors.push('Field "loopSeconds" must be between 10 and 180.');
  }

  const arrayFields = [
    'blocks',
    'plates',
    'switches',
    'doors',
    'movingPlatforms',
    'elevators',
    'rotatingPlatforms',
    'bridges',
    'conveyors',
    'teleporters',
    'receivers',
    'barriers',
    'logicGates',
    'generators',
    'processors',
    'sockets',
    'items',
    'terminals',
    'wires',
  ] as const;

  for (const key of arrayFields) {
    const val = obj[key];
    if (val !== undefined && !Array.isArray(val)) {
      errors.push(`Field "${key}" must be an array.`);
    } else if (Array.isArray(val) && val.length > 300) {
      errors.push(`Field "${key}" exceeds maximum limit of 300 elements.`);
    }
  }

  if (Array.isArray(obj.blocks)) {
    for (let i = 0; i < obj.blocks.length; i++) {
      const b = obj.blocks[i] as Record<string, unknown>;
      if (!b || typeof b.id !== 'string' || !isVec3(b.position) || !isVec3(b.size)) {
        errors.push(`blocks[${i}] requires id, position, and size.`);
        break;
      }
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const typed = obj as unknown as LevelDefinition;
  const sanitized = baseLevel({
    schemaVersion: LEVEL_SCHEMA_VERSION,
    id: String(obj.id).replace(/[^a-zA-Z0-9_-]/g, '_'),
    name: String(obj.name).trim().slice(0, 64),
    worldId: typed.worldId,
    worldName: typeof obj.worldName === 'string' ? obj.worldName.slice(0, 64) : 'Custom World',
    subtitle: typeof obj.subtitle === 'string' ? obj.subtitle.slice(0, 120) : 'Custom Chamber',
    objective:
      typeof obj.objective === 'string'
        ? obj.objective.slice(0, 180)
        : 'Synchronize your Afterimages and reach the Exit Portal.',
    optionalObjective:
      typeof obj.optionalObjective === 'string' ? obj.optionalObjective.slice(0, 180) : undefined,
    hints: Array.isArray(obj.hints)
      ? obj.hints.filter((h): h is string => typeof h === 'string').slice(0, 8)
      : [],
    loopSeconds,
    parTimelines: isFiniteNum(obj.parTimelines) ? Math.max(1, Math.min(24, Math.round(obj.parTimelines))) : 2,
    maxTimelinesTwoStar: isFiniteNum(obj.maxTimelinesTwoStar)
      ? Math.max(1, Math.min(24, Math.round(obj.maxTimelinesTwoStar)))
      : 4,
    parSeconds: isFiniteNum(obj.parSeconds) ? Math.max(5, Math.min(180, obj.parSeconds)) : 30,
    spawn: { x: typed.spawn.x, y: typed.spawn.y, z: typed.spawn.z },
    spawnYaw: isFiniteNum(obj.spawnYaw) ? obj.spawnYaw : Math.PI,
    exit: typed.exit,
    fallResetY: isFiniteNum(obj.fallResetY) ? obj.fallResetY : -10,
    blocks: Array.isArray(typed.blocks) ? typed.blocks : [],
    plates: Array.isArray(typed.plates) ? typed.plates : [],
    switches: Array.isArray(typed.switches) ? typed.switches : [],
    doors: Array.isArray(typed.doors) ? typed.doors : [],
    movingPlatforms: Array.isArray(typed.movingPlatforms) ? typed.movingPlatforms : [],
    elevators: Array.isArray(typed.elevators) ? typed.elevators : [],
    rotatingPlatforms: Array.isArray(typed.rotatingPlatforms) ? typed.rotatingPlatforms : [],
    bridges: Array.isArray(typed.bridges) ? typed.bridges : [],
    conveyors: Array.isArray(typed.conveyors) ? typed.conveyors : [],
    teleporters: Array.isArray(typed.teleporters) ? typed.teleporters : [],
    receivers: Array.isArray(typed.receivers) ? typed.receivers : [],
    barriers: Array.isArray(typed.barriers) ? typed.barriers : [],
    logicGates: Array.isArray(typed.logicGates) ? typed.logicGates : [],
    generators: Array.isArray(typed.generators) ? typed.generators : [],
    processors: Array.isArray(typed.processors) ? typed.processors : [],
    sockets: Array.isArray(typed.sockets) ? typed.sockets : [],
    items: Array.isArray(typed.items) ? typed.items : [],
    terminals: Array.isArray(typed.terminals) ? typed.terminals : [],
    wires: Array.isArray(typed.wires) ? typed.wires : [],
    isCustom: true,
    createdAt: isFiniteNum(obj.createdAt) ? obj.createdAt : Date.now(),
  });

  return { valid: true, errors: [], level: sanitized };
}

export function parseAndValidateLevelJson(jsonText: string): ValidationResult {
  if (jsonText.length > 512_000) {
    return { valid: false, errors: ['JSON file exceeds 512 KB safety limit.'] };
  }
  try {
    const parsed: unknown = JSON.parse(jsonText);
    return validateLevelData(parsed);
  } catch (err) {
    return {
      valid: false,
      errors: [`Invalid JSON syntax: ${err instanceof Error ? err.message : 'parse error'}`],
    };
  }
}
