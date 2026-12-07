import * as THREE from 'three';
import type { Vec3 } from '@/game/core/types';
import { raycastCameraDistance, type SolidBoxCollider } from '@/game/physics/collision';
import { clamp, damp } from '@/utils/math';

export type ReplayCameraMode = 'orbit' | 'isometric' | 'third_person' | 'free';

export const CAMERA_MIN_DISTANCE = 3.0;
export const CAMERA_MAX_DISTANCE = 18.0;
export const CAMERA_DISTANCE_PRESETS = [5.0, 9.2, 13.5, 17.0] as const;
export const CAMERA_MIN_PITCH = -0.38; // ~-22° (looking upward at spires/sky)
export const CAMERA_MAX_PITCH = 1.32; // ~+76° (looking downward without flipping)
export const CAMERA_DEFAULT_PITCH = 0.42;
export const CAMERA_MIN_FOV = 50;
export const CAMERA_MAX_FOV = 100;
export const REPLAY_MIN_DISTANCE = 5.0;
export const REPLAY_MAX_DISTANCE = 42.0;
export const REPLAY_PAN_LIMIT = 80.0;

export interface CameraLookOptions {
  sensitivityX: number;
  sensitivityY?: number;
  invertX?: boolean;
  invertY?: boolean;
}

/**
 * Shortest signed angular delta from `from` to `to` in [-PI, PI].
 */
function shortestAngleDelta(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/**
 * Smooth third-person orbit camera with spherical damping, full 360° yaw,
 * sensible pitch limits, swept near-plane obstacle collision, distance presets,
 * FOV updates, and Replay Theatre camera modes.
 *
 * Always decoupled from the authoritative 60 Hz gameplay simulation clock.
 */
export class CameraController {
  // Smoothed active camera angles (read by engineController for camera-relative WASD)
  public yaw = 0;
  public pitch = CAMERA_DEFAULT_PITCH;

  // Immediate target angles written by mouse/touch/gamepad look input
  public targetYaw = 0;
  public targetPitch = CAMERA_DEFAULT_PITCH;

  // Actual post-collision distance and desired user distance
  public distance = 9.2;
  public targetDistance = 9.2;
  private smoothUserDistance = 9.2;

  // Smoothing amount [0 = raw instant 1:1, 0.35 = crisp responsive, 1 = soft cinematic]
  public smoothing = 0.35;

  private smoothTarget = new THREE.Vector3(0, 1.38, 0);
  private initialized = false;

  // Free & spectator camera state for Replay Theatre (strictly decoupled from simulation)
  public freePos = new THREE.Vector3(0, 10, 16);
  public freeYaw = 0;
  public freePitch = 0.45;
  public replayPanOffset = new THREE.Vector3(0, 0, 0);
  public orbitAutoAngle = 0.45;
  public orbitUserControlled = false;
  public replayDistance = 18.5;
  private smoothReplayDistance = 18.5;

  public reset(target: Vec3, preset?: { yaw: number; pitch: number; distance: number }): void {
    const startYaw = preset?.yaw ?? 0;
    const startPitch = clamp(
      preset?.pitch ?? CAMERA_DEFAULT_PITCH,
      CAMERA_MIN_PITCH,
      CAMERA_MAX_PITCH
    );
    this.yaw = startYaw;
    this.targetYaw = startYaw;
    this.pitch = startPitch;
    this.targetPitch = startPitch;
    if (preset?.distance !== undefined) {
      this.targetDistance = clamp(preset.distance, CAMERA_MIN_DISTANCE, CAMERA_MAX_DISTANCE);
    }
    this.smoothUserDistance = this.targetDistance;
    this.distance = this.targetDistance;
    this.smoothTarget.set(target.x, target.y + 1.38, target.z);
    this.replayPanOffset.set(0, 0, 0);
    this.orbitAutoAngle = 0.45;
    this.orbitUserControlled = false;
    this.replayDistance = 18.5;
    this.smoothReplayDistance = 18.5;
    this.freePos.set(target.x, Math.max(8, target.y + 10), target.z + 16);
    this.freeYaw = startYaw;
    this.freePitch = startPitch;
    this.initialized = false;
  }

  public setSmoothing(smoothing: number): void {
    this.smoothing = clamp(smoothing, 0, 1);
  }

  public applyFov(camera: THREE.PerspectiveCamera, fov: number): void {
    const clamped = clamp(fov, CAMERA_MIN_FOV, CAMERA_MAX_FOV);
    if (Math.abs(camera.fov - clamped) > 0.01) {
      camera.fov = clamped;
      camera.updateProjectionMatrix();
    }
  }

  /**
   * Applies horizontal & vertical look pixel deltas.
   * - dx > 0 (mouse right) rotates view right (decreases yaw unless invertX).
   * - dx < 0 (mouse left) rotates view left (increases yaw unless invertX).
   * - dy < 0 (mouse up) tilts view upward (decreases pitch unless invertY).
   * - dy > 0 (mouse down) tilts view downward (increases pitch unless invertY).
   * Full unclamped 360° horizontal rotation; vertical pitch clamped to prevent flipping.
   */
  public applyLookDelta(
    dx: number,
    dy: number,
    sensitivityOrOpts: number | CameraLookOptions
  ): void {
    const opts: CameraLookOptions =
      typeof sensitivityOrOpts === 'number'
        ? { sensitivityX: sensitivityOrOpts, sensitivityY: sensitivityOrOpts }
        : sensitivityOrOpts;

    const sensX = clamp(opts.sensitivityX, 0.1, 3.0);
    const sensY = clamp(opts.sensitivityY ?? opts.sensitivityX, 0.1, 3.0);
    const signX = opts.invertX ? -1 : 1;
    const signY = opts.invertY ? -1 : 1;

    const baseRadPerPx = 0.0038;
    const dYaw = -dx * baseRadPerPx * sensX * signX;
    const dPitch = dy * baseRadPerPx * sensY * signY;

    this.targetYaw += dYaw;
    this.targetPitch = clamp(this.targetPitch + dPitch, CAMERA_MIN_PITCH, CAMERA_MAX_PITCH);

    // Raw mode snaps angles immediately with zero smoothing lag
    if (this.smoothing <= 0.005) {
      this.yaw = this.targetYaw;
      this.pitch = this.targetPitch;
    }

    this.freeYaw += dYaw;
    this.freePitch = clamp(this.freePitch + dPitch, -1.25, 1.38);
  }

  /**
   * Scroll forward (deltaY < 0) zooms closer; scroll backward (deltaY > 0) zooms farther.
   * Clamped so the camera never zooms through the character.
   */
  public applyZoomDelta(deltaY: number): void {
    if (!Number.isFinite(deltaY) || deltaY === 0) return;
    // Scale proportionally to distance so zooming feels uniform near and far
    const clampedDelta = clamp(deltaY, -400, 400);
    const step = clampedDelta * 0.0065 * (0.65 + this.targetDistance / 20);
    this.targetDistance = clamp(
      this.targetDistance + step,
      CAMERA_MIN_DISTANCE,
      CAMERA_MAX_DISTANCE
    );
  }

  public setBaseZoom(zoom: number): void {
    this.targetDistance = clamp(zoom, CAMERA_MIN_DISTANCE, CAMERA_MAX_DISTANCE);
  }

  /**
   * Cycles through curated third-person camera distance presets (V key).
   */
  public cycleDistancePreset(): number {
    for (const preset of CAMERA_DISTANCE_PRESETS) {
      if (preset > this.targetDistance + 0.45) {
        this.targetDistance = preset;
        return preset;
      }
    }
    this.targetDistance = CAMERA_DISTANCE_PRESETS[0];
    return this.targetDistance;
  }

  /**
   * Smoothly resets the camera directly behind the character's facing yaw along the shortest arc.
   * Character faces (+sin(actorYaw), +cos(actorYaw)); camera looks (-sin(camYaw), -cos(camYaw)).
   */
  public resetBehindActor(actorYaw: number, defaultPitch = CAMERA_DEFAULT_PITCH): void {
    const desiredYaw = actorYaw + Math.PI;
    this.targetYaw += shortestAngleDelta(this.targetYaw, desiredYaw);
    this.targetPitch = clamp(defaultPitch, CAMERA_MIN_PITCH, CAMERA_MAX_PITCH);
    if (this.smoothing <= 0.005) {
      this.yaw = this.targetYaw;
      this.pitch = this.targetPitch;
    }
  }

  /**
   * Standard smooth third-person follow camera orbiting around the actual player character,
   * with spherical damping (no inward chord clipping during fast spins) and swept OBB wall,
   * floor, ceiling, platform, and door collision avoidance.
   */
  public updateFollow(
    camera: THREE.PerspectiveCamera,
    playerPos: Vec3,
    colliders: SolidBoxCollider[],
    dt: number,
    elevatedForEditor = false
  ): void {
    const safeDt = clamp(dt, 0, 0.1);
    const desiredTargetX = playerPos.x;
    const desiredTargetY = playerPos.y + (elevatedForEditor ? 0.5 : 1.38);
    const desiredTargetZ = playerPos.z;

    const s = clamp(this.smoothing, 0, 1);

    if (!this.initialized) {
      this.smoothTarget.set(desiredTargetX, desiredTargetY, desiredTargetZ);
      this.yaw = this.targetYaw;
      this.pitch = this.targetPitch;
      this.smoothUserDistance = this.targetDistance;
    } else {
      // Smooth spherical rotation (prevents corner-cutting through the player during rapid spins)
      if (s <= 0.005) {
        this.yaw = this.targetYaw;
        this.pitch = this.targetPitch;
      } else {
        const angleLambda = 42 * Math.pow(0.17, s); // ~22.6 at default 0.35, 7.1 at 1.0
        this.yaw = damp(this.yaw, this.targetYaw, angleLambda, safeDt);
        this.pitch = damp(this.pitch, this.targetPitch, angleLambda, safeDt);
      }

      const pivotLambdaXZ = 24 - s * 13; // ~19.5 at default 0.35
      const pivotLambdaY = 18 - s * 9;
      this.smoothTarget.x = damp(this.smoothTarget.x, desiredTargetX, pivotLambdaXZ, safeDt);
      this.smoothTarget.y = damp(this.smoothTarget.y, desiredTargetY, pivotLambdaY, safeDt);
      this.smoothTarget.z = damp(this.smoothTarget.z, desiredTargetZ, pivotLambdaXZ, safeDt);

      // Smooth scroll-wheel zoom interpolation
      this.smoothUserDistance = damp(this.smoothUserDistance, this.targetDistance, 14, safeDt);
    }

    const effectivePitch = elevatedForEditor ? Math.max(this.pitch, 0.58) : this.pitch;
    const effectiveDist = elevatedForEditor
      ? Math.max(this.smoothUserDistance, 14.5)
      : this.smoothUserDistance;

    const cosP = Math.cos(effectivePitch);
    const sinP = Math.sin(effectivePitch);
    const dirX = Math.sin(this.yaw) * cosP;
    const dirY = sinP;
    const dirZ = Math.cos(this.yaw) * cosP;

    const origin: Vec3 = {
      x: this.smoothTarget.x,
      y: this.smoothTarget.y,
      z: this.smoothTarget.z,
    };
    const desired: Vec3 = {
      x: origin.x + dirX * effectiveDist,
      y: origin.y + dirY * effectiveDist,
      z: origin.z + dirZ * effectiveDist,
    };

    // Swept multi-ray collision against solid walls, floors, ceilings, doors, and platforms
    const hitFrac = elevatedForEditor
      ? 1
      : raycastCameraDistance(origin, desired, colliders, 0.38, 0.24, 1.55);
    const safeDist = effectiveDist * hitFrac;

    if (!this.initialized) {
      this.distance = safeDist;
      this.initialized = true;
    } else {
      // Pull in quickly when obstructed to avoid clipping; restore smoothly once unobstructed
      const distLambda = safeDist < this.distance ? 28 : 7.5;
      this.distance = damp(this.distance, safeDist, distLambda, safeDt);
    }

    const finalX = origin.x + dirX * this.distance;
    const finalY = origin.y + dirY * this.distance;
    const finalZ = origin.z + dirZ * this.distance;

    camera.position.set(finalX, finalY, finalZ);
    camera.lookAt(this.smoothTarget);
  }

  /**
   * Slow scenic architectural orbit for animated 3D Main Menu or Replay Theatre.
   */
  public updateCinematicOrbit(
    camera: THREE.PerspectiveCamera,
    center: Vec3,
    elapsed: number,
    radius = 16.5,
    height = 8.8,
    speed = 0.14
  ): void {
    const angle = elapsed * speed + 0.45;
    camera.position.set(
      center.x + Math.sin(angle) * radius,
      center.y + height + Math.sin(elapsed * 0.25) * 1.1,
      center.z + Math.cos(angle) * radius
    );
    camera.lookAt(center.x, center.y + 1.4, center.z - 1.2);
  }

  /**
   * Transitions Free Cam seamlessly from whichever camera pose is currently rendered.
   */
  public syncFreeCamFromCamera(camera: THREE.PerspectiveCamera): void {
    this.freePos.set(
      clamp(camera.position.x, -REPLAY_PAN_LIMIT, REPLAY_PAN_LIMIT),
      clamp(camera.position.y, 1.2, 42),
      clamp(camera.position.z, -REPLAY_PAN_LIMIT, REPLAY_PAN_LIMIT)
    );
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    if (dir.lengthSq() > 1e-6) {
      dir.normalize();
      this.freePitch = clamp(Math.asin(clamp(-dir.y, -1, 1)), -1.25, 1.38);
      if (Math.hypot(dir.x, dir.z) > 1e-4) {
        this.freeYaw = Math.atan2(-dir.x, -dir.z);
      }
    }
  }

  public markOrbitUserControlled(): void {
    this.orbitUserControlled = true;
  }

  public hasReplayOffset(): boolean {
    return this.replayPanOffset.lengthSq() > 0.04;
  }

  public resetReplayOffset(reEnableOrbit = false): void {
    this.smoothTarget.sub(this.replayPanOffset);
    this.replayPanOffset.set(0, 0, 0);
    if (reEnableOrbit) {
      this.orbitUserControlled = false;
      this.replayDistance = 18.5;
    }
  }

  public prepareReplayMode(
    mode: ReplayCameraMode,
    camera?: THREE.PerspectiveCamera | null,
    resetOffset = true
  ): void {
    if (mode === 'free') {
      if (camera) this.syncFreeCamFromCamera(camera);
      return;
    }
    if (resetOffset) {
      this.resetReplayOffset(mode === 'orbit');
    }
    if (mode === 'isometric') {
      this.replayDistance = clamp(this.replayDistance, 14, REPLAY_MAX_DISTANCE);
      this.targetPitch = clamp(Math.max(this.targetPitch, 0.66), 0.35, 1.32);
    } else if (mode === 'orbit') {
      this.targetPitch = clamp(this.targetPitch, 0.08, 1.3);
      if (this.targetPitch < 0.2) this.targetPitch = 0.48;
    }
  }

  /**
   * Zoom handler for Replay Theatre across all 4 camera modes (mouse wheel or touch pinch).
   * deltaY < 0 zooms closer / forward; deltaY > 0 zooms farther / backward.
   */
  public applyReplayZoomDelta(deltaY: number, mode: ReplayCameraMode): void {
    if (!Number.isFinite(deltaY) || deltaY === 0) return;
    const clampedDelta = clamp(deltaY, -400, 400);
    if (mode === 'third_person') {
      this.applyZoomDelta(clampedDelta);
      return;
    }
    if (mode === 'free') {
      const dolly = -clampedDelta * 0.016;
      const sinY = Math.sin(this.freeYaw);
      const cosY = Math.cos(this.freeYaw);
      const cosP = Math.cos(this.freePitch);
      const sinP = Math.sin(this.freePitch);
      this.freePos.x = clamp(this.freePos.x - sinY * cosP * dolly, -REPLAY_PAN_LIMIT, REPLAY_PAN_LIMIT);
      this.freePos.y = clamp(this.freePos.y - sinP * dolly, 1.2, 42);
      this.freePos.z = clamp(this.freePos.z - cosY * cosP * dolly, -REPLAY_PAN_LIMIT, REPLAY_PAN_LIMIT);
      return;
    }
    // Orbit & Isometric share generous spectator zoom range
    const step = clampedDelta * 0.012 * (0.65 + this.replayDistance / 24);
    this.replayDistance = clamp(
      this.replayDistance + step,
      REPLAY_MIN_DISTANCE,
      REPLAY_MAX_DISTANCE
    );
  }

  public updateReplayCamera(
    camera: THREE.PerspectiveCamera,
    mode: ReplayCameraMode,
    center: Vec3,
    focusActorPos: Vec3 | null,
    colliders: SolidBoxCollider[],
    elapsed: number,
    dt: number,
    freeMove: { x: number; z: number; up: number }
  ): void {
    const safeDt = clamp(dt, 0, 0.1);
    let moveX = Number.isFinite(freeMove.x) ? freeMove.x : 0;
    let moveZ = Number.isFinite(freeMove.z) ? freeMove.z : 0;
    const moveUp = clamp(Number.isFinite(freeMove.up) ? freeMove.up : 0, -1, 1);
    const moveLen = Math.hypot(moveX, moveZ);
    if (moveLen > 1) {
      moveX /= moveLen;
      moveZ /= moveLen;
    }
    const hasHorizMove = moveLen > 1e-4;
    const s = clamp(this.smoothing, 0, 1);
    const angleLambda = s <= 0.005 ? 1000 : 42 * Math.pow(0.17, s);

    const applyHorizontalPan = (activeYaw: number, speedPerSec: number): { dx: number; dz: number } => {
      if (!hasHorizMove) return { dx: 0, dz: 0 };
      const sinY = Math.sin(activeYaw);
      const cosY = Math.cos(activeYaw);
      const step = speedPerSec * safeDt;
      const prevX = this.replayPanOffset.x;
      const prevZ = this.replayPanOffset.z;
      this.replayPanOffset.x = clamp(
        prevX + (moveX * cosY - moveZ * sinY) * step,
        -REPLAY_PAN_LIMIT,
        REPLAY_PAN_LIMIT
      );
      this.replayPanOffset.z = clamp(
        prevZ + (-moveX * sinY - moveZ * cosY) * step,
        -REPLAY_PAN_LIMIT,
        REPLAY_PAN_LIMIT
      );
      return {
        dx: this.replayPanOffset.x - prevX,
        dz: this.replayPanOffset.z - prevZ,
      };
    };

    switch (mode) {
      case 'orbit': {
        if (hasHorizMove) {
          this.orbitUserControlled = true;
        }
        if (!this.orbitUserControlled) {
          this.orbitAutoAngle += 0.18 * safeDt;
        }
        if (s <= 0.005) {
          this.yaw = this.targetYaw;
          this.pitch = this.targetPitch;
        } else {
          this.yaw = damp(this.yaw, this.targetYaw, angleLambda, safeDt);
          this.pitch = damp(this.pitch, this.targetPitch, angleLambda, safeDt);
        }
        this.smoothReplayDistance =
          s <= 0.005
            ? this.replayDistance
            : damp(this.smoothReplayDistance, this.replayDistance, 14, safeDt);

        const activeYaw = this.orbitAutoAngle + this.yaw;
        applyHorizontalPan(activeYaw, 13.5);

        const basePitch = this.orbitUserControlled
          ? clamp(this.pitch, 0.06, 1.32)
          : clamp(this.pitch + Math.sin(elapsed * 0.25) * 0.04, 0.08, 1.32);
        const dist = this.smoothReplayDistance;
        const tx = center.x + this.replayPanOffset.x;
        const ty = center.y + 1.4;
        const tz = center.z + this.replayPanOffset.z;

        const cosP = Math.cos(basePitch);
        const sinP = Math.sin(basePitch);
        camera.position.set(
          tx + Math.sin(activeYaw) * cosP * dist,
          Math.max(1.0, ty + sinP * dist),
          tz + Math.cos(activeYaw) * cosP * dist
        );
        camera.lookAt(tx, ty, tz);
        break;
      }
      case 'isometric': {
        if (s <= 0.005) {
          this.yaw = this.targetYaw;
          this.pitch = this.targetPitch;
        } else {
          this.yaw = damp(this.yaw, this.targetYaw, angleLambda, safeDt);
          this.pitch = damp(this.pitch, this.targetPitch, angleLambda, safeDt);
        }
        this.smoothReplayDistance =
          s <= 0.005
            ? this.replayDistance
            : damp(this.smoothReplayDistance, this.replayDistance, 14, safeDt);

        const angle = this.yaw + Math.PI * 0.25;
        applyHorizontalPan(angle, 14.5);

        const isoPitch = clamp(this.pitch, 0.35, 1.32);
        const isoDist = Math.max(10, this.smoothReplayDistance * 1.22);
        const tx = (focusActorPos ? focusActorPos.x * 0.35 : center.x) + this.replayPanOffset.x;
        const tz = (focusActorPos ? focusActorPos.z * 0.35 : center.z) + this.replayPanOffset.z;
        const cosP = Math.cos(isoPitch);
        const sinP = Math.sin(isoPitch);
        camera.position.set(
          tx + Math.sin(angle) * cosP * isoDist,
          Math.max(3.5, 0.5 + sinP * isoDist),
          tz + Math.cos(angle) * cosP * isoDist
        );
        camera.lookAt(tx, 0.5, tz);
        break;
      }
      case 'third_person': {
        const delta = applyHorizontalPan(this.yaw, 11.5);
        // Apply pan offset directly into smoothTarget so spectator panning stops immediately on release
        this.smoothTarget.x += delta.dx;
        this.smoothTarget.z += delta.dz;
        const base = focusActorPos ?? center;
        const target: Vec3 = {
          x: base.x + this.replayPanOffset.x,
          y: base.y,
          z: base.z + this.replayPanOffset.z,
        };
        this.updateFollow(camera, target, colliders, safeDt, false);
        break;
      }
      case 'free': {
        const speed = 13 * safeDt;
        const sinY = Math.sin(this.freeYaw);
        const cosY = Math.cos(this.freeYaw);
        if (hasHorizMove) {
          this.freePos.x = clamp(
            this.freePos.x + (moveX * cosY - moveZ * sinY) * speed,
            -REPLAY_PAN_LIMIT,
            REPLAY_PAN_LIMIT
          );
          this.freePos.z = clamp(
            this.freePos.z + (-moveX * sinY - moveZ * cosY) * speed,
            -REPLAY_PAN_LIMIT,
            REPLAY_PAN_LIMIT
          );
        }
        if (Math.abs(moveUp) > 1e-4) {
          this.freePos.y = clamp(this.freePos.y + moveUp * 11 * safeDt, 1.2, 42);
        }
        camera.position.copy(this.freePos);
        const lookDist = 10;
        camera.lookAt(
          this.freePos.x - sinY * Math.cos(this.freePitch) * lookDist,
          this.freePos.y - Math.sin(this.freePitch) * lookDist,
          this.freePos.z - cosY * Math.cos(this.freePitch) * lookDist
        );
        break;
      }
    }
  }
}
