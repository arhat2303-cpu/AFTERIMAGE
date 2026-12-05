import { AFTERIMAGE_COLORS, RECORD_INTERVAL, type PatternShape } from '@/game/core/constants';
import type {
  AnimationState,
  InteractionEventType,
  RecordedEvent,
  RecordedFrame,
  TimelineRecording,
  Vec3,
} from '@/game/core/types';
import { makeId } from '@/utils/math';

export const EVENT_PRIORITY: Record<InteractionEventType, number> = {
  hold_switch_end: 1,
  release: 2,
  insert_socket: 3,
  grab: 4,
  interact_switch: 5,
  hold_switch_start: 6,
  rotate_mirror: 6,
  temporal_lock: 6,
  activate_generator: 7,
  terminal: 8,
  jump: 9,
};

export interface FrameCaptureInput {
  tick: number;
  position: Vec3;
  yaw: number;
  animState: AnimationState;
  animPhase: number;
  grounded: boolean;
  carryingId: string | null;
  gravityFlipped?: boolean;
}

export class TimelineRecorder {
  private readonly maxTicks: number;
  private timelineId: string;
  private frames: RecordedFrame[] = [];
  private events: RecordedEvent[] = [];
  private lastRecordedTick = -1;
  private eventSeq = 0;

  constructor(maxTicks: number) {
    this.maxTicks = maxTicks;
    this.timelineId = makeId('tl');
  }

  reset(): void {
    this.timelineId = makeId('tl');
    this.frames = [];
    this.events = [];
    this.lastRecordedTick = -1;
    this.eventSeq = 0;
  }

  get id(): string {
    return this.timelineId;
  }

  get frameCount(): number {
    return this.frames.length;
  }

  get eventCount(): number {
    return this.events.length;
  }

  captureFrame(input: FrameCaptureInput, force = false): void {
    if (input.tick < 0 || input.tick > this.maxTicks) return;
    if (!force && this.lastRecordedTick === input.tick) return;
    if (!force && input.tick !== 0 && input.tick % RECORD_INTERVAL !== 0) return;

    const frame: RecordedFrame = {
      tick: input.tick,
      x: Math.round(input.position.x * 10000) / 10000,
      y: Math.round(input.position.y * 10000) / 10000,
      z: Math.round(input.position.z * 10000) / 10000,
      yaw: Math.round(input.yaw * 10000) / 10000,
      animState: input.animState,
      animPhase: Math.round(input.animPhase * 1000) / 1000,
      grounded: input.grounded,
      carryingId: input.carryingId,
      ...(input.gravityFlipped ? { gravityFlipped: true } : {}),
    };

    if (this.frames.length > 0 && this.frames[this.frames.length - 1].tick === input.tick) {
      this.frames[this.frames.length - 1] = frame;
    } else {
      this.frames.push(frame);
    }
    this.lastRecordedTick = input.tick;
  }

  recordEvent(
    tick: number,
    type: InteractionEventType,
    targetId?: string,
    position?: Vec3
  ): RecordedEvent {
    this.eventSeq += 1;
    const ev: RecordedEvent = {
      id: `${this.timelineId}_ev_${this.eventSeq}`,
      tick: Math.max(0, Math.min(this.maxTicks, tick)),
      type,
      targetId,
      position: position
        ? {
            x: Math.round(position.x * 10000) / 10000,
            y: Math.round(position.y * 10000) / 10000,
            z: Math.round(position.z * 10000) / 10000,
          }
        : undefined,
      priority: EVENT_PRIORITY[type],
    };
    this.events.push(ev);
    return ev;
  }

  finalize(options: {
    order: number;
    endTick: number;
    finalState?: FrameCaptureInput;
    name?: string;
    color?: string;
    shape?: PatternShape;
    paletteColors?: string[];
    afterEndBehavior?: 'hold' | 'vanish';
    reuseId?: string;
  }): TimelineRecording | null {
    if (options.finalState) {
      this.captureFrame(options.finalState, true);
    }
    if (this.frames.length === 0) return null;

    const preset = AFTERIMAGE_COLORS[(options.order - 1) % AFTERIMAGE_COLORS.length];
    const paletteColor =
      options.paletteColors && options.paletteColors.length > 0
        ? options.paletteColors[(options.order - 1) % options.paletteColors.length]
        : preset.hex;

    const finalId = options.reuseId ?? this.timelineId;
    const remappedEvents = this.events
      .map((ev, idx) => ({
        ...ev,
        id: `${finalId}_ev_${idx + 1}`,
        position: ev.position ? { ...ev.position } : undefined,
      }))
      .sort((a, b) => a.tick - b.tick || a.priority - b.priority);

    const durationTicks = Math.max(
      1,
      Math.min(this.maxTicks, Math.max(options.endTick, this.frames[this.frames.length - 1].tick))
    );

    const recording: TimelineRecording = {
      id: finalId,
      order: options.order,
      name: options.name ?? `Echo ${String(options.order).padStart(2, '0')}`,
      color: options.color ?? paletteColor,
      shape: options.shape ?? preset.shape,
      enabled: true,
      groupId: 'none',
      delayTicks: 0,
      originalDelayTicks: 0,
      durationTicks,
      afterEndBehavior: options.afterEndBehavior ?? 'hold',
      frames: this.frames.map((f) => ({ ...f })),
      events: remappedEvents,
      createdAt: Date.now(),
    };

    return recording;
  }
}

export function cloneRecording(rec: TimelineRecording): TimelineRecording {
  return {
    ...rec,
    frames: rec.frames.map((f) => ({ ...f })),
    events: rec.events.map((e) => ({
      ...e,
      position: e.position ? { ...e.position } : undefined,
    })),
  };
}
