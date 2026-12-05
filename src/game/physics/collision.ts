import { STEP_UP_HEIGHT } from '@/game/core/constants';
import type { Vec3 } from '@/game/core/types';
import { clamp } from '@/utils/math';

export interface SolidBoxCollider {
  id: string;
  cx: number;
  cy: number;
  cz: number;
  hx: number;
  hy: number;
  hz: number;
  rotationY: number;
  kind: 'static' | 'platform' | 'elevator' | 'rotating' | 'bridge' | 'door' | 'barrier' | 'conveyor';
  conveyorVx?: number;
  conveyorVz?: number;
  deltaX?: number;
  deltaY?: number;
  deltaZ?: number;
  deltaAngle?: number;
  blocksCamera?: boolean;
}

export interface CapsuleResolveResult {
  position: Vec3;
  velocity: Vec3;
  grounded: boolean;
  supportId: string | null;
  supportCollider: SolidBoxCollider | null;
}

/**
 * Resolves a vertical capsule/cylinder (feet at pos.y, top at pos.y + height)
 * against a list of axis-aligned and Y-rotated oriented bounding boxes.
 * Deterministic and tuned for zero jitter on moving/rotating platforms.
 */
export function resolveCapsuleCollisions(
  pos: Vec3,
  vel: Vec3,
  radius: number,
  height: number,
  colliders: SolidBoxCollider[]
): CapsuleResolveResult {
  let x = pos.x;
  let y = pos.y;
  let z = pos.z;
  let vx = vel.x;
  let vy = vel.y;
  let vz = vel.z;
  let grounded = false;
  let supportId: string | null = null;
  let supportCollider: SolidBoxCollider | null = null;

  // Two passes guarantee clean corner sliding
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < colliders.length; i++) {
      const box = colliders[i];
      const boxTop = box.cy + box.hy;
      const boxBottom = box.cy - box.hy;

      // Quick vertical cull (with tiny ground snap epsilon; <= on boxBottom prevents pass-2 zero-pen side push!)
      if (y > boxTop + 0.06 || y + height <= boxBottom + 1e-6) continue;

      // Transform actor XZ into box-local space
      const dx = x - box.cx;
      const dz = z - box.cz;
      let lx = dx;
      let lz = dz;
      let cos = 1;
      let sin = 0;
      if (box.rotationY !== 0) {
        cos = Math.cos(-box.rotationY);
        sin = Math.sin(-box.rotationY);
        lx = dx * cos - dz * sin;
        lz = dx * sin + dz * cos;
      }

      // Quick XZ cull
      if (Math.abs(lx) > box.hx + radius + 0.02 || Math.abs(lz) > box.hz + radius + 0.02) {
        continue;
      }

      // Closest point on box XZ rectangle to circle center
      const closestX = clamp(lx, -box.hx, box.hx);
      const closestZ = clamp(lz, -box.hz, box.hz);
      const distX = lx - closestX;
      const distZ = lz - closestZ;
      const distSq = distX * distX + distZ * distZ;

      if (distSq >= radius * radius) continue;

      const penTop = boxTop - y;
      const penBottom = y + height - boxBottom;

      // Horizontal penetration distance
      let horizPen = 0;
      let pushLX = 0;
      let pushLZ = 0;

      if (distSq > 1e-8) {
        const d = Math.sqrt(distSq);
        horizPen = radius - d;
        pushLX = (distX / d) * horizPen;
        pushLZ = (distZ / d) * horizPen;
      } else {
        // Center is inside box XZ — push along shallowest local axis
        const ox = box.hx - Math.abs(lx) + radius;
        const oz = box.hz - Math.abs(lz) + radius;
        if (ox < oz) {
          horizPen = ox;
          pushLX = lx >= 0 ? ox : -ox;
        } else {
          horizPen = oz;
          pushLZ = lz >= 0 ? oz : -oz;
        }
      }

      // Ground landing / gentle step-up check
      const isOverFootprint =
        Math.abs(lx) <= box.hx + radius * 0.65 && Math.abs(lz) <= box.hz + radius * 0.65;
      const isLowCurbStep = penTop >= 0 && penTop <= STEP_UP_HEIGHT && vy <= 1.2 && horizPen > 0;

      if (
        (isOverFootprint &&
          penTop >= -0.05 &&
          penTop <= STEP_UP_HEIGHT + 0.14 &&
          vy <= 1.2 &&
          (penTop <= horizPen + 0.18 || distSq < 1e-4)) ||
        isLowCurbStep
      ) {
        if (penTop >= 0) {
          y = boxTop;
        } else if (vy <= 0 && pass === 1 && !grounded) {
          // Gentle snap onto descending platform
          y = boxTop;
        }
        if (vy < 0) vy = 0;
        grounded = true;
        supportId = box.id;
        supportCollider = box;
      } else if (penBottom > 0 && penBottom < horizPen && penBottom < 0.65 && vy >= -0.25) {
        // Head bump / inverted-gravity ceiling support (prevents sideways ejection when vy === 0)
        y = boxBottom - height;
        if (vy > 0) vy = 0;
      } else if (penTop > 0.05) {
        // Side wall collision push in world space
        let pushWX = pushLX;
        let pushWZ = pushLZ;
        if (box.rotationY !== 0) {
          const wCos = Math.cos(box.rotationY);
          const wSin = Math.sin(box.rotationY);
          pushWX = pushLX * wCos - pushLZ * wSin;
          pushWZ = pushLX * wSin + pushLZ * wCos;
        }
        x += pushWX;
        z += pushWZ;

        // Strip inward velocity component along push normal
        const len = Math.sqrt(pushWX * pushWX + pushWZ * pushWZ);
        if (len > 1e-6) {
          const nx = pushWX / len;
          const nz = pushWZ / len;
          const vn = vx * nx + vz * nz;
          if (vn < 0) {
            vx -= vn * nx;
            vz -= vn * nz;
          }
        }
      }
    }
  }

  return {
    position: { x, y, z },
    velocity: { x: vx, y: vy, z: vz },
    grounded,
    supportId,
    supportCollider,
  };
}

/**
 * Resolves a dynamic cube (crates / energy cubes) against solid colliders.
 */
export function resolveCubeCollisions(
  pos: Vec3,
  vel: Vec3,
  half: number,
  colliders: SolidBoxCollider[]
): { position: Vec3; velocity: Vec3; grounded: boolean; support: SolidBoxCollider | null } {
  const res = resolveCapsuleCollisions(
    { x: pos.x, y: pos.y - half, z: pos.z },
    vel,
    half * 0.92,
    half * 2,
    colliders
  );
  return {
    position: { x: res.position.x, y: res.position.y + half, z: res.position.z },
    velocity: res.velocity,
    grounded: res.grounded,
    support: res.supportCollider,
  };
}

/**
 * Single ray-vs-OBB segment test returning first hit fraction in [0, maxT] or null.
 */
function raySegmentVsObb(
  originX: number,
  originY: number,
  originZ: number,
  dirX: number,
  dirY: number,
  dirZ: number,
  maxT: number,
  b: SolidBoxCollider
): number | null {
  const ox = originX - b.cx;
  const oy = originY - b.cy;
  const oz = originZ - b.cz;
  let lox = ox;
  let loz = oz;
  let ldx = dirX;
  let ldz = dirZ;
  if (b.rotationY !== 0) {
    const c = Math.cos(-b.rotationY);
    const s = Math.sin(-b.rotationY);
    lox = ox * c - oz * s;
    loz = ox * s + oz * c;
    ldx = dirX * c - dirZ * s;
    ldz = dirX * s + dirZ * c;
  }

  let tMin = 0;
  let tMax = maxT;

  // X slab
  if (Math.abs(ldx) < 1e-7) {
    if (lox < -b.hx || lox > b.hx) return null;
  } else {
    let t1 = (-b.hx - lox) / ldx;
    let t2 = (b.hx - lox) / ldx;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  // Y slab
  if (Math.abs(dirY) < 1e-7) {
    if (oy < -b.hy || oy > b.hy) return null;
  } else {
    let t1 = (-b.hy - oy) / dirY;
    let t2 = (b.hy - oy) / dirY;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  // Z slab
  if (Math.abs(ldz) < 1e-7) {
    if (loz < -b.hz || loz > b.hz) return null;
  } else {
    let t1 = (-b.hz - loz) / ldz;
    let t2 = (b.hz - loz) / ldz;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  return tMin > 0.005 ? tMin : null;
}

/**
 * Multi-ray swept sphere/near-plane camera collision cast against solid OBB colliders
 * (walls, floors, ceilings, platforms, doors, elevators, bridges).
 * Casts a center ray plus 4 orthogonal near-plane whisker rays to eliminate corner clipping.
 * Returns closest safe fraction [minFrac, 1] along origin -> desired.
 */
export function raycastCameraDistance(
  origin: Vec3,
  desired: Vec3,
  colliders: SolidBoxCollider[],
  padding = 0.38,
  whiskerRadius = 0.24,
  minClearance = 1.55
): number {
  const dirX = desired.x - origin.x;
  const dirY = desired.y - origin.y;
  const dirZ = desired.z - origin.z;
  const totalLen = Math.sqrt(dirX * dirX + dirY * dirY + dirZ * dirZ);
  if (totalLen < 0.01) return 1;

  const invLen = 1 / totalLen;
  const fx = dirX * invLen;
  const fy = dirY * invLen;
  const fz = dirZ * invLen;

  // Build orthonormal basis perpendicular to ray for swept near-plane whiskers
  const upRefX = Math.abs(fy) > 0.96 ? 1 : 0;
  const upRefY = Math.abs(fy) > 0.96 ? 0 : 1;
  const upRefZ = 0;

  let rx = fy * upRefZ - fz * upRefY;
  let ry = fz * upRefX - fx * upRefZ;
  let rz = fx * upRefY - fy * upRefX;
  const rLen = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1;
  rx /= rLen;
  ry /= rLen;
  rz /= rLen;

  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;

  const offsets: Array<[number, number, number]> = [
    [0, 0, 0],
    [rx * whiskerRadius, ry * whiskerRadius, rz * whiskerRadius],
    [-rx * whiskerRadius, -ry * whiskerRadius, -rz * whiskerRadius],
    [ux * whiskerRadius, uy * whiskerRadius, uz * whiskerRadius],
    [-ux * whiskerRadius, -uy * whiskerRadius, -uz * whiskerRadius],
  ];

  const minFrac = Math.min(0.95, Math.max(0.16, minClearance / totalLen));
  const padFrac = padding / totalLen;
  let closestT = 1;

  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    if (!b.blocksCamera) continue;

    for (let k = 0; k < offsets.length; k++) {
      const [wx, wy, wz] = offsets[k];
      // Fan slightly from player target out to full near-plane radius at desired position
      const ox = origin.x + wx * 0.25;
      const oy = origin.y + wy * 0.25;
      const oz = origin.z + wz * 0.25;
      const rdx = dirX + wx * 0.75;
      const rdy = dirY + wy * 0.75;
      const rdz = dirZ + wz * 0.75;
      const hitT = raySegmentVsObb(ox, oy, oz, rdx, rdy, rdz, closestT, b);
      if (hitT !== null && hitT < closestT) {
        const paddedT = Math.max(minFrac, hitT - padFrac);
        if (paddedT < closestT) closestT = paddedT;
      }
    }
  }

  return closestT;
}
