import type {
  AnimationState,
  RecordedEvent,
  RecordedFrame,
  TimelineRecording,
  Vec3,
} from '@/game/core/types';
import { lerp, lerpAngle } from '@/utils/math';

export interface SampledPlaybackPose {
  visible: boolean;
  standby: boolean;
  ended: boolean;
  position: Vec3;
  yaw: number;
  animState: AnimationState;
  animPhase: number;
  grounded: boolean;
  carryingId: string | null;
  gravityFlipped: boolean;
  localTick: number;
}

function idleVariant(state: AnimationState, carrying: boolean): AnimationState {
  if (carrying || state.startsWith('carry')) return 'carry_idle';
  return 'idle';
}

/**
 * Samples a recorded timeline at an authoritative world tick (or fractional render tick).
 * Consistently applies `timeline.delayTicks` so movement and events remain locked together.
 */
export function sampleTimelinePose(
  timeline: TimelineRecording,
  worldTick: number
): SampledPlaybackPose {
  const frames = timeline.frames;
  if (!timeline.enabled || frames.length === 0) {
    return {
      visible: false,
      standby: false,
      ended: true,
      position: { x: 0, y: -100, z: 0 },
      yaw: 0,
      animState: 'idle',
      animPhase: 0,
      grounded: true,
      carryingId: null,
      gravityFlipped: false,
      localTick: -1,
    };
  }

  const localTick = worldTick - timeline.delayTicks;
  const first = frames[0];
  const last = frames[frames.length - 1];

  // Before delay expires: stay in translucent standby at start position without affecting plates
  if (localTick < first.tick) {
    return {
      visible: true,
      standby: true,
      ended: false,
      position: { x: first.x, y: first.y, z: first.z },
      yaw: first.yaw,
      animState: 'idle',
      animPhase: 0,
      grounded: first.grounded,
      carryingId: null,
      gravityFlipped: Boolean(first.gravityFlipped),
      localTick,
    };
  }

  // After recording ends (e.g., player ended attempt early)
  if (localTick >= last.tick) {
    if (timeline.afterEndBehavior === 'vanish') {
      return {
        visible: false,
        standby: false,
        ended: true,
        position: { x: last.x, y: last.y, z: last.z },
        yaw: last.yaw,
        animState: 'idle',
        animPhase: 0,
        grounded: last.grounded,
        carryingId: null,
        gravityFlipped: Boolean(last.gravityFlipped),
        localTick,
      };
    }
    return {
      visible: true,
      standby: false,
      ended: true,
      position: { x: last.x, y: last.y, z: last.z },
      yaw: last.yaw,
      animState: idleVariant(last.animState, last.carryingId !== null),
      animPhase: last.animPhase,
      grounded: last.grounded,
      carryingId: last.carryingId,
      gravityFlipped: Boolean(last.gravityFlipped),
      localTick,
    };
  }

  // Binary search bracketing frames [a, b] where a.tick <= localTick <= b.tick
  let lo = 0;
  let hi = frames.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].tick <= localTick) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const a: RecordedFrame = frames[lo];
  const b: RecordedFrame = frames[hi];
  const span = b.tick - a.tick;
  const alpha = span > 0 ? Math.max(0, Math.min(1, (localTick - a.tick) / span)) : 0;

  // Avoid interpolating across a teleporter jump (> 4m in a single sample window)
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const jumpSq = dx * dx + dy * dy + dz * dz;
  const snap = jumpSq > 16;

  return {
    visible: true,
    standby: false,
    ended: false,
    position: snap
      ? { x: alpha < 0.5 ? a.x : b.x, y: alpha < 0.5 ? a.y : b.y, z: alpha < 0.5 ? a.z : b.z }
      : {
          x: lerp(a.x, b.x, alpha),
          y: lerp(a.y, b.y, alpha),
          z: lerp(a.z, b.z, alpha),
        },
    yaw: snap ? (alpha < 0.5 ? a.yaw : b.yaw) : lerpAngle(a.yaw, b.yaw, alpha),
    animState: alpha < 0.5 ? a.animState : b.animState,
    animPhase: lerp(a.animPhase, b.animPhase, alpha),
    grounded: alpha < 0.5 ? a.grounded : b.grounded,
    carryingId: alpha < 0.5 ? a.carryingId : b.carryingId,
    gravityFlipped: Boolean(alpha < 0.5 ? a.gravityFlipped : b.gravityFlipped),
    localTick,
  };
}

export interface ShiftedTimelineEvent {
  timeline: TimelineRecording;
  event: RecordedEvent;
  shiftedTick: number;
  eventIndex: number;
}

/**
 * Returns every enabled timeline event scheduled for exact `worldTick` after delay shift,
 * sorted deterministically by (tick, priority, timeline.order, timeline.id, eventIndex).
 */
export function collectEventsForTick(
  timelines: TimelineRecording[],
  worldTick: number
): ShiftedTimelineEvent[] {
  const out: ShiftedTimelineEvent[] = [];
  for (const tl of timelines) {
    if (!tl.enabled) continue;
    for (let i = 0; i < tl.events.length; i++) {
      const ev = tl.events[i];
      const shiftedTick = ev.tick + tl.delayTicks;
      if (shiftedTick === worldTick) {
        out.push({
          timeline: tl,
          event: ev,
          shiftedTick,
          eventIndex: i,
        });
      }
    }
  }

  out.sort((a, b) => {
    if (a.shiftedTick !== b.shiftedTick) return a.shiftedTick - b.shiftedTick;
    if (a.event.priority !== b.event.priority) return a.event.priority - b.event.priority;
    if (a.timeline.order !== b.timeline.order) return a.timeline.order - b.timeline.order;
    if (a.timeline.id !== b.timeline.id) return a.timeline.id < b.timeline.id ? -1 : 1;
    return a.eventIndex - b.eventIndex;
  });

  return out;
}
