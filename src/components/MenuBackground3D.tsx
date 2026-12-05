import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { getCosmeticById, type RobotSkinPalette } from '@/data/cosmetics';
import { animateRobotRig } from '@/game/animation/characterAnimator';
import type { PatternShape } from '@/game/core/constants';
import type { ActorRuntimeState, AnimationState } from '@/game/core/types';
import {
  createAfterimageRobotRig,
  createPlayerRobotRig,
  updatePlayerSkin,
  type RobotRig,
} from '@/game/rendering/characterMesh';
import { useAppStore } from '@/state/useAppStore';
import { damp } from '@/utils/math';

export interface MenuEchoSpec {
  id: string;
  name: string;
  order: number;
  color: string;
  shape: PatternShape;
  radius: number;
  speed: number; // rad/s
  startAngle: number;
  direction: 1 | -1;
  opacity: number;
  behavior: 'walk_pause' | 'jog_shimmer' | 'run_jump' | 'walk_steady' | 'orbit_materialize';
  loopPeriod: number; // seconds before subtle loop shimmer/action repeats
}

export const MENU_ARENA_CENTER = { x: 2.6, y: 0, z: -0.9 } as const;

export const MENU_ECHO_SPECS: readonly MenuEchoSpec[] = [
  {
    id: 'menu-echo-violet',
    name: 'Echo 01',
    order: 1,
    color: '#8B5CF6',
    shape: 'triangle',
    radius: 4.15,
    speed: 0.34,
    startAngle: 2.55,
    direction: 1,
    opacity: 0.62,
    behavior: 'walk_pause',
    loopPeriod: 12,
  },
  {
    id: 'menu-echo-gold',
    name: 'Echo 02',
    order: 2,
    color: '#FBBF24',
    shape: 'square',
    radius: 3.45,
    speed: 0.48,
    startAngle: -0.35,
    direction: -1,
    opacity: 0.64,
    behavior: 'jog_shimmer',
    loopPeriod: 10,
  },
  {
    id: 'menu-echo-magenta',
    name: 'Echo 03',
    order: 3,
    color: '#F472B6',
    shape: 'hexagon',
    radius: 5.35,
    speed: 0.44,
    startAngle: -0.92,
    direction: 1,
    opacity: 0.6,
    behavior: 'run_jump',
    loopPeriod: 9,
  },
  {
    id: 'menu-echo-emerald',
    name: 'Echo 04',
    order: 4,
    color: '#34D399',
    shape: 'diamond',
    radius: 6.05,
    speed: 0.31,
    startAngle: 0.72,
    direction: -1,
    opacity: 0.66,
    behavior: 'walk_steady',
    loopPeriod: 14,
  },
  {
    id: 'menu-echo-cyan',
    name: 'Echo 05',
    order: 5,
    color: '#22D3EE',
    shape: 'circle',
    radius: 7.35,
    speed: 0.27,
    startAngle: -1.78,
    direction: 1,
    opacity: 0.56,
    behavior: 'orbit_materialize',
    loopPeriod: 11,
  },
];

const FALLBACK_PORCELAIN_SKIN: RobotSkinPalette = {
  body: '#F4F7FB',
  secondary: '#CBD5E1',
  joints: '#334155',
  visorBg: '#080C18',
  visorGlow: '#67E8F9',
  coreGlow: '#22D3EE',
  metalness: 0.22,
  roughness: 0.34,
};

function resolveSkinPalette(skinId: string): RobotSkinPalette {
  return getCosmeticById(skinId).skin ?? FALLBACK_PORCELAIN_SKIN;
}

function createPorcelainTileTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#E6ECF3';
    ctx.fillRect(0, 0, size, size);

    // Soft ceramic tone shift inside quarter panels
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(2, 2, size / 2 - 4, size / 2 - 4);
    ctx.fillRect(size / 2 + 2, size / 2 + 2, size / 2 - 4, size / 2 - 4);

    // Subtle recessed architectural seam lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, size, size);
    ctx.beginPath();
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.moveTo(0, size / 2);
    ctx.lineTo(size, size / 2);
    ctx.stroke();

    // Faint micro registration crosshairs
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(size / 2 - 6, size / 2);
    ctx.lineTo(size / 2 + 6, size / 2);
    ctx.moveTo(size / 2, size / 2 - 6);
    ctx.lineTo(size / 2, size / 2 + 6);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGlowDotTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.35, 'rgba(103, 232, 249, 0.72)');
    grad.addColorStop(1, 'rgba(103, 232, 249, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeActorState(
  id: string,
  name: string,
  color: string,
  shape: PatternShape,
  order: number,
  isPlayer: boolean
): ActorRuntimeState {
  return {
    id,
    isPlayer,
    name,
    color,
    shape,
    order,
    position: { x: 0, y: 0, z: 0 },
    velocity: { x: 0, y: 0, z: 0 },
    yaw: 0,
    grounded: true,
    animState: 'idle',
    animPhase: order * 1.4,
    carryingId: null,
    visible: true,
    standby: false,
    holdingSwitchId: null,
    teleportCooldown: 0,
    coyoteTicks: 0,
    jumpBufferTicks: 0,
    landTimer: 0,
    interactTimer: 0,
    platformId: null,
    materializeProgress: 1,
  };
}

/**
 * Pure deterministic choreographer for one menu Afterimage at time `t` (seconds).
 * Exported so unit tests can validate seamless looping & bounded motion without WebGL.
 */
export function evaluateMenuEchoPose(
  spec: MenuEchoSpec,
  t: number
): {
  x: number;
  y: number;
  z: number;
  yaw: number;
  animState: AnimationState;
  animPhase: number;
  materialize: number;
  grounded: boolean;
  speedScale: number;
} {
  const cycle = ((t % spec.loopPeriod) + spec.loopPeriod) % spec.loopPeriod;
  const cycleNorm = cycle / spec.loopPeriod;

  let effectiveTime = t;
  let speedScale = 1;
  let y = 0.08;
  let animState: AnimationState = 'walk';
  let grounded = true;
  let materialize = 1;
  let yawOffset = 0;

  if (spec.behavior === 'walk_pause') {
    // Pause gently near a chamber node for ~26% of each loop to simulate holding a switch
    const pauseStart = 0.45;
    const pauseEnd = 0.72;
    const fullLoops = Math.floor(t / spec.loopPeriod);
    const activeDur = spec.loopPeriod * (1 - (pauseEnd - pauseStart));
    let localActive = cycle;
    if (cycleNorm >= pauseStart && cycleNorm <= pauseEnd) {
      localActive = pauseStart * spec.loopPeriod;
      speedScale = 0;
      const pauseLocal = (cycleNorm - pauseStart) / (pauseEnd - pauseStart);
      animState = pauseLocal > 0.25 && pauseLocal < 0.6 ? 'interact' : 'idle';
      // Gently turn inward toward the center temporal platform while paused
      yawOffset = Math.sin(pauseLocal * Math.PI) * 0.85 * spec.direction;
    } else if (cycleNorm > pauseEnd) {
      localActive = cycle - (pauseEnd - pauseStart) * spec.loopPeriod;
    }
    effectiveTime = fullLoops * activeDur + localActive;
  } else if (spec.behavior === 'jog_shimmer') {
    animState = 'run';
    // Quick holographic materialization pulse at loop boundary
    if (cycleNorm < 0.09) {
      materialize = Math.max(0.2, cycleNorm / 0.09);
      animState = 'materialize';
    } else if (cycleNorm > 0.94) {
      materialize = Math.max(0.25, (1 - cycleNorm) / 0.06);
    }
  } else if (spec.behavior === 'run_jump') {
    animState = 'run';
    // Synchronized parabolic hop over the floor rings
    const jumpStart = 0.34;
    const jumpEnd = 0.49;
    if (cycleNorm >= jumpStart && cycleNorm <= jumpEnd) {
      const jp = (cycleNorm - jumpStart) / (jumpEnd - jumpStart);
      y = 0.08 + Math.sin(jp * Math.PI) * 1.18;
      grounded = false;
      animState = jp < 0.48 ? 'jump' : 'fall';
    } else if (cycleNorm > jumpEnd && cycleNorm < jumpEnd + 0.05) {
      animState = 'land';
    }
  } else if (spec.behavior === 'orbit_materialize') {
    animState = 'walk';
    if (cycleNorm < 0.14) {
      materialize = Math.max(0.12, cycleNorm / 0.14);
      animState = 'materialize';
    } else if (cycleNorm > 0.9) {
      materialize = Math.max(0.15, (1 - cycleNorm) / 0.1);
    }
  } else {
    animState = 'walk';
  }

  const angle = spec.startAngle + effectiveTime * spec.speed * spec.direction;
  const x = MENU_ARENA_CENTER.x + Math.cos(angle) * spec.radius;
  const z = MENU_ARENA_CENTER.z + Math.sin(angle) * spec.radius;

  // Tangent velocity vector in XZ plane; RobotRig forward axis is +Z (atan2(dx, dz))
  const dx = -Math.sin(angle) * spec.direction;
  const dz = Math.cos(angle) * spec.direction;
  const yaw = Math.atan2(dx, dz) + yawOffset;

  const strideRate = animState === 'run' ? 9.6 : 6.4;
  const animPhase = effectiveTime * strideRate * (0.85 + spec.speed * 0.5) + spec.order * 1.3;

  return { x, y, z, yaw, animState, animPhase, materialize, grounded, speedScale };
}

interface MenuBackground3DProps {
  skinId: string;
  launching?: boolean;
}

/**
 * Isolated, luminous 3D temporal research atrium rendered behind the main menu.
 * Never mutates gameplay simulations, player saves, or recorded timelines.
 * Properly pauses when tab is hidden and disposes every GPU resource on unmount.
 */
export function MenuBackground3D({ skinId, launching = false }: MenuBackground3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRigRef = useRef<RobotRig | null>(null);
  const launchingRef = useRef(launching);
  const [fallback, setFallback] = useState(false);

  const reducedMotion = useAppStore((s) => s.settings.reducedMotion);
  const graphicsPreset = useAppStore((s) => s.settings.graphicsPreset);
  const resolutionScale = useAppStore((s) => s.settings.resolutionScale);

  const reducedMotionRef = useRef(reducedMotion);
  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    launchingRef.current = launching;
  }, [launching]);

  // Hot-swap solid player robot skin without tearing down the WebGL context
  useEffect(() => {
    if (playerRigRef.current) {
      updatePlayerSkin(playerRigRef.current, resolveSkinPalette(skinId));
    }
  }, [skinId]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const isLowSpec =
      graphicsPreset === 'low' ||
      (typeof navigator !== 'undefined' && (navigator.hardwareConcurrency ?? 8) <= 4);
    const isMobileViewport = window.innerWidth < 768;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isLowSpec,
        alpha: false,
        powerPreference: isLowSpec ? 'low-power' : 'high-performance',
      });
    } catch {
      setFallback(true);
      return;
    }

    // Track every disposable resource created locally for leak-free cleanup
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];
    const texs: THREE.Texture[] = [];
    const rigs: RobotRig[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geos.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      mats.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      texs.push(t);
      return t;
    };

    const maxDpr = isLowSpec || isMobileViewport ? 1.35 : graphicsPreset === 'high' ? 2 : 1.6;
    const applyPixelRatio = () => {
      const target = Math.min(window.devicePixelRatio || 1, maxDpr) * Math.max(0.65, Math.min(1, resolutionScale));
      renderer.setPixelRatio(Math.max(1, target));
    };

    applyPixelRatio();
    renderer.setSize(host.clientWidth || window.innerWidth, host.clientHeight || window.innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = !isLowSpec;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    host.appendChild(renderer.domElement);

    // ── Scene & Bright Porcelain Atmospheric Fog ──────────────────────────────
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#D5DEE8');
    scene.fog = new THREE.Fog('#CFD9E4', 18, 56);

    const aspect = (host.clientWidth || window.innerWidth) / Math.max(1, host.clientHeight || window.innerHeight);
    const camera = new THREE.PerspectiveCamera(44, aspect, 0.25, 140);
    const baseCamPos = new THREE.Vector3(-0.35, 4.35, 13.9);
    const baseLookAt = new THREE.Vector3(0.55, 1.45, -1.1);
    camera.position.copy(baseCamPos);
    camera.lookAt(baseLookAt);

    // ── Clean Architectural Lighting (High-key Porcelain + Cyan & Violet Rim) ─
    const hemiLight = new THREE.HemisphereLight('#FAFCFF', '#94A3B8', 1.38);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFFFFF', 1.28);
    keyLight.position.set(11, 20, 10);
    if (!isLowSpec) {
      keyLight.castShadow = true;
      const mapSize = graphicsPreset === 'high' ? 1536 : 1024;
      keyLight.shadow.mapSize.set(mapSize, mapSize);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 52;
      keyLight.shadow.camera.left = -18;
      keyLight.shadow.camera.right = 18;
      keyLight.shadow.camera.top = 18;
      keyLight.shadow.camera.bottom = -18;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.radius = 3.5;
    }
    scene.add(keyLight);

    const fillRimLight = new THREE.DirectionalLight('#C4B5FD', 0.42);
    fillRimLight.position.set(-14, 11, -12);
    scene.add(fillRimLight);

    const cyanCoreLight = new THREE.PointLight('#67E8F9', 2.4, 24, 1.4);
    cyanCoreLight.position.set(MENU_ARENA_CENTER.x, 1.8, MENU_ARENA_CENTER.z);
    scene.add(cyanCoreLight);

    const violetSkyLight = new THREE.PointLight('#8B5CF6', 1.9, 32, 1.3);
    violetSkyLight.position.set(MENU_ARENA_CENTER.x + 5.5, 9.2, MENU_ARENA_CENTER.z - 6.5);
    scene.add(violetSkyLight);

    // ── Expansive Porcelain Floor & Raised Central Circular Platform ──────────
    const tileTex = trackTex(createPorcelainTileTexture());
    const outerFloorMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#DCE4EE',
        map: tileTex,
        roughness: 0.72,
        metalness: 0.06,
      })
    );
    const outerFloor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(150, 150)), outerFloorMat);
    outerFloor.rotation.x = -Math.PI / 2;
    outerFloor.receiveShadow = true;
    scene.add(outerFloor);

    const arenaGroup = new THREE.Group();
    arenaGroup.position.set(MENU_ARENA_CENTER.x, 0, MENU_ARENA_CENTER.z);
    scene.add(arenaGroup);

    const daisMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#F1F5F9',
        roughness: 0.48,
        metalness: 0.1,
      })
    );
    const silverTrimMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#CBD5E1',
        roughness: 0.28,
        metalness: 0.58,
      })
    );

    const mainDais = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(9.6, 10.1, 0.08, 72)),
      daisMat
    );
    mainDais.position.y = 0.04;
    mainDais.receiveShadow = true;
    arenaGroup.add(mainDais);

    const innerDais = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(2.15, 2.32, 0.045, 48)),
      daisMat
    );
    innerDais.position.y = 0.092;
    innerDais.receiveShadow = true;
    arenaGroup.add(innerDais);

    const outerBevel = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(9.65, 0.055, 10, 96)),
      silverTrimMat
    );
    outerBevel.rotation.x = Math.PI / 2;
    outerBevel.position.y = 0.08;
    arenaGroup.add(outerBevel);

    // ── Concentric Glowing Electric-Cyan Floor Rings ──────────────────────────
    const floorRingConfigs = [
      { r: 1.55, w: 0.045, color: '#67E8F9', baseOpacity: 0.72 },
      { r: 2.38, w: 0.055, color: '#22D3EE', baseOpacity: 0.85 },
      { r: 3.55, w: 0.035, color: '#67E8F9', baseOpacity: 0.44 },
      { r: 4.85, w: 0.05, color: '#22D3EE', baseOpacity: 0.68 },
      { r: 6.2, w: 0.038, color: '#67E8F9', baseOpacity: 0.48 },
      { r: 7.65, w: 0.052, color: '#22D3EE', baseOpacity: 0.62 },
      { r: 9.48, w: 0.07, color: '#67E8F9', baseOpacity: 0.82 },
      { r: 12.6, w: 0.04, color: '#22D3EE', baseOpacity: 0.34 },
    ];
    const floorRingMats: Array<{ mat: THREE.MeshBasicMaterial; base: number; phase: number }> = [];
    floorRingConfigs.forEach((cfg, idx) => {
      const rGeo = trackGeo(new THREE.RingGeometry(cfg.r - cfg.w, cfg.r + cfg.w, 96));
      const rMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: cfg.color,
          transparent: true,
          opacity: cfg.baseOpacity,
          depthWrite: false,
        })
      );
      const mesh = new THREE.Mesh(rGeo, rMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = cfg.r < 2.2 ? 0.118 : cfg.r < 9.7 ? 0.084 : 0.015;
      arenaGroup.add(mesh);
      floorRingMats.push({ mat: rMat, base: cfg.baseOpacity, phase: idx * 0.65 });
    });

    // Expanding PLAY-launch temporal surge wave ring
    const surgeRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#67E8F9',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    const surgeRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.82, 1.0, 72)), surgeRingMat);
    surgeRing.rotation.x = -Math.PI / 2;
    surgeRing.position.y = 0.125;
    arenaGroup.add(surgeRing);

    // 12 radial temporal clock tick markers (single InstancedMesh)
    const tickGeo = trackGeo(new THREE.PlaneGeometry(0.05, 0.82));
    const tickMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#22D3EE',
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      })
    );
    const tickInstances = new THREE.InstancedMesh(tickGeo, tickMat, 24);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const major = i % 2 === 0;
      const rad = major ? 8.85 : 8.98;
      dummy.position.set(Math.cos(a) * rad, 0.085, Math.sin(a) * rad);
      dummy.rotation.set(-Math.PI / 2, 0, -a + Math.PI / 2);
      dummy.scale.set(major ? 1.15 : 0.65, major ? 1.0 : 0.5, 1);
      dummy.updateMatrix();
      tickInstances.setMatrixAt(i, dummy.matrix);
    }
    tickInstances.instanceMatrix.needsUpdate = true;
    arenaGroup.add(tickInstances);

    // Subtle interactive pressure-pad pedestals placed on the circular floor
    const padRimGeo = trackGeo(new THREE.CylinderGeometry(0.68, 0.76, 0.05, 24));
    const padCoreGeo = trackGeo(new THREE.CylinderGeometry(0.52, 0.52, 0.056, 24));
    const padSpecs = [
      { angle: 2.55 + 1.85, r: 4.15, color: '#8B5CF6' },
      { angle: -0.65, r: 6.2, color: '#22D3EE' },
      { angle: 0.95, r: 4.85, color: '#34D399' },
    ];
    for (const ps of padSpecs) {
      const px = Math.cos(ps.angle) * ps.r;
      const pz = Math.sin(ps.angle) * ps.r;
      const rim = new THREE.Mesh(padRimGeo, silverTrimMat);
      rim.position.set(px, 0.095, pz);
      rim.receiveShadow = true;
      arenaGroup.add(rim);
      const coreMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: ps.color,
          transparent: true,
          opacity: 0.34,
        })
      );
      const core = new THREE.Mesh(padCoreGeo, coreMat);
      core.position.set(px, 0.098, pz);
      arenaGroup.add(core);
    }

    // ── Asymmetrical Tall White & Silver Monolithic Pillars (Instanced) ───────
    const pillarGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
    const pillarMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#F4F7FB',
        roughness: 0.38,
        metalness: 0.14,
      })
    );
    const pillarAccentMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#67E8F9',
        transparent: true,
        opacity: 0.42,
      })
    );

    const pillarDefs: Array<{ x: number; z: number; w: number; h: number; d: number; ry: number; accent?: boolean }> = [
      // Hero framing pillars on the right & mid-right (echoing the screenshot composition)
      { x: 10.6, z: -2.2, w: 1.55, h: 19.5, d: 1.55, ry: 0.12, accent: true },
      { x: 6.1, z: -7.8, w: 1.22, h: 16.5, d: 1.22, ry: -0.08, accent: true },
      { x: 12.9, z: -7.4, w: 1.9, h: 22.0, d: 1.7, ry: 0.24 },
      { x: -1.1, z: -10.8, w: 1.25, h: 15.0, d: 1.25, ry: 0.05, accent: true },
      { x: 2.9, z: -13.4, w: 1.4, h: 17.5, d: 1.4, ry: -0.15 },
      // Mid-left architectural balance peeking gently behind the navy gradient edge
      { x: -7.4, z: -8.6, w: 1.35, h: 14.5, d: 1.35, ry: 0.18 },
      { x: -10.8, z: -3.2, w: 1.5, h: 16.0, d: 1.5, ry: -0.12 },
      // Softly fogged distant colonnade for grand scale
      { x: 15.8, z: 3.6, w: 1.8, h: 18.0, d: 1.8, ry: 0.08 },
      { x: 9.8, z: -18.5, w: 2.2, h: 24.0, d: 2.1, ry: 0.14 },
      { x: -4.8, z: -20.0, w: 2.0, h: 22.0, d: 2.0, ry: -0.08 },
      { x: 1.2, z: -23.5, w: 2.5, h: 26.0, d: 2.3, ry: 0.0 },
      { x: 17.5, z: -14.2, w: 2.3, h: 25.0, d: 2.2, ry: -0.22 },
      { x: -13.5, z: -15.5, w: 2.1, h: 20.0, d: 2.1, ry: 0.16 },
    ];

    const pillarsMesh = new THREE.InstancedMesh(pillarGeo, pillarMat, pillarDefs.length);
    const plinthsMesh = new THREE.InstancedMesh(pillarGeo, silverTrimMat, pillarDefs.length);
    pillarsMesh.castShadow = !isLowSpec;
    pillarsMesh.receiveShadow = true;
    plinthsMesh.receiveShadow = true;

    pillarDefs.forEach((p, idx) => {
      dummy.position.set(p.x, p.h / 2, p.z);
      dummy.rotation.set(0, p.ry, 0);
      dummy.scale.set(p.w, p.h, p.d);
      dummy.updateMatrix();
      pillarsMesh.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, 0.14, p.z);
      dummy.scale.set(p.w * 1.22, 0.28, p.d * 1.22);
      dummy.updateMatrix();
      plinthsMesh.setMatrixAt(idx, dummy.matrix);

      if (p.accent) {
        // Delicate recessed luminous cyan vertical strip flush with the rotated front face
        const offset = p.d * 0.505;
        const strip = new THREE.Mesh(
          trackGeo(new THREE.PlaneGeometry(0.055, p.h * 0.56)),
          pillarAccentMat
        );
        strip.position.set(p.x + Math.sin(p.ry) * offset, p.h * 0.34, p.z + Math.cos(p.ry) * offset);
        strip.rotation.y = p.ry;
        arenaGroup.add(strip);
      }
    });
    pillarsMesh.instanceMatrix.needsUpdate = true;
    plinthsMesh.instanceMatrix.needsUpdate = true;
    arenaGroup.add(pillarsMesh);
    arenaGroup.add(plinthsMesh);

    // ── Suspended Overhead Rotating Temporal Energy Rings ─────────────────────
    const skyRingsGroup = new THREE.Group();
    skyRingsGroup.position.set(MENU_ARENA_CENTER.x + 0.6, 8.2, MENU_ARENA_CENTER.z - 2.4);
    scene.add(skyRingsGroup);

    const overheadConfigs = [
      { r: 10.6, tube: 0.042, color: '#67E8F9', opacity: 0.72, rx: 1.24, ry: 0.18, rz: -0.22, spin: 0.11 },
      { r: 13.4, tube: 0.036, color: '#8B5CF6', opacity: 0.56, rx: 1.38, ry: -0.24, rz: 0.19, spin: -0.08 },
      { r: 16.5, tube: 0.03, color: '#22D3EE', opacity: 0.44, rx: 1.15, ry: 0.09, rz: 0.14, spin: 0.055 },
      { r: 7.4, tube: 0.026, color: '#C4B5FD', opacity: 0.5, rx: 1.44, ry: -0.14, rz: -0.16, spin: -0.14 },
    ];
    const overheadRings: Array<{
      mesh: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      baseOpacity: number;
      baseRx: number;
      baseRy: number;
      spin: number;
    }> = [];

    for (const cfg of overheadConfigs) {
      const oMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: cfg.color,
          transparent: true,
          opacity: cfg.opacity,
          depthWrite: false,
        })
      );
      const mesh = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(cfg.r, cfg.tube, 10, 112)), oMat);
      mesh.rotation.set(cfg.rx, cfg.ry, cfg.rz);
      skyRingsGroup.add(mesh);
      overheadRings.push({
        mesh,
        mat: oMat,
        baseOpacity: cfg.opacity,
        baseRx: cfg.rx,
        baseRy: cfg.ry,
        spin: cfg.spin,
      });
    }

    // ── Floating Ambient Temporal Particles (adaptive density) ────────────────
    const particleCount = isLowSpec ? 45 : isMobileViewport ? 75 : 130;
    const pPositions = new Float32Array(particleCount * 3);
    const pColors = new Float32Array(particleCount * 3);
    const pSpeeds = new Float32Array(particleCount);
    const pPhases = new Float32Array(particleCount);
    const paletteColors = [
      new THREE.Color('#67E8F9'),
      new THREE.Color('#22D3EE'),
      new THREE.Color('#8B5CF6'),
      new THREE.Color('#FFFFFF'),
      new THREE.Color('#34D399'),
    ];
    for (let i = 0; i < particleCount; i++) {
      // Deterministic golden-ratio distribution so menu always opens balanced
      const frac = i / particleCount;
      const angle = i * 2.3999632;
      const radius = 1.6 + Math.sqrt(frac) * 14.5;
      pPositions[i * 3] = MENU_ARENA_CENTER.x + Math.cos(angle) * radius;
      pPositions[i * 3 + 1] = 0.4 + ((i * 1.73) % 10.5);
      pPositions[i * 3 + 2] = MENU_ARENA_CENTER.z + Math.sin(angle) * radius;
      pSpeeds[i] = 0.16 + ((i * 0.37) % 0.32);
      pPhases[i] = i * 0.91;

      const c = paletteColors[i % paletteColors.length];
      pColors[i * 3] = c.r;
      pColors[i * 3 + 1] = c.g;
      pColors[i * 3 + 2] = c.b;
    }
    const particleGeo = trackGeo(new THREE.BufferGeometry());
    particleGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    particleGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));
    const dotTex = trackTex(createGlowDotTexture());
    const particleMat = trackMat(
      new THREE.PointsMaterial({
        size: 0.22,
        map: dotTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      })
    );
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    // ── Actual Player Character Rig (Solid, Equipped Skin) ────────────────────
    const playerRig = createPlayerRobotRig(resolveSkinPalette(skinId));
    playerRig.root.scale.setScalar(1.08);
    scene.add(playerRig.root);
    rigs.push(playerRig);
    playerRigRef.current = playerRig;

    const playerActor = makeActorState('menu-player', 'You', '#67E8F9', 'circle', 0, true);
    playerActor.position = { x: MENU_ARENA_CENTER.x - 0.15, y: 0.115, z: MENU_ARENA_CENTER.z + 0.35 };
    playerActor.yaw = -0.32;
    playerActor.animState = 'idle';

    // ── 5 Synchronized Holographic Afterimage Robot Rigs + Glowing Trails ─────
    const echoCount = isLowSpec ? 4 : MENU_ECHO_SPECS.length;
    const trailNodesPerEcho = isLowSpec ? 8 : 14;
    const trailSphereGeo = trackGeo(new THREE.SphereGeometry(0.052, 8, 8));

    interface EchoRuntime {
      spec: MenuEchoSpec;
      rig: RobotRig;
      actor: ActorRuntimeState;
      trailMesh: THREE.InstancedMesh;
      trailMat: THREE.MeshBasicMaterial;
      pulseRing: THREE.Mesh;
      pulseMat: THREE.MeshBasicMaterial;
    }

    const echoes: EchoRuntime[] = [];
    for (let i = 0; i < echoCount; i++) {
      const spec = MENU_ECHO_SPECS[i];
      const rig = createAfterimageRobotRig({
        order: spec.order,
        name: spec.name,
        color: spec.color,
        shape: spec.shape,
        opacity: spec.opacity,
        showShape: false,
      });
      // Hide floating numeric text badge for pure, museum-grade menu framing
      if (rig.badgeSprite) {
        rig.badgeSprite.visible = false;
      }
      rig.root.scale.setScalar(1.04);
      scene.add(rig.root);
      rigs.push(rig);

      const trailMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: spec.color,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
        })
      );
      const trailMesh = new THREE.InstancedMesh(trailSphereGeo, trailMat, trailNodesPerEcho);
      scene.add(trailMesh);

      const pulseMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: spec.color,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      );
      const pulseRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.55, 0.72, 32)), pulseMat);
      pulseRing.rotation.x = -Math.PI / 2;
      pulseRing.position.y = 0.095;
      scene.add(pulseRing);

      echoes.push({
        spec,
        rig,
        actor: makeActorState(spec.id, spec.name, spec.color, spec.shape, spec.order, false),
        trailMesh,
        trailMat,
        pulseRing,
        pulseMat,
      });
    }

    // ── Mouse Parallax, Resize, Visibility Pause & Animation Loop ─────────────
    let pointerX = 0;
    let pointerY = 0;
    let smoothPx = 0;
    let smoothPy = 0;
    let elapsed = 2.4; // Open immediately on a visually dynamic pose spread
    let launchT = 0;
    let paused = document.hidden;
    let disposed = false;
    let rafId = 0;
    let lastTs = performance.now();

    const onMouseMove = (e: MouseEvent) => {
      if (reducedMotionRef.current) return;
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      pointerX = (e.clientX / w - 0.5) * 2;
      pointerY = (e.clientY / h - 0.5) * 2;
    };

    const onResize = () => {
      if (disposed || !host) return;
      const w = Math.max(1, host.clientWidth || window.innerWidth);
      const h = Math.max(1, host.clientHeight || window.innerHeight);
      applyPixelRatio();
      renderer.setSize(w, h);
      camera.aspect = w / h;
      // Nudge framing gently right on narrow viewports so the solid robot stays visible
      camera.fov = w < 720 ? 52 : w > 1800 ? 41 : 44;
      camera.updateProjectionMatrix();
    };

    const onVisibilityChange = () => {
      paused = document.hidden;
      if (!paused && !disposed) {
        lastTs = performance.now();
        if (rafId === 0) {
          rafId = window.requestAnimationFrame(tick);
        }
      } else if (paused && rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallback(true);
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibilityChange);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    onResize();

    const renderFrame = (dt: number) => {
      const reduced = reducedMotionRef.current;
      const motionDt = reduced ? dt * 0.08 : dt;
      elapsed += motionDt;

      // Smooth PLAY launch transition (0 -> 1)
      const targetLaunch = launchingRef.current ? 1 : 0;
      launchT = damp(launchT, targetLaunch, reduced ? 40 : 5.4, dt);

      // Update gentle mouse parallax
      const tx = reduced ? 0 : pointerX;
      const ty = reduced ? 0 : pointerY;
      smoothPx = damp(smoothPx, tx, 2.8, dt);
      smoothPy = damp(smoothPy, ty, 2.8, dt);

      // Gentle camera breathing + subtle parallax + forward launch glide
      const breathX = reduced ? 0 : Math.sin(elapsed * 0.24) * 0.42;
      const breathY = reduced ? 0 : Math.cos(elapsed * 0.19) * 0.14;
      const breathZ = reduced ? 0 : Math.cos(elapsed * 0.17) * 0.36;

      camera.position.set(
        baseCamPos.x + breathX + smoothPx * 0.72 + launchT * 1.45,
        baseCamPos.y + breathY - smoothPy * 0.32 - launchT * 1.65,
        baseCamPos.z + breathZ - launchT * 5.2
      );
      camera.lookAt(
        baseLookAt.x + smoothPx * 0.22 + launchT * 1.55,
        baseLookAt.y - smoothPy * 0.12 - launchT * 0.12,
        baseLookAt.z + launchT * 0.45
      );

      // Floor concentric rings gentle breathing + launch surge
      for (const fr of floorRingMats) {
        const wave = reduced ? 0 : Math.sin(elapsed * 1.35 - fr.phase) * 0.14;
        fr.mat.opacity = Math.min(1, fr.base + wave + launchT * 0.45);
      }

      // Expanding radial shock ring during PLAY launch
      if (launchT > 0.01) {
        const s = 1.4 + launchT * 11.5;
        surgeRing.scale.set(s, s, 1);
        surgeRingMat.opacity = Math.sin(Math.min(1, launchT) * Math.PI) * 0.85;
      } else {
        surgeRingMat.opacity = 0;
      }

      cyanCoreLight.intensity = 2.4 + Math.sin(elapsed * 1.6) * 0.35 + launchT * 5.5;

      // Suspended overhead temporal energy rings counter-rotate cleanly
      for (const ring of overheadRings) {
        ring.mesh.rotation.z += motionDt * ring.spin * (1 + launchT * 3.8);
        ring.mesh.rotation.x = ring.baseRx + (reduced ? 0 : Math.sin(elapsed * 0.22 + ring.spin * 10) * 0.04);
        ring.mesh.rotation.y = ring.baseRy + (reduced ? 0 : Math.cos(elapsed * 0.18) * 0.03);
        ring.mat.opacity = Math.min(0.98, ring.baseOpacity + launchT * 0.36);
      }

      // Subtle floating particle drift
      if (!reduced) {
        const posAttr = particleGeo.getAttribute('position') as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        for (let i = 0; i < particleCount; i++) {
          let py = arr[i * 3 + 1] + pSpeeds[i] * dt * (1 + launchT * 2.5);
          if (py > 11.2) py = 0.35;
          arr[i * 3 + 1] = py;
          arr[i * 3] += Math.sin(elapsed * 0.55 + pPhases[i]) * 0.0022;
        }
        posAttr.needsUpdate = true;
      }

      // Solid central Player Robot calm stance looking slightly toward passing echoes
      playerActor.yaw = -0.34 + (reduced ? 0 : Math.sin(elapsed * 0.38) * 0.24);
      animateRobotRig(playerRig, playerActor, elapsed, Math.max(0.016, dt), 1);

      // 5 Synchronized Holographic Afterimages + subtle curved trail pearls
      for (const e of echoes) {
        const pose = evaluateMenuEchoPose(e.spec, elapsed);
        e.actor.position.x = pose.x;
        e.actor.position.y = pose.y;
        e.actor.position.z = pose.z;
        e.actor.yaw = pose.yaw;
        e.actor.animState = pose.animState;
        e.actor.animPhase = pose.animPhase;
        e.actor.grounded = pose.grounded;
        e.actor.materializeProgress = pose.materialize;

        const targetOpacity = e.spec.opacity * (0.4 + 0.6 * pose.materialize);
        animateRobotRig(e.rig, e.actor, elapsed, Math.max(0.016, dt), targetOpacity);

        // Update curved trailing energy orbs behind the echo
        for (let k = 0; k < trailNodesPerEcho; k++) {
          const lag = (k + 1) * 0.11;
          const past = evaluateMenuEchoPose(e.spec, elapsed - lag);
          const fade = 1 - k / trailNodesPerEcho;
          const scale = (0.35 + fade * 0.95) * (pose.speedScale > 0 ? 1 : 0.28);
          dummy.position.set(past.x, past.y + 0.85, past.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(scale);
          dummy.updateMatrix();
          e.trailMesh.setMatrixAt(k, dummy.matrix);
        }
        e.trailMesh.instanceMatrix.needsUpdate = true;
        e.trailMat.opacity = Math.min(0.8, 0.36 + launchT * 0.28);

        // Materialization ring pulse on floor when an echo restarts its loop
        if (pose.materialize < 0.96) {
          const p = 1 - pose.materialize;
          e.pulseRing.position.set(pose.x, 0.095, pose.z);
          const rs = 0.8 + p * 1.85;
          e.pulseRing.scale.set(rs, rs, 1);
          e.pulseMat.opacity = (1 - p) * 0.72;
        } else {
          e.pulseMat.opacity = 0;
        }
      }

      renderer.render(scene, camera);
    };

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || paused) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      renderFrame(dt);
      rafId = window.requestAnimationFrame(tick);
    };

    // Draw first crisp frame synchronously before queuing rAF
    renderFrame(0.016);
    if (!paused) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      playerRigRef.current = null;
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);

      for (const r of rigs) r.dispose();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of texs) t.dispose();

      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [graphicsPreset, resolutionScale]);

  if (fallback) {
    return (
      <div className="menu-bg-fallback" aria-hidden="true">
        <div className="menu-bg-fallback-rings" />
      </div>
    );
  }

  return <div className="canvas-layer menu-canvas-layer" ref={hostRef} aria-hidden="true" />;
}
