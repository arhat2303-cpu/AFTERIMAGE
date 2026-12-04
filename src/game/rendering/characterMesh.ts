import * as THREE from 'three';
import type { RobotSkinPalette } from '@/data/cosmetics';
import type { PatternShape } from '@/game/core/constants';
import { createAfterimageMaterial } from './shaders';
import { createAfterimageBadgeTexture } from './textures';

export interface RobotRig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  leftForearm: THREE.Group;
  rightArm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  leftShin: THREE.Group;
  rightLeg: THREE.Group;
  rightShin: THREE.Group;
  coreMesh: THREE.Mesh;
  groundRing: THREE.Mesh;
  holoMaterial?: THREE.ShaderMaterial;
  badgeSprite?: THREE.Sprite;
  badgeTexture?: THREE.CanvasTexture;
  isAfterimage: boolean;
  skinMats?: {
    body: THREE.MeshStandardMaterial;
    secondary: THREE.MeshStandardMaterial;
    joints: THREE.MeshStandardMaterial;
    visorBg: THREE.MeshStandardMaterial;
    visorGlow: THREE.MeshStandardMaterial;
    coreGlow: THREE.MeshStandardMaterial;
  };
  dispose: () => void;
}

// Shared reusable geometries so spawning 24+ Afterimages creates zero geometry bloat!
let sharedGeo: {
  pelvis: THREE.CylinderGeometry;
  torsoMain: THREE.CapsuleGeometry;
  chestPlate: THREE.BoxGeometry;
  backpack: THREE.BoxGeometry;
  packLight: THREE.BoxGeometry;
  coreRing: THREE.TorusGeometry;
  coreOrb: THREE.SphereGeometry;
  neck: THREE.CylinderGeometry;
  helmet: THREE.SphereGeometry;
  helmetFin: THREE.BoxGeometry;
  visorHousing: THREE.BoxGeometry;
  visorStrip: THREE.BoxGeometry;
  visorPip: THREE.SphereGeometry;
  jointOrb: THREE.SphereGeometry;
  upperArm: THREE.CapsuleGeometry;
  forearm: THREE.CapsuleGeometry;
  hand: THREE.SphereGeometry;
  thigh: THREE.CapsuleGeometry;
  shin: THREE.CapsuleGeometry;
  boot: THREE.BoxGeometry;
  bootSole: THREE.BoxGeometry;
  groundRing: THREE.RingGeometry;
} | null = null;

function getSharedGeo() {
  if (sharedGeo) return sharedGeo;
  sharedGeo = {
    pelvis: new THREE.CylinderGeometry(0.19, 0.16, 0.16, 16),
    torsoMain: new THREE.CapsuleGeometry(0.22, 0.24, 8, 16),
    chestPlate: new THREE.BoxGeometry(0.38, 0.34, 0.26),
    backpack: new THREE.BoxGeometry(0.28, 0.34, 0.14),
    packLight: new THREE.BoxGeometry(0.05, 0.22, 0.03),
    coreRing: new THREE.TorusGeometry(0.088, 0.018, 10, 24),
    coreOrb: new THREE.SphereGeometry(0.068, 14, 14),
    neck: new THREE.CylinderGeometry(0.08, 0.095, 0.1, 12),
    helmet: new THREE.SphereGeometry(0.24, 22, 18),
    helmetFin: new THREE.BoxGeometry(0.035, 0.1, 0.26),
    visorHousing: new THREE.BoxGeometry(0.36, 0.15, 0.14),
    visorStrip: new THREE.BoxGeometry(0.3, 0.048, 0.03),
    visorPip: new THREE.SphereGeometry(0.022, 8, 8),
    jointOrb: new THREE.SphereGeometry(0.068, 10, 10),
    upperArm: new THREE.CapsuleGeometry(0.056, 0.19, 6, 10),
    forearm: new THREE.CapsuleGeometry(0.048, 0.19, 6, 10),
    hand: new THREE.SphereGeometry(0.054, 10, 10),
    thigh: new THREE.CapsuleGeometry(0.074, 0.24, 6, 12),
    shin: new THREE.CapsuleGeometry(0.062, 0.26, 6, 12),
    boot: new THREE.BoxGeometry(0.14, 0.1, 0.25),
    bootSole: new THREE.BoxGeometry(0.15, 0.028, 0.26),
    groundRing: new THREE.RingGeometry(0.36, 0.46, 28),
  };
  return sharedGeo;
}

export function createPlayerRobotRig(skin: RobotSkinPalette): RobotRig {
  const g = getSharedGeo();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: skin.body,
    metalness: skin.metalness,
    roughness: skin.roughness,
  });
  const secMat = new THREE.MeshStandardMaterial({
    color: skin.secondary,
    metalness: Math.min(0.95, skin.metalness + 0.12),
    roughness: Math.max(0.1, skin.roughness - 0.04),
  });
  const jointMat = new THREE.MeshStandardMaterial({
    color: skin.joints,
    metalness: 0.48,
    roughness: 0.45,
  });
  const visorBgMat = new THREE.MeshStandardMaterial({
    color: skin.visorBg,
    metalness: 0.85,
    roughness: 0.08,
  });
  const visorGlowMat = new THREE.MeshStandardMaterial({
    color: skin.visorGlow,
    emissive: skin.visorGlow,
    emissiveIntensity: 1.9,
    roughness: 0.1,
  });
  const coreGlowMat = new THREE.MeshStandardMaterial({
    color: skin.coreGlow,
    emissive: skin.coreGlow,
    emissiveIntensity: 2.2,
    roughness: 0.1,
  });

  const rig = assembleHierarchy(g, {
    body: bodyMat,
    secondary: secMat,
    joints: jointMat,
    visorBg: visorBgMat,
    visorGlow: visorGlowMat,
    coreGlow: coreGlowMat,
    ringColor: skin.coreGlow,
    ringOpacity: 0.32,
    castShadow: true,
    isAfterimage: false,
  });

  rig.skinMats = {
    body: bodyMat,
    secondary: secMat,
    joints: jointMat,
    visorBg: visorBgMat,
    visorGlow: visorGlowMat,
    coreGlow: coreGlowMat,
  };

  rig.dispose = () => {
    bodyMat.dispose();
    secMat.dispose();
    jointMat.dispose();
    visorBgMat.dispose();
    visorGlowMat.dispose();
    coreGlowMat.dispose();
    (rig.groundRing.material as THREE.Material).dispose();
  };

  return rig;
}

export function updatePlayerSkin(rig: RobotRig, skin: RobotSkinPalette): void {
  if (!rig.skinMats) return;
  rig.skinMats.body.color.set(skin.body);
  rig.skinMats.body.metalness = skin.metalness;
  rig.skinMats.body.roughness = skin.roughness;
  rig.skinMats.secondary.color.set(skin.secondary);
  rig.skinMats.secondary.metalness = Math.min(0.95, skin.metalness + 0.12);
  rig.skinMats.joints.color.set(skin.joints);
  rig.skinMats.visorBg.color.set(skin.visorBg);
  rig.skinMats.visorGlow.color.set(skin.visorGlow);
  rig.skinMats.visorGlow.emissive.set(skin.visorGlow);
  rig.skinMats.coreGlow.color.set(skin.coreGlow);
  rig.skinMats.coreGlow.emissive.set(skin.coreGlow);
  const ringMat = rig.groundRing.material as THREE.MeshBasicMaterial;
  ringMat.color.set(skin.coreGlow);
}

export function createAfterimageRobotRig(options: {
  order: number;
  name: string;
  color: string;
  shape: PatternShape;
  opacity: number;
  showShape: boolean;
}): RobotRig {
  const g = getSharedGeo();
  const holoMat = createAfterimageMaterial(options.color, options.opacity);
  const glowMat = new THREE.MeshBasicMaterial({
    color: options.color,
    transparent: true,
    opacity: Math.min(0.95, options.opacity + 0.2),
  });

  const rig = assembleHierarchy(g, {
    body: holoMat,
    secondary: holoMat,
    joints: holoMat,
    visorBg: holoMat,
    visorGlow: glowMat,
    coreGlow: glowMat,
    ringColor: options.color,
    ringOpacity: 0.62,
    castShadow: false,
    isAfterimage: true,
  });

  rig.holoMaterial = holoMat;

  // Floating timeline identifier badge sprite above helmet
  const badgeTex = createAfterimageBadgeTexture(
    options.order,
    options.name,
    options.color,
    options.shape,
    options.showShape
  );
  const spriteMat = new THREE.SpriteMaterial({
    map: badgeTex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.position.set(0, 2.08, 0);
  sprite.scale.set(1.22, 0.33, 1);
  sprite.renderOrder = 10;
  rig.root.add(sprite);
  rig.badgeSprite = sprite;
  rig.badgeTexture = badgeTex;

  rig.dispose = () => {
    holoMat.dispose();
    glowMat.dispose();
    badgeTex.dispose();
    spriteMat.dispose();
    (rig.groundRing.material as THREE.Material).dispose();
  };

  return rig;
}

export function refreshAfterimageBadge(
  rig: RobotRig,
  order: number,
  name: string,
  color: string,
  shape: PatternShape,
  showShape: boolean
): void {
  if (!rig.badgeSprite) return;
  const oldTex = rig.badgeTexture;
  const newTex = createAfterimageBadgeTexture(order, name, color, shape, showShape);
  const sm = rig.badgeSprite.material as THREE.SpriteMaterial;
  sm.map = newTex;
  sm.needsUpdate = true;
  rig.badgeTexture = newTex;
  oldTex?.dispose();
  if (rig.holoMaterial) {
    rig.holoMaterial.uniforms.uColor.value.set(color);
  }
  const rm = rig.groundRing.material as THREE.MeshBasicMaterial;
  rm.color.set(color);
  const cm = rig.coreMesh.material as THREE.MeshBasicMaterial;
  if (cm.color) cm.color.set(color);
}

function assembleHierarchy(
  g: ReturnType<typeof getSharedGeo>,
  mats: {
    body: THREE.Material;
    secondary: THREE.Material;
    joints: THREE.Material;
    visorBg: THREE.Material;
    visorGlow: THREE.Material;
    coreGlow: THREE.Material;
    ringColor: string;
    ringOpacity: number;
    castShadow: boolean;
    isAfterimage: boolean;
  }
): RobotRig {
  const root = new THREE.Group();

  const shadow = (m: THREE.Mesh) => {
    m.castShadow = mats.castShadow;
    m.receiveShadow = mats.castShadow;
    return m;
  };

  // Subtle glowing ground contact halo ring
  const ringMat = new THREE.MeshBasicMaterial({
    color: mats.ringColor,
    transparent: true,
    opacity: mats.ringOpacity,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const groundRing = new THREE.Mesh(g.groundRing, ringMat);
  groundRing.rotation.x = -Math.PI / 2;
  groundRing.position.y = 0.03;
  root.add(groundRing);

  // Hips / Pelvis pivot (feet sit cleanly at y = 0)
  const hips = new THREE.Group();
  hips.position.y = 0.82;
  root.add(hips);
  hips.add(shadow(new THREE.Mesh(g.pelvis, mats.secondary)));

  // Torso pivot
  const torso = new THREE.Group();
  torso.position.y = 0.08;
  hips.add(torso);

  const torsoMesh = shadow(new THREE.Mesh(g.torsoMain, mats.body));
  torsoMesh.position.y = 0.25;
  torsoMesh.scale.set(1.06, 1.0, 0.82);
  torso.add(torsoMesh);

  const chest = shadow(new THREE.Mesh(g.chestPlate, mats.secondary));
  chest.position.set(0, 0.29, 0.05);
  torso.add(chest);

  // Emissive circular Chrono Core emblem on chest
  const coreRing = new THREE.Mesh(g.coreRing, mats.joints);
  coreRing.position.set(0, 0.3, 0.185);
  torso.add(coreRing);

  const coreMesh = new THREE.Mesh(g.coreOrb, mats.coreGlow);
  coreMesh.position.set(0, 0.3, 0.18);
  coreMesh.scale.set(1, 1, 0.45);
  torso.add(coreMesh);

  // Sleek backpack stabilizer pack
  const pack = shadow(new THREE.Mesh(g.backpack, mats.secondary));
  pack.position.set(0, 0.29, -0.18);
  torso.add(pack);

  const packL = new THREE.Mesh(g.packLight, mats.coreGlow);
  packL.position.set(-0.08, 0.29, -0.255);
  torso.add(packL);
  const packR = new THREE.Mesh(g.packLight, mats.coreGlow);
  packR.position.set(0.08, 0.29, -0.255);
  torso.add(packR);

  // Head & rounded futuristic helmet
  const head = new THREE.Group();
  head.position.set(0, 0.54, 0);
  torso.add(head);

  const neck = shadow(new THREE.Mesh(g.neck, mats.joints));
  neck.position.y = 0.03;
  head.add(neck);

  const helmet = shadow(new THREE.Mesh(g.helmet, mats.body));
  helmet.position.y = 0.24;
  helmet.scale.set(1.02, 0.96, 1.08);
  head.add(helmet);

  const fin = shadow(new THREE.Mesh(g.helmetFin, mats.secondary));
  fin.position.set(0, 0.45, -0.02);
  head.add(fin);

  // Curved recessed visor & glowing optics strip (+Z is character forward)
  const visorBg = new THREE.Mesh(g.visorHousing, mats.visorBg);
  visorBg.position.set(0, 0.24, 0.19);
  head.add(visorBg);

  const visorStrip = new THREE.Mesh(g.visorStrip, mats.visorGlow);
  visorStrip.position.set(0, 0.245, 0.255);
  head.add(visorStrip);

  const pipL = new THREE.Mesh(g.visorPip, mats.visorGlow);
  pipL.position.set(-0.085, 0.245, 0.268);
  head.add(pipL);
  const pipR = new THREE.Mesh(g.visorPip, mats.visorGlow);
  pipR.position.set(0.085, 0.245, 0.268);
  head.add(pipR);

  // Arms builder
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.29, 0.44, 0);
    torso.add(shoulder);
    shoulder.add(shadow(new THREE.Mesh(g.jointOrb, mats.joints)));

    const upper = shadow(new THREE.Mesh(g.upperArm, mats.body));
    upper.position.y = -0.15;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.3;
    shoulder.add(elbow);
    const eOrb = new THREE.Mesh(g.jointOrb, mats.joints);
    eOrb.scale.setScalar(0.75);
    elbow.add(eOrb);

    const fore = shadow(new THREE.Mesh(g.forearm, mats.secondary));
    fore.position.y = -0.14;
    elbow.add(fore);

    const hand = shadow(new THREE.Mesh(g.hand, mats.joints));
    hand.position.y = -0.29;
    elbow.add(hand);

    return { shoulder, elbow };
  };

  const la = buildArm(-1);
  const ra = buildArm(1);

  // Legs builder (reaches y = -0.82 below hips -> feet flush at y = 0!)
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.125, -0.05, 0);
    hips.add(hip);
    hip.add(shadow(new THREE.Mesh(g.jointOrb, mats.joints)));

    const thigh = shadow(new THREE.Mesh(g.thigh, mats.body));
    thigh.position.y = -0.19;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.38;
    hip.add(knee);
    const kOrb = new THREE.Mesh(g.jointOrb, mats.joints);
    kOrb.scale.setScalar(0.8);
    knee.add(kOrb);

    const shin = shadow(new THREE.Mesh(g.shin, mats.secondary));
    shin.position.y = -0.19;
    knee.add(shin);

    const boot = shadow(new THREE.Mesh(g.boot, mats.body));
    boot.position.set(0, -0.34, 0.045);
    knee.add(boot);

    const sole = new THREE.Mesh(g.bootSole, mats.joints);
    sole.position.set(0, -0.39, 0.045);
    knee.add(sole);

    return { hip, knee };
  };

  const ll = buildLeg(-1);
  const rl = buildLeg(1);

  return {
    root,
    hips,
    torso,
    head,
    leftArm: la.shoulder,
    leftForearm: la.elbow,
    rightArm: ra.shoulder,
    rightForearm: ra.elbow,
    leftLeg: ll.hip,
    leftShin: ll.knee,
    rightLeg: rl.hip,
    rightShin: rl.knee,
    coreMesh,
    groundRing,
    isAfterimage: mats.isAfterimage,
    dispose: () => {},
  };
}
