import * as THREE from 'three';
import type { Vec3 } from '@/game/core/types';
import { createResetWaveMaterial } from '@/game/rendering/shaders';

interface BurstParticle {
  alive: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  g: number;
  b: number;
}

const MAX_BURST = 480;

/**
 * Pooled GPU-friendly particle system for ambient world motes,
 * Afterimage temporal trails, action bursts, and the expanding temporal reset wave.
 */
export class EffectsManager {
  private readonly scene: THREE.Scene;
  private density = 0.85;
  private reducedMotion = false;
  private reducedFlashing = false;

  // Ambient floating dust / starlight
  private ambientPoints: THREE.Points | null = null;
  private ambientBaseY: Float32Array = new Float32Array(0);

  // Pooled burst & trail particles
  private pool: BurstParticle[] = [];
  private cursor = 0;
  private burstGeo: THREE.BufferGeometry;
  private burstPos: Float32Array;
  private burstCol: Float32Array;
  private burstPoints: THREE.Points;

  // Expanding temporal reset wave dome
  private resetWaveMesh: THREE.Mesh;
  private resetWaveMat: THREE.ShaderMaterial;
  private resetWaveTimer = -1;
  private resetWaveDuration = 0.72;

  private tmpColor = new THREE.Color();

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    this.burstPos = new Float32Array(MAX_BURST * 3);
    this.burstCol = new Float32Array(MAX_BURST * 3);
    for (let i = 0; i < MAX_BURST; i++) {
      this.pool.push({
        alive: false,
        life: 0,
        maxLife: 1,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        r: 1,
        g: 1,
        b: 1,
      });
      this.burstPos[i * 3 + 1] = -999;
    }

    this.burstGeo = new THREE.BufferGeometry();
    this.burstGeo.setAttribute('position', new THREE.BufferAttribute(this.burstPos, 3));
    this.burstGeo.setAttribute('color', new THREE.BufferAttribute(this.burstCol, 3));

    const burstMat = new THREE.PointsMaterial({
      size: 0.19,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.burstPoints = new THREE.Points(this.burstGeo, burstMat);
    this.burstPoints.frustumCulled = false;
    this.scene.add(this.burstPoints);

    // Temporal reset spherical wave
    this.resetWaveMat = createResetWaveMaterial('#22D3EE');
    this.resetWaveMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 20),
      this.resetWaveMat
    );
    this.resetWaveMesh.visible = false;
    this.resetWaveMesh.renderOrder = 8;
    this.scene.add(this.resetWaveMesh);
  }

  public configure(options: {
    density: number;
    reducedMotion: boolean;
    reducedFlashing: boolean;
  }): void {
    this.density = options.density;
    this.reducedMotion = options.reducedMotion;
    this.reducedFlashing = options.reducedFlashing;
    if (this.ambientPoints) {
      this.ambientPoints.visible = this.density > 0.05;
    }
  }

  public setAmbientTheme(colorHex: string, darkTheme: boolean): void {
    if (this.ambientPoints) {
      this.scene.remove(this.ambientPoints);
      this.ambientPoints.geometry.dispose();
      (this.ambientPoints.material as THREE.Material).dispose();
      this.ambientPoints = null;
    }

    const count = darkTheme ? 180 : 120;
    const pos = new Float32Array(count * 3);
    this.ambientBaseY = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 44;
      const y = 0.5 + Math.random() * 14;
      pos[i * 3 + 1] = y;
      this.ambientBaseY[i] = y;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 44;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: colorHex,
      size: darkTheme ? 0.16 : 0.14,
      transparent: true,
      opacity: darkTheme ? 0.65 : 0.42,
      depthWrite: false,
    });
    this.ambientPoints = new THREE.Points(geo, mat);
    this.ambientPoints.visible = this.density > 0.05;
    this.scene.add(this.ambientPoints);
  }

  public spawnBurst(
    pos: Vec3,
    colorHex: string,
    count: number,
    speed = 2.6,
    upBias = 1.6,
    life = 0.65
  ): void {
    const scaled = Math.round(count * this.density * (this.reducedMotion ? 0.35 : 1));
    if (scaled <= 0) return;
    this.tmpColor.set(colorHex);

    for (let i = 0; i < scaled; i++) {
      const p = this.pool[this.cursor];
      this.cursor = (this.cursor + 1) % MAX_BURST;
      const angle = Math.random() * Math.PI * 2;
      const rad = Math.random() * speed;
      p.alive = true;
      p.life = 0;
      p.maxLife = life * (0.65 + Math.random() * 0.6);
      p.x = pos.x + (Math.random() - 0.5) * 0.25;
      p.y = pos.y + (Math.random() - 0.5) * 0.25;
      p.z = pos.z + (Math.random() - 0.5) * 0.25;
      p.vx = Math.cos(angle) * rad;
      p.vy = upBias + Math.random() * speed * 0.7;
      p.vz = Math.sin(angle) * rad;
      p.r = this.tmpColor.r;
      p.g = this.tmpColor.g;
      p.b = this.tmpColor.b;
    }
  }

  public spawnTrailMote(pos: Vec3, colorHex: string, trailStyle: string, elapsed: number): void {
    if (this.density < 0.15) return;
    if (Math.random() > this.density * 0.55) return;
    const styleColorMap: Record<string, string> = {
      trail_gold: '#FBBF24',
      trail_gravity_distortion: '#A855F7',
      trail_plasma_reactor: '#F97316',
      trail_quantum_ribbon: Math.sin(elapsed * 9) > 0 ? '#06B6D4' : '#EC4899',
      trail_fragmented_memory: '#10B981',
      trail_golden_timeline: '#FDE68A',
    };
    this.tmpColor.set(
      styleColorMap[trailStyle] ??
        (trailStyle === 'trail_prism' && Math.random() > 0.5 ? '#F472B6' : colorHex)
    );

    const p = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % MAX_BURST;
    const waveOffset =
      trailStyle === 'trail_helix' || trailStyle === 'trail_quantum_ribbon'
        ? Math.sin(elapsed * 12) * 0.28
        : trailStyle === 'trail_gravity_distortion'
          ? Math.cos(elapsed * 8) * 0.34
          : 0;
    p.alive = true;
    p.life = 0;
    p.maxLife =
      trailStyle === 'trail_prism' || trailStyle === 'trail_golden_timeline' ? 0.68 : 0.48;
    p.x = pos.x + waveOffset + (Math.random() - 0.5) * 0.16;
    p.y =
      pos.y +
      0.55 +
      (trailStyle === 'trail_helix' || trailStyle === 'trail_quantum_ribbon'
        ? Math.cos(elapsed * 12) * 0.22
        : (Math.random() - 0.5) * 0.35);
    p.z = pos.z + (Math.random() - 0.5) * 0.16;
    p.vx = (Math.random() - 0.5) * 0.22;
    p.vy = trailStyle === 'trail_gravity_distortion' ? 0.65 : 0.28 + Math.random() * 0.25;
    p.vz = (Math.random() - 0.5) * 0.22;
    p.r = this.tmpColor.r;
    p.g = this.tmpColor.g;
    p.b = this.tmpColor.b;
  }

  public spawnRingMaterialize(pos: Vec3, colorHex: string, style: string): void {
    const count = style === 'mat_burst' ? 28 : 18;
    const scaled = Math.round(count * Math.max(0.25, this.density));
    this.tmpColor.set(style === 'mat_burst' ? '#FBBF24' : colorHex);
    for (let i = 0; i < scaled; i++) {
      const p = this.pool[this.cursor];
      this.cursor = (this.cursor + 1) % MAX_BURST;
      const a = (i / scaled) * Math.PI * 2;
      p.alive = true;
      p.life = 0;
      p.maxLife = 0.55;
      p.x = pos.x + Math.cos(a) * 0.55;
      p.y = pos.y + 0.15;
      p.z = pos.z + Math.sin(a) * 0.55;
      p.vx = Math.cos(a) * (style === 'mat_burst' ? 1.8 : 0.35);
      p.vy = 2.4 + Math.random() * 0.8;
      p.vz = Math.sin(a) * (style === 'mat_burst' ? 1.8 : 0.35);
      p.r = this.tmpColor.r;
      p.g = this.tmpColor.g;
      p.b = this.tmpColor.b;
    }
  }

  public triggerResetWave(origin: Vec3, resetEffectId: string): void {
    const colorMap: Record<string, string> = {
      reset_cyan: '#22D3EE',
      reset_violet: '#8B5CF6',
      reset_gold: '#FBBF24',
      reset_emerald: '#34D399',
      reset_gravity_collapse: '#A855F7',
      reset_reactor_pulse: '#F97316',
      reset_quantum_fracture: '#EC4899',
      reset_archive_reconstruction: '#10B981',
      reset_temporal_convergence: '#FDE68A',
    };
    const hex = colorMap[resetEffectId] ?? '#22D3EE';
    this.resetWaveMat.uniforms.uColor.value.set(hex);
    this.resetWaveMesh.position.set(origin.x, origin.y + 0.8, origin.z);
    this.resetWaveMesh.scale.setScalar(0.5);
    this.resetWaveMesh.visible = !this.reducedMotion;
    this.resetWaveTimer = 0;
    this.resetWaveDuration = this.reducedMotion ? 0.2 : 0.68;
    this.spawnBurst({ x: origin.x, y: origin.y + 0.9, z: origin.z }, hex, 26, 4.2, 2.2, 0.7);
  }

  public update(dt: number, elapsed: number): void {
    // Gentle ambient drift
    if (this.ambientPoints && this.ambientPoints.visible && !this.reducedMotion) {
      const attr = this.ambientPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < this.ambientBaseY.length; i++) {
        arr[i * 3 + 1] = this.ambientBaseY[i] + Math.sin(elapsed * 0.55 + i * 0.9) * 0.45;
      }
      attr.needsUpdate = true;
    }

    // Step burst particles
    let dirty = false;
    for (let i = 0; i < MAX_BURST; i++) {
      const p = this.pool[i];
      if (!p.alive) continue;
      dirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.alive = false;
        this.burstPos[i * 3 + 1] = -999;
        continue;
      }
      p.vy -= 3.2 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const fade = 1 - p.life / p.maxLife;
      this.burstPos[i * 3] = p.x;
      this.burstPos[i * 3 + 1] = p.y;
      this.burstPos[i * 3 + 2] = p.z;
      this.burstCol[i * 3] = p.r * fade;
      this.burstCol[i * 3 + 1] = p.g * fade;
      this.burstCol[i * 3 + 2] = p.b * fade;
    }
    if (dirty) {
      (this.burstGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (this.burstGeo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    }

    // Step expanding temporal reset wave dome
    if (this.resetWaveTimer >= 0) {
      this.resetWaveTimer += dt;
      const t = this.resetWaveTimer / this.resetWaveDuration;
      if (t >= 1) {
        this.resetWaveTimer = -1;
        this.resetWaveMesh.visible = false;
      } else {
        const eased = 1 - Math.pow(1 - t, 3);
        const radius = 0.8 + eased * 32;
        this.resetWaveMesh.scale.setScalar(radius);
        const peak = this.reducedFlashing ? 0.25 : 0.62;
        this.resetWaveMat.uniforms.uAlpha.value = (1 - t) * peak;
      }
    }
  }

  public dispose(): void {
    if (this.ambientPoints) {
      this.scene.remove(this.ambientPoints);
      this.ambientPoints.geometry.dispose();
      (this.ambientPoints.material as THREE.Material).dispose();
    }
    this.scene.remove(this.burstPoints);
    this.burstGeo.dispose();
    (this.burstPoints.material as THREE.Material).dispose();
    this.scene.remove(this.resetWaveMesh);
    this.resetWaveMesh.geometry.dispose();
    this.resetWaveMat.dispose();
  }
}
