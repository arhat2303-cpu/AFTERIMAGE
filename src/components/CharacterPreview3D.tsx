import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { getCosmeticById } from '@/data/cosmetics';
import { animateRobotRig } from '@/game/animation/characterAnimator';
import type { ActorRuntimeState } from '@/game/core/types';
import {
  createAfterimageRobotRig,
  createPlayerRobotRig,
  updatePlayerSkin,
  type RobotRig,
} from '@/game/rendering/characterMesh';

interface Props {
  skinId: string;
  afterimageColor?: string;
  showGhostPair?: boolean;
}

/**
 * Interactive rotatable 3D Three.js character preview canvas for Character Collection & Shop.
 */
export function CharacterPreview3D({ skinId, afterimageColor = '#8B5CF6', showGhostPair = true }: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<RobotRig | null>(null);
  const ghostRef = useRef<RobotRig | null>(null);
  const rotYRef = useRef(0.35);
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let rafId = 0;

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.setSize(el.clientWidth || 320, el.clientHeight || 340, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.cursor = 'grab';
      renderer.domElement.style.touchAction = 'none';
      el.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(
        38,
        (el.clientWidth || 320) / (el.clientHeight || 340),
        0.1,
        50
      );
      camera.position.set(0, 1.45, 4.15);
      camera.lookAt(0, 0.92, 0);

      scene.add(new THREE.HemisphereLight('#F0F9FF', '#334155', 1.25));
      const key = new THREE.DirectionalLight('#FFFFFF', 1.65);
      key.position.set(4, 6, 5);
      scene.add(key);
      const rim = new THREE.DirectionalLight('#22D3EE', 0.9);
      rim.position.set(-4, 3, -4);
      scene.add(rim);

      // Sleek floating turntable pedestal
      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(1.18, 1.32, 0.16, 36),
        new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.65, roughness: 0.25 })
      );
      ped.position.y = -0.08;
      scene.add(ped);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.18, 0.025, 10, 48),
        new THREE.MeshBasicMaterial({ color: '#22D3EE' })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.01;
      scene.add(ring);

      const skin = getCosmeticById(skinId).skin ?? getCosmeticById('skin_original').skin!;
      const playerRig = createPlayerRobotRig(skin);
      scene.add(playerRig.root);
      rigRef.current = playerRig;

      let ghostRig: RobotRig | null = null;
      if (showGhostPair) {
        ghostRig = createAfterimageRobotRig({
          order: 1,
          name: 'Echo 01',
          color: afterimageColor,
          shape: 'diamond',
          opacity: 0.68,
          showShape: true,
        });
        if (ghostRig.badgeSprite) ghostRig.badgeSprite.visible = false;
        scene.add(ghostRig.root);
        ghostRef.current = ghostRig;
      }

      const actorBase: ActorRuntimeState = {
        id: 'preview',
        isPlayer: true,
        name: 'Preview',
        color: '#22D3EE',
        shape: 'circle',
        order: 0,
        position: { x: 0, y: 0, z: 0 },
        velocity: { x: 0, y: 0, z: 0 },
        yaw: 0,
        grounded: true,
        animState: 'idle',
        animPhase: 0,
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

      const ghostBase: ActorRuntimeState = {
        ...actorBase,
        id: 'preview_ghost',
        isPlayer: false,
        order: 1,
        position: { x: -0.82, y: 0, z: -0.45 },
      };

      const onDown = (e: PointerEvent) => {
        draggingRef.current = true;
        lastXRef.current = e.clientX;
        renderer!.domElement.setPointerCapture?.(e.pointerId);
      };
      const onMove = (e: PointerEvent) => {
        if (!draggingRef.current) return;
        const dx = e.clientX - lastXRef.current;
        lastXRef.current = e.clientX;
        rotYRef.current += dx * 0.012;
      };
      const onUp = () => {
        draggingRef.current = false;
      };

      renderer.domElement.addEventListener('pointerdown', onDown);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);

      let last = performance.now();
      let elapsed = 0;
      const animate = (now: number) => {
        rafId = requestAnimationFrame(animate);
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        elapsed += dt;
        if (!draggingRef.current) rotYRef.current += dt * 0.42;

        actorBase.yaw = rotYRef.current;
        actorBase.position.x = showGhostPair ? 0.25 : 0;
        animateRobotRig(playerRig, actorBase, elapsed, dt, 1);

        if (ghostRig) {
          ghostBase.yaw = rotYRef.current - 0.25;
          ghostBase.position.x = -0.68;
          ghostBase.position.z = -0.35;
          animateRobotRig(ghostRig, ghostBase, elapsed, dt, 0.68);
        }

        renderer!.render(scene, camera);
      };
      rafId = requestAnimationFrame(animate);

      const ro = new ResizeObserver(() => {
        if (!renderer || !el) return;
        const w = Math.max(1, el.clientWidth);
        const h = Math.max(1, el.clientHeight);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      });
      ro.observe(el);

      return () => {
        cancelAnimationFrame(rafId);
        ro.disconnect();
        renderer?.domElement.removeEventListener('pointerdown', onDown);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        playerRig.dispose();
        ghostRig?.dispose();
        ped.geometry.dispose();
        (ped.material as THREE.Material).dispose();
        ring.geometry.dispose();
        (ring.material as THREE.Material).dispose();
        renderer?.dispose();
        if (renderer && renderer.domElement.parentElement === el) {
          el.removeChild(renderer.domElement);
        }
      };
    } catch {
      setFailed(true);
    }
  }, [showGhostPair]);

  useEffect(() => {
    const skin = getCosmeticById(skinId).skin;
    if (skin && rigRef.current) {
      updatePlayerSkin(rigRef.current, skin);
    }
  }, [skinId]);

  useEffect(() => {
    if (ghostRef.current?.holoMaterial) {
      ghostRef.current.holoMaterial.uniforms.uColor.value.set(afterimageColor);
    }
  }, [afterimageColor]);

  if (failed) {
    return (
      <div
        style={{
          height: 320,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-dim)',
          fontSize: '0.82rem',
        }}
      >
        3D Preview requires WebGL
      </div>
    );
  }

  return (
    <div style={{ position: 'relative', width: '100%', height: 340 }}>
      <div ref={hostRef} style={{ width: '100%', height: '100%' }} />
      <div
        style={{
          position: 'absolute',
          bottom: 8,
          left: '50%',
          transform: 'translateX(-50%)',
          fontSize: '0.7rem',
          color: 'var(--text-dim)',
          letterSpacing: '0.1em',
          textTransform: 'uppercase',
          pointerEvents: 'none',
        }}
      >
        Drag to Rotate 360°
      </div>
    </div>
  );
}
