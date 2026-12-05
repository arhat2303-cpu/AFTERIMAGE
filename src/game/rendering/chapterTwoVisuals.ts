import * as THREE from 'three';
import type { WorldTheme } from '@/data/worlds';
import type { WorldSimulation } from '@/game/core/simulation';
import type { LevelDefinition, RuneSymbolId, WorldThemeId } from '@/game/core/types';

const RUNE_GLYPHS: Record<RuneSymbolId, string> = {
  delta: 'Δ',
  omega: 'Ω',
  sigma: 'Σ',
  phi: 'Φ',
  alpha: 'Α',
  psi: 'Ψ',
};

const ROMAN_ORDER = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];

type TrackFn = <T extends { dispose: () => void }>(res: T) => T;

export interface SpinnerItem {
  obj: THREE.Object3D;
  speedX: number;
  speedY: number;
  speedZ: number;
  bobAmp?: number;
  baseY?: number;
}

function createRuneTexture(
  symbol: RuneSymbolId,
  orderNumber: number | null,
  accentHex: string,
  track: TrackFn
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(6, 18, 22, 0.88)';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 8;
    ctx.strokeRect(12, 12, 232, 232);

    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(128, 134, 72, 0, Math.PI * 2);
    ctx.stroke();

    if (orderNumber !== null && orderNumber > 0) {
      ctx.fillStyle = '#FDE68A';
      ctx.font = 'bold 34px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(ROMAN_ORDER[orderNumber] || String(orderNumber), 128, 56);
    }

    ctx.fillStyle = accentHex;
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 18;
    ctx.font = 'bold 116px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(RUNE_GLYPHS[symbol] || '◆', 128, orderNumber ? 148 : 132);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return track(tex);
}

function createClockFaceTexture(accentHex: string, track: TrackFn): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 512, 512);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(256, 256, 238, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(253, 230, 138, 0.48)';
    ctx.beginPath();
    ctx.arc(256, 256, 194, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
      const major = i % 5 === 0;
      const r0 = major ? 200 : 218;
      const r1 = 232;
      ctx.strokeStyle = major ? '#FDE68A' : 'rgba(245, 158, 11, 0.45)';
      ctx.lineWidth = major ? 6 : 2;
      ctx.beginPath();
      ctx.moveTo(256 + Math.cos(a) * r0, 256 + Math.sin(a) * r0);
      ctx.lineTo(256 + Math.cos(a) * r1, 256 + Math.sin(a) * r1);
      ctx.stroke();
    }

    const numerals = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    ctx.fillStyle = '#FEF3C7';
    ctx.font = 'bold 24px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      ctx.fillText(numerals[i], 256 + Math.cos(a) * 168, 256 + Math.sin(a) * 168);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return track(tex);
}

/**
 * Manages 3D visuals for Chapter II reusable puzzle mechanics:
 * - Gravity manipulation zones (inverted, lift, low-g)
 * - Puzzle beam emitters, rotatable/sliding mirrors, receivers & live laser beams
 * - Phase-switching platforms & walls
 * - Environmental reconstruction stations & animated pieces
 * - Holographic symbol sequence clue tablets & switch rune markers
 * - Golden Temporal Lock pedestals & stasis halos
 * - Deterministic transforming architectural blocks
 */
export class ChapterTwoVisualsManager {
  private gravityZoneMeshes = new Map<
    string,
    { boxMat: THREE.MeshBasicMaterial; rings: THREE.Mesh[]; mode: string; baseY: number; height: number }
  >();
  private mirrorMeshes = new Map<
    string,
    { root: THREE.Group; glassGroup: THREE.Group; lockHalo: THREE.Mesh; baseMat: THREE.MeshBasicMaterial }
  >();
  private beamReceiverMeshes = new Map<
    string,
    { ringMat: THREE.MeshBasicMaterial; coreMat: THREE.MeshStandardMaterial; ring: THREE.Mesh }
  >();
  private beamPool: THREE.Mesh[] = [];
  private beamPoolMats: THREE.MeshBasicMaterial[] = [];
  private beamSparkPool: THREE.Mesh[] = [];
  private phaseMeshes = new Map<
    string,
    { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; edgeMat: THREE.LineBasicMaterial; lockHalo: THREE.LineSegments }
  >();
  private reconstructMeshes = new Map<
    string,
    { pieces: Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; edgeMat: THREE.LineBasicMaterial }>; orbMat: THREE.MeshBasicMaterial; lockHalo: THREE.Mesh }
  >();
  private clueMeshes = new Map<string, { group: THREE.Group; mat: THREE.MeshBasicMaterial }>();
  private lockPedestalMeshes = new Map<
    string,
    { ring: THREE.Mesh; orbMat: THREE.MeshStandardMaterial; ringMat: THREE.MeshBasicMaterial }
  >();
  private transformMeshes = new Map<
    string,
    { group: THREE.Group; mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; edge: THREE.LineSegments; edgeMat: THREE.LineBasicMaterial; baseSize: THREE.Vector3 }
  >();

  public clear(): void {
    this.gravityZoneMeshes.clear();
    this.mirrorMeshes.clear();
    this.beamReceiverMeshes.clear();
    this.beamPool = [];
    this.beamPoolMats = [];
    this.beamSparkPool = [];
    this.phaseMeshes.clear();
    this.reconstructMeshes.clear();
    this.clueMeshes.clear();
    this.lockPedestalMeshes.clear();
    this.transformMeshes.clear();
  }

  public build(
    level: LevelDefinition,
    theme: WorldTheme,
    levelGroup: THREE.Group,
    track: TrackFn,
    spinners: SpinnerItem[]
  ): void {
    // 1. Switch rune plaques (for Symbol Sequence puzzles)
    for (const sw of level.switches) {
      if (!sw.symbol) continue;
      const tex = createRuneTexture(sw.symbol, null, sw.color ?? theme.accentHex, track);
      const sign = new THREE.Mesh(
        track(new THREE.PlaneGeometry(0.72, 0.72)),
        track(new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }))
      );
      sign.position.set(sw.position.x, sw.position.y + 1.85, sw.position.z);
      sign.rotation.y = sw.rotationY ?? 0;
      levelGroup.add(sign);
      spinners.push({ obj: sign, speedX: 0, speedY: 0, speedZ: 0, bobAmp: 0.05, baseY: sw.position.y + 1.85 });
    }

    // 2. Gravity Manipulation Zones
    for (const gz of level.gravityZones ?? []) {
      const hex = gz.color ?? (gz.mode === 'inverted' ? '#A855F7' : gz.mode === 'lift' ? '#C084FC' : '#38BDF8');
      const boxMat = track(
        new THREE.MeshBasicMaterial({
          color: hex,
          transparent: true,
          opacity: 0.14,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const vol = new THREE.Mesh(track(new THREE.BoxGeometry(gz.size.x, gz.size.y, gz.size.z)), boxMat);
      vol.position.set(gz.position.x, gz.position.y, gz.position.z);
      levelGroup.add(vol);

      const frame = new THREE.LineSegments(
        track(new THREE.EdgesGeometry(new THREE.BoxGeometry(gz.size.x, gz.size.y, gz.size.z))),
        track(new THREE.LineBasicMaterial({ color: hex, transparent: true, opacity: 0.52 }))
      );
      frame.position.copy(vol.position);
      levelGroup.add(frame);

      const rings: THREE.Mesh[] = [];
      const rRad = Math.min(gz.size.x, gz.size.z) * 0.38;
      const rGeo = track(new THREE.RingGeometry(Math.max(0.25, rRad - 0.14), rRad, 28));
      const rMat = track(
        new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
      );
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(rGeo, rMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(
          gz.position.x,
          gz.position.y - gz.size.y * 0.45 + (i / 3) * gz.size.y * 0.9,
          gz.position.z
        );
        levelGroup.add(ring);
        rings.push(ring);
      }

      this.gravityZoneMeshes.set(gz.id, {
        boxMat,
        rings,
        mode: gz.mode,
        baseY: gz.position.y - gz.size.y * 0.48,
        height: gz.size.y * 0.96,
      });
    }

    // 3. Beam Emitters
    for (const em of level.beamEmitters ?? []) {
      const hex = em.color ?? '#06B6D4';
      const grp = new THREE.Group();
      grp.position.set(em.position.x, em.position.y, em.position.z);
      const yaw = Math.atan2(em.direction.x, em.direction.z);
      grp.rotation.y = yaw;

      const base = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.42, 0.52, 0.72, 12)),
        track(new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.7, roughness: 0.25 }))
      );
      base.position.y = 0.36;
      grp.add(base);

      const lens = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.22, 0.28, 0.56, 16)),
        track(new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 2.2 }))
      );
      lens.rotation.x = Math.PI / 2;
      lens.position.set(0, 0.95, 0.22);
      grp.add(lens);
      levelGroup.add(grp);
    }

    // 4. Rotatable / Sliding Mirrors
    for (const m of level.mirrors ?? []) {
      const hex = m.color ?? '#22D3EE';
      const root = new THREE.Group();
      root.position.set(m.position.x, m.position.y, m.position.z);

      const baseMat = track(new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.75 }));
      const ped = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.46, 0.56, 0.35, 16)),
        track(new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.75, roughness: 0.2 }))
      );
      ped.position.y = 0.175;
      root.add(ped);

      const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.56, 0.045, 8, 28)), baseMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.08;
      root.add(ring);

      const glassGroup = new THREE.Group();
      glassGroup.position.y = 1.02;
      // Plane extends along local X (matches tangent vector (cos(a), sin(a)) with rotation.y = -angleRad)
      const frame = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.78, 1.38, 0.14)),
        track(new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.85, roughness: 0.18 }))
      );
      glassGroup.add(frame);
      const glass = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.62, 1.2, 0.18)),
        track(
          new THREE.MeshStandardMaterial({
            color: '#E0F2FE',
            emissive: hex,
            emissiveIntensity: 0.65,
            metalness: 0.96,
            roughness: 0.04,
          })
        )
      );
      glassGroup.add(glass);
      root.add(glassGroup);

      const lockHalo = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.95, 0.05, 8, 28)),
        track(new THREE.MeshBasicMaterial({ color: '#FDE68A' }))
      );
      lockHalo.rotation.x = Math.PI / 2;
      lockHalo.position.y = 1.02;
      lockHalo.visible = false;
      root.add(lockHalo);

      levelGroup.add(root);
      this.mirrorMeshes.set(m.id, { root, glassGroup, lockHalo, baseMat });

      // Slide track guide bar when mirror is powered-sliding
      if (m.slideEnd) {
        const dx = m.slideEnd.x - m.position.x;
        const dz = m.slideEnd.z - m.position.z;
        const len = Math.hypot(dx, dz);
        const rail = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.18, 0.05, len)),
          track(new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.35 }))
        );
        rail.position.set(
          (m.position.x + m.slideEnd.x) * 0.5,
          m.position.y + 0.03,
          (m.position.z + m.slideEnd.z) * 0.5
        );
        rail.rotation.y = Math.atan2(dx, dz);
        levelGroup.add(rail);
      }
    }

    // 5. Beam Receivers
    for (const br of level.beamReceivers ?? []) {
      const hex = br.color ?? '#EC4899';
      const grp = new THREE.Group();
      grp.position.set(br.position.x, br.position.y, br.position.z);

      const stand = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.38, 0.52, 0.58, 12)),
        track(new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.7, roughness: 0.25 }))
      );
      stand.position.y = 0.29;
      grp.add(stand);

      const coreMat = track(
        new THREE.MeshStandardMaterial({
          color: '#334155',
          emissive: hex,
          emissiveIntensity: 0.2,
          roughness: 0.15,
          metalness: 0.6,
        })
      );
      const core = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.42, 1)), coreMat);
      core.position.y = 0.95;
      grp.add(core);

      const ringMat = track(new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.35 }));
      const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.66, 0.05, 8, 28)), ringMat);
      ring.position.y = 0.95;
      grp.add(ring);

      levelGroup.add(grp);
      this.beamReceiverMeshes.set(br.id, { ringMat, coreMat, ring });
    }

    // Reusable pooled laser beam cylinders (zero per-frame allocations)
    if ((level.beamEmitters?.length ?? 0) > 0) {
      const cylGeo = track(new THREE.CylinderGeometry(0.085, 0.085, 1, 8, 1, true));
      cylGeo.rotateX(Math.PI / 2);
      const sparkGeo = track(new THREE.SphereGeometry(0.18, 8, 8));
      const poolSize = Math.min(28, (level.beamEmitters?.length ?? 1) * 8);
      for (let i = 0; i < poolSize; i++) {
        const mat = track(
          new THREE.MeshBasicMaterial({
            color: '#06B6D4',
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        const mesh = new THREE.Mesh(cylGeo, mat);
        mesh.visible = false;
        levelGroup.add(mesh);
        this.beamPool.push(mesh);
        this.beamPoolMats.push(mat);

        const spark = new THREE.Mesh(sparkGeo, mat);
        spark.visible = false;
        levelGroup.add(spark);
        this.beamSparkPool.push(spark);
      }
    }

    // 6. Phase-Switching Platforms & Walls
    for (const pb of level.phaseBlocks ?? []) {
      const hex = pb.color ?? (pb.phaseGroup === 'A' ? '#06B6D4' : '#EC4899');
      const geo = track(new THREE.BoxGeometry(pb.size.x, pb.size.y, pb.size.z));
      const mat = track(
        new THREE.MeshStandardMaterial({
          color: hex,
          emissive: hex,
          emissiveIntensity: 0.35,
          transparent: true,
          opacity: 0.92,
          roughness: 0.2,
          metalness: 0.35,
        })
      );
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pb.position.x, pb.position.y, pb.position.z);
      mesh.rotation.y = pb.rotationY ?? 0;
      levelGroup.add(mesh);

      const edgeMat = track(new THREE.LineBasicMaterial({ color: hex, transparent: true, opacity: 0.9 }));
      const edges = new THREE.LineSegments(track(new THREE.EdgesGeometry(geo)), edgeMat);
      mesh.add(edges);

      const lockHalo = new THREE.LineSegments(
        track(new THREE.EdgesGeometry(new THREE.BoxGeometry(pb.size.x + 0.16, pb.size.y + 0.16, pb.size.z + 0.16))),
        track(new THREE.LineBasicMaterial({ color: '#FDE68A' }))
      );
      lockHalo.visible = false;
      mesh.add(lockHalo);

      this.phaseMeshes.set(pb.id, { mesh, mat, edgeMat, lockHalo });
    }

    // 7. Reconstruction Stations & Rebuilt Structures
    for (const rc of level.reconstructions ?? []) {
      const hex = rc.color ?? '#10B981';
      const pad = new THREE.Group();
      pad.position.set(rc.position.x, rc.position.y, rc.position.z);
      const base = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.65, 0.78, 0.22, 6)),
        track(new THREE.MeshStandardMaterial({ color: '#0F2924', metalness: 0.6, roughness: 0.3 }))
      );
      base.position.y = 0.11;
      pad.add(base);
      const orbMat = track(new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.45 }));
      const orb = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.26, 0)), orbMat);
      orb.position.y = 0.82;
      pad.add(orb);
      spinners.push({ obj: orb, speedX: 0.5, speedY: 1.4, speedZ: 0.2, bobAmp: 0.08, baseY: 0.82 });

      const lockHalo = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.84, 0.05, 8, 24)),
        track(new THREE.MeshBasicMaterial({ color: '#FDE68A' }))
      );
      lockHalo.rotation.x = Math.PI / 2;
      lockHalo.position.y = 0.28;
      lockHalo.visible = false;
      pad.add(lockHalo);
      levelGroup.add(pad);

      const pieces: Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; edgeMat: THREE.LineBasicMaterial }> = [];
      for (const piece of rc.pieces) {
        const pGeo = track(new THREE.BoxGeometry(piece.size.x, piece.size.y, piece.size.z));
        const pMat = track(
          new THREE.MeshStandardMaterial({
            color: '#0D3B32',
            emissive: hex,
            emissiveIntensity: 0.5,
            transparent: true,
            opacity: 0.14,
            roughness: 0.22,
            metalness: 0.45,
          })
        );
        const pMesh = new THREE.Mesh(pGeo, pMat);
        pMesh.position.set(piece.position.x, piece.position.y, piece.position.z);
        pMesh.rotation.y = piece.rotationY ?? 0;
        const edgeMat = track(new THREE.LineBasicMaterial({ color: hex, transparent: true, opacity: 0.35 }));
        pMesh.add(new THREE.LineSegments(track(new THREE.EdgesGeometry(pGeo)), edgeMat));
        levelGroup.add(pMesh);
        pieces.push({ mesh: pMesh, mat: pMat, edgeMat });
      }
      this.reconstructMeshes.set(rc.id, { pieces, orbMat, lockHalo });
    }

    // 8. Holographic Symbol Clue Tablets
    for (const clue of level.symbolClues ?? []) {
      const hex = clue.color ?? '#2DD4BF';
      const tex = createRuneTexture(clue.symbol, clue.orderNumber, hex, track);
      const grp = new THREE.Group();
      grp.position.set(clue.position.x, clue.position.y, clue.position.z);
      grp.rotation.y = clue.rotationY ?? 0;
      const mat = track(
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.96, side: THREE.DoubleSide })
      );
      const tablet = new THREE.Mesh(track(new THREE.PlaneGeometry(1.5, 1.5)), mat);
      tablet.position.y = 1.65;
      grp.add(tablet);
      spinners.push({ obj: tablet, speedX: 0, speedY: 0, speedZ: 0, bobAmp: 0.08, baseY: 1.65 });
      levelGroup.add(grp);
      this.clueMeshes.set(clue.id, { group: grp, mat });
    }

    // 9. Golden Temporal Lock Pedestals
    for (const tl of level.temporalLocks ?? []) {
      const hex = tl.color ?? '#F59E0B';
      const grp = new THREE.Group();
      grp.position.set(tl.position.x, tl.position.y, tl.position.z);

      const pillar = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.34, 0.48, 0.95, 8)),
        track(new THREE.MeshStandardMaterial({ color: '#1E1B2E', metalness: 0.78, roughness: 0.22 }))
      );
      pillar.position.y = 0.475;
      grp.add(pillar);

      const orbMat = track(
        new THREE.MeshStandardMaterial({
          color: '#FEF3C7',
          emissive: hex,
          emissiveIntensity: 0.7,
          metalness: 0.8,
          roughness: 0.1,
        })
      );
      const orb = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.3, 0)), orbMat);
      orb.position.y = 1.32;
      grp.add(orb);

      const ringMat = track(new THREE.MeshBasicMaterial({ color: '#FDE68A', transparent: true, opacity: 0.55 }));
      const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.58, 0.045, 8, 32)), ringMat);
      ring.position.y = 1.32;
      grp.add(ring);

      levelGroup.add(grp);
      this.lockPedestalMeshes.set(tl.id, { ring, orbMat, ringMat });
    }

    // 10. Transforming Environmental Blocks
    for (const tb of level.transformingBlocks ?? []) {
      const hex = tb.color ?? '#F59E0B';
      const s0 = tb.states[0]?.size ?? { x: 2, y: 0.5, z: 2 };
      const group = new THREE.Group();
      const geo = track(new THREE.BoxGeometry(1, 1, 1));
      const mat = track(
        new THREE.MeshStandardMaterial({
          color: '#2B223C',
          emissive: hex,
          emissiveIntensity: 0.35,
          transparent: true,
          opacity: 0.94,
          metalness: 0.55,
          roughness: 0.22,
        })
      );
      const mesh = new THREE.Mesh(geo, mat);
      const edgeMat = track(new THREE.LineBasicMaterial({ color: hex, transparent: true, opacity: 0.9 }));
      const edge = new THREE.LineSegments(track(new THREE.EdgesGeometry(geo)), edgeMat);
      mesh.add(edge);
      group.add(mesh);
      levelGroup.add(group);
      this.transformMeshes.set(tb.id, {
        group,
        mesh,
        mat,
        edge,
        edgeMat,
        baseSize: new THREE.Vector3(s0.x, s0.y, s0.z),
      });
    }
  }

  public sync(sim: WorldSimulation, elapsed: number, dt: number): void {
    // Gravity zones: animate floating rings upward/downward
    for (const [id, vis] of this.gravityZoneMeshes) {
      const st = sim.gravityZones.get(id);
      const active = Boolean(st?.active);
      vis.boxMat.opacity = active ? 0.14 + Math.sin(elapsed * 3.5) * 0.035 : 0.025;
      vis.rings.forEach((ring, idx) => {
        ring.visible = active;
        if (!active) return;
        const speed = vis.mode === 'lift' ? 0.55 : vis.mode === 'inverted' ? 0.42 : 0.18;
        const t = (elapsed * speed + idx / vis.rings.length) % 1;
        ring.position.y = vis.baseY + t * vis.height;
      });
    }

    // Mirrors
    for (const [id, vis] of this.mirrorMeshes) {
      const st = sim.mirrors.get(id);
      if (!st) continue;
      vis.root.position.set(st.position.x, st.position.y, st.position.z);
      vis.glassGroup.rotation.y = -st.angleRad;
      vis.lockHalo.visible = st.locked;
      if (st.locked) vis.lockHalo.rotation.z += dt * 1.4;
    }

    // Beam receivers
    for (const [id, vis] of this.beamReceiverMeshes) {
      const st = sim.beamReceivers.get(id);
      const active = Boolean(st?.active);
      vis.coreMat.emissiveIntensity = active ? 2.6 : 0.22;
      vis.ringMat.opacity = active ? 0.98 : 0.28;
      vis.ring.rotation.y += dt * (active ? 3.2 : 0.6);
      vis.ring.rotation.x += dt * (active ? 1.8 : 0.2);
    }

    // Live ray-traced laser beams
    const segs = sim.beamSegments;
    for (let i = 0; i < this.beamPool.length; i++) {
      const mesh = this.beamPool[i];
      const spark = this.beamSparkPool[i];
      if (i >= segs.length) {
        mesh.visible = false;
        spark.visible = false;
        continue;
      }
      const seg = segs[i];
      const dx = seg.to.x - seg.from.x;
      const dy = seg.to.y - seg.from.y;
      const dz = seg.to.z - seg.from.z;
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (len < 0.05) {
        mesh.visible = false;
        spark.visible = false;
        continue;
      }
      mesh.visible = true;
      spark.visible = true;
      this.beamPoolMats[i].color.set(seg.color);
      this.beamPoolMats[i].opacity = 0.8 + Math.sin(elapsed * 18 + i) * 0.14;
      mesh.position.set(
        (seg.from.x + seg.to.x) * 0.5,
        (seg.from.y + seg.to.y) * 0.5,
        (seg.from.z + seg.to.z) * 0.5
      );
      mesh.scale.set(1, 1, len);
      mesh.lookAt(seg.to.x, seg.to.y, seg.to.z);
      spark.position.set(seg.to.x, seg.to.y, seg.to.z);
    }

    // Phase-switching blocks
    for (const [id, vis] of this.phaseMeshes) {
      const st = sim.phaseBlocks.get(id);
      if (!st) continue;
      vis.mat.opacity = st.solid ? 0.9 : 0.13;
      vis.mat.emissiveIntensity = st.solid ? 0.42 : 0.1;
      vis.mat.depthWrite = st.solid;
      vis.edgeMat.opacity = st.solid ? 0.95 : 0.48;
      vis.lockHalo.visible = st.locked;
    }

    // Reconstructions
    for (const [id, vis] of this.reconstructMeshes) {
      const st = sim.reconstructions.get(id);
      if (!st) continue;
      vis.orbMat.opacity = st.active ? 1.0 : 0.35;
      vis.lockHalo.visible = st.locked;
      for (const p of vis.pieces) {
        const s = Math.max(0.08, st.progress);
        p.mesh.scale.set(1, s, 1);
        p.mat.opacity = st.active ? 0.25 + st.progress * 0.68 : 0.09;
        p.mat.depthWrite = st.progress >= 0.4;
        p.edgeMat.opacity = st.active ? 0.95 : 0.26;
      }
    }

    // Symbol clues (support revealCondition)
    for (const clue of sim.level.symbolClues ?? []) {
      const vis = this.clueMeshes.get(clue.id);
      if (!vis) continue;
      const revealed = !clue.revealCondition || (clue.revealCondition.targetId ? sim.getSignal(clue.revealCondition.targetId) : true);
      vis.group.visible = revealed;
      vis.mat.opacity = revealed ? 0.92 + Math.sin(elapsed * 3) * 0.06 : 0;
    }

    // Temporal Lock pedestals
    for (const [id, vis] of this.lockPedestalMeshes) {
      const st = sim.temporalLocks.get(id);
      const active = Boolean(st?.active);
      vis.orbMat.emissiveIntensity = active ? 2.5 : 0.5;
      vis.ringMat.opacity = active ? 1 : 0.42;
      vis.ring.rotation.z += dt * (active ? 0.15 : 1.5);
      vis.ring.rotation.x = Math.PI * 0.25 + Math.sin(elapsed * (active ? 0.5 : 2.2)) * 0.2;
    }

    // Transforming blocks
    for (const [id, vis] of this.transformMeshes) {
      const st = sim.transformingBlocks.get(id);
      if (!st) continue;
      vis.group.position.set(st.position.x, st.position.y, st.position.z);
      vis.group.rotation.y = st.rotationY;
      vis.mesh.scale.set(st.size.x, st.size.y, st.size.z);
      const pulse = st.warning ? 0.45 + Math.abs(Math.sin(elapsed * 20)) * 0.55 : 0;
      vis.mat.opacity = st.solid ? (st.warning ? 0.62 + pulse * 0.32 : 0.94) : 0.11;
      vis.mat.depthWrite = st.solid;
      vis.mat.emissiveIntensity = st.locked ? 0.85 : st.warning ? 1.45 : st.solid ? 0.35 : 0.08;
      vis.edgeMat.color.set(st.locked ? '#FDE68A' : st.warning ? '#FB7185' : '#F59E0B');
      vis.edgeMat.opacity = st.solid ? 0.96 : 0.3;
    }
  }
}

/**
 * Builds distinct cinematic background environments for Worlds VI–X (Chapter II).
 */
export function buildChapterTwoWorldDecor(
  worldId: WorldThemeId,
  theme: WorldTheme,
  decoGroup: THREE.Group,
  track: TrackFn,
  spinners: SpinnerItem[],
  reducedQuality: boolean
): boolean {
  if (worldId === 'gravity_nexus') {
    // Floating orbital lab rings & violet distortion monoliths
    const ringMat1 = track(new THREE.MeshBasicMaterial({ color: '#A855F7', transparent: true, opacity: 0.48 }));
    const ringMat2 = track(new THREE.MeshBasicMaterial({ color: '#C084FC', transparent: true, opacity: 0.34 }));
    for (let i = 0; i < 3; i++) {
      const torus = new THREE.Mesh(
        track(new THREE.TorusGeometry(30 + i * 11, 0.24 - i * 0.04, 10, reducedQuality ? 48 : 88)),
        i % 2 === 0 ? ringMat1 : ringMat2
      );
      torus.rotation.set(0.35 + i * 0.42, i * 0.5, 0.18);
      torus.position.y = i * 4 - 2;
      decoGroup.add(torus);
      spinners.push({ obj: torus, speedX: 0.02 * (i % 2 ? 1 : -1), speedY: 0.06 - i * 0.014, speedZ: 0.015 });
    }
    const count = reducedQuality ? 10 : 18;
    const monoGeo = track(new THREE.OctahedronGeometry(2.1, 0));
    const monoMat = track(
      new THREE.MeshStandardMaterial({
        color: '#2B1D54',
        emissive: '#7E22CE',
        emissiveIntensity: 0.45,
        metalness: 0.65,
        roughness: 0.25,
      })
    );
    const inst = new THREE.InstancedMesh(monoGeo, monoMat, count);
    const d = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const r = 34 + (i % 3) * 11;
      d.position.set(Math.cos(a) * r, -6 + (i % 5) * 6.5, Math.sin(a) * r);
      d.scale.set(0.9, 1.8 + (i % 3) * 0.8, 0.9);
      d.rotation.set(0.2 * i, a, 0.15 * i);
      d.updateMatrix();
      inst.setMatrixAt(i, d.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    decoGroup.add(inst);
    return true;
  }

  if (worldId === 'chrono_reactor') {
    // Massive spinning orange industrial turbines & cooling stacks
    const steelMat = track(new THREE.MeshStandardMaterial({ color: '#1F1B1D', metalness: 0.78, roughness: 0.32 }));
    const glowMat = track(new THREE.MeshBasicMaterial({ color: '#F97316', transparent: true, opacity: 0.62 }));
    const count = reducedQuality ? 4 : 6;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const r = 42;
      const turbine = new THREE.Group();
      turbine.position.set(Math.cos(a) * r, 4 + (i % 2) * 5, Math.sin(a) * r);
      turbine.lookAt(0, 4, 0);
      const rim = new THREE.Mesh(track(new THREE.TorusGeometry(6.5, 0.45, 8, 32)), steelMat);
      turbine.add(rim);
      const glow = new THREE.Mesh(track(new THREE.TorusGeometry(5.6, 0.14, 8, 32)), glowMat);
      turbine.add(glow);
      for (let b = 0; b < 6; b++) {
        const blade = new THREE.Mesh(track(new THREE.BoxGeometry(0.7, 11.8, 0.25)), steelMat);
        blade.rotation.z = (b / 6) * Math.PI;
        turbine.add(blade);
      }
      decoGroup.add(turbine);
      spinners.push({ obj: turbine, speedX: 0, speedY: 0, speedZ: i % 2 === 0 ? 0.35 : -0.35 });
    }
    // Lower pulsing plasma core halo
    const coreRing = new THREE.Mesh(track(new THREE.TorusGeometry(28, 0.42, 10, 72)), glowMat);
    coreRing.rotation.x = Math.PI / 2;
    coreRing.position.y = -9;
    decoGroup.add(coreRing);
    spinners.push({ obj: coreRing, speedX: 0, speedY: 0, speedZ: 0.08 });
    return true;
  }

  if (worldId === 'quantum_mirage') {
    // Reflective dual cyan/magenta shifting geometric frames & crystal prisms
    const cyanMat = track(new THREE.MeshBasicMaterial({ color: '#06B6D4', transparent: true, opacity: 0.42, wireframe: true }));
    const magMat = track(new THREE.MeshBasicMaterial({ color: '#EC4899', transparent: true, opacity: 0.38, wireframe: true }));
    for (let i = 0; i < 4; i++) {
      const frame = new THREE.Mesh(
        track(new THREE.OctahedronGeometry(24 + i * 9, 0)),
        i % 2 === 0 ? cyanMat : magMat
      );
      frame.position.y = 3;
      decoGroup.add(frame);
      spinners.push({
        obj: frame,
        speedX: 0.015 * (i % 2 ? 1 : -1),
        speedY: 0.045 * (i % 2 ? -1 : 1),
        speedZ: 0.01,
      });
    }
    const shardCount = reducedQuality ? 10 : 18;
    const shardGeo = track(new THREE.ConeGeometry(1.4, 5.2, 4));
    const shardMat = track(
      new THREE.MeshStandardMaterial({
        color: '#164E63',
        emissive: theme.secondaryHex,
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.65,
        metalness: 0.85,
        roughness: 0.1,
      })
    );
    const inst = new THREE.InstancedMesh(shardGeo, shardMat, shardCount);
    const d = new THREE.Object3D();
    for (let i = 0; i < shardCount; i++) {
      const a = (i / shardCount) * Math.PI * 2;
      const r = 36 + (i % 3) * 8;
      d.position.set(Math.cos(a) * r, -3 + (i % 4) * 5, Math.sin(a) * r);
      d.rotation.set(i % 2 === 0 ? 0 : Math.PI, a, 0.25);
      d.updateMatrix();
      inst.setMatrixAt(i, d.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    decoGroup.add(inst);
    return true;
  }

  if (worldId === 'fractured_archive') {
    // Ancient floating digital emerald obelisks & drifting archive rings
    const count = reducedQuality ? 12 : 22;
    const obGeo = track(new THREE.BoxGeometry(2.2, 11, 0.7));
    const obMat = track(
      new THREE.MeshStandardMaterial({
        color: '#0D2622',
        emissive: '#059669',
        emissiveIntensity: 0.35,
        metalness: 0.55,
        roughness: 0.35,
      })
    );
    const inst = new THREE.InstancedMesh(obGeo, obMat, count);
    const d = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const r = 33 + (i % 3) * 9;
      d.position.set(Math.cos(a) * r, -2 + (i % 4) * 4.5, Math.sin(a) * r);
      d.scale.set(1, 0.5 + (i % 4) * 0.45, 1);
      d.rotation.set((i % 3 - 1) * 0.12, -a + Math.PI / 2, (i % 2 ? 1 : -1) * 0.08);
      d.updateMatrix();
      inst.setMatrixAt(i, d.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    decoGroup.add(inst);

    const ringMat = track(new THREE.MeshBasicMaterial({ color: '#2DD4BF', transparent: true, opacity: 0.38 }));
    for (let i = 0; i < 2; i++) {
      const rMesh = new THREE.Mesh(track(new THREE.TorusGeometry(32 + i * 12, 0.18, 8, 72)), ringMat);
      rMesh.rotation.x = Math.PI / 2 + (i === 0 ? 0.18 : -0.22);
      rMesh.position.y = 8 + i * 6;
      decoGroup.add(rMesh);
      spinners.push({ obj: rMesh, speedX: 0, speedY: 0.03 * (i ? -1 : 1), speedZ: 0.04 });
    }
    return true;
  }

  if (worldId === 'temporal_frontier') {
    // Cinematic cosmic void with enormous floating golden clocks & spiral galaxy stars!
    const clockTex = createClockFaceTexture('#F59E0B', track);
    const clockConfigs: Array<{ pos: [number, number, number]; rot: [number, number, number]; rad: number; speed: number }> = [
      { pos: [0, 14, -48], rot: [0.18, 0, 0], rad: 18, speed: 0.12 },
      { pos: [-44, 9, -22], rot: [0.12, 0.95, 0.1], rad: 12.5, speed: -0.18 },
      { pos: [44, 11, -18], rot: [-0.08, -1.02, -0.1], rad: 13.5, speed: 0.15 },
      { pos: [0, -14, 0], rot: [-Math.PI / 2, 0, 0], rad: 28, speed: 0.05 },
    ];
    for (const cfg of clockConfigs) {
      const dial = new THREE.Group();
      dial.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      dial.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);

      const face = new THREE.Mesh(
        track(new THREE.PlaneGeometry(cfg.rad * 2, cfg.rad * 2)),
        track(
          new THREE.MeshBasicMaterial({
            map: clockTex,
            transparent: true,
            opacity: 0.56,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        )
      );
      dial.add(face);

      const outerRim = new THREE.Mesh(
        track(new THREE.TorusGeometry(cfg.rad * 0.96, cfg.rad * 0.018, 8, reducedQuality ? 48 : 72)),
        track(new THREE.MeshBasicMaterial({ color: '#FDE68A', transparent: true, opacity: 0.65 }))
      );
      dial.add(outerRim);

      // Animated rotating minute hand
      const handPivot = new THREE.Group();
      const hand = new THREE.Mesh(
        track(new THREE.BoxGeometry(cfg.rad * 0.025, cfg.rad * 0.72, 0.12)),
        track(new THREE.MeshBasicMaterial({ color: '#FEF3C7', transparent: true, opacity: 0.85 }))
      );
      hand.position.y = cfg.rad * 0.34;
      handPivot.add(hand);
      dial.add(handPivot);
      spinners.push({ obj: handPivot, speedX: 0, speedY: 0, speedZ: -cfg.speed * 1.8 });

      // Animated hour hand
      const hourPivot = new THREE.Group();
      const hour = new THREE.Mesh(
        track(new THREE.BoxGeometry(cfg.rad * 0.036, cfg.rad * 0.46, 0.12)),
        track(new THREE.MeshBasicMaterial({ color: '#F59E0B', transparent: true, opacity: 0.85 }))
      );
      hour.position.y = cfg.rad * 0.22;
      hourPivot.add(hour);
      dial.add(hourPivot);
      spinners.push({ obj: hourPivot, speedX: 0, speedY: 0, speedZ: -cfg.speed * 0.35 });

      decoGroup.add(dial);
    }

    // Distant cosmic spiral galaxy starfield
    const starCount = reducedQuality ? 260 : 560;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const cGold = new THREE.Color('#FDE68A');
    const cViolet = new THREE.Color('#A78BFA');
    const cCyan = new THREE.Color('#67E8F9');
    for (let i = 0; i < starCount; i++) {
      const arm = i % 3;
      const dist = 38 + (i / starCount) * 85;
      const angle = dist * 0.14 + (arm * Math.PI * 2) / 3 + ((i * 73) % 100) * 0.008;
      positions[i * 3] = Math.cos(angle) * dist;
      positions[i * 3 + 1] = 16 + (((i * 29) % 40) - 20) * 1.1;
      positions[i * 3 + 2] = Math.sin(angle) * dist;
      const c = i % 5 === 0 ? cCyan : i % 2 === 0 ? cGold : cViolet;
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    const starGeo = track(new THREE.BufferGeometry());
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const stars = new THREE.Points(
      starGeo,
      track(
        new THREE.PointsMaterial({
          size: 0.85,
          vertexColors: true,
          transparent: true,
          opacity: 0.82,
          depthWrite: false,
        })
      )
    );
    decoGroup.add(stars);
    spinners.push({ obj: stars, speedX: 0, speedY: 0.012, speedZ: 0 });
    return true;
  }

  return false;
}
