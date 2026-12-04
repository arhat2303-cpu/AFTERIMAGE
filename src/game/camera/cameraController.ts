import * as THREE from 'three';
import type { Vec3 } from '@/game/core/types';
import { raycastCameraDistance, type SolidBoxCollider } from '@/game/physics/collision';
import { clamp, damp } from '@/utils/math';

export type ReplayCameraMode = 'orbit' | 'isometric' | 'third_person' | 'free';

export class CameraController {
  public yaw = 0;
  public pitch = 0.44;
  public distance = 9.2;
  public targetDistance = 9.2;

  private smoothTarget = new THREE.Vector3(0, 1.3, 0);
  private smoothPos = new THREE.Vector3(0, 6, 12);
  private initialized = false;

  // Free camera state for Replay Theatre
  public freePos = new THREE.Vector3(0, 10, 16);
  public freeYaw = 0;
  public freePitch = 0.45;

  public reset(target: Vec3, preset?: { yaw: number; pitch: number; distance: number }): void {
    this.yaw = preset?.yaw ?? 0;
    this.pitch = preset?.pitch ?? 0.44;
    this.targetDistance = preset?.distance ?? this.targetDistance;
    this.distance = this.targetDistance;
    this.smoothTarget.set(target.x, target.y + 1.35, target.z);
    this.initialized = false;
  }

  public applyLookDelta(dx: number, dy: number, sensitivity: number): void {
    const scale = 0.0042 * sensitivity;
    this.yaw -= dx * scale;
    this.pitch = clamp(this.pitch + dy * scale, 0.14, 1.28);
    this.freeYaw -= dx * scale;
    this.freePitch = clamp(this.freePitch + dy * scale, -1.1, 1.35);
  }

  public applyZoomDelta(deltaY: number): void {
    this.targetDistance = clamp(this.targetDistance + deltaY * 0.006, 4.5, 16.5);
  }

  public setBaseZoom(zoom: number): void {
    this.targetDistance = clamp(zoom, 4.5, 16.5);
  }

  /**
   * Standard smooth third-person follow camera with wall raycast collision avoidance.
   */
  public updateFollow(
    camera: THREE.PerspectiveCamera,
    playerPos: Vec3,
    colliders: SolidBoxCollider[],
    dt: number,
    elevatedForEditor = false
  ): void {
    const desiredTargetX = playerPos.x;
    const desiredTargetY = playerPos.y + (elevatedForEditor ? 0.4 : 1.38);
    const desiredTargetZ = playerPos.z;

    if (!this.initialized) {
      this.smoothTarget.set(desiredTargetX, desiredTargetY, desiredTargetZ);
    } else {
      this.smoothTarget.x = damp(this.smoothTarget.x, desiredTargetX, 11, dt);
      this.smoothTarget.y = damp(this.smoothTarget.y, desiredTargetY, 9, dt);
      this.smoothTarget.z = damp(this.smoothTarget.z, desiredTargetZ, 11, dt);
    }

    const effectivePitch = elevatedForEditor ? Math.max(this.pitch, 0.62) : this.pitch;
    const effectiveDist = elevatedForEditor ? Math.max(this.targetDistance, 14.5) : this.targetDistance;

    const cosP = Math.cos(effectivePitch);
    const sinP = Math.sin(effectivePitch);
    const ox = Math.sin(this.yaw) * cosP * effectiveDist;
    const oy = sinP * effectiveDist;
    const oz = Math.cos(this.yaw) * cosP * effectiveDist;

    const origin: Vec3 = {
      x: this.smoothTarget.x,
      y: this.smoothTarget.y,
      z: this.smoothTarget.z,
    };
    const desired: Vec3 = {
      x: origin.x + ox,
      y: origin.y + oy,
      z: origin.z + oz,
    };

    // Raycast against solid camera-blocking walls so camera never clips inside geometry
    const hitFrac = elevatedForEditor ? 1 : raycastCameraDistance(origin, desired, colliders, 0.45);
    const safeDist = effectiveDist * hitFrac;
    this.distance = !this.initialized
      ? safeDist
      : damp(this.distance, safeDist, safeDist < this.distance ? 24 : 9, dt);

    const finalX = origin.x + Math.sin(this.yaw) * cosP * this.distance;
    const finalY = Math.max(origin.y - 0.5, origin.y + sinP * this.distance);
    const finalZ = origin.z + Math.cos(this.yaw) * cosP * this.distance;

    if (!this.initialized) {
      this.smoothPos.set(finalX, finalY, finalZ);
      this.initialized = true;
    } else {
      this.smoothPos.x = damp(this.smoothPos.x, finalX, 16, dt);
      this.smoothPos.y = damp(this.smoothPos.y, finalY, 16, dt);
      this.smoothPos.z = damp(this.smoothPos.z, finalZ, 16, dt);
    }

    camera.position.copy(this.smoothPos);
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
    switch (mode) {
      case 'orbit':
        this.updateCinematicOrbit(camera, center, elapsed, 18.5, 10.2, 0.18);
        break;
      case 'isometric': {
        const isoDist = 24;
        const angle = this.yaw + Math.PI * 0.25;
        const tx = focusActorPos ? focusActorPos.x * 0.35 : center.x;
        const tz = focusActorPos ? focusActorPos.z * 0.35 : center.z;
        camera.position.x = damp(camera.position.x, tx + Math.sin(angle) * isoDist, 5, dt);
        camera.position.y = damp(camera.position.y, 18.5, 5, dt);
        camera.position.z = damp(camera.position.z, tz + Math.cos(angle) * isoDist, 5, dt);
        camera.lookAt(tx, 0.5, tz);
        break;
      }
      case 'third_person':
        this.updateFollow(camera, focusActorPos ?? center, colliders, dt, false);
        break;
      case 'free': {
        const speed = 13 * dt;
        const sinY = Math.sin(this.freeYaw);
        const cosY = Math.cos(this.freeYaw);
        this.freePos.x += (freeMove.x * cosY - freeMove.z * sinY) * speed;
        this.freePos.z += (-freeMove.x * sinY - freeMove.z * cosY) * speed;
        this.freePos.y = clamp(this.freePos.y + freeMove.up * speed, 1.2, 42);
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
