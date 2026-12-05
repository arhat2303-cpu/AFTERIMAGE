import type { ActorRuntimeState } from '@/game/core/types';
import type { RobotRig } from '@/game/rendering/characterMesh';
import { damp } from '@/utils/math';

/**
 * Smooth procedural humanoid robot animator supporting all core movement,
 * interaction, carrying, and holographic materialization states.
 */
export function animateRobotRig(
  rig: RobotRig,
  actor: ActorRuntimeState,
  elapsedTime: number,
  dt: number,
  afterimageOpacity: number
): void {
  rig.root.visible = actor.visible;
  if (!actor.visible) return;

  const flipped = Boolean(actor.gravityFlipped);
  const targetFlipZ = flipped ? Math.PI : 0;
  rig.root.rotation.z =
    dt > 0 ? damp(rig.root.rotation.z, targetFlipZ, 12, dt) : targetFlipZ;
  const flipFrac = rig.root.rotation.z / Math.PI;
  rig.root.position.set(actor.position.x, actor.position.y + flipFrac * 1.66, actor.position.z);
  rig.root.rotation.y = actor.yaw;

  const st = actor.animState;
  const p = actor.animPhase;
  const carrying = st.startsWith('carry_') || actor.carryingId !== null;
  const k = Math.min(1, dt * 16) > 0 ? 16 : 16;

  // Target joint angles
  let hipsY = 0.82;
  let torsoPitch = 0;
  let torsoYaw = 0;
  let headPitch = 0;
  let headYaw = 0;
  let lArmX = 0;
  let rArmX = 0;
  let lArmZ = 0.08;
  let rArmZ = -0.08;
  let lForeX = -0.18;
  let rForeX = -0.18;
  let lLegX = 0;
  let rLegX = 0;
  let lKneeX = 0.04;
  let rKneeX = 0.04;

  switch (st) {
    case 'idle':
    case 'carry_idle': {
      const breath = Math.sin(elapsedTime * 2.4 + actor.order * 1.1);
      hipsY = 0.82 + breath * 0.018;
      torsoPitch = 0.02 + breath * 0.015;
      headYaw = Math.sin(elapsedTime * 0.75 + actor.order * 2.3) * 0.14;
      headPitch = -breath * 0.02;
      lArmX = breath * 0.04;
      rArmX = -breath * 0.04;
      lArmZ = 0.1 + breath * 0.015;
      rArmZ = -0.1 - breath * 0.015;
      break;
    }
    case 'walk':
    case 'carry_walk': {
      const s = Math.sin(p);
      const c = Math.cos(p);
      hipsY = 0.82 + Math.abs(c) * 0.045;
      torsoPitch = 0.09;
      torsoYaw = -s * 0.08;
      headYaw = s * 0.05;
      lLegX = s * 0.56;
      rLegX = -s * 0.56;
      lKneeX = Math.max(0.05, -c * 0.52);
      rKneeX = Math.max(0.05, c * 0.52);
      lArmX = -s * 0.45;
      rArmX = s * 0.45;
      lForeX = -0.28 - Math.max(0, s) * 0.25;
      rForeX = -0.28 - Math.max(0, -s) * 0.25;
      break;
    }
    case 'run':
    case 'carry_run': {
      const s = Math.sin(p);
      const c = Math.cos(p);
      hipsY = 0.8 + Math.abs(c) * 0.085;
      torsoPitch = 0.24;
      torsoYaw = -s * 0.14;
      headPitch = -0.14;
      lLegX = s * 0.92;
      rLegX = -s * 0.92;
      lKneeX = Math.max(0.08, -c * 0.92);
      rKneeX = Math.max(0.08, c * 0.92);
      lArmX = -s * 0.85;
      rArmX = s * 0.85;
      lForeX = -0.82;
      rForeX = -0.82;
      lArmZ = 0.12;
      rArmZ = -0.12;
      break;
    }
    case 'jump': {
      hipsY = 0.88;
      torsoPitch = 0.08;
      headPitch = -0.08;
      lLegX = -0.42;
      rLegX = 0.28;
      lKneeX = 0.82;
      rKneeX = 0.44;
      lArmX = -0.95;
      rArmX = -0.65;
      lArmZ = 0.34;
      rArmZ = -0.34;
      lForeX = -0.35;
      rForeX = -0.35;
      break;
    }
    case 'fall': {
      hipsY = 0.84;
      torsoPitch = 0.14;
      headPitch = 0.12;
      lLegX = -0.22;
      rLegX = 0.22;
      lKneeX = 0.5;
      rKneeX = 0.35;
      lArmX = -0.5;
      rArmX = -0.5;
      lArmZ = 0.55;
      rArmZ = -0.55;
      lForeX = -0.25;
      rForeX = -0.25;
      break;
    }
    case 'land': {
      hipsY = 0.67;
      torsoPitch = 0.28;
      lLegX = -0.45;
      rLegX = -0.45;
      lKneeX = 0.9;
      rKneeX = 0.9;
      lArmX = 0.22;
      rArmX = 0.22;
      lArmZ = 0.28;
      rArmZ = -0.28;
      break;
    }
    case 'interact': {
      hipsY = 0.81;
      torsoPitch = 0.15;
      torsoYaw = 0.14;
      rArmX = -1.25;
      rForeX = -0.2;
      lArmX = 0.15;
      break;
    }
    case 'materialize': {
      hipsY = 0.85;
      lArmZ = 0.25;
      rArmZ = -0.25;
      break;
    }
  }

  // Override arms smoothly forward when carrying a crate / energy cube
  if (carrying) {
    lArmX = -1.05;
    rArmX = -1.05;
    lArmZ = -0.14;
    rArmZ = 0.14;
    lForeX = -0.42;
    rForeX = -0.42;
    torsoPitch = Math.max(torsoPitch, 0.05);
  }

  // Damped smooth application (snap instantly if dt is very small/preview mode)
  const snap = dt <= 0;
  const setD = (cur: number, target: number) => (snap ? target : damp(cur, target, k, dt));

  rig.hips.position.y = setD(rig.hips.position.y, hipsY);
  rig.torso.rotation.x = setD(rig.torso.rotation.x, torsoPitch);
  rig.torso.rotation.y = setD(rig.torso.rotation.y, torsoYaw);
  rig.head.rotation.x = setD(rig.head.rotation.x, headPitch);
  rig.head.rotation.y = setD(rig.head.rotation.y, headYaw);

  rig.leftArm.rotation.x = setD(rig.leftArm.rotation.x, lArmX);
  rig.rightArm.rotation.x = setD(rig.rightArm.rotation.x, rArmX);
  rig.leftArm.rotation.z = setD(rig.leftArm.rotation.z, lArmZ);
  rig.rightArm.rotation.z = setD(rig.rightArm.rotation.z, rArmZ);
  rig.leftForearm.rotation.x = setD(rig.leftForearm.rotation.x, lForeX);
  rig.rightForearm.rotation.x = setD(rig.rightForearm.rotation.x, rForeX);

  rig.leftLeg.rotation.x = setD(rig.leftLeg.rotation.x, lLegX);
  rig.rightLeg.rotation.x = setD(rig.rightLeg.rotation.x, rLegX);
  rig.leftShin.rotation.x = setD(rig.leftShin.rotation.x, lKneeX);
  rig.rightShin.rotation.x = setD(rig.rightShin.rotation.x, rKneeX);

  // Pulse emissive core
  const pulse = 1 + 0.12 * Math.sin(elapsedTime * 4.2 + actor.order);
  rig.coreMesh.scale.set(pulse, pulse, 0.45);

  // Subtle breathing ground halo
  const ringScale = actor.standby ? 0.72 : 1 + 0.06 * Math.sin(elapsedTime * 3.0 + actor.order);
  rig.groundRing.scale.setScalar(ringScale);

  // Holographic shader uniforms for Afterimages
  if (rig.holoMaterial) {
    rig.holoMaterial.uniforms.uTime.value = elapsedTime;
    rig.holoMaterial.uniforms.uOpacity.value = afterimageOpacity;
    rig.holoMaterial.uniforms.uMaterialize.value = actor.standby ? 0.85 : actor.materializeProgress;
    rig.holoMaterial.uniforms.uStandby.value = actor.standby ? 1.0 : 0.0;
    rig.holoMaterial.uniforms.uBaseY.value = actor.position.y;
  }
  if (rig.badgeSprite) {
    rig.badgeSprite.material.opacity = actor.standby ? 0.45 : Math.min(1, afterimageOpacity + 0.28);
  }
}
