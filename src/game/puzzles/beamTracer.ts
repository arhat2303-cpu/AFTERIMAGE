import type {
  BeamEmitterDef,
  BeamReceiverDef,
  BeamSegmentRuntime,
  MirrorDef,
  MirrorRuntimeState,
} from '@/game/core/types';
import type { SolidBoxCollider } from '@/game/physics/collision';

export const DEFAULT_MIRROR_ANGLES_DEG = [45, 135, 0, 90];
const MAX_BOUNCES = 10;
const MIRROR_HALF_WIDTH = 0.92;
const BEAM_HEIGHT_TOL = 1.15;

export function getMirrorAngleRad(def: MirrorDef, angleIndex: number): number {
  const list = def.anglesDeg && def.anglesDeg.length > 0 ? def.anglesDeg : DEFAULT_MIRROR_ANGLES_DEG;
  const idx = ((angleIndex % list.length) + list.length) % list.length;
  return (list[idx] * Math.PI) / 180;
}

function rayCircle2D(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  cx: number,
  cz: number,
  radius: number,
  maxT: number
): number | null {
  const fx = ox - cx;
  const fz = oz - cz;
  const b = 2 * (fx * dx + fz * dz);
  const c = fx * fx + fz * fz - radius * radius;
  const disc = b * b - 4 * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) * 0.5;
  if (t > 0.08 && t < maxT) return t;
  return null;
}

function raySegment2D(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  mx: number,
  mz: number,
  tx: number,
  tz: number,
  halfLen: number,
  maxT: number
): number | null {
  // Solve o + t*d = m + u*segDir
  const det = -dx * tz + dz * tx;
  if (Math.abs(det) < 1e-5) return null;
  const rx = mx - ox;
  const rz = mz - oz;
  const t = (-rx * tz + rz * tx) / det;
  const u = (dx * rz - dz * rx) / det;
  if (t > 0.12 && t < maxT && Math.abs(u) <= halfLen) {
    return t;
  }
  return null;
}

function rayBoxXZ(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dz: number,
  maxT: number,
  b: SolidBoxCollider
): number | null {
  // Only block beams intersecting the vertical span of the collider
  if (oy < b.cy - b.hy + 0.05 || oy > b.cy + b.hy - 0.05) return null;
  if (b.kind === 'conveyor' || b.kind === 'bridge' || b.kind === 'platform' || b.kind === 'rotating') {
    return null;
  }

  const rx = ox - b.cx;
  const rz = oz - b.cz;
  let lox = rx;
  let loz = rz;
  let ldx = dx;
  let ldz = dz;
  if (b.rotationY !== 0) {
    const c = Math.cos(-b.rotationY);
    const s = Math.sin(-b.rotationY);
    lox = rx * c - rz * s;
    loz = rx * s + rz * c;
    ldx = dx * c - dz * s;
    ldz = dx * s + dz * c;
  }

  let tMin = 0;
  let tMax = maxT;
  if (Math.abs(ldx) < 1e-6) {
    if (lox < -b.hx || lox > b.hx) return null;
  } else {
    let t1 = (-b.hx - lox) / ldx;
    let t2 = (b.hx - lox) / ldx;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  if (Math.abs(ldz) < 1e-6) {
    if (loz < -b.hz || loz > b.hz) return null;
  } else {
    let t1 = (-b.hz - loz) / ldz;
    let t2 = (b.hz - loz) / ldz;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  return tMin > 0.12 && tMin < maxT ? tMin : null;
}

/**
 * Deterministic 60 Hz puzzle beam tracer supporting:
 * - Solid walls, closed doors, active barriers, and solid phase walls (blocking)
 * - Translucent phased walls / open doors (passing cleanly through)
 * - Multi-bounce angled mirrors (rotatable and powered-sliding)
 * - Beam receiver activation
 */
export function tracePuzzleBeams(
  emitters: BeamEmitterDef[],
  isEmitterPowered: (def: BeamEmitterDef) => boolean,
  mirrorDefs: MirrorDef[],
  mirrorStates: Map<string, MirrorRuntimeState>,
  receivers: BeamReceiverDef[],
  colliders: SolidBoxCollider[],
  transparentBlockIds?: Set<string>
): { segments: BeamSegmentRuntime[]; hitReceiverIds: Set<string> } {
  const segments: BeamSegmentRuntime[] = [];
  const hitReceiverIds = new Set<string>();

  for (const em of emitters) {
    if (!isEmitterPowered(em)) continue;

    const len0 = Math.hypot(em.direction.x, em.direction.z);
    if (len0 < 1e-5) continue;
    let dx = em.direction.x / len0;
    let dz = em.direction.z / len0;
    let ox = em.position.x;
    const oy = em.position.y + 0.95;
    let oz = em.position.z;
    let remaining = em.maxLength ?? 48;
    const color = em.color ?? '#06B6D4';
    let lastMirrorId: string | null = null;

    for (let bounce = 0; bounce <= MAX_BOUNCES && remaining > 0.1; bounce++) {
      let bestT = remaining;
      let hitKind: 'none' | 'wall' | 'mirror' | 'receiver' = 'none';
      let hitMirror: MirrorRuntimeState | null = null;
      let hitReceiverId: string | null = null;

      // 1. Check solid walls / closed doors / barriers / solid phase walls
      for (let i = 0; i < colliders.length; i++) {
        const col = colliders[i];
        if (transparentBlockIds?.has(col.id)) continue;
        const t = rayBoxXZ(ox, oy, oz, dx, dz, bestT, col);
        if (t !== null && t < bestT) {
          bestT = t;
          hitKind = 'wall';
          hitMirror = null;
          hitReceiverId = null;
        }
      }

      // 2. Check mirrors
      for (const mDef of mirrorDefs) {
        if (mDef.id === lastMirrorId) continue;
        const mSt = mirrorStates.get(mDef.id);
        if (!mSt) continue;
        if (Math.abs(mSt.position.y + 0.95 - oy) > BEAM_HEIGHT_TOL) continue;
        const tx = Math.cos(mSt.angleRad);
        const tz = Math.sin(mSt.angleRad);
        const t = raySegment2D(ox, oz, dx, dz, mSt.position.x, mSt.position.z, tx, tz, MIRROR_HALF_WIDTH, bestT);
        if (t !== null && t < bestT) {
          bestT = t;
          hitKind = 'mirror';
          hitMirror = mSt;
          hitReceiverId = null;
        }
      }

      // 3. Check beam receivers
      for (const rec of receivers) {
        if (Math.abs(rec.position.y + 0.95 - oy) > BEAM_HEIGHT_TOL) continue;
        const t = rayCircle2D(
          ox,
          oz,
          dx,
          dz,
          rec.position.x,
          rec.position.z,
          rec.radius ?? 0.72,
          bestT
        );
        if (t !== null && t < bestT) {
          bestT = t;
          hitKind = 'receiver';
          hitMirror = null;
          hitReceiverId = rec.id;
        }
      }

      const endX = ox + dx * bestT;
      const endZ = oz + dz * bestT;
      segments.push({
        emitterId: em.id,
        from: { x: ox, y: oy, z: oz },
        to: { x: endX, y: oy, z: endZ },
        color,
      });

      if (hitKind === 'receiver' && hitReceiverId) {
        hitReceiverIds.add(hitReceiverId);
        break;
      }
      if (hitKind !== 'mirror' || !hitMirror) {
        break;
      }

      // Compute exact reflection off mirror plane normal
      let nx = -Math.sin(hitMirror.angleRad);
      let nz = Math.cos(hitMirror.angleRad);
      let dot = dx * nx + dz * nz;
      if (Math.abs(dot) < 0.08) break;
      if (dot > 0) {
        nx = -nx;
        nz = -nz;
        dot = -dot;
      }
      let rx = dx - 2 * dot * nx;
      let rz = dz - 2 * dot * nz;
      if (Math.abs(rx) < 1e-4) rx = 0;
      if (Math.abs(rz) < 1e-4) rz = 0;
      const rLen = Math.hypot(rx, rz);
      if (rLen < 1e-5) break;
      dx = rx / rLen;
      dz = rz / rLen;

      // Anchor reflection at exact mirror center for crisp, forgiving puzzle alignment
      ox = hitMirror.position.x;
      oz = hitMirror.position.z;
      lastMirrorId = hitMirror.id;
      remaining -= bestT;
    }
  }

  return { segments, hitReceiverIds };
}
