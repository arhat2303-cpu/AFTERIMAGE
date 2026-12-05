import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { getCosmeticById } from '@/data/cosmetics';
import { WORLD_THEMES, type WorldTheme } from '@/data/worlds';
import { animateRobotRig } from '@/game/animation/characterAnimator';
import type { WorldSimulation } from '@/game/core/simulation';
import type {
  DynamicItemKind,
  EquippedCosmetics,
  LevelDefinition,
  SettingsData,
  SimulationAudioVisualEvent,
  Vec3,
  WorldThemeId,
} from '@/game/core/types';
import { EffectsManager } from '@/game/effects/particleSystem';
import { evaluateCondition } from '@/game/puzzles/logicEvaluator';
import {
  ChapterTwoVisualsManager,
  buildChapterTwoWorldDecor,
} from './chapterTwoVisuals';
import {
  createAfterimageRobotRig,
  createPlayerRobotRig,
  refreshAfterimageBadge,
  updatePlayerSkin,
  type RobotRig,
} from './characterMesh';
import {
  createBarrierMaterial,
  createPortalMaterial,
  createSkyDomeMaterial,
} from './shaders';
import {
  createTerminalScreenTexture,
  getConveyorTexture,
  getTileTexture,
} from './textures';

interface DoorVisual {
  leftLeaf: THREE.Mesh;
  rightLeaf: THREE.Mesh;
  halfWidth: number;
  statusMat: THREE.MeshStandardMaterial;
}

interface PlateVisual {
  pad: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  padMat: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
}

interface SwitchVisual {
  orb: THREE.Mesh;
  orbMat: THREE.MeshStandardMaterial;
  ring: THREE.Mesh;
  timerBar?: THREE.Mesh;
  baseColor: THREE.Color;
}

interface WireVisual {
  fromId: string;
  mat: THREE.MeshBasicMaterial;
  color: THREE.Color;
}

interface ProcessorVisual {
  ring: THREE.Mesh;
  bar: THREE.Mesh;
  lightMat: THREE.MeshStandardMaterial;
}

interface SocketVisual {
  padMat: THREE.MeshBasicMaterial;
  structure: THREE.Group;
  targetScaleY: number;
  isBridge: boolean;
}

interface AfterimageVisual {
  rig: RobotRig;
  color: string;
  name: string;
  order: number;
  showShape: boolean;
  lastPos: THREE.Vector3;
}

export class SceneRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly effects: EffectsManager;

  private levelGroup = new THREE.Group();
  private decoGroup = new THREE.Group();
  private skyMesh: THREE.Mesh | null = null;
  private skyMat: THREE.ShaderMaterial | null = null;
  private hemiLight: THREE.HemisphereLight;
  private dirLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;

  private playerRig: RobotRig | null = null;
  private afterimageVisuals = new Map<string, AfterimageVisual>();

  private plateVisuals = new Map<string, PlateVisual>();
  private switchVisuals = new Map<string, SwitchVisual>();
  private doorVisuals = new Map<string, DoorVisual>();
  private movingVisuals = new Map<string, THREE.Group>();
  private elevatorVisuals = new Map<string, THREE.Group>();
  private rotatingVisuals = new Map<string, THREE.Group>();
  private bridgeVisuals = new Map<string, { mesh: THREE.Mesh; fullLen: number; mat: THREE.MeshStandardMaterial }>();
  private conveyorTextures: Array<{ tex: THREE.CanvasTexture; speed: number; dirX: number; dirZ: number }> = [];
  private teleporterVisuals = new Map<string, { ring1: THREE.Mesh; ring2: THREE.Mesh; mat: THREE.MeshBasicMaterial }>();
  private receiverVisuals = new Map<string, { ringMat: THREE.MeshBasicMaterial; halo: THREE.Mesh }>();
  private barrierVisuals = new Map<string, { mesh: THREE.Mesh; mat: THREE.ShaderMaterial }>();
  private generatorVisuals = new Map<string, { orb: THREE.Mesh; mat: THREE.MeshStandardMaterial }>();
  private processorVisuals = new Map<string, ProcessorVisual>();
  private socketVisuals = new Map<string, SocketVisual>();
  private itemVisuals = new Map<string, THREE.Group>();
  private wireVisuals: WireVisual[] = [];
  private portalMat: THREE.ShaderMaterial | null = null;
  private portalRing: THREE.Mesh | null = null;
  private decoSpinners: Array<{ obj: THREE.Object3D; speedX: number; speedY: number; speedZ: number; bobAmp?: number; baseY?: number }> = [];
  private ch2Visuals = new ChapterTwoVisualsManager();

  private currentTheme: WorldTheme = WORLD_THEMES.vault;
  private equipped: EquippedCosmetics;
  private settings: SettingsData;
  private disposables: Array<{ dispose: () => void }> = [];
  private resizeObserver: ResizeObserver | null = null;
  private container: HTMLElement;
  private elapsed = 0;

  constructor(container: HTMLElement, settings: SettingsData, equipped: EquippedCosmetics) {
    this.container = container;
    this.settings = settings;
    this.equipped = equipped;

    this.renderer = new THREE.WebGLRenderer({
      antialias: settings.graphicsPreset !== 'low',
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = settings.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.add(this.decoGroup);
    this.scene.add(this.levelGroup);

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(52, w / h, 0.15, 280);

    // Three-point minimalist architectural lighting
    this.hemiLight = new THREE.HemisphereLight('#F0F9FF', '#CBD5E1', 1.05);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight('#FFFDF8', 1.3);
    this.dirLight.position.set(16, 28, 14);
    this.dirLight.castShadow = settings.shadows;
    this.dirLight.shadow.mapSize.set(
      settings.graphicsPreset === 'ultra' ? 2048 : settings.graphicsPreset === 'high' ? 1536 : 1024,
      settings.graphicsPreset === 'ultra' ? 2048 : settings.graphicsPreset === 'high' ? 1536 : 1024
    );
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 90;
    const d = 24;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.bias = -0.0005;
    this.scene.add(this.dirLight);

    this.rimLight = new THREE.DirectionalLight('#8B5CF6', 0.35);
    this.rimLight.position.set(-18, 12, -16);
    this.scene.add(this.rimLight);

    this.effects = new EffectsManager(this.scene);
    this.applySettings(settings);

    this.handleResize();
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(container);
    }
    window.addEventListener('resize', this.handleResize);
  }

  private handleResize = (): void => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const dpr = Math.min(2, (window.devicePixelRatio || 1) * this.settings.resolutionScale);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(w, h);
    }
  };

  private syncPostProcessing(): void {
    const want = Boolean(this.settings.postProcessing && !this.settings.reducedFlashing);
    if (want && !this.composer) {
      try {
        const w = Math.max(1, this.container.clientWidth);
        const h = Math.max(1, this.container.clientHeight);
        const composer = new EffectComposer(this.renderer);
        composer.addPass(new RenderPass(this.scene, this.camera));
        const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.24, 0.42, 0.86);
        composer.addPass(bloom);
        composer.addPass(new OutputPass());
        this.composer = composer;
        this.bloomPass = bloom;
      } catch {
        this.composer = null;
        this.bloomPass = null;
      }
    } else if (!want && this.composer) {
      this.composer.dispose();
      this.composer = null;
      this.bloomPass = null;
    }
  }

  public applySettings(settings: SettingsData): void {
    this.settings = settings;
    this.renderer.shadowMap.enabled = settings.shadows;
    this.dirLight.castShadow = settings.shadows;
    this.effects.configure({
      density: settings.particleDensity,
      reducedMotion: settings.reducedMotion,
      reducedFlashing: settings.reducedFlashing,
    });
    this.syncPostProcessing();
    this.handleResize();
  }

  public applyCosmetics(equipped: EquippedCosmetics): void {
    this.equipped = equipped;
    if (this.playerRig) {
      const skinItem = getCosmeticById(equipped.skinId);
      if (skinItem.skin) updatePlayerSkin(this.playerRig, skinItem.skin);
    }
  }

  private track<T extends { dispose: () => void }>(res: T): T {
    this.disposables.push(res);
    return res;
  }

  private clearLevelScene(): void {
    for (const av of this.afterimageVisuals.values()) {
      this.levelGroup.remove(av.rig.root);
      av.rig.dispose();
    }
    this.afterimageVisuals.clear();

    if (this.playerRig) {
      this.levelGroup.remove(this.playerRig.root);
      this.playerRig.dispose();
      this.playerRig = null;
    }

    this.levelGroup.clear();
    this.decoGroup.clear();

    for (const d of this.disposables) {
      try {
        d.dispose();
      } catch {
        // ignore
      }
    }
    this.disposables = [];

    this.plateVisuals.clear();
    this.switchVisuals.clear();
    this.doorVisuals.clear();
    this.movingVisuals.clear();
    this.elevatorVisuals.clear();
    this.rotatingVisuals.clear();
    this.bridgeVisuals.clear();
    this.conveyorTextures = [];
    this.teleporterVisuals.clear();
    this.receiverVisuals.clear();
    this.barrierVisuals.clear();
    this.generatorVisuals.clear();
    this.processorVisuals.clear();
    this.socketVisuals.clear();
    this.itemVisuals.clear();
    this.wireVisuals = [];
    this.decoSpinners = [];
    this.ch2Visuals.clear();
    this.portalMat = null;
    this.portalRing = null;
  }

  public buildLevel(level: LevelDefinition): void {
    this.clearLevelScene();

    const theme = WORLD_THEMES[level.worldId] ?? WORLD_THEMES.vault;
    this.currentTheme = theme;

    // Sky dome + atmospheric fog
    this.scene.fog = new THREE.Fog(theme.fogColor, theme.fogNear, theme.fogFar);
    this.scene.background = new THREE.Color(theme.skyMid);

    if (this.skyMesh) {
      this.scene.remove(this.skyMesh);
      this.skyMesh.geometry.dispose();
      this.skyMat?.dispose();
    }
    this.skyMat = createSkyDomeMaterial(theme);
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 20), this.skyMat);
    this.scene.add(this.skyMesh);

    // Lighting tailored to each world
    this.hemiLight.color.set(theme.hemiSky);
    this.hemiLight.groundColor.set(theme.hemiGround);
    this.hemiLight.intensity = theme.hemiIntensity;
    this.dirLight.color.set(theme.dirColor);
    this.dirLight.intensity = theme.dirIntensity;
    this.dirLight.position.set(
      theme.sunDirection[0] * 36,
      theme.sunDirection[1] * 36,
      theme.sunDirection[2] * 36
    );
    this.rimLight.color.set(theme.secondaryHex);
    this.rimLight.intensity = theme.darkTheme ? 0.65 : 0.32;

    this.effects.setAmbientTheme(theme.particleColor, theme.darkTheme);

    // Build atmospheric world background silhouettes
    this.buildWorldEnvironmentDecor(level.worldId, theme);

    // Static architectural blocks
    for (const b of level.blocks) {
      const mesh = this.createBlockMesh(b, theme);
      this.levelGroup.add(mesh);

      // Stylized botanical diamond trees inside emerald city planters!
      if (b.kind === 'planter') {
        this.addPlanterFoliage(b.position, b.size);
      }
    }

    // Glowing recessed floor conduit wire links
    this.buildWires(level);

    // Pressure plates
    for (const p of level.plates) {
      const sz = p.size ?? 2.0;
      const col = new THREE.Color(p.color ?? theme.accentHex);
      const grp = new THREE.Group();
      grp.position.set(p.position.x, p.position.y, p.position.z);
      if (p.inverted) grp.rotation.x = Math.PI;

      const frameMat = this.track(new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.55, roughness: 0.35 }));
      const frame = new THREE.Mesh(this.track(new THREE.BoxGeometry(sz + 0.24, 0.08, sz + 0.24)), frameMat);
      frame.position.y = 0.03;
      frame.receiveShadow = true;
      grp.add(frame);

      const padMat = this.track(new THREE.MeshStandardMaterial({
        color: '#E2E8F0',
        emissive: col,
        emissiveIntensity: 0.22,
        metalness: 0.2,
        roughness: 0.28,
      }));
      const pad = new THREE.Mesh(this.track(new THREE.BoxGeometry(sz - 0.06, 0.11, sz - 0.06)), padMat);
      pad.position.y = 0.095;
      pad.receiveShadow = true;
      grp.add(pad);

      const ringMat = this.track(new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
      }));
      const ring = new THREE.Mesh(this.track(new THREE.RingGeometry(sz * 0.3, sz * 0.42, 4)), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.rotation.z = Math.PI / 4;
      ring.position.y = 0.16;
      grp.add(ring);

      this.levelGroup.add(grp);
      this.plateVisuals.set(p.id, { pad, ringMat, padMat, baseColor: col });
    }

    // Switches (toggle, hold, timed)
    for (const s of level.switches) {
      const col = new THREE.Color(s.color ?? theme.accentHex);
      const grp = new THREE.Group();
      grp.position.set(s.position.x, s.position.y, s.position.z);
      grp.rotation.y = s.rotationY ?? 0;
      if (s.inverted) grp.rotation.x = Math.PI;

      const baseMat = this.track(new THREE.MeshStandardMaterial({ color: '#E2E8F0', metalness: 0.35, roughness: 0.28 }));
      const darkMat = this.track(new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.6, roughness: 0.3 }));
      const base = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.45, 0.56, 0.18, 12)), darkMat);
      base.position.y = 0.09;
      base.castShadow = true;
      grp.add(base);

      const stem = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.32, 1.05, 0.28)), baseMat);
      stem.position.y = 0.64;
      stem.castShadow = true;
      grp.add(stem);

      const orbMat = this.track(new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.6,
        roughness: 0.15,
        metalness: 0.3,
      }));
      const orbGeo =
        s.kind === 'timed'
          ? this.track(new THREE.OctahedronGeometry(0.24, 0))
          : s.kind === 'hold'
            ? this.track(new THREE.BoxGeometry(0.34, 0.34, 0.34))
            : this.track(new THREE.SphereGeometry(0.21, 16, 16));
      const orb = new THREE.Mesh(orbGeo, orbMat);
      orb.position.y = 1.42;
      grp.add(orb);

      const ring = new THREE.Mesh(
        this.track(new THREE.TorusGeometry(0.35, 0.024, 8, 24)),
        this.track(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.7 }))
      );
      ring.position.y = 1.42;
      grp.add(ring);

      let timerBar: THREE.Mesh | undefined;
      if (s.kind === 'timed') {
        const bg = new THREE.Mesh(
          this.track(new THREE.BoxGeometry(0.84, 0.1, 0.06)),
          this.track(new THREE.MeshBasicMaterial({ color: '#0F172A' }))
        );
        bg.position.y = 1.92;
        grp.add(bg);
        timerBar = new THREE.Mesh(
          this.track(new THREE.BoxGeometry(0.78, 0.065, 0.08)),
          this.track(new THREE.MeshBasicMaterial({ color: col }))
        );
        timerBar.position.y = 1.92;
        grp.add(timerBar);
      }

      this.levelGroup.add(grp);
      this.switchVisuals.set(s.id, { orb, orbMat, ring, timerBar, baseColor: col });
    }

    // Doors (sleek double sliding frosted glass + titanium)
    for (const d of level.doors) {
      const grp = new THREE.Group();
      grp.position.set(d.position.x, d.position.y, d.position.z);
      grp.rotation.y = d.rotationY ?? 0;

      const hw = d.size.x * 0.5;
      const leafGeo = this.track(new THREE.BoxGeometry(hw - 0.04, d.size.y, d.size.z));
      const leafMat = this.track(new THREE.MeshPhysicalMaterial({
        color: '#E6F1FA',
        metalness: 0.25,
        roughness: 0.16,
        transmission: 0.35,
        transparent: true,
        opacity: 0.9,
      }));
      const leftLeaf = new THREE.Mesh(leafGeo, leafMat);
      leftLeaf.position.x = -hw * 0.5;
      leftLeaf.castShadow = true;
      grp.add(leftLeaf);

      const rightLeaf = new THREE.Mesh(leafGeo, leafMat);
      rightLeaf.position.x = hw * 0.5;
      rightLeaf.castShadow = true;
      grp.add(rightLeaf);

      // Luminous lock status strip above door
      const statusMat = this.track(new THREE.MeshStandardMaterial({
        color: d.color ?? '#22D3EE',
        emissive: d.color ?? '#22D3EE',
        emissiveIntensity: 0.5,
      }));
      const bar = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(d.size.x + 0.3, 0.16, d.size.z + 0.18)),
        statusMat
      );
      bar.position.y = d.size.y * 0.5 + 0.12;
      grp.add(bar);

      // Side metallic trim rails
      const railMat = this.track(new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.65, roughness: 0.3 }));
      const rL = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.18, d.size.y + 0.2, d.size.z + 0.15)), railMat);
      rL.position.x = -hw - 0.06;
      grp.add(rL);
      const rR = rL.clone();
      rR.position.x = hw + 0.06;
      grp.add(rR);

      this.levelGroup.add(grp);
      this.doorVisuals.set(d.id, { leftLeaf, rightLeaf, halfWidth: hw, statusMat });
    }

    // Moving platforms + visual guide track rail
    for (const mp of level.movingPlatforms) {
      const col = mp.color ?? theme.accentHex;
      const grp = this.createPlatformMesh(mp.size, col);
      grp.position.set(mp.start.x, mp.start.y, mp.start.z);
      this.levelGroup.add(grp);
      this.movingVisuals.set(mp.id, grp);

      // Guide rail connecting start and end
      const sVec = new THREE.Vector3(mp.start.x, mp.start.y - 0.18, mp.start.z);
      const eVec = new THREE.Vector3(mp.end.x, mp.end.y - 0.18, mp.end.z);
      const dist = sVec.distanceTo(eVec);
      if (dist > 0.2) {
        const rail = new THREE.Mesh(
          this.track(new THREE.CylinderGeometry(0.055, 0.055, dist, 8)),
          this.track(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35 }))
        );
        rail.position.copy(sVec).lerp(eVec, 0.5);
        rail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), eVec.clone().sub(sVec).normalize());
        this.levelGroup.add(rail);
      }
    }

    // Elevators
    for (const el of level.elevators) {
      const col = el.color ?? theme.accentHex;
      const grp = this.createPlatformMesh(el.size, col);
      grp.position.set(el.position.x, el.position.y, el.position.z);
      this.levelGroup.add(grp);
      this.elevatorVisuals.set(el.id, grp);

      const h = Math.abs(el.topY - el.position.y) + 0.4;
      const railMat = this.track(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.3 }));
      for (const sx of [-1, 1]) {
        const post = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.05, 0.05, h, 8)), railMat);
        post.position.set(
          el.position.x + sx * (el.size.x * 0.46),
          (el.position.y + el.topY) * 0.5,
          el.position.z - el.size.z * 0.46
        );
        this.levelGroup.add(post);
      }
    }

    // Rotating platforms
    for (const rp of level.rotatingPlatforms) {
      const grp = this.createPlatformMesh(rp.size, rp.color ?? theme.accentHex);
      grp.position.set(rp.position.x, rp.position.y, rp.position.z);
      const hub = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.65, 0.72, rp.size.y + 0.08, 20)),
        this.track(new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.65, roughness: 0.25 }))
      );
      grp.add(hub);
      this.levelGroup.add(grp);
      this.rotatingVisuals.set(rp.id, grp);
    }

    // Extendable holographic light bridges
    for (const br of level.bridges) {
      const col = br.color ?? theme.accentHex;
      const mat = this.track(new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.85,
        transparent: true,
        opacity: 0.72,
        roughness: 0.12,
        metalness: 0.25,
      }));
      const mesh = new THREE.Mesh(this.track(new THREE.BoxGeometry(br.size.x, br.size.y, br.size.z)), mat);
      mesh.position.set(br.position.x, br.position.y, br.position.z);
      mesh.rotation.y = br.rotationY ?? 0;
      mesh.receiveShadow = true;
      this.levelGroup.add(mesh);
      this.bridgeVisuals.set(br.id, { mesh, fullLen: br.size.z, mat });
    }

    // Animated UV conveyors
    for (const cv of level.conveyors) {
      const tex = getConveyorTexture(theme.accentHex).clone();
      tex.needsUpdate = true;
      tex.repeat.set(Math.max(1, cv.size.x / 2.2), 1);
      this.track(tex);
      const topMat = this.track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.35 }));
      const sideMat = this.track(new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.4, metalness: 0.6 }));
      const mesh = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(cv.size.x, cv.size.y, cv.size.z)),
        [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]
      );
      mesh.position.set(cv.position.x, cv.position.y, cv.position.z);
      mesh.receiveShadow = true;
      this.levelGroup.add(mesh);
      this.conveyorTextures.push({ tex, speed: cv.speed, dirX: cv.direction.x, dirZ: cv.direction.z });
    }

    // Teleporter quantum pads
    for (const tp of level.teleporters) {
      const col = tp.color ?? '#8B5CF6';
      const grp = new THREE.Group();
      grp.position.set(tp.position.x, tp.position.y, tp.position.z);
      const pad = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(1.05, 1.18, 0.14, 24)),
        this.track(new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.65, roughness: 0.25 }))
      );
      pad.position.y = 0.07;
      grp.add(pad);

      const mat = this.track(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
      const ring1 = new THREE.Mesh(this.track(new THREE.TorusGeometry(0.82, 0.045, 10, 28)), mat);
      ring1.rotation.x = Math.PI / 2;
      ring1.position.y = 0.4;
      grp.add(ring1);
      const ring2 = new THREE.Mesh(this.track(new THREE.TorusGeometry(0.65, 0.035, 10, 28)), mat);
      ring2.rotation.x = Math.PI / 2;
      ring2.position.y = 1.1;
      grp.add(ring2);
      this.levelGroup.add(grp);
      this.teleporterVisuals.set(tp.id, { ring1, ring2, mat });
    }

    // Energy receivers
    for (const r of level.receivers) {
      const col = r.color ?? theme.accentHex;
      const grp = new THREE.Group();
      grp.position.set(r.position.x, r.position.y, r.position.z);

      const ped = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.68, 0.86, 0.42, 8)),
        this.track(new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.55, roughness: 0.3 }))
      );
      ped.position.y = 0.21;
      ped.castShadow = true;
      grp.add(ped);

      const ringMat = this.track(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.45 }));
      const halo = new THREE.Mesh(this.track(new THREE.TorusGeometry(0.68, 0.045, 10, 24)), ringMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.72;
      grp.add(halo);

      this.levelGroup.add(grp);
      this.receiverVisuals.set(r.id, { ringMat, halo });
    }

    // Energy barriers (hexagonal shader shields)
    for (const bar of level.barriers) {
      const mat = this.track(createBarrierMaterial(bar.color ?? '#F472B6'));
      const mesh = new THREE.Mesh(this.track(new THREE.BoxGeometry(bar.size.x, bar.size.y, bar.size.z)), mat);
      mesh.position.set(bar.position.x, bar.position.y, bar.position.z);
      mesh.rotation.y = bar.rotationY ?? 0;
      this.levelGroup.add(mesh);
      this.barrierVisuals.set(bar.id, { mesh, mat });

      // Emitter bar on floor
      const emitter = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(bar.size.x + 0.15, 0.14, bar.size.z + 0.2)),
        this.track(new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.6, roughness: 0.3 }))
      );
      emitter.position.set(bar.position.x, bar.position.y - bar.size.y * 0.5 + 0.07, bar.position.z);
      emitter.rotation.y = bar.rotationY ?? 0;
      this.levelGroup.add(emitter);
    }

    // Resource generators
    for (const gen of level.generators) {
      const grp = new THREE.Group();
      grp.position.set(gen.position.x, gen.position.y, gen.position.z);
      const body = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(1.4, 2.2, 1.4)),
        this.track(new THREE.MeshStandardMaterial({ color: '#E2E8F0', metalness: 0.4, roughness: 0.25 }))
      );
      body.position.y = 1.1;
      body.castShadow = true;
      grp.add(body);
      const trim = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(1.52, 0.28, 1.52)),
        this.track(new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.65, roughness: 0.28 }))
      );
      trim.position.y = 2.25;
      grp.add(trim);
      const orbMat = this.track(new THREE.MeshStandardMaterial({
        color: '#22D3EE',
        emissive: '#22D3EE',
        emissiveIntensity: 1.5,
      }));
      const orb = new THREE.Mesh(this.track(new THREE.OctahedronGeometry(0.32, 0)), orbMat);
      orb.position.y = 2.85;
      grp.add(orb);
      this.levelGroup.add(grp);
      this.generatorVisuals.set(gen.id, { orb, mat: orbMat });
    }

    // Processor machines (Assembly Error / City Refiner)
    for (const proc of level.processors) {
      const grp = new THREE.Group();
      grp.position.set(proc.position.x, proc.position.y, proc.position.z);
      const darkMat = this.track(new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.65, roughness: 0.28 }));
      const lightBody = this.track(new THREE.MeshStandardMaterial({ color: '#F1F5F9', metalness: 0.3, roughness: 0.25 }));

      const archL = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.45, 2.6, 2.2)), darkMat);
      archL.position.set(0, 1.3, -1.0);
      archL.castShadow = true;
      grp.add(archL);
      const archR = archL.clone();
      archR.position.z = 1.0;
      grp.add(archR);
      const top = new THREE.Mesh(this.track(new THREE.BoxGeometry(2.1, 0.55, 2.6)), lightBody);
      top.position.y = 2.65;
      top.castShadow = true;
      grp.add(top);

      const lightMat = this.track(new THREE.MeshStandardMaterial({
        color: '#F472B6',
        emissive: '#F472B6',
        emissiveIntensity: 0.9,
      }));
      const ring = new THREE.Mesh(this.track(new THREE.TorusGeometry(0.72, 0.08, 10, 24)), lightMat);
      ring.position.y = 1.4;
      ring.rotation.y = Math.PI / 2;
      grp.add(ring);

      const barBg = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(1.7, 0.16, 0.14)),
        this.track(new THREE.MeshBasicMaterial({ color: '#080C18' }))
      );
      barBg.position.set(0, 3.25, 0);
      grp.add(barBg);
      const bar = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(1.6, 0.11, 0.18)),
        this.track(new THREE.MeshBasicMaterial({ color: '#FBBF24' }))
      );
      bar.position.set(0, 3.25, 0);
      bar.scale.x = 0.01;
      grp.add(bar);

      this.levelGroup.add(grp);
      this.processorVisuals.set(proc.id, { ring, bar, lightMat });
    }

    // Construction sockets (Sky Bridge segments & rising Miniature City Monuments!)
    for (const sock of level.sockets) {
      const col = sock.color ?? theme.accentHex;
      const grp = new THREE.Group();
      grp.position.set(sock.position.x, sock.position.y, sock.position.z);

      const padMat = this.track(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.65, side: THREE.DoubleSide }));
      const padRing = new THREE.Mesh(this.track(new THREE.RingGeometry(0.62, 0.86, 6)), padMat);
      padRing.rotation.x = -Math.PI / 2;
      padRing.position.y = 0.06;
      grp.add(padRing);

      const beacon = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.32, 0.45, 0.35, 6)),
        this.track(new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.6, roughness: 0.3 }))
      );
      beacon.position.y = 0.17;
      grp.add(beacon);

      const structure = this.buildConstructionMonument(sock.structureKind, col, sock.structureSize);
      if (sock.structureKind === 'bridge_segment') {
        const off = sock.structureOffset ?? { x: 0, y: -0.22, z: -2.2 };
        structure.position.set(off.x, off.y, off.z);
        structure.scale.set(1, 1, 0.001);
      } else {
        structure.position.set(0, 0, 0);
        structure.scale.set(1, 0.001, 1);
      }
      structure.visible = false;
      grp.add(structure);

      this.levelGroup.add(grp);
      this.socketVisuals.set(sock.id, {
        padMat,
        structure,
        targetScaleY: 1,
        isBridge: sock.structureKind === 'bridge_segment',
      });
    }

    // Holographic AURA story terminals
    for (const term of level.terminals) {
      const grp = new THREE.Group();
      grp.position.set(term.position.x, term.position.y, term.position.z);
      grp.rotation.y = term.rotationY ?? 0;

      const stand = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(0.42, 1.25, 0.32)),
        this.track(new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.6, roughness: 0.3 }))
      );
      stand.position.y = 0.62;
      stand.castShadow = true;
      grp.add(stand);

      const tex = this.track(createTerminalScreenTexture(term.code, term.title, theme.accentHex));
      const screen = new THREE.Mesh(
        this.track(new THREE.PlaneGeometry(1.38, 0.86)),
        this.track(new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.94, side: THREE.DoubleSide }))
      );
      screen.position.set(0, 1.68, 0);
      grp.add(screen);
      this.decoSpinners.push({ obj: screen, speedX: 0, speedY: 0, speedZ: 0, bobAmp: 0.06, baseY: 1.68 });

      this.levelGroup.add(grp);
    }

    // Chapter II reusable puzzle mechanics (gravity zones, beams, mirrors, phase blocks, reconstructions, rune clues, temporal locks, transforms)
    this.ch2Visuals.build(
      level,
      theme,
      this.levelGroup,
      (res) => this.track(res),
      this.decoSpinners
    );

    // Iconic Exit Portal Aperture
    if (!level.isInfiniteFactory) {
      this.buildExitPortal(level.exit.position, theme.accentHex);
    }

    // Spawn player articulated robot rig
    const skin = getCosmeticById(this.equipped.skinId).skin ?? getCosmeticById('skin_original').skin!;
    this.playerRig = createPlayerRobotRig(skin);
    this.levelGroup.add(this.playerRig.root);
  }

  private createBlockMesh(b: LevelDefinition['blocks'][number], theme: WorldTheme): THREE.Mesh {
    const geo = this.track(new THREE.BoxGeometry(b.size.x, b.size.y, b.size.z));
    let mat: THREE.Material;

    if (b.kind === 'accent' && b.emissive) {
      mat = this.track(new THREE.MeshBasicMaterial({ color: b.emissive }));
    } else if (b.material === 'glass' || b.kind === 'glass') {
      mat = this.track(new THREE.MeshPhysicalMaterial({
        color: theme.darkTheme ? '#C4B5FD' : '#E0F2FE',
        metalness: 0.1,
        roughness: 0.08,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
      }));
    } else if (b.material === 'gold') {
      mat = this.track(new THREE.MeshStandardMaterial({
        color: '#F3C969',
        metalness: 0.78,
        roughness: 0.22,
      }));
    } else if (b.material === 'dark') {
      mat = this.track(new THREE.MeshStandardMaterial({
        color: '#1E293B',
        metalness: 0.55,
        roughness: 0.38,
      }));
    } else if (b.material === 'emerald') {
      const tex = getTileTexture('emerald_moss', '#10B981', '#059669', '#A7F3D0', 'emerald');
      mat = this.track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75, metalness: 0.05 }));
    } else if (b.material === 'obsidian') {
      const baseTex = getTileTexture('obsidian_void', '#11182C', '#2B3550', '#FBBF24', 'obsidian');
      const tex = baseTex.clone();
      tex.needsUpdate = true;
      tex.repeat.set(Math.max(1, b.size.x / 4), Math.max(1, b.size.z / 4));
      this.track(tex);
      mat = this.track(new THREE.MeshStandardMaterial({ map: tex, metalness: 0.45, roughness: 0.26 }));
    } else if (b.material === 'stone') {
      const baseTex = getTileTexture('sky_stone', theme.floorBase, theme.floorLine, '#FBBF24', 'stone');
      const tex = baseTex.clone();
      tex.needsUpdate = true;
      tex.repeat.set(Math.max(1, b.size.x / 4.5), Math.max(1, b.size.z / 4.5));
      this.track(tex);
      mat = this.track(new THREE.MeshStandardMaterial({ map: tex, metalness: 0.08, roughness: 0.48 }));
    } else if (b.material === 'metal') {
      const baseTex = getTileTexture('factory_metal', theme.floorBase, theme.floorLine, theme.accentHex, 'metal');
      const tex = baseTex.clone();
      tex.needsUpdate = true;
      tex.repeat.set(Math.max(1, b.size.x / 4), Math.max(1, b.size.z / 4));
      this.track(tex);
      mat = this.track(new THREE.MeshStandardMaterial({ map: tex, metalness: 0.35, roughness: 0.34 }));
    } else {
      // Signature porcelain white tile architecture
      const isFloor = b.kind === 'floor' || b.kind === 'platform';
      if (isFloor) {
        const baseTex = getTileTexture(
          `porcelain_${theme.id}`,
          theme.floorBase,
          theme.floorLine,
          theme.accentHex,
          'porcelain'
        );
        const tex = baseTex.clone();
        tex.needsUpdate = true;
        tex.repeat.set(Math.max(1, b.size.x / 4), Math.max(1, b.size.z / 4));
        this.track(tex);
        mat = this.track(new THREE.MeshStandardMaterial({ map: tex, metalness: 0.12, roughness: 0.28 }));
      } else {
        mat = this.track(new THREE.MeshStandardMaterial({
          color: b.color ?? theme.wallBase,
          metalness: 0.14,
          roughness: 0.32,
        }));
      }
    }

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(b.position.x, b.position.y, b.position.z);
    mesh.rotation.y = b.rotationY ?? 0;
    mesh.receiveShadow = b.kind !== 'accent' && b.kind !== 'glass';
    mesh.castShadow = b.kind !== 'floor' && b.kind !== 'accent' && b.kind !== 'glass';
    return mesh;
  }

  private addPlanterFoliage(pos: Vec3, size: Vec3): void {
    const trunkMat = this.track(new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.4 }));
    const leafMat = this.track(new THREE.MeshStandardMaterial({ color: '#34D399', roughness: 0.45, metalness: 0.08 }));
    const count = Math.max(1, Math.min(3, Math.floor(Math.max(size.x, size.z) / 3)));
    for (let i = 0; i < count; i++) {
      const offset = count === 1 ? 0 : (i - (count - 1) * 0.5) * 2.8;
      const g = new THREE.Group();
      g.position.set(
        pos.x + (size.x > size.z ? offset : 0),
        pos.y + size.y * 0.5,
        pos.z + (size.z >= size.x ? offset : 0)
      );
      const trunk = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.08, 0.12, 1.0, 8)), trunkMat);
      trunk.position.y = 0.5;
      trunk.castShadow = true;
      g.add(trunk);
      const crown = new THREE.Mesh(this.track(new THREE.OctahedronGeometry(0.62, 1)), leafMat);
      crown.position.y = 1.32;
      crown.scale.set(1, 1.25, 1);
      crown.castShadow = true;
      g.add(crown);
      this.levelGroup.add(g);
    }
  }

  private createPlatformMesh(size: Vec3, accentHex: string): THREE.Group {
    const grp = new THREE.Group();
    const deck = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(size.x, size.y, size.z)),
      this.track(new THREE.MeshStandardMaterial({ color: '#F1F5F9', metalness: 0.35, roughness: 0.25 }))
    );
    deck.receiveShadow = true;
    deck.castShadow = true;
    grp.add(deck);

    const trim = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(size.x + 0.08, 0.1, size.z + 0.08)),
      this.track(new THREE.MeshBasicMaterial({ color: accentHex }))
    );
    trim.position.y = -size.y * 0.32;
    grp.add(trim);
    return grp;
  }

  private buildConstructionMonument(
    kind: LevelDefinition['sockets'][number]['structureKind'],
    colorHex: string,
    customSize?: Vec3
  ): THREE.Group {
    const g = new THREE.Group();
    const ivory = this.track(new THREE.MeshStandardMaterial({ color: '#F8FAFC', metalness: 0.25, roughness: 0.2 }));
    const glow = this.track(new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 1.3,
      roughness: 0.12,
    }));
    const glass = this.track(new THREE.MeshPhysicalMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.52,
      roughness: 0.1,
    }));

    if (kind === 'bridge_segment') {
      const sz = customSize ?? { x: 4.4, y: 0.44, z: 4.4 };
      const plank = new THREE.Mesh(this.track(new THREE.BoxGeometry(sz.x, sz.y, sz.z)), ivory);
      plank.receiveShadow = true;
      g.add(plank);
      const railL = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.14, 0.16, sz.z)), glow);
      railL.position.set(-sz.x * 0.47, sz.y * 0.5 + 0.06, 0);
      g.add(railL);
      const railR = railL.clone();
      railR.position.x = sz.x * 0.47;
      g.add(railR);
      return g;
    }

    if (kind === 'solar_spire') {
      const base = new THREE.Mesh(this.track(new THREE.CylinderGeometry(1.1, 1.45, 0.6, 6)), ivory);
      base.position.y = 0.3;
      g.add(base);
      const shaft = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.42, 0.95, 5.4, 6)), ivory);
      shaft.position.y = 3.2;
      shaft.castShadow = true;
      g.add(shaft);
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(this.track(new THREE.TorusGeometry(0.95 - i * 0.18, 0.06, 8, 24)), glow);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 2.0 + i * 1.45;
        g.add(ring);
      }
      const crown = new THREE.Mesh(this.track(new THREE.OctahedronGeometry(0.5, 0)), glow);
      crown.position.y = 6.5;
      g.add(crown);
      return g;
    }

    if (kind === 'hydro_dome') {
      const base = new THREE.Mesh(this.track(new THREE.CylinderGeometry(1.85, 2.0, 0.7, 16)), ivory);
      base.position.y = 0.35;
      g.add(base);
      const dome = new THREE.Mesh(this.track(new THREE.SphereGeometry(1.65, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2)), glass);
      dome.position.y = 0.65;
      g.add(dome);
      const ring = new THREE.Mesh(this.track(new THREE.TorusGeometry(1.75, 0.08, 10, 28)), glow);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.72;
      g.add(ring);
      const core = new THREE.Mesh(this.track(new THREE.OctahedronGeometry(0.58, 1)), glow);
      core.position.y = 1.45;
      g.add(core);
      return g;
    }

    // Chrono Tower / Power Pylon centerpiece
    const base = new THREE.Mesh(this.track(new THREE.BoxGeometry(2.4, 0.7, 2.4)), ivory);
    base.position.y = 0.35;
    g.add(base);
    const body = new THREE.Mesh(this.track(new THREE.BoxGeometry(1.5, 6.2, 1.5)), ivory);
    body.position.y = 3.8;
    body.castShadow = true;
    g.add(body);
    const glassBand = new THREE.Mesh(this.track(new THREE.BoxGeometry(1.62, 4.8, 0.42)), glow);
    glassBand.position.y = 3.9;
    g.add(glassBand);
    const halo = new THREE.Mesh(this.track(new THREE.TorusGeometry(1.25, 0.09, 12, 32)), glow);
    halo.position.y = 7.9;
    g.add(halo);
    this.decoSpinners.push({ obj: halo, speedX: 0, speedY: 1.1, speedZ: 0 });
    return g;
  }

  private buildExitPortal(pos: Vec3, accentHex: string): void {
    const grp = new THREE.Group();
    grp.position.set(pos.x, pos.y, pos.z);

    const plinth = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(1.75, 2.05, 0.16, 28)),
      this.track(new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.6, roughness: 0.25 }))
    );
    plinth.position.y = 0.08;
    plinth.receiveShadow = true;
    grp.add(plinth);

    const outerFrame = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(1.68, 0.16, 16, 40)),
      this.track(new THREE.MeshStandardMaterial({ color: '#F4F7FB', metalness: 0.45, roughness: 0.18 }))
    );
    outerFrame.position.y = 1.85;
    outerFrame.castShadow = true;
    grp.add(outerFrame);

    const innerRing = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(1.42, 0.055, 12, 36)),
      this.track(new THREE.MeshBasicMaterial({ color: accentHex }))
    );
    innerRing.position.y = 1.85;
    grp.add(innerRing);
    this.portalRing = innerRing;

    this.portalMat = this.track(createPortalMaterial(accentHex));
    const disc = new THREE.Mesh(this.track(new THREE.CircleGeometry(1.42, 36)), this.portalMat);
    disc.position.y = 1.85;
    grp.add(disc);

    this.levelGroup.add(grp);
  }

  private buildWires(level: LevelDefinition): void {
    const findPos = (id: string): Vec3 | null => {
      const p = level.plates.find((x) => x.id === id);
      if (p) return p.position;
      const s = level.switches.find((x) => x.id === id);
      if (s) return s.position;
      const d = level.doors.find((x) => x.id === id);
      if (d) return { x: d.position.x, y: Math.max(0, d.position.y - d.size.y * 0.5), z: d.position.z };
      const b = level.barriers.find((x) => x.id === id);
      if (b) return { x: b.position.x, y: Math.max(0, b.position.y - b.size.y * 0.5), z: b.position.z };
      const br = level.bridges.find((x) => x.id === id);
      if (br) return { x: br.position.x, y: br.position.y + br.size.y * 0.5, z: br.position.z };
      const r = level.receivers.find((x) => x.id === id);
      if (r) return r.position;
      const sk = level.sockets.find((x) => x.id === id);
      if (sk) return sk.position;
      const gen = level.generators.find((x) => x.id === id);
      if (gen) return gen.position;
      const pr = level.processors.find((x) => x.id === id);
      if (pr) return pr.position;
      const tp = level.teleporters.find((x) => x.id === id);
      if (tp) return tp.position;
      const mp = level.movingPlatforms.find((x) => x.id === id);
      if (mp) return mp.start;
      const gz = (level.gravityZones ?? []).find((x) => x.id === id);
      if (gz) return { x: gz.position.x, y: gz.position.y - gz.size.y * 0.5, z: gz.position.z };
      const brx = (level.beamReceivers ?? []).find((x) => x.id === id);
      if (brx) return brx.position;
      const mir = (level.mirrors ?? []).find((x) => x.id === id);
      if (mir) return mir.position;
      const pb = (level.phaseBlocks ?? []).find((x) => x.id === id);
      if (pb) return pb.position;
      const rc = (level.reconstructions ?? []).find((x) => x.id === id);
      if (rc) return rc.position;
      const tl = (level.temporalLocks ?? []).find((x) => x.id === id);
      if (tl) return tl.position;
      const tb = (level.transformingBlocks ?? []).find((x) => x.id === id);
      if (tb && tb.states[0]) return tb.states[0].position;
      if (level.exit.id === id) return level.exit.position;
      return null;
    };

    for (const w of level.wires) {
      const a = findPos(w.fromId);
      const b = findPos(w.toId);
      if (!a || !b) continue;
      // Right-angle architectural conduit route (a -> mid -> b)
      const y = Math.min(a.y, b.y) + 0.04;
      const col = new THREE.Color(w.color ?? this.currentTheme.accentHex);
      const mat = this.track(new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.25,
      }));
      const pts = [
        new THREE.Vector3(a.x, y, a.z),
        new THREE.Vector3(a.x, y, (a.z + b.z) * 0.5),
        new THREE.Vector3(b.x, y, (a.z + b.z) * 0.5),
        new THREE.Vector3(b.x, Math.max(y, b.y + 0.04), b.z),
      ];
      for (let i = 0; i < pts.length - 1; i++) {
        const s = pts[i];
        const e = pts[i + 1];
        const len = s.distanceTo(e);
        if (len < 0.05) continue;
        const seg = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.11, 0.03, len)), mat);
        seg.position.copy(s).lerp(e, 0.5);
        seg.lookAt(e);
        this.levelGroup.add(seg);
      }
      this.wireVisuals.push({ fromId: w.fromId, mat, color: col });
    }
  }

  private createDynamicItemMesh(kind: DynamicItemKind): THREE.Group {
    const grp = new THREE.Group();
    if (kind === 'crate') {
      const core = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(0.82, 0.82, 0.82)),
        this.track(new THREE.MeshStandardMaterial({ color: '#E2E8F0', metalness: 0.22, roughness: 0.35 }))
      );
      core.castShadow = true;
      core.receiveShadow = true;
      grp.add(core);
      const band = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(0.86, 0.16, 0.86)),
        this.track(new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.65, roughness: 0.3 }))
      );
      grp.add(band);
      const strip = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(0.88, 0.05, 0.88)),
        this.track(new THREE.MeshBasicMaterial({ color: '#22D3EE' }))
      );
      grp.add(strip);
      return grp;
    }

    if (kind === 'energy_cell') {
      const capMat = this.track(
        new THREE.MeshStandardMaterial({ color: '#292524', metalness: 0.82, roughness: 0.22 })
      );
      const topCap = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.32, 0.34, 0.14, 16)), capMat);
      topCap.position.y = 0.34;
      grp.add(topCap);
      const botCap = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.34, 0.32, 0.14, 16)), capMat);
      botCap.position.y = -0.34;
      grp.add(botCap);
      const cellCore = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.24, 0.24, 0.56, 16)),
        this.track(
          new THREE.MeshStandardMaterial({
            color: '#FDBA74',
            emissive: '#F97316',
            emissiveIntensity: 2.3,
            roughness: 0.12,
          })
        )
      );
      cellCore.castShadow = true;
      grp.add(cellCore);
      const band = new THREE.Mesh(
        this.track(new THREE.TorusGeometry(0.36, 0.04, 8, 24)),
        this.track(new THREE.MeshBasicMaterial({ color: '#FBBF24' }))
      );
      band.rotation.x = Math.PI / 2;
      grp.add(band);
      return grp;
    }

    if (kind === 'memory_fragment') {
      const shard = new THREE.Mesh(
        this.track(new THREE.OctahedronGeometry(0.38, 0)),
        this.track(
          new THREE.MeshStandardMaterial({
            color: '#99F6E4',
            emissive: '#10B981',
            emissiveIntensity: 2.2,
            roughness: 0.08,
            metalness: 0.45,
          })
        )
      );
      shard.scale.set(0.85, 1.32, 0.85);
      shard.castShadow = true;
      grp.add(shard);
      const halo = new THREE.Mesh(
        this.track(new THREE.TorusGeometry(0.46, 0.032, 8, 28)),
        this.track(new THREE.MeshBasicMaterial({ color: '#2DD4BF' }))
      );
      halo.rotation.set(0.6, 0.4, 0);
      grp.add(halo);
      return grp;
    }

    if (kind === 'raw_material') {
      const body = new THREE.Mesh(
        this.track(new THREE.DodecahedronGeometry(0.45, 0)),
        this.track(new THREE.MeshStandardMaterial({
          color: '#94A3B8',
          emissive: '#38BDF8',
          emissiveIntensity: 0.35,
          metalness: 0.55,
          roughness: 0.28,
        }))
      );
      body.castShadow = true;
      grp.add(body);
      return grp;
    }

    const isRefined = kind === 'refined_core';
    const glowHex = isRefined ? '#FBBF24' : '#22D3EE';
    const frame = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(0.8, 0.8, 0.8)),
      this.track(new THREE.MeshPhysicalMaterial({
        color: isRefined ? '#FEF3C7' : '#E0F2FE',
        transparent: true,
        opacity: 0.42,
        roughness: 0.08,
        metalness: 0.2,
      }))
    );
    frame.castShadow = true;
    grp.add(frame);
    const edges = new THREE.LineSegments(
      this.track(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.82, 0.82, 0.82))),
      this.track(new THREE.LineBasicMaterial({ color: glowHex }))
    );
    grp.add(edges);
    const gem = new THREE.Mesh(
      this.track(new THREE.OctahedronGeometry(0.29, 0)),
      this.track(new THREE.MeshStandardMaterial({
        color: glowHex,
        emissive: glowHex,
        emissiveIntensity: 2.0,
        roughness: 0.1,
      }))
    );
    grp.add(gem);
    return grp;
  }

  /**
   * Builds rich, distinct environmental architectural silhouettes per world
   * so none of the 5 worlds ever feels like an empty box.
   */
  private buildWorldEnvironmentDecor(worldId: WorldThemeId, theme: WorldTheme): void {
    const softMat = this.track(new THREE.MeshStandardMaterial({
      color: theme.wallBase,
      metalness: 0.15,
      roughness: 0.45,
    }));
    const accentMat = this.track(new THREE.MeshBasicMaterial({
      color: theme.accentHex,
      transparent: true,
      opacity: 0.42,
    }));

    if (worldId === 'vault') {
      // Distant tiered porcelain museum towers & floating overhead skylight rings
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const r = 42 + (i % 3) * 10;
        const h = 24 + (i % 4) * 10;
        const col = new THREE.Mesh(this.track(new THREE.BoxGeometry(6, h, 6)), softMat);
        col.position.set(Math.cos(a) * r, h * 0.25 - 12, Math.sin(a) * r);
        this.decoGroup.add(col);
      }
      const halo = new THREE.Mesh(this.track(new THREE.TorusGeometry(20, 0.22, 10, 64)), accentMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 18;
      this.decoGroup.add(halo);
      this.decoSpinners.push({ obj: halo, speedX: 0, speedY: 0, speedZ: 0.08 });
    } else if (worldId === 'sky') {
      // Drifting sunlit pastel cloud banks + distant floating islands & golden rings
      const cloudMat = this.track(new THREE.MeshStandardMaterial({
        color: '#FFFDF9',
        roughness: 0.92,
        metalness: 0,
      }));
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2 + (i % 3) * 0.3;
        const r = 24 + (i % 5) * 13;
        const c = new THREE.Group();
        const s = 3.2 + (i % 4) * 1.8;
        c.position.set(Math.cos(a) * r, -9 - (i % 4) * 3.5, Math.sin(a) * r);
        const p1 = new THREE.Mesh(this.track(new THREE.SphereGeometry(s, 10, 8)), cloudMat);
        p1.scale.set(1.6, 0.55, 1.2);
        c.add(p1);
        const p2 = new THREE.Mesh(this.track(new THREE.SphereGeometry(s * 0.72, 10, 8)), cloudMat);
        p2.position.set(s * 0.9, 0.3, 0.2);
        p2.scale.set(1.3, 0.5, 1.0);
        c.add(p2);
        this.decoGroup.add(c);
        this.decoSpinners.push({ obj: c, speedX: 0, speedY: 0, speedZ: 0, bobAmp: 0.65, baseY: c.position.y });
      }
      // Rotating golden wind ring monuments
      const goldMat = this.track(new THREE.MeshStandardMaterial({ color: '#FBBF24', metalness: 0.75, roughness: 0.2 }));
      for (const side of [-1, 1]) {
        const ring = new THREE.Mesh(this.track(new THREE.TorusGeometry(6.5, 0.26, 12, 36)), goldMat);
        ring.position.set(side * 28, 7, -14);
        ring.rotation.y = side * 0.4;
        this.decoGroup.add(ring);
        this.decoSpinners.push({ obj: ring, speedX: 0, speedY: 0.18 * side, speedZ: 0.1 });
      }
    } else if (worldId === 'factory') {
      // Sleek industrial spinning gear-rings & distant illuminated factory monoliths
      const steelMat = this.track(new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.65, roughness: 0.35 }));
      for (let i = 0; i < 3; i++) {
        const gear = new THREE.Mesh(this.track(new THREE.TorusGeometry(11 + i * 5, 0.35, 8, 24)), steelMat);
        gear.position.set((i - 1) * 26, 8 + i * 2, -34);
        this.decoGroup.add(gear);
        this.decoSpinners.push({ obj: gear, speedX: 0, speedY: 0, speedZ: (i % 2 === 0 ? 1 : -1) * 0.14 });
      }
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const tower = new THREE.Mesh(this.track(new THREE.BoxGeometry(5, 36, 5)), steelMat);
        tower.position.set(Math.cos(a) * 46, 2, Math.sin(a) * 46);
        this.decoGroup.add(tower);
      }
    } else if (worldId === 'city') {
      // Distant floating emerald eco-citadel skyline spires
      const glassMat = this.track(new THREE.MeshStandardMaterial({ color: '#BAE6FD', metalness: 0.4, roughness: 0.15 }));
      const emMat = this.track(new THREE.MeshStandardMaterial({ color: '#34D399', roughness: 0.5 }));
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const r = 38 + (i % 3) * 14;
        const h = 14 + (i % 5) * 7;
        const base = new THREE.Mesh(this.track(new THREE.CylinderGeometry(4.5, 1.8, 3, 6)), emMat);
        base.position.set(Math.cos(a) * r, -6 + (i % 3) * 3, Math.sin(a) * r);
        this.decoGroup.add(base);
        const spire = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.9, 2.2, h, 6)), i % 2 === 0 ? softMat : glassMat);
        spire.position.set(Math.cos(a) * r, base.position.y + h * 0.5 + 1.2, Math.sin(a) * r);
        this.decoGroup.add(spire);
      }
    } else if (worldId === 'void') {
      // Colossal orbiting monochrome & gold Chrono Rings in cosmic starfield
      const goldMat = this.track(new THREE.MeshBasicMaterial({ color: '#FBBF24', transparent: true, opacity: 0.55 }));
      const lavMat = this.track(new THREE.MeshBasicMaterial({ color: '#C4B5FD', transparent: true, opacity: 0.45 }));
      const ivoryMat = this.track(new THREE.MeshStandardMaterial({ color: '#F4F7FB', metalness: 0.25, roughness: 0.2 }));
      const obsMat = this.track(new THREE.MeshStandardMaterial({ color: '#080C18', metalness: 0.7, roughness: 0.2 }));

      const r1 = new THREE.Mesh(this.track(new THREE.TorusGeometry(34, 0.22, 12, 96)), goldMat);
      r1.rotation.set(0.35, 0.2, 0);
      this.decoGroup.add(r1);
      this.decoSpinners.push({ obj: r1, speedX: 0.03, speedY: 0.06, speedZ: 0.02 });

      const r2 = new THREE.Mesh(this.track(new THREE.TorusGeometry(42, 0.18, 12, 96)), lavMat);
      r2.rotation.set(-0.45, 0.5, 0.2);
      this.decoGroup.add(r2);
      this.decoSpinners.push({ obj: r2, speedX: -0.02, speedY: -0.05, speedZ: 0.03 });

      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const rad = 28 + (i % 4) * 9;
        const slab = new THREE.Mesh(
          this.track(new THREE.BoxGeometry(1.6, 8 + (i % 4) * 5, 1.6)),
          i % 2 === 0 ? ivoryMat : obsMat
        );
        slab.position.set(Math.cos(a) * rad, (i % 5) * 4 - 6, Math.sin(a) * rad);
        this.decoGroup.add(slab);
        this.decoSpinners.push({ obj: slab, speedX: 0, speedY: 0.08 * (i % 2 ? 1 : -1), speedZ: 0, bobAmp: 0.9, baseY: slab.position.y });
      }
    } else if (worldId === 'mirror') {
      // World 06: Instanced glacier-glass prism spires (single draw call) + twin halo rings
      const spireGeo = this.track(new THREE.OctahedronGeometry(2.2, 0));
      const spireMat = this.track(
        new THREE.MeshStandardMaterial({
          color: '#BAE6FD',
          metalness: 0.55,
          roughness: 0.12,
          transparent: true,
          opacity: 0.78,
        })
      );
      const count = 20;
      const inst = new THREE.InstancedMesh(spireGeo, spireMat, count);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const rad = 32 + (i % 3) * 11;
        dummy.position.set(Math.cos(a) * rad, (i % 4) * 4 - 4, Math.sin(a) * rad);
        dummy.scale.set(0.8 + (i % 3) * 0.25, 3.2 + (i % 4) * 1.4, 0.8 + (i % 3) * 0.25);
        dummy.rotation.y = a;
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      this.decoGroup.add(inst);

      const prismRing = new THREE.Mesh(
        this.track(new THREE.TorusGeometry(30, 0.18, 12, 84)),
        this.track(new THREE.MeshBasicMaterial({ color: '#38BDF8', transparent: true, opacity: 0.5 }))
      );
      prismRing.rotation.x = Math.PI / 2 - 0.16;
      prismRing.position.y = 14;
      this.decoGroup.add(prismRing);
      this.decoSpinners.push({ obj: prismRing, speedX: 0.02, speedY: 0.05, speedZ: 0.03 });
    } else if (worldId === 'foundry') {
      // World 07: Instanced obsidian bronze foundry monoliths + rotating golden astrolabe rings
      const colGeo = this.track(new THREE.BoxGeometry(2.2, 18, 2.2));
      const colMat = this.track(
        new THREE.MeshStandardMaterial({ color: '#1F2433', metalness: 0.72, roughness: 0.28 })
      );
      const count = 18;
      const inst = new THREE.InstancedMesh(colGeo, colMat, count);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const rad = 36 + (i % 2) * 10;
        dummy.position.set(Math.cos(a) * rad, -2 + (i % 3) * 3, Math.sin(a) * rad);
        dummy.scale.set(1, 0.75 + (i % 4) * 0.35, 1);
        dummy.rotation.y = a + 0.3;
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      this.decoGroup.add(inst);

      const amberMat = this.track(new THREE.MeshBasicMaterial({ color: '#F59E0B', transparent: true, opacity: 0.55 }));
      const cyanMat = this.track(new THREE.MeshBasicMaterial({ color: '#22D3EE', transparent: true, opacity: 0.42 }));
      const astro1 = new THREE.Mesh(this.track(new THREE.TorusGeometry(35, 0.28, 12, 96)), amberMat);
      astro1.rotation.set(0.42, 0.1, 0.2);
      this.decoGroup.add(astro1);
      this.decoSpinners.push({ obj: astro1, speedX: 0.02, speedY: 0.07, speedZ: -0.02 });

      const astro2 = new THREE.Mesh(this.track(new THREE.TorusGeometry(27, 0.16, 10, 72)), cyanMat);
      astro2.position.y = 11;
      astro2.rotation.set(Math.PI / 2 + 0.25, 0, 0);
      this.decoGroup.add(astro2);
      this.decoSpinners.push({ obj: astro2, speedX: -0.03, speedY: -0.06, speedZ: 0.04 });
      return;
    }

    // Chapter II world backdrops (Worlds VI–X)
    buildChapterTwoWorldDecor(
      worldId,
      theme,
      this.decoGroup,
      (res) => this.track(res),
      this.decoSpinners,
      this.settings.graphicsPreset === 'low' || this.settings.graphicsPreset === 'medium'
    );
  }

  public triggerAVEffect(ev: SimulationAudioVisualEvent): void {
    const pos = ev.position ?? { x: 0, y: 1, z: 0 };
    switch (ev.type) {
      case 'reset_start':
        this.effects.triggerResetWave(pos, this.equipped.resetEffectId);
        break;
      case 'materialize':
        this.effects.spawnRingMaterialize(pos, this.currentTheme.accentHex, this.equipped.materializeId);
        break;
      case 'jump':
        this.effects.spawnBurst(pos, this.currentTheme.accentHex, 7, 1.5, 0.6, 0.35);
        break;
      case 'land':
        this.effects.spawnBurst(pos, '#E2E8F0', 9, 2.0, 0.4, 0.32);
        break;
      case 'plate_on':
        this.effects.spawnBurst({ x: pos.x, y: pos.y + 0.2, z: pos.z }, this.currentTheme.accentHex, 10, 1.9, 1.4, 0.45);
        break;
      case 'switch_on':
        this.effects.spawnBurst({ x: pos.x, y: pos.y + 1.4, z: pos.z }, '#F472B6', 14, 2.2, 1.5, 0.5);
        break;
      case 'teleport':
        this.effects.spawnRingMaterialize(pos, '#8B5CF6', 'mat_burst');
        break;
      case 'socket_insert':
      case 'machine_done':
        this.effects.spawnBurst({ x: pos.x, y: pos.y + 0.8, z: pos.z }, '#FBBF24', 20, 2.8, 2.5, 0.7);
        break;
      case 'structure_built':
        this.effects.spawnBurst({ x: pos.x, y: pos.y + 1.4, z: pos.z }, '#34D399', 36, 4.2, 4.0, 1.0);
        break;
      case 'exit_unlock':
        this.effects.spawnBurst({ x: pos.x, y: pos.y + 1.8, z: pos.z }, this.currentTheme.accentHex, 30, 3.6, 2.4, 0.9);
        break;
      case 'level_complete':
        this.effects.spawnBurst({ x: pos.x, y: pos.y + 1.8, z: pos.z }, '#FBBF24', 52, 5.2, 3.8, 1.2);
        break;
      case 'conflict':
        this.effects.spawnBurst({ x: pos.x, y: pos.y + 1.2, z: pos.z }, '#FB7185', 14, 2.2, 1.6, 0.5);
        break;
      case 'gravity_shift':
        this.effects.spawnRingMaterialize(pos, '#A855F7', 'mat_ring');
        break;
      case 'cell_insert':
        this.effects.spawnBurst({ x: pos.x, y: pos.y + 0.9, z: pos.z }, '#F97316', 24, 3.2, 2.6, 0.72);
        break;
      case 'mirror_rotate':
        this.effects.spawnBurst({ x: pos.x, y: pos.y + 1.0, z: pos.z }, '#06B6D4', 12, 2.0, 1.2, 0.4);
        break;
      case 'beam_activate':
        this.effects.spawnBurst({ x: pos.x, y: pos.y + 1.0, z: pos.z }, '#EC4899', 22, 3.0, 2.0, 0.65);
        break;
      case 'phase_shift':
        this.effects.spawnBurst({ x: pos.x, y: pos.y + 0.6, z: pos.z }, '#22D3EE', 10, 2.0, 1.0, 0.35);
        break;
      case 'memory_collect':
        this.effects.spawnBurst({ x: pos.x, y: pos.y + 0.9, z: pos.z }, '#10B981', 28, 3.4, 3.0, 0.85);
        break;
      case 'reconstruct_on':
        this.effects.spawnBurst({ x: pos.x, y: pos.y + 0.8, z: pos.z }, '#2DD4BF', 26, 3.6, 2.5, 0.78);
        break;
      case 'temporal_lock_on':
        this.effects.spawnRingMaterialize(pos, '#FDE68A', 'mat_burst');
        break;
      case 'reality_transform':
        this.effects.spawnBurst({ x: pos.x, y: pos.y + 0.4, z: pos.z }, '#F59E0B', 14, 2.4, 1.4, 0.45);
        break;
    }
  }

  public syncFromSimulation(sim: WorldSimulation, dt: number, isScrubPreview = false): void {
    this.elapsed += Math.max(0, dt);

    if (this.skyMat) {
      this.skyMat.uniforms.uTime.value = this.elapsed;
    }

    // Background animated silhouettes
    if (!this.settings.reducedMotion) {
      for (const s of this.decoSpinners) {
        s.obj.rotation.x += s.speedX * dt;
        s.obj.rotation.y += s.speedY * dt;
        s.obj.rotation.z += s.speedZ * dt;
        if (s.bobAmp && s.baseY !== undefined) {
          s.obj.position.y = s.baseY + Math.sin(this.elapsed * 0.9 + s.obj.position.x * 0.2) * s.bobAmp;
        }
      }
    }

    // Pressure plates
    for (const [id, st] of sim.plates) {
      const v = this.plateVisuals.get(id);
      if (!v) continue;
      v.pad.position.y = 0.095 - st.depression * 0.055;
      v.padMat.emissiveIntensity = st.pressed ? 1.55 : 0.18;
      v.ringMat.opacity = st.pressed ? 1.0 : 0.35;
    }

    // Switches
    for (const def of sim.level.switches) {
      const st = sim.switches.get(def.id);
      const v = this.switchVisuals.get(def.id);
      if (!st || !v) continue;
      v.orb.rotation.y = this.elapsed * (st.active ? 3.2 : 0.9);
      v.orb.position.y = 1.42 + Math.sin(this.elapsed * 3.0) * 0.05;
      v.orbMat.emissiveIntensity = st.active ? 2.2 : 0.32;
      v.ring.rotation.x = this.elapsed * (st.active ? 2.4 : 0.6);
      v.ring.rotation.y = this.elapsed * 1.1;
      if (v.timerBar && def.kind === 'timed') {
        const total = Math.max(1, (def.durationSeconds ?? 6) * 60);
        const frac = st.active ? Math.max(0.01, st.remainingTicks / total) : 0.001;
        v.timerBar.scale.x = frac;
        v.timerBar.visible = st.active;
      }
    }

    // Doors
    for (const [id, st] of sim.doors) {
      const v = this.doorVisuals.get(id);
      if (!v) continue;
      const offset = v.halfWidth * 0.5 + st.progress * (v.halfWidth * 0.92);
      v.leftLeaf.position.x = -offset;
      v.rightLeaf.position.x = offset;
      v.statusMat.emissive.set(st.open ? '#34D399' : '#F472B6');
      v.statusMat.color.set(st.open ? '#34D399' : '#F472B6');
      v.statusMat.emissiveIntensity = st.open ? 1.8 : 0.55;
    }

    // Moving platforms
    for (const [id, st] of sim.movingPlatforms) {
      const grp = this.movingVisuals.get(id);
      if (grp) grp.position.set(st.position.x, st.position.y, st.position.z);
    }

    // Elevators
    for (const [id, st] of sim.elevators) {
      const grp = this.elevatorVisuals.get(id);
      if (grp) grp.position.set(st.position.x, st.position.y, st.position.z);
    }

    // Rotating platforms
    for (const [id, st] of sim.rotatingPlatforms) {
      const grp = this.rotatingVisuals.get(id);
      if (grp) grp.rotation.y = st.angle;
    }

    // Light bridges
    for (const [id, st] of sim.bridges) {
      const v = this.bridgeVisuals.get(id);
      if (!v) continue;
      v.mesh.visible = st.progress > 0.02;
      v.mesh.scale.z = Math.max(0.02, st.progress);
      v.mat.opacity = 0.25 + st.progress * 0.56;
    }

    // Scroll conveyor chevron UVs
    if (!isScrubPreview) {
      for (const ct of this.conveyorTextures) {
        const sign = ct.dirX >= 0 ? -1 : 1;
        ct.tex.offset.x = (ct.tex.offset.x + sign * ct.speed * dt * 0.42) % 1;
      }
    }

    // Teleporters
    for (const [id, v] of this.teleporterVisuals) {
      const def = sim.level.teleporters.find((t) => t.id === id);
      const active =
        !def?.condition || evaluateCondition(def.condition, (sig) => sim.getSignal(sig));
      v.ring1.position.y = 0.25 + ((this.elapsed * 0.9) % 1.4);
      v.ring2.position.y = 0.25 + (((this.elapsed * 0.9) + 0.7) % 1.4);
      v.mat.opacity = active ? 0.78 : 0.18;
    }

    // Energy receivers
    for (const [id, st] of sim.receivers) {
      const v = this.receiverVisuals.get(id);
      if (!v) continue;
      v.ringMat.opacity = st.active ? 1.0 : 0.32;
      v.halo.scale.setScalar(st.active ? 1.15 + Math.sin(this.elapsed * 5) * 0.06 : 1.0);
    }

    // Energy barriers
    for (const [id, st] of sim.barriers) {
      const v = this.barrierVisuals.get(id);
      if (!v) continue;
      v.mesh.visible = st.opacity > 0.02;
      v.mat.uniforms.uTime.value = this.elapsed;
      v.mat.uniforms.uOpacity.value = st.opacity;
    }

    // Generators
    for (const [id, st] of sim.generators) {
      const v = this.generatorVisuals.get(id);
      if (!v) continue;
      v.orb.rotation.y = this.elapsed * (st.active ? 2.8 : 0.4);
      v.mat.emissiveIntensity = st.active ? 1.8 : 0.2;
    }

    // Processor machines
    for (const def of sim.level.processors) {
      const st = sim.processors.get(def.id);
      const v = this.processorVisuals.get(def.id);
      if (!st || !v) continue;
      if (st.processing && st.powered) {
        v.ring.rotation.x += dt * 5.0;
      }
      v.lightMat.emissiveIntensity = st.powered ? (st.processing ? 2.4 : 1.1) : 0.15;
      const needed = Math.max(10, def.processSeconds * 60);
      v.bar.visible = st.processing;
      v.bar.scale.x = Math.max(0.02, st.progressTicks / needed);
    }

    // Construction sockets & rising monuments
    for (const [id, st] of sim.sockets) {
      const v = this.socketVisuals.get(id);
      if (!v) continue;
      v.padMat.opacity = st.built ? 1.0 : 0.48 + Math.sin(this.elapsed * 3) * 0.18;
      v.structure.visible = st.built && st.buildProgress > 0.01;
      if (st.built) {
        const eased = 1 - Math.pow(1 - st.buildProgress, 3);
        if (v.isBridge) v.structure.scale.set(1, 1, Math.max(0.02, eased));
        else v.structure.scale.set(1, Math.max(0.02, eased), 1);
      }
    }

    // Dynamic items (sync runtime-spawned items cleanly too!)
    const activeItemIds = new Set<string>();
    for (const [id, st] of sim.items) {
      activeItemIds.add(id);
      let mesh = this.itemVisuals.get(id);
      if (!mesh) {
        mesh = this.createDynamicItemMesh(st.kind);
        this.levelGroup.add(mesh);
        this.itemVisuals.set(id, mesh);
      }
      mesh.visible = st.visible;
      if (st.visible) {
        const bob = st.lockedInId ? Math.sin(this.elapsed * 3.5) * 0.08 : 0;
        mesh.position.set(st.position.x, st.position.y + bob, st.position.z);
        mesh.rotation.y = st.lockedInId ? this.elapsed * 1.4 : st.rotationY;
      }
    }
    for (const [id, mesh] of this.itemVisuals) {
      if (!activeItemIds.has(id)) {
        this.levelGroup.remove(mesh);
        this.itemVisuals.delete(id);
      }
    }

    // Chapter II mechanics sync (gravity fields, live beams, mirrors, phase states, reconstructions, clues, locks, transforms)
    this.ch2Visuals.sync(sim, this.elapsed, isScrubPreview ? 0 : Math.max(0, dt));

    // Floor wire glows
    for (const w of this.wireVisuals) {
      const on = sim.getSignal(w.fromId);
      w.mat.opacity = on ? 0.92 : 0.22;
    }

    // Exit portal shader
    if (this.portalMat) {
      this.portalMat.uniforms.uTime.value = this.elapsed;
      const cur = this.portalMat.uniforms.uUnlocked.value as number;
      const target = sim.exitUnlocked ? 1 : 0;
      this.portalMat.uniforms.uUnlocked.value = isScrubPreview ? target : cur + (target - cur) * Math.min(1, dt * 6);
    }
    if (this.portalRing) {
      this.portalRing.rotation.z += dt * (sim.exitUnlocked ? 1.8 : 0.25);
    }

    // Live player robot
    if (this.playerRig) {
      animateRobotRig(
        this.playerRig,
        sim.player,
        this.elapsed,
        isScrubPreview ? 0 : dt,
        1
      );
      // Special animated Eternal Echo skin shimmer (exclusive Chapter II completion reward)
      if (this.equipped.skinId === 'skin_eternal_echo' && this.playerRig.skinMats && !this.settings.reducedMotion) {
        const hue = (0.12 + Math.sin(this.elapsed * 0.9) * 0.35 + 1) % 1;
        this.playerRig.skinMats.coreGlow.emissive.setHSL(hue, 0.92, 0.62);
        this.playerRig.skinMats.visorGlow.emissive.setHSL((hue + 0.45) % 1, 0.92, 0.65);
      }
    }

    // Kinematic holographic Afterimages
    const seenGhosts = new Set<string>();
    for (const [id, actor] of sim.afterimages) {
      seenGhosts.add(id);
      let vis = this.afterimageVisuals.get(id);
      if (!vis) {
        const rig = createAfterimageRobotRig({
          order: actor.order,
          name: actor.name,
          color: actor.color,
          shape: actor.shape,
          opacity: this.settings.afterimageOpacity,
          showShape: this.settings.colorIndependentIndicators,
        });
        this.levelGroup.add(rig.root);
        vis = {
          rig,
          color: actor.color,
          name: actor.name,
          order: actor.order,
          showShape: this.settings.colorIndependentIndicators,
          lastPos: new THREE.Vector3(actor.position.x, actor.position.y, actor.position.z),
        };
        this.afterimageVisuals.set(id, vis);
      } else if (
        vis.color !== actor.color ||
        vis.name !== actor.name ||
        vis.order !== actor.order ||
        vis.showShape !== this.settings.colorIndependentIndicators
      ) {
        refreshAfterimageBadge(
          vis.rig,
          actor.order,
          actor.name,
          actor.color,
          actor.shape,
          this.settings.colorIndependentIndicators
        );
        vis.color = actor.color;
        vis.name = actor.name;
        vis.order = actor.order;
        vis.showShape = this.settings.colorIndependentIndicators;
      }

      animateRobotRig(
        vis.rig,
        actor,
        this.elapsed,
        isScrubPreview ? 0 : dt,
        this.settings.afterimageOpacity
      );

      // Emit temporal trail particles behind moving Afterimages
      if (!isScrubPreview && actor.visible && !actor.standby) {
        const moved = Math.hypot(
          actor.position.x - vis.lastPos.x,
          actor.position.z - vis.lastPos.z
        );
        if (moved > 0.03) {
          this.effects.spawnTrailMote(actor.position, actor.color, this.equipped.trailId, this.elapsed);
        }
        vis.lastPos.set(actor.position.x, actor.position.y, actor.position.z);
      }
    }

    for (const [id, vis] of this.afterimageVisuals) {
      if (!seenGhosts.has(id)) {
        this.levelGroup.remove(vis.rig.root);
        vis.rig.dispose();
        this.afterimageVisuals.delete(id);
      }
    }

    this.effects.update(Math.max(0, dt), this.elapsed);
  }

  public render(): void {
    if (this.composer && this.settings.postProcessing && !this.settings.reducedFlashing) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();
    this.composer?.dispose();
    this.composer = null;
    this.bloomPass = null;
    this.clearLevelScene();
    if (this.skyMesh) {
      this.scene.remove(this.skyMesh);
      this.skyMesh.geometry.dispose();
      this.skyMat?.dispose();
    }
    this.effects.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
