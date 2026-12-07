import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowLeft,
  Copy,
  Cpu,
  Download,
  Link2,
  Play,
  Redo2,
  RotateCw,
  Save,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { VirtualJoystick } from '@/components/TouchControls';
import { WORLD_ORDER, WORLD_THEMES } from '@/data/worlds';
import { WorldSimulation } from '@/game/core/simulation';
import type { ActiveInputMode, ConditionDef, LevelDefinition, WorldThemeId } from '@/game/core/types';
import { detectInitialInputMode } from '@/game/input/inputManager';
import { baseLevel, parseAndValidateLevelJson } from '@/game/levels/schema';
import {
  buildShareableLevelUrl,
  decodeLevelShareCode,
  encodeLevelShareCode,
} from '@/game/levels/shareCode';
import { SceneRenderer } from '@/game/rendering/sceneRenderer';
import { useAppStore } from '@/state/useAppStore';
import { makeId } from '@/utils/math';

type ToolKind =
  | 'select'
  | 'floor'
  | 'wall'
  | 'glass'
  | 'platform'
  | 'plate'
  | 'toggle_switch'
  | 'timed_switch'
  | 'door'
  | 'bridge'
  | 'barrier'
  | 'elevator'
  | 'moving_platform'
  | 'rotating_platform'
  | 'conveyor'
  | 'teleporter_pair'
  | 'generator_cube'
  | 'generator_raw'
  | 'processor'
  | 'socket'
  | 'crate'
  | 'energy_cube'
  | 'raw_material'
  | 'receiver'
  | 'spawn'
  | 'exit';

const PALETTE: Array<{ kind: ToolKind; label: string; group: string }> = [
  { kind: 'select', label: 'Select / Inspect', group: 'Mode' },
  { kind: 'floor', label: 'Floor Tile (4×4)', group: 'Architecture' },
  { kind: 'wall', label: 'Wall (4×3.6)', group: 'Architecture' },
  { kind: 'glass', label: 'Glass Wall', group: 'Architecture' },
  { kind: 'platform', label: 'Raised Platform', group: 'Architecture' },
  { kind: 'plate', label: 'Pressure Plate', group: 'Triggers' },
  { kind: 'toggle_switch', label: 'Toggle Switch', group: 'Triggers' },
  { kind: 'timed_switch', label: 'Timed Switch (15s)', group: 'Triggers' },
  { kind: 'receiver', label: 'Energy Receiver', group: 'Triggers' },
  { kind: 'socket', label: 'Monument Socket', group: 'Triggers' },
  { kind: 'door', label: 'Sliding Door', group: 'Mechanisms' },
  { kind: 'bridge', label: 'Light Bridge', group: 'Mechanisms' },
  { kind: 'barrier', label: 'Energy Barrier', group: 'Mechanisms' },
  { kind: 'elevator', label: 'Elevator', group: 'Mechanisms' },
  { kind: 'moving_platform', label: 'Moving Platform', group: 'Mechanisms' },
  { kind: 'rotating_platform', label: 'Rotating Bridge', group: 'Mechanisms' },
  { kind: 'conveyor', label: 'Conveyor Belt', group: 'Mechanisms' },
  { kind: 'teleporter_pair', label: 'Teleporter Pair (A↔B)', group: 'Mechanisms' },
  { kind: 'generator_cube', label: 'Dispenser (Cube)', group: 'Automation' },
  { kind: 'generator_raw', label: 'Dispenser (Raw)', group: 'Automation' },
  { kind: 'processor', label: 'Core Refiner', group: 'Automation' },
  { kind: 'crate', label: 'Weighted Crate', group: 'Objects' },
  { kind: 'energy_cube', label: 'Energy Cube', group: 'Objects' },
  { kind: 'raw_material', label: 'Raw Module', group: 'Objects' },
  { kind: 'spawn', label: 'Move Spawn', group: 'Markers' },
  { kind: 'exit', label: 'Move Exit Portal', group: 'Markers' },
];

type SelectedRef =
  | {
      collection:
        | 'blocks'
        | 'plates'
        | 'switches'
        | 'doors'
        | 'bridges'
        | 'barriers'
        | 'elevators'
        | 'movingPlatforms'
        | 'rotatingPlatforms'
        | 'conveyors'
        | 'teleporters'
        | 'generators'
        | 'processors'
        | 'sockets'
        | 'items'
        | 'receivers'
        | 'logicGates';
      id: string;
    }
  | { collection: 'exit'; id: string }
  | null;

const GATE_OPS: Array<{ op: ConditionDef['op']; label: string }> = [
  { op: 'NOT', label: 'NOT' },
  { op: 'XOR', label: 'XOR' },
  { op: 'SEQUENTIAL', label: 'SEQ' },
  { op: 'SIMULTANEOUS', label: 'SYNC' },
  { op: 'TIMED_HOLD', label: 'HOLD' },
];

function createStarterCustomLevel(): LevelDefinition {
  return baseLevel({
    id: makeId('custom'),
    name: 'Untitled Chamber',
    worldId: 'vault',
    worldName: 'The Impossible Vault',
    subtitle: 'Custom 3D Level',
    objective: 'Activate the pressure plate with an Afterimage and reach the Exit Portal.',
    spawn: { x: 0, y: 0, z: 7 },
    exit: {
      id: 'c_exit',
      position: { x: 0, y: 0, z: -7 },
      condition: { op: 'AND', inputs: ['c_plate_1'] },
    },
    blocks: [
      { id: 'c_floor_main', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 20, y: 1, z: 20 }, material: 'porcelain' },
    ],
    plates: [
      { id: 'c_plate_1', position: { x: -5, y: 0, z: 2 }, size: 2.2, label: 'Plate 1', color: '#22D3EE' },
    ],
    doors: [
      { id: 'c_door_1', position: { x: 0, y: 1.9, z: -2 }, size: { x: 4, y: 3.8, z: 0.45 }, condition: { op: 'AND', inputs: ['c_plate_1'] }, color: '#22D3EE' },
    ],
    wires: [
      { fromId: 'c_plate_1', toId: 'c_door_1', color: '#22D3EE' },
      { fromId: 'c_plate_1', toId: 'c_exit', color: '#22D3EE' },
    ],
    isCustom: true,
    createdAt: Date.now(),
  });
}

function cloneLevel(l: LevelDefinition): LevelDefinition {
  return JSON.parse(JSON.stringify(l)) as LevelDefinition;
}

export function LevelCreatorScreen() {
  const draft = useAppStore((s) => s.editorDraftLevel);
  const setScreen = useAppStore((s) => s.setScreen);
  const startLevel = useAppStore((s) => s.startLevel);
  const saveCustomLevel = useAppStore((s) => s.saveCustomLevel);
  const customLevels = useAppStore((s) => s.customLevels);
  const settings = useAppStore((s) => s.settings);
  const pushToast = useAppStore((s) => s.pushToast);

  const [activeInputMode, setActiveInputMode] = useState<ActiveInputMode>(() =>
    detectInitialInputMode()
  );
  const showTouch = settings.alwaysShowTouchControls || activeInputMode === 'touch';

  const [level, setLevel] = useState<LevelDefinition>(() =>
    draft ? cloneLevel(draft) : createStarterCustomLevel()
  );
  const [undoStack, setUndoStack] = useState<LevelDefinition[]>([]);
  const [redoStack, setRedoStack] = useState<LevelDefinition[]>([]);
  const [tool, setTool] = useState<ToolKind>('plate');
  const [gridSnap, setGridSnap] = useState<number>(1);
  const [selected, setSelected] = useState<SelectedRef>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareCode, setShareCode] = useState('');
  const [pasteCode, setPasteCode] = useState('');

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<SceneRenderer | null>(null);
  const gridHelperRef = useRef<THREE.GridHelper | null>(null);
  const camOrbitRef = useRef({ yaw: 0.45, pitch: 0.78, dist: 26, tx: 0, tz: 0 });
  const touchPanRef = useRef({ x: 0, z: 0 });
  const toolRef = useRef(tool);
  toolRef.current = tool;
  const snapRef = useRef(gridSnap);
  snapRef.current = gridSnap;
  const levelRef = useRef(level);
  levelRef.current = level;

  const handleTouchPan = useCallback((x: number, z: number) => {
    touchPanRef.current = { x, z };
  }, []);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || e.pointerType === 'pen') {
        setActiveInputMode('touch');
      } else if (e.pointerType === 'mouse') {
        setActiveInputMode('mouse');
      }
    };
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, []);

  const commit = (updater: (prev: LevelDefinition) => LevelDefinition) => {
    setLevel((prev) => {
      const next = updater(cloneLevel(prev));
      setUndoStack((u) => [...u.slice(-29), cloneLevel(prev)]);
      setRedoStack([]);
      return next;
    });
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, cloneLevel(level)]);
    setLevel(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, cloneLevel(level)]);
    setLevel(next);
  };

  // Mount interactive 3D editor viewport
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const { settings, save } = useAppStore.getState();
    let sr: SceneRenderer | null = null;
    let rafId = 0;

    try {
      sr = new SceneRenderer(el, settings, save.equipped);
      rendererRef.current = sr;

      const grid = new THREE.GridHelper(36, 36, 0x22d3ee, 0x334155);
      grid.position.y = 0.03;
      sr.scene.add(grid);
      gridHelperRef.current = grid;

      const dom = sr.renderer.domElement;
      const raycaster = new THREE.Raycaster();
      const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      let draggingOrbit = false;
      let lastX = 0;
      let lastY = 0;
      let downX = 0;
      let downY = 0;

      const placeAtClient = (clientX: number, clientY: number) => {
        const rect = dom.getBoundingClientRect();
        const ndc = new THREE.Vector2(
          ((clientX - rect.left) / rect.width) * 2 - 1,
          -((clientY - rect.top) / rect.height) * 2 + 1
        );
        raycaster.setFromCamera(ndc, sr!.camera);
        const hit = new THREE.Vector3();
        if (!raycaster.ray.intersectPlane(groundPlane, hit)) return;
        const snap = snapRef.current;
        const gx = Math.round(hit.x / snap) * snap;
        const gz = Math.round(hit.z / snap) * snap;
        if (Math.abs(gx) > 18 || Math.abs(gz) > 18) return;
        handleCanvasClick(gx, gz);
      };

      const onDown = (e: MouseEvent) => {
        const anyEv = e as MouseEvent & { sourceCapabilities?: { firesTouchEvents?: boolean } };
        if (anyEv.sourceCapabilities?.firesTouchEvents) return;
        downX = e.clientX;
        downY = e.clientY;
        lastX = e.clientX;
        lastY = e.clientY;
        if (e.button === 2 || e.button === 1 || e.shiftKey) {
          draggingOrbit = true;
        }
      };

      const onMove = (e: MouseEvent) => {
        if (!draggingOrbit) return;
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        camOrbitRef.current.yaw -= dx * 0.008;
        camOrbitRef.current.pitch = Math.max(0.25, Math.min(1.42, camOrbitRef.current.pitch + dy * 0.007));
      };

      const onUp = (e: MouseEvent) => {
        const wasOrbit = draggingOrbit;
        draggingOrbit = false;
        if (wasOrbit || e.button !== 0 || Math.hypot(e.clientX - downX, e.clientY - downY) > 6) {
          return;
        }
        placeAtClient(e.clientX, e.clientY);
      };

      // Multi-touch viewport controls: 1-finger tap places/selects, 1-finger drag orbits, 2-finger pinch zooms
      let activeTouchId: number | null = null;
      let touchDownX = 0;
      let touchDownY = 0;
      let touchLastX = 0;
      let touchLastY = 0;
      let touchMoved = false;
      let pinchIds: [number, number] | null = null;
      let lastPinchDist = 0;

      const onTouchStart = (e: TouchEvent) => {
        if (e.target !== dom) return;
        e.preventDefault();
        setActiveInputMode('touch');
        const canvasTouches: Touch[] = [];
        for (let i = 0; i < e.touches.length; i++) {
          if (e.touches[i].target === dom) canvasTouches.push(e.touches[i]);
        }
        if (canvasTouches.length >= 2) {
          const [a, b] = canvasTouches;
          pinchIds = [a.identifier, b.identifier];
          lastPinchDist = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
          activeTouchId = null;
          touchMoved = true;
          return;
        }
        if (activeTouchId !== null) return;
        const t = e.changedTouches[0];
        if (!t) return;
        activeTouchId = t.identifier;
        touchDownX = t.clientX;
        touchDownY = t.clientY;
        touchLastX = t.clientX;
        touchLastY = t.clientY;
        touchMoved = false;
      };

      const onTouchMove = (e: TouchEvent) => {
        if (pinchIds) {
          let a: Touch | null = null;
          let b: Touch | null = null;
          for (let i = 0; i < e.touches.length; i++) {
            const t = e.touches[i];
            if (t.identifier === pinchIds[0]) a = t;
            else if (t.identifier === pinchIds[1]) b = t;
          }
          if (a && b) {
            e.preventDefault();
            const d = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
            const delta = lastPinchDist - d;
            lastPinchDist = d;
            camOrbitRef.current.dist = Math.max(10, Math.min(48, camOrbitRef.current.dist + delta * 0.08));
          }
          return;
        }
        if (activeTouchId === null) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === activeTouchId) {
            e.preventDefault();
            const dx = t.clientX - touchLastX;
            const dy = t.clientY - touchLastY;
            touchLastX = t.clientX;
            touchLastY = t.clientY;
            if (Math.hypot(t.clientX - touchDownX, t.clientY - touchDownY) > 9) {
              touchMoved = true;
            }
            if (touchMoved) {
              const sens = useAppStore.getState().settings.touchSensitivity;
              camOrbitRef.current.yaw -= dx * 0.0065 * sens;
              camOrbitRef.current.pitch = Math.max(
                0.25,
                Math.min(1.42, camOrbitRef.current.pitch + dy * 0.0055 * sens)
              );
            }
            break;
          }
        }
      };

      const onTouchEnd = (e: TouchEvent) => {
        if (pinchIds) {
          for (let i = 0; i < e.changedTouches.length; i++) {
            const id = e.changedTouches[i].identifier;
            if (id === pinchIds[0] || id === pinchIds[1]) {
              pinchIds = null;
              lastPinchDist = 0;
              for (let j = 0; j < e.touches.length; j++) {
                if (e.touches[j].target === dom) {
                  activeTouchId = e.touches[j].identifier;
                  touchLastX = e.touches[j].clientX;
                  touchLastY = e.touches[j].clientY;
                  touchMoved = true;
                  break;
                }
              }
              return;
            }
          }
        }
        if (activeTouchId === null) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === activeTouchId) {
            activeTouchId = null;
            if (!touchMoved && e.type === 'touchend') {
              placeAtClient(t.clientX, t.clientY);
            }
            break;
          }
        }
      };

      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        camOrbitRef.current.dist = Math.max(10, Math.min(48, camOrbitRef.current.dist + e.deltaY * 0.015));
      };
      const onCtx = (e: MouseEvent) => e.preventDefault();

      dom.addEventListener('mousedown', onDown);
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
      dom.addEventListener('wheel', onWheel, { passive: false });
      dom.addEventListener('contextmenu', onCtx);
      dom.addEventListener('touchstart', onTouchStart, { passive: false });
      dom.addEventListener('touchmove', onTouchMove, { passive: false });
      dom.addEventListener('touchend', onTouchEnd);
      dom.addEventListener('touchcancel', onTouchEnd);

      let lastTs = performance.now();
      const renderLoop = (now: number) => {
        rafId = requestAnimationFrame(renderLoop);
        const dt = Math.min(0.08, Math.max(0.001, (now - lastTs) / 1000));
        lastTs = now;
        const o = camOrbitRef.current;
        const pan = touchPanRef.current;
        if (Math.abs(pan.x) > 1e-4 || Math.abs(pan.z) > 1e-4) {
          const sinY = Math.sin(o.yaw);
          const cosY = Math.cos(o.yaw);
          const step = 14 * dt;
          o.tx = Math.max(-18, Math.min(18, o.tx + (pan.x * cosY - pan.z * sinY) * step));
          o.tz = Math.max(-18, Math.min(18, o.tz + (-pan.x * sinY - pan.z * cosY) * step));
        }
        sr!.camera.position.set(
          o.tx + Math.sin(o.yaw) * Math.cos(o.pitch) * o.dist,
          Math.sin(o.pitch) * o.dist,
          o.tz + Math.cos(o.yaw) * Math.cos(o.pitch) * o.dist
        );
        sr!.camera.lookAt(o.tx, 0, o.tz);
        sr!.render();
      };
      rafId = requestAnimationFrame(renderLoop);

      return () => {
        cancelAnimationFrame(rafId);
        dom.removeEventListener('mousedown', onDown);
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        dom.removeEventListener('wheel', onWheel);
        dom.removeEventListener('contextmenu', onCtx);
        dom.removeEventListener('touchstart', onTouchStart);
        dom.removeEventListener('touchmove', onTouchMove);
        dom.removeEventListener('touchend', onTouchEnd);
        dom.removeEventListener('touchcancel', onTouchEnd);
        touchPanRef.current = { x: 0, z: 0 };
        sr?.dispose();
        rendererRef.current = null;
      };
    } catch {
      // ignore webgl unavailable
    }
  }, []);

  // Rebuild 3D level preview whenever level JSON mutates
  useEffect(() => {
    const sr = rendererRef.current;
    if (!sr) return;
    sr.buildLevel(level);
    const sim = new WorldSimulation(level, { mode: 'custom' });
    sr.syncFromSimulation(sim, 0, true);
    if (gridHelperRef.current && !sr.scene.children.includes(gridHelperRef.current)) {
      sr.scene.add(gridHelperRef.current);
    }
  }, [level]);

  const handleCanvasClick = (x: number, z: number) => {
    const t = toolRef.current;
    if (t === 'select') {
      // Pick nearest entity within 2.5m
      const cur = levelRef.current;
      let best: { ref: SelectedRef; d: number } | null = null;
      const check = (col: NonNullable<SelectedRef>['collection'], id: string, px: number, pz: number) => {
        const d = Math.hypot(px - x, pz - z);
        if (d < 2.6 && (!best || d < best.d)) best = { ref: { collection: col, id } as SelectedRef, d };
      };
      cur.plates.forEach((p) => check('plates', p.id, p.position.x, p.position.z));
      cur.switches.forEach((s) => check('switches', s.id, s.position.x, s.position.z));
      cur.doors.forEach((d) => check('doors', d.id, d.position.x, d.position.z));
      cur.bridges.forEach((b) => check('bridges', b.id, b.position.x, b.position.z));
      cur.barriers.forEach((b) => check('barriers', b.id, b.position.x, b.position.z));
      cur.elevators.forEach((e) => check('elevators', e.id, e.position.x, e.position.z));
      cur.movingPlatforms.forEach((m) => check('movingPlatforms', m.id, m.start.x, m.start.z));
      cur.rotatingPlatforms.forEach((r) => check('rotatingPlatforms', r.id, r.position.x, r.position.z));
      cur.conveyors.forEach((c) => check('conveyors', c.id, c.position.x, c.position.z));
      cur.teleporters.forEach((tp) => check('teleporters', tp.id, tp.position.x, tp.position.z));
      cur.generators.forEach((g) => check('generators', g.id, g.position.x, g.position.z));
      cur.processors.forEach((pr) => check('processors', pr.id, pr.position.x, pr.position.z));
      cur.sockets.forEach((sk) => check('sockets', sk.id, sk.position.x, sk.position.z));
      cur.receivers.forEach((r) => check('receivers', r.id, r.position.x, r.position.z));
      cur.items.forEach((i) => check('items', i.id, i.position.x, i.position.z));
      cur.blocks.forEach((b) => {
        if (b.id !== 'c_floor_main') check('blocks', b.id, b.position.x, b.position.z);
      });
      check('exit', cur.exit.id, cur.exit.position.x, cur.exit.position.z);
      setSelected(best ? (best as { ref: SelectedRef }).ref : null);
      return;
    }

    commit((l) => {
      const id = makeId(t);
      const firstTrig = l.plates[0]?.id ?? l.switches[0]?.id ?? l.receivers[0]?.id;
      const defaultCond: ConditionDef = firstTrig
        ? { op: 'AND', inputs: [firstTrig] }
        : { op: 'AND', inputs: [] };

      switch (t) {
        case 'floor':
          l.blocks.push({ id, kind: 'floor', position: { x, y: -0.5, z }, size: { x: 4, y: 1, z: 4 }, material: 'porcelain' });
          setSelected({ collection: 'blocks', id });
          break;
        case 'wall':
          l.blocks.push({ id, kind: 'wall', position: { x, y: 1.8, z }, size: { x: 4, y: 3.6, z: 0.5 }, material: 'porcelain' });
          setSelected({ collection: 'blocks', id });
          break;
        case 'glass':
          l.blocks.push({ id, kind: 'glass', position: { x, y: 1.8, z }, size: { x: 4, y: 3.6, z: 0.35 }, material: 'glass' });
          setSelected({ collection: 'blocks', id });
          break;
        case 'platform':
          l.blocks.push({ id, kind: 'platform', position: { x, y: 1.0, z }, size: { x: 4, y: 2.0, z: 4 }, material: 'stone' });
          setSelected({ collection: 'blocks', id });
          break;
        case 'plate':
          l.plates.push({ id, position: { x, y: 0, z }, size: 2.2, label: `Plate ${l.plates.length + 1}`, color: '#22D3EE' });
          setSelected({ collection: 'plates', id });
          break;
        case 'toggle_switch':
          l.switches.push({ id, kind: 'toggle', position: { x, y: 0, z }, label: `Toggle ${l.switches.length + 1}`, color: '#8B5CF6' });
          setSelected({ collection: 'switches', id });
          break;
        case 'timed_switch':
          l.switches.push({ id, kind: 'timed', position: { x, y: 0, z }, durationSeconds: 15, label: `Timed ${l.switches.length + 1}`, color: '#F472B6' });
          setSelected({ collection: 'switches', id });
          break;
        case 'receiver':
          l.receivers.push({ id, position: { x, y: 0, z }, label: `Receiver ${l.receivers.length + 1}`, color: '#FBBF24' });
          setSelected({ collection: 'receivers', id });
          break;
        case 'door':
          l.doors.push({ id, position: { x, y: 1.9, z }, size: { x: 3.8, y: 3.8, z: 0.45 }, condition: defaultCond, color: '#22D3EE' });
          if (firstTrig) l.wires.push({ fromId: firstTrig, toId: id, color: '#22D3EE' });
          setSelected({ collection: 'doors', id });
          break;
        case 'bridge':
          l.bridges.push({ id, position: { x, y: -0.2, z }, size: { x: 3.8, y: 0.4, z: 6 }, condition: defaultCond, color: '#FBBF24' });
          if (firstTrig) l.wires.push({ fromId: firstTrig, toId: id, color: '#FBBF24' });
          setSelected({ collection: 'bridges', id });
          break;
        case 'barrier':
          l.barriers.push({ id, position: { x, y: 1.8, z }, size: { x: 4, y: 3.6, z: 0.35 }, deactivateCondition: defaultCond, color: '#F472B6' });
          if (firstTrig) l.wires.push({ fromId: firstTrig, toId: id, color: '#F472B6' });
          setSelected({ collection: 'barriers', id });
          break;
        case 'elevator':
          l.elevators.push({ id, position: { x, y: -0.2, z }, topY: 2.0, size: { x: 3, y: 0.4, z: 3 }, speed: 2.4, condition: defaultCond, color: '#34D399' });
          setSelected({ collection: 'elevators', id });
          break;
        case 'moving_platform':
          l.movingPlatforms.push({
            id,
            start: { x, y: -0.22, z },
            end: { x, y: -0.22, z: z - 6 },
            size: { x: 3.8, y: 0.44, z: 3.0 },
            speed: 3.2,
            pauseSeconds: 1.5,
            mode: 'pingpong',
            condition: firstTrig ? defaultCond : undefined,
            color: '#22D3EE',
          });
          setSelected({ collection: 'movingPlatforms', id });
          break;
        case 'rotating_platform':
          l.rotatingPlatforms.push({
            id,
            position: { x, y: -0.22, z },
            size: { x: 9.0, y: 0.44, z: 2.8 },
            angularSpeed: 0.5,
            color: '#8B5CF6',
          });
          setSelected({ collection: 'rotatingPlatforms', id });
          break;
        case 'conveyor':
          l.conveyors.push({ id, position: { x, y: -0.05, z }, size: { x: 6, y: 0.25, z: 2.2 }, direction: { x: 1, z: 0 }, speed: 3.0 });
          setSelected({ collection: 'conveyors', id });
          break;
        case 'teleporter_pair': {
          const idB = makeId('tp_b');
          l.teleporters.push(
            { id, position: { x, y: 0, z }, targetId: idB, color: '#8B5CF6' },
            { id: idB, position: { x: Math.min(16, x + 6), y: 0, z }, targetId: id, color: '#8B5CF6' }
          );
          setSelected({ collection: 'teleporters', id });
          break;
        }
        case 'generator_cube':
          l.generators.push({
            id,
            position: { x, y: 0, z },
            spawnOffset: { x: 2.0, y: 0.65, z: 0 },
            itemKind: 'energy_cube',
            maxSpawn: 4,
            cooldownSeconds: 2.0,
            autoSpawn: false,
            label: `Cube Gen ${l.generators.length + 1}`,
          });
          setSelected({ collection: 'generators', id });
          break;
        case 'generator_raw':
          l.generators.push({
            id,
            position: { x, y: 0, z },
            spawnOffset: { x: 2.0, y: 0.65, z: 0 },
            itemKind: 'raw_material',
            maxSpawn: 4,
            cooldownSeconds: 2.0,
            autoSpawn: false,
            label: `Raw Gen ${l.generators.length + 1}`,
          });
          setSelected({ collection: 'generators', id });
          break;
        case 'processor':
          l.processors.push({
            id,
            position: { x, y: 0, z },
            inputKind: 'raw_material',
            outputKind: 'refined_core',
            outputOffset: { x: 2.2, y: 0.65, z: 0 },
            processSeconds: 2.4,
            powerCondition: firstTrig ? defaultCond : undefined,
            label: `Refiner ${l.processors.length + 1}`,
          });
          setSelected({ collection: 'processors', id });
          break;
        case 'socket':
          l.sockets.push({
            id,
            position: { x, y: 0, z },
            accepts: ['energy_cube', 'refined_core'],
            structureKind: 'solar_spire',
            label: `Socket ${l.sockets.length + 1}`,
            color: '#34D399',
          });
          setSelected({ collection: 'sockets', id });
          break;
        case 'crate':
          l.items.push({ id, kind: 'crate', position: { x, y: 0.5, z } });
          setSelected({ collection: 'items', id });
          break;
        case 'energy_cube':
          l.items.push({ id, kind: 'energy_cube', position: { x, y: 0.5, z } });
          setSelected({ collection: 'items', id });
          break;
        case 'raw_material':
          l.items.push({ id, kind: 'raw_material', position: { x, y: 0.65, z } });
          setSelected({ collection: 'items', id });
          break;
        case 'spawn':
          l.spawn = { x, y: 0, z };
          break;
        case 'exit':
          l.exit.position = { x, y: 0, z };
          setSelected({ collection: 'exit', id: l.exit.id });
          break;
      }
      return l;
    });
  };

  // All available signal source triggers for visual wiring (includes sockets & logic gates)
  const triggers = [
    ...level.plates.map((p) => ({ id: p.id, label: p.label ?? p.id })),
    ...level.switches.map((s) => ({ id: s.id, label: s.label ?? s.id })),
    ...level.receivers.map((r) => ({ id: r.id, label: r.label ?? r.id })),
    ...level.sockets.map((sk) => ({ id: sk.id, label: sk.label ?? sk.id })),
    ...level.logicGates
      .filter((g) => !(selected?.collection === 'logicGates' && selected.id === g.id))
      .map((g) => ({ id: g.id, label: `Gate: ${g.label ?? g.condition.op}` })),
  ];

  const getSelectedObj = (): {
    position?: { x: number; y: number; z: number };
    start?: { x: number; y: number; z: number };
    end?: { x: number; y: number; z: number };
    size?: { x: number; y: number; z: number };
    rotationY?: number;
    condition?: ConditionDef;
    deactivateCondition?: ConditionDef;
    powerCondition?: ConditionDef;
    label?: string;
  } | null => {
    if (!selected) return null;
    if (selected.collection === 'exit') return level.exit;
    const arr = level[selected.collection] as Array<{ id: string }>;
    return (arr.find((x) => x.id === selected.id) as ReturnType<typeof getSelectedObj>) ?? null;
  };

  const selObj = getSelectedObj();
  const selPos = selObj?.position ?? selObj?.start ?? null;

  const nudgeSelected = (dx: number, dy: number, dz: number) => {
    if (!selected || selected.collection === 'logicGates') return;
    commit((l) => {
      if (selected.collection === 'exit') {
        l.exit.position.x += dx;
        l.exit.position.y += dy;
        l.exit.position.z += dz;
        return l;
      }
      if (selected.collection === 'movingPlatforms') {
        const mp = l.movingPlatforms.find((o) => o.id === selected.id);
        if (mp) {
          mp.start.x += dx;
          mp.start.y += dy;
          mp.start.z += dz;
          mp.end.x += dx;
          mp.end.y += dy;
          mp.end.z += dz;
        }
        return l;
      }
      const arr = l[selected.collection] as Array<{ id: string; position?: { x: number; y: number; z: number } }>;
      const it = arr.find((o) => o.id === selected.id);
      if (it?.position) {
        it.position.x += dx;
        it.position.y += dy;
        it.position.z += dz;
      }
      return l;
    });
  };

  const nudgeMovingEnd = (dx: number, dy: number, dz: number) => {
    if (!selected || selected.collection !== 'movingPlatforms') return;
    commit((l) => {
      const mp = l.movingPlatforms.find((o) => o.id === selected.id);
      if (mp) {
        mp.end.x += dx;
        mp.end.y += dy;
        mp.end.z += dz;
      }
      return l;
    });
  };

  const addLogicGate = (op: ConditionDef['op']) => {
    const id = makeId('gate');
    const cond: ConditionDef =
      op === 'TIMED_HOLD'
        ? { op, inputs: [], holdSeconds: 1.5 }
        : op === 'SIMULTANEOUS'
          ? { op, inputs: [], windowSeconds: 1.5 }
          : { op, inputs: [] };
    commit((l) => {
      l.logicGates.push({ id, condition: cond, label: `${op} ${l.logicGates.length + 1}` });
      return l;
    });
    setSelected({ collection: 'logicGates', id });
  };

  const rotateSelected = () => {
    if (!selected || selected.collection === 'exit') return;
    commit((l) => {
      const arr = l[selected.collection] as Array<{ id: string; rotationY?: number }>;
      const it = arr.find((o) => o.id === selected.id);
      if (it) it.rotationY = ((it.rotationY ?? 0) + Math.PI / 2) % (Math.PI * 2);
      return l;
    });
  };

  const scaleSelected = (sx: number, sz: number) => {
    if (!selected || selected.collection === 'exit') return;
    commit((l) => {
      const arr = l[selected.collection] as Array<{ id: string; size?: { x: number; y: number; z: number } }>;
      const it = arr.find((o) => o.id === selected.id);
      if (it?.size) {
        it.size.x = Math.max(0.5, Math.min(28, it.size.x + sx));
        it.size.z = Math.max(0.35, Math.min(28, it.size.z + sz));
      }
      return l;
    });
  };

  const duplicateSelected = () => {
    if (!selected || selected.collection === 'exit' || selected.collection === 'logicGates') return;
    commit((l) => {
      const arr = l[selected.collection] as Array<{
        id: string;
        position?: { x: number; y: number; z: number };
        start?: { x: number; y: number; z: number };
        end?: { x: number; y: number; z: number };
      }>;
      const it = arr.find((o) => o.id === selected.id);
      if (!it) return l;
      const copy = JSON.parse(JSON.stringify(it)) as typeof it;
      copy.id = makeId(selected.collection);
      if (copy.position) copy.position.x += 2;
      if (copy.start) copy.start.x += 2;
      if (copy.end) copy.end.x += 2;
      arr.push(copy);
      setSelected({ collection: selected.collection, id: copy.id });
      return l;
    });
  };

  const deleteSelected = () => {
    if (!selected || selected.collection === 'exit') return;
    commit((l) => {
      const arr = l[selected.collection] as Array<{ id: string }>;
      const idx = arr.findIndex((o) => o.id === selected.id);
      if (idx >= 0) arr.splice(idx, 1);
      l.wires = l.wires.filter((w) => w.fromId !== selected.id && w.toId !== selected.id);
      return l;
    });
    setSelected(null);
  };

  const toggleWireInput = (triggerId: string) => {
    if (!selected) return;
    commit((l) => {
      const applyToCond = (cond: ConditionDef, targetId: string, preserveOp = false): ConditionDef => {
        const cur = (cond.inputs ?? []).filter((x): x is string => typeof x === 'string');
        const has = cur.includes(triggerId);
        const next = has ? cur.filter((x) => x !== triggerId) : [...cur, triggerId];
        if (!preserveOp) {
          l.wires = l.wires.filter((w) => !(w.fromId === triggerId && w.toId === targetId));
          if (!has) l.wires.push({ fromId: triggerId, toId: targetId, color: '#22D3EE' });
        }
        if (preserveOp) {
          return { ...cond, inputs: cond.op === 'NOT' ? next.slice(-1) : next };
        }
        return { op: cond.op === 'OR' ? 'OR' : 'AND', inputs: next };
      };

      if (selected.collection === 'exit') {
        l.exit.condition = applyToCond(l.exit.condition, l.exit.id);
      } else if (selected.collection === 'doors') {
        const d = l.doors.find((x) => x.id === selected.id);
        if (d) d.condition = applyToCond(d.condition, d.id);
      } else if (selected.collection === 'bridges') {
        const b = l.bridges.find((x) => x.id === selected.id);
        if (b) b.condition = applyToCond(b.condition, b.id);
      } else if (selected.collection === 'elevators') {
        const e = l.elevators.find((x) => x.id === selected.id);
        if (e) e.condition = applyToCond(e.condition ?? { op: 'AND', inputs: [] }, e.id);
      } else if (selected.collection === 'movingPlatforms') {
        const mp = l.movingPlatforms.find((x) => x.id === selected.id);
        if (mp) {
          const next = applyToCond(mp.condition ?? { op: 'AND', inputs: [] }, mp.id);
          mp.condition = (next.inputs?.length ?? 0) > 0 ? next : undefined;
        }
      } else if (selected.collection === 'processors') {
        const pr = l.processors.find((x) => x.id === selected.id);
        if (pr) {
          const next = applyToCond(pr.powerCondition ?? { op: 'AND', inputs: [] }, pr.id);
          pr.powerCondition = (next.inputs?.length ?? 0) > 0 ? next : undefined;
        }
      } else if (selected.collection === 'barriers') {
        const b = l.barriers.find((x) => x.id === selected.id);
        if (b) b.deactivateCondition = applyToCond(b.deactivateCondition, b.id);
      } else if (selected.collection === 'logicGates') {
        const g = l.logicGates.find((x) => x.id === selected.id);
        if (g) g.condition = applyToCond(g.condition, g.id, true);
      }
      return l;
    });
  };

  const toggleAndOrOp = () => {
    if (!selected || selected.collection === 'logicGates') return;
    commit((l) => {
      const flip = (c?: ConditionDef): ConditionDef | undefined =>
        c ? { ...c, op: c.op === 'OR' ? 'AND' : 'OR' } : undefined;
      if (selected.collection === 'exit') l.exit.condition = flip(l.exit.condition)!;
      if (selected.collection === 'doors') {
        const d = l.doors.find((x) => x.id === selected.id);
        if (d) d.condition = flip(d.condition)!;
      }
      if (selected.collection === 'bridges') {
        const b = l.bridges.find((x) => x.id === selected.id);
        if (b) b.condition = flip(b.condition)!;
      }
      if (selected.collection === 'elevators') {
        const e = l.elevators.find((x) => x.id === selected.id);
        if (e?.condition) e.condition = flip(e.condition);
      }
      if (selected.collection === 'movingPlatforms') {
        const mp = l.movingPlatforms.find((x) => x.id === selected.id);
        if (mp?.condition) mp.condition = flip(mp.condition);
      }
      if (selected.collection === 'processors') {
        const pr = l.processors.find((x) => x.id === selected.id);
        if (pr?.powerCondition) pr.powerCondition = flip(pr.powerCondition);
      }
      if (selected.collection === 'barriers') {
        const b = l.barriers.find((x) => x.id === selected.id);
        if (b) b.deactivateCondition = flip(b.deactivateCondition)!;
      }
      return l;
    });
  };

  const openShareModal = async () => {
    try {
      const code = await encodeLevelShareCode(level);
      setShareCode(code);
      setPasteCode('');
      setShareOpen(true);
    } catch {
      pushToast({ kind: 'warning', title: 'Could not encode share code.' });
    }
  };

  const importShareCode = async () => {
    const res = await decodeLevelShareCode(pasteCode);
    if (!res.valid || !res.level) {
      setImportError(res.errors.join(' '));
      return;
    }
    setImportError(null);
    commit(() => res.level!);
    setShareOpen(false);
    pushToast({ kind: 'info', title: `Imported shared level "${res.level.name}"` });
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(level, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${level.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.afterimage.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ kind: 'info', title: 'Exported Level JSON' });
  };

  const importJsonFile = async (file: File) => {
    const text = await file.text();
    const res = parseAndValidateLevelJson(text);
    if (!res.valid || !res.level) {
      setImportError(res.errors.join(' '));
      return;
    }
    setImportError(null);
    commit(() => res.level!);
    pushToast({ kind: 'info', title: `Imported "${res.level.name}"` });
  };

  const supportsWiring =
    selected?.collection === 'exit' ||
    selected?.collection === 'doors' ||
    selected?.collection === 'bridges' ||
    selected?.collection === 'elevators' ||
    selected?.collection === 'barriers' ||
    selected?.collection === 'movingPlatforms' ||
    selected?.collection === 'processors' ||
    selected?.collection === 'logicGates';

  const activeCond =
    selected?.collection === 'barriers'
      ? selObj?.deactivateCondition
      : selected?.collection === 'processors'
        ? selObj?.powerCondition ?? { op: 'AND' as const, inputs: [] }
        : selected?.collection === 'movingPlatforms'
          ? selObj?.condition ?? { op: 'AND' as const, inputs: [] }
          : selObj?.condition;
  const activeInputs = (activeCond?.inputs ?? []).filter((x): x is string => typeof x === 'string');

  return (
    <div className="editor-shell" data-testid="level-creator">
      {/* Top Toolbar */}
      <header className="editor-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button className="btn btn-secondary btn-xs" onClick={() => setScreen('menu')}>
            <ArrowLeft size={14} /> Exit
          </button>
          <input
            className="text-input"
            value={level.name}
            onChange={(e) => setLevel((l) => ({ ...l, name: e.target.value }))}
            style={{ width: 170, fontWeight: 700 }}
            aria-label="Level name"
          />
          <select
            className="text-input"
            value={level.worldId}
            onChange={(e) => {
              const wid = e.target.value as WorldThemeId;
              commit((l) => ({ ...l, worldId: wid, worldName: WORLD_THEMES[wid].name }));
            }}
            aria-label="World theme"
          >
            {WORLD_ORDER.map((w) => (
              <option key={w} value={w} style={{ background: '#080C18' }}>
                {WORLD_THEMES[w].name}
              </option>
            ))}
          </select>
          <select
            className="text-input"
            value={gridSnap}
            onChange={(e) => setGridSnap(Number(e.target.value))}
            aria-label="Grid snap"
          >
            <option value={0.5} style={{ background: '#080C18' }}>Snap 0.5m</option>
            <option value={1} style={{ background: '#080C18' }}>Snap 1.0m</option>
            <option value={2} style={{ background: '#080C18' }}>Snap 2.0m</option>
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button className="btn btn-secondary btn-xs" disabled={undoStack.length === 0} onClick={handleUndo}>
            <Undo2 size={13} />
          </button>
          <button className="btn btn-secondary btn-xs" disabled={redoStack.length === 0} onClick={handleRedo}>
            <Redo2 size={13} />
          </button>
          <button
            className="btn btn-secondary btn-xs"
            onClick={() => void saveCustomLevel({ ...level, createdAt: Date.now() })}
          >
            <Save size={13} /> Save
          </button>
          <button className="btn btn-secondary btn-xs" onClick={exportJson}>
            <Download size={13} /> Export
          </button>
          <button
            className="btn btn-secondary btn-xs"
            onClick={() => void openShareModal()}
            data-testid="btn-share-code"
          >
            <Link2 size={13} /> Share Code
          </button>
          <label className="btn btn-secondary btn-xs" style={{ cursor: 'pointer' }}>
            <Upload size={13} /> Import
            <input
              type="file"
              accept=".json,application/json"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void importJsonFile(f);
                e.currentTarget.value = '';
              }}
            />
          </label>
          <button
            className="btn btn-primary btn-xs"
            onClick={() => startLevel(cloneLevel(level), 'custom', true)}
          >
            <Play size={13} fill="currentColor" /> Test Level
          </button>
        </div>
      </header>

      {/* Left Component Palette */}
      <aside className="editor-sidebar">
        <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', marginBottom: 8 }}>
          {showTouch
            ? 'Tap grid to place · Drag to orbit · Pinch to zoom · Joystick to pan'
            : 'Left-click grid to place · Right-drag or Shift-drag to orbit · Scroll to zoom'}
        </div>
        {['Mode', 'Architecture', 'Triggers', 'Mechanisms', 'Automation', 'Objects', 'Markers'].map((grp) => (
          <div key={grp} style={{ marginBottom: 12 }}>
            <div style={{ fontSize: '0.66rem', fontWeight: 700, letterSpacing: '0.12em', color: 'var(--cyan)', marginBottom: 5, textTransform: 'uppercase' }}>
              {grp}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {PALETTE.filter((p) => p.group === grp).map((p) => (
                <button
                  key={p.kind}
                  className={`btn btn-xs ${tool === p.kind ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ justifyContent: 'flex-start' }}
                  onClick={() => setTool(p.kind)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </aside>

      {/* Center 3D Viewport */}
      <div style={{ position: 'relative', overflow: 'hidden' }}>
        <div ref={viewportRef} className="canvas-layer" />
        {showTouch && !shareOpen && (
          <div
            className="touch-layer"
            style={{ opacity: settings.controlOpacity }}
            data-testid="editor-touch-controls"
          >
            <VirtualJoystick
              onChange={handleTouchPan}
              basePx={92}
              compact
              label="PAN"
              ariaLabel="Pan editor camera"
              testId="editor-joystick"
              style={{ left: 12, bottom: 12 }}
            />
          </div>
        )}
        {importError && (
          <div
            style={{
              position: 'absolute',
              top: 10,
              left: 10,
              right: 10,
              padding: '8px 12px',
              borderRadius: 10,
              background: 'rgba(136, 19, 55, 0.92)',
              fontSize: '0.78rem',
            }}
          >
            Import validation failed: {importError}
          </div>
        )}
      </div>

      {/* Right Inspector & Load Saved */}
      <aside className="editor-sidebar right">
        <div style={{ fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.12em', color: 'var(--lavender)', marginBottom: 8 }}>
          INSPECTOR
        </div>

        {selObj && selected ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="tag">{selected.collection}</div>
            {selPos && (
              <>
                <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>
                  Pos: ({selPos.x.toFixed(1)}, {selPos.y.toFixed(1)}, {selPos.z.toFixed(1)})
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
                  <button className="btn btn-secondary btn-xs mono" onClick={() => nudgeSelected(-gridSnap, 0, 0)}>-X</button>
                  <button className="btn btn-secondary btn-xs mono" onClick={() => nudgeSelected(0, 0, -gridSnap)}>-Z</button>
                  <button className="btn btn-secondary btn-xs mono" onClick={() => nudgeSelected(gridSnap, 0, 0)}>+X</button>
                  <button className="btn btn-secondary btn-xs mono" onClick={() => nudgeSelected(0, -0.5, 0)}>-Y</button>
                  <button className="btn btn-secondary btn-xs mono" onClick={() => nudgeSelected(0, 0, gridSnap)}>+Z</button>
                  <button className="btn btn-secondary btn-xs mono" onClick={() => nudgeSelected(0, 0.5, 0)}>+Y</button>
                </div>
              </>
            )}

            {selected.collection === 'movingPlatforms' && selObj.end && (
              <div>
                <div className="mono" style={{ fontSize: '0.68rem', color: 'var(--cyan)', marginBottom: 4 }}>
                  End: ({selObj.end.x.toFixed(1)}, {selObj.end.y.toFixed(1)}, {selObj.end.z.toFixed(1)})
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
                  <button className="btn btn-secondary btn-xs mono" onClick={() => nudgeMovingEnd(-gridSnap, 0, 0)}>-eX</button>
                  <button className="btn btn-secondary btn-xs mono" onClick={() => nudgeMovingEnd(0, 0, -gridSnap)}>-eZ</button>
                  <button className="btn btn-secondary btn-xs mono" onClick={() => nudgeMovingEnd(gridSnap, 0, 0)}>+eX</button>
                  <button className="btn btn-secondary btn-xs mono" onClick={() => nudgeMovingEnd(0, -0.5, 0)}>-eY</button>
                  <button className="btn btn-secondary btn-xs mono" onClick={() => nudgeMovingEnd(0, 0, gridSnap)}>+eZ</button>
                  <button className="btn btn-secondary btn-xs mono" onClick={() => nudgeMovingEnd(0, 0.5, 0)}>+eY</button>
                </div>
              </div>
            )}

            {selObj.size && (
              <div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', marginBottom: 4 }}>
                  Scale W/D ({selObj.size.x.toFixed(1)} × {selObj.size.z.toFixed(1)})
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button className="btn btn-secondary btn-xs mono" onClick={() => scaleSelected(-1, 0)}>-W</button>
                  <button className="btn btn-secondary btn-xs mono" onClick={() => scaleSelected(1, 0)}>+W</button>
                  <button className="btn btn-secondary btn-xs mono" onClick={() => scaleSelected(0, -1)}>-D</button>
                  <button className="btn btn-secondary btn-xs mono" onClick={() => scaleSelected(0, 1)}>+D</button>
                </div>
              </div>
            )}

            {selected.collection !== 'exit' && (
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                {selected.collection !== 'logicGates' && (
                  <>
                    <button className="btn btn-secondary btn-xs" onClick={rotateSelected}>
                      <RotateCw size={12} /> 90°
                    </button>
                    <button className="btn btn-secondary btn-xs" onClick={duplicateSelected}>
                      <Copy size={12} /> Dup
                    </button>
                  </>
                )}
                <button className="btn btn-danger btn-xs" onClick={deleteSelected}>
                  <Trash2 size={12} /> Del
                </button>
              </div>
            )}

            {/* Signal Wiring for doors, bridges, elevators, moving platforms, processors, barriers, logic gates, exit */}
            {supportsWiring && activeCond && (
              <div style={{ borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--cyan)' }}>
                    Linked Triggers ({activeCond.op})
                  </span>
                  {selected.collection !== 'logicGates' && (
                    <button className="btn btn-ghost btn-xs mono" onClick={toggleAndOrOp}>
                      {activeCond.op === 'OR' ? '→ AND' : '→ OR'}
                    </button>
                  )}
                </div>
                {triggers.length === 0 ? (
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>
                    Place a pressure plate, switch, receiver, socket, or logic gate first.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {triggers.map((tr) => {
                      const on = activeInputs.includes(tr.id);
                      return (
                        <button
                          key={tr.id}
                          className={`btn btn-xs ${on ? 'btn-primary' : 'btn-secondary'}`}
                          style={{ justifyContent: 'space-between' }}
                          onClick={() => toggleWireInput(tr.id)}
                        >
                          <span>{tr.label}</span>
                          <span>{on ? 'ON' : 'OFF'}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <p style={{ fontSize: '0.78rem', color: 'var(--text-dim)' }}>
            Select any object with the Select tool or place a new one to adjust position, rotation, scale, and logic links.
          </p>
        )}

        {/* Advanced Logic Gate Nodes */}
        <div style={{ marginTop: 18, borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 12 }}>
          <div style={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.12em', color: 'var(--cyan)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
            <Cpu size={12} /> LOGIC GATES ({level.logicGates.length})
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
            {GATE_OPS.map((g) => (
              <button
                key={g.op}
                className="btn btn-secondary btn-xs mono"
                onClick={() => addLogicGate(g.op)}
              >
                + {g.label}
              </button>
            ))}
          </div>
          {level.logicGates.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {level.logicGates.map((g) => (
                <button
                  key={g.id}
                  className={`btn btn-xs ${selected?.collection === 'logicGates' && selected.id === g.id ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ justifyContent: 'space-between' }}
                  onClick={() => setSelected({ collection: 'logicGates', id: g.id })}
                >
                  <span>{g.label ?? g.id}</span>
                  <span className="mono">{g.condition.inputs?.length ?? 0} in</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Load Saved Custom Levels */}
        <div style={{ marginTop: 22, borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 12 }}>
          <div style={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.12em', color: 'var(--text-dim)', marginBottom: 6 }}>
            SAVED LOCAL LEVELS ({customLevels.length})
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <button
              className="btn btn-ghost btn-xs"
              style={{ justifyContent: 'flex-start', color: 'var(--cyan)' }}
              onClick={() => {
                setLevel(createStarterCustomLevel());
                setSelected(null);
              }}
            >
              + New Blank Chamber
            </button>
            {customLevels.map((cl) => (
              <button
                key={cl.id}
                className="btn btn-secondary btn-xs"
                style={{ justifyContent: 'flex-start' }}
                onClick={() => {
                  setLevel(cloneLevel(cl));
                  setSelected(null);
                }}
              >
                {cl.name}
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Compact Share Code Modal (zero backend needed, strictly schema-validated) */}
      {shareOpen && (
        <div className="modal-backdrop">
          <div className="glass-panel modal-card" style={{ maxWidth: 520, width: '92%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Shareable Level Code</h3>
              <button className="btn btn-ghost btn-xs" onClick={() => setShareOpen(false)}>
                <X size={15} />
              </button>
            </div>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-dim)', marginTop: 0 }}>
              Compressed static-site code — copy the link or raw code to share anywhere without an account. Imported codes are strictly schema-validated.
            </p>
            <textarea
              readOnly
              value={shareCode}
              rows={3}
              className="mono"
              style={{
                width: '100%',
                borderRadius: 8,
                padding: 8,
                fontSize: '0.7rem',
                background: 'rgba(10,16,28,0.85)',
                color: '#E2E8F0',
                border: '1px solid rgba(255,255,255,0.12)',
                resize: 'none',
              }}
            />
            <div style={{ display: 'flex', gap: 8, marginTop: 8, marginBottom: 16 }}>
              <button
                className="btn btn-primary btn-xs"
                onClick={() => {
                  const url = buildShareableLevelUrl(shareCode);
                  void navigator.clipboard?.writeText(url);
                  pushToast({ kind: 'info', title: 'Copied shareable #level link!' });
                }}
              >
                <Link2 size={13} /> Copy Link
              </button>
              <button
                className="btn btn-secondary btn-xs"
                onClick={() => {
                  void navigator.clipboard?.writeText(shareCode);
                  pushToast({ kind: 'info', title: 'Copied compact code!' });
                }}
              >
                <Copy size={13} /> Copy Code
              </button>
            </div>

            <div style={{ borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 12 }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, marginBottom: 6 }}>
                Import from Code or Link
              </div>
              <textarea
                value={pasteCode}
                onChange={(e) => setPasteCode(e.target.value)}
                placeholder="Paste AI1_... / AI0_... code or full #level=... link"
                rows={2}
                className="mono"
                style={{
                  width: '100%',
                  borderRadius: 8,
                  padding: 8,
                  fontSize: '0.72rem',
                  background: 'rgba(10,16,28,0.85)',
                  color: '#E2E8F0',
                  border: '1px solid rgba(255,255,255,0.12)',
                  resize: 'none',
                }}
              />
              <button
                className="btn btn-primary btn-xs"
                style={{ marginTop: 8 }}
                disabled={!pasteCode.trim()}
                onClick={() => void importShareCode()}
              >
                Validate &amp; Load Level
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
