import type { TimelineGroupId, TimelineRecording } from '@/game/core/types';
import { cloneRecording } from '@/game/recording/recorder';
import { clamp } from '@/utils/math';

const MAX_HISTORY = 40;

export class TimelineManager {
  private timelines: TimelineRecording[] = [];
  private undoStack: TimelineRecording[][] = [];
  private redoStack: TimelineRecording[][] = [];
  private maxTicks: number;

  constructor(maxTicks: number, initial: TimelineRecording[] = []) {
    this.maxTicks = maxTicks;
    this.timelines = initial.map(cloneRecording);
  }

  private snapshot(): TimelineRecording[] {
    return this.timelines.map(cloneRecording);
  }

  private pushUndo(): void {
    this.undoStack.push(this.snapshot());
    if (this.undoStack.length > MAX_HISTORY) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  setMaxTicks(maxTicks: number): void {
    this.maxTicks = maxTicks;
  }

  getAll(): TimelineRecording[] {
    return this.timelines;
  }

  getCloned(): TimelineRecording[] {
    return this.snapshot();
  }

  getById(id: string): TimelineRecording | undefined {
    return this.timelines.find((t) => t.id === id);
  }

  getActiveCount(): number {
    let n = 0;
    for (const t of this.timelines) if (t.enabled) n++;
    return n;
  }

  getNextOrder(): number {
    let maxOrder = 0;
    for (const t of this.timelines) {
      if (t.order > maxOrder) maxOrder = t.order;
    }
    return maxOrder + 1;
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  load(recordings: TimelineRecording[]): void {
    this.timelines = recordings.map(cloneRecording);
    this.undoStack = [];
    this.redoStack = [];
  }

  clear(): void {
    if (this.timelines.length === 0) return;
    this.pushUndo();
    this.timelines = [];
  }

  add(recording: TimelineRecording): void {
    this.pushUndo();
    this.timelines.push(cloneRecording(recording));
  }

  replace(id: string, replacement: TimelineRecording): boolean {
    const idx = this.timelines.findIndex((t) => t.id === id);
    if (idx === -1) return false;
    this.pushUndo();
    const prev = this.timelines[idx];
    this.timelines[idx] = {
      ...cloneRecording(replacement),
      id: prev.id,
      order: prev.order,
      name: prev.name,
      color: prev.color,
      shape: prev.shape,
      groupId: prev.groupId,
    };
    return true;
  }

  remove(id: string): boolean {
    const idx = this.timelines.findIndex((t) => t.id === id);
    if (idx === -1) return false;
    this.pushUndo();
    this.timelines.splice(idx, 1);
    return true;
  }

  rename(id: string, name: string): boolean {
    const tl = this.timelines.find((t) => t.id === id);
    const trimmed = name.trim().slice(0, 28);
    if (!tl || !trimmed || tl.name === trimmed) return false;
    this.pushUndo();
    tl.name = trimmed;
    return true;
  }

  setColor(id: string, color: string): boolean {
    const tl = this.timelines.find((t) => t.id === id);
    if (!tl || tl.color === color) return false;
    this.pushUndo();
    tl.color = color;
    return true;
  }

  setEnabled(id: string, enabled: boolean): boolean {
    const tl = this.timelines.find((t) => t.id === id);
    if (!tl || tl.enabled === enabled) return false;
    this.pushUndo();
    tl.enabled = enabled;
    return true;
  }

  solo(id: string): boolean {
    const target = this.timelines.find((t) => t.id === id);
    if (!target) return false;
    const othersEnabled = this.timelines.some((t) => t.id !== id && t.enabled);
    this.pushUndo();
    if (othersEnabled || !target.enabled) {
      for (const t of this.timelines) t.enabled = t.id === id;
    } else {
      for (const t of this.timelines) t.enabled = true;
    }
    return true;
  }

  setDelayTicks(id: string, delayTicks: number): boolean {
    const tl = this.timelines.find((t) => t.id === id);
    if (!tl) return false;
    const clamped = clamp(Math.round(delayTicks), 0, Math.max(0, this.maxTicks - 30));
    if (tl.delayTicks === clamped) return false;
    this.pushUndo();
    tl.delayTicks = clamped;
    return true;
  }

  nudgeDelay(id: string, deltaTicks: number): boolean {
    const tl = this.timelines.find((t) => t.id === id);
    if (!tl) return false;
    return this.setDelayTicks(id, tl.delayTicks + deltaTicks);
  }

  setAfterEndBehavior(id: string, behavior: 'hold' | 'vanish'): boolean {
    const tl = this.timelines.find((t) => t.id === id);
    if (!tl || tl.afterEndBehavior === behavior) return false;
    this.pushUndo();
    tl.afterEndBehavior = behavior;
    return true;
  }

  restoreOriginalTiming(id?: string): boolean {
    let changed = false;
    if (id) {
      const tl = this.timelines.find((t) => t.id === id);
      if (!tl || tl.delayTicks === tl.originalDelayTicks) return false;
      this.pushUndo();
      tl.delayTicks = tl.originalDelayTicks;
      return true;
    }
    for (const tl of this.timelines) {
      if (tl.delayTicks !== tl.originalDelayTicks) changed = true;
    }
    if (!changed) return false;
    this.pushUndo();
    for (const tl of this.timelines) {
      tl.delayTicks = tl.originalDelayTicks;
    }
    return true;
  }

  setGroup(id: string, groupId: TimelineGroupId): boolean {
    const tl = this.timelines.find((t) => t.id === id);
    if (!tl || tl.groupId === groupId) return false;
    this.pushUndo();
    tl.groupId = groupId;
    return true;
  }

  setGroupEnabled(groupId: Exclude<TimelineGroupId, 'none'>, enabled: boolean): boolean {
    const members = this.timelines.filter((t) => t.groupId === groupId);
    if (members.length === 0) return false;
    if (members.every((m) => m.enabled === enabled)) return false;
    this.pushUndo();
    for (const m of members) m.enabled = enabled;
    return true;
  }

  nudgeGroupDelay(groupId: Exclude<TimelineGroupId, 'none'>, deltaTicks: number): boolean {
    const members = this.timelines.filter((t) => t.groupId === groupId);
    if (members.length === 0 || deltaTicks === 0) return false;
    const maxDelay = Math.max(0, this.maxTicks - 30);
    const nextValues = members.map((m) => clamp(Math.round(m.delayTicks + deltaTicks), 0, maxDelay));
    if (nextValues.every((v, i) => v === members[i].delayTicks)) return false;
    this.pushUndo();
    members.forEach((m, i) => {
      m.delayTicks = nextValues[i];
    });
    return true;
  }

  undo(): boolean {
    const prev = this.undoStack.pop();
    if (!prev) return false;
    this.redoStack.push(this.snapshot());
    this.timelines = prev;
    return true;
  }

  redo(): boolean {
    const next = this.redoStack.pop();
    if (!next) return false;
    this.undoStack.push(this.snapshot());
    this.timelines = next;
    return true;
  }
}
