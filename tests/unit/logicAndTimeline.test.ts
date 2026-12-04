import { describe, expect, it } from 'vitest';
import { SIM_HZ } from '@/game/core/constants';
import type { LogicGateDef, LogicGateRuntimeState, TimelineRecording } from '@/game/core/types';
import { evaluateCondition, stepLogicGates } from '@/game/puzzles/logicEvaluator';
import { TimelineManager } from '@/game/timeline/timelineManager';

function initGateStates(defs: LogicGateDef[]): Map<string, LogicGateRuntimeState> {
  const m = new Map<string, LogicGateRuntimeState>();
  for (const d of defs) {
    m.set(d.id, {
      id: d.id,
      output: false,
      seqProgress: 0,
      holdTicks: 0,
      lastActivatedTicks: {},
    });
  }
  return m;
}

function makeDummyRecording(id: string, order: number, durationTicks = 300): TimelineRecording {
  return {
    id,
    order,
    name: `Echo 0${order}`,
    color: '#22D3EE',
    shape: 'circle',
    enabled: true,
    delayTicks: 0,
    originalDelayTicks: 0,
    durationTicks,
    afterEndBehavior: 'hold',
    groupId: 'none',
    createdAt: 1000 + order,
    frames: [
      { tick: 0, x: 0, y: 0, z: 0, yaw: 0, grounded: true, animState: 'idle', carrying: false },
      { tick: durationTicks, x: 2, y: 0, z: -2, yaw: 0, grounded: true, animState: 'idle', carrying: false },
    ],
    events: [],
  };
}

describe('Logic Gate Evaluator', () => {
  it('evaluates SIGNAL, AND, OR, NOT, and XOR accurately', () => {
    const signals: Record<string, boolean> = { a: true, b: false, c: true };
    const get = (id: string) => Boolean(signals[id]);

    expect(evaluateCondition({ op: 'SIGNAL', targetId: 'a' }, get)).toBe(true);
    expect(evaluateCondition({ op: 'SIGNAL', targetId: 'b' }, get)).toBe(false);
    expect(evaluateCondition({ op: 'AND', inputs: ['a', 'c'] }, get)).toBe(true);
    expect(evaluateCondition({ op: 'AND', inputs: ['a', 'b'] }, get)).toBe(false);
    expect(evaluateCondition({ op: 'OR', inputs: ['b', 'c'] }, get)).toBe(true);
    expect(evaluateCondition({ op: 'OR', inputs: ['b', 'missing'] }, get)).toBe(false);
    expect(evaluateCondition({ op: 'NOT', inputs: ['b'] }, get)).toBe(true);
    expect(evaluateCondition({ op: 'NOT', inputs: ['a'] }, get)).toBe(false);
    expect(evaluateCondition({ op: 'XOR', inputs: ['a', 'b'] }, get)).toBe(true);
    expect(evaluateCondition({ op: 'XOR', inputs: ['a', 'c'] }, get)).toBe(false);
  });

  it('evaluates SEQUENTIAL logic strictly in order and resets on wrong order', () => {
    const defs: LogicGateDef[] = [
      { id: 'seq', condition: { op: 'SEQUENTIAL', inputs: ['s1', 's2', 's3'] } },
    ];
    const states = initGateStates(defs);
    const raw: Record<string, boolean> = { s1: false, s2: false, s3: false };
    const lookup = (id: string) => raw[id] ?? states.get(id)?.output ?? false;

    // Premature s2 does not advance sequence
    raw.s2 = true;
    stepLogicGates(defs, states, lookup, 1);
    expect(states.get('seq')?.output).toBe(false);
    raw.s2 = false;
    stepLogicGates(defs, states, lookup, 2);

    // Correct order: s1 -> s2 -> s3
    raw.s1 = true;
    stepLogicGates(defs, states, lookup, 3);
    expect(states.get('seq')?.output).toBe(false);
    raw.s2 = true;
    stepLogicGates(defs, states, lookup, 4);
    expect(states.get('seq')?.output).toBe(false);
    raw.s3 = true;
    stepLogicGates(defs, states, lookup, 5);
    expect(states.get('seq')?.output).toBe(true);
  });

  it('evaluates SIMULTANEOUS logic within windowSeconds', () => {
    const defs: LogicGateDef[] = [
      { id: 'sim', condition: { op: 'SIMULTANEOUS', inputs: ['p1', 'p2'], windowSeconds: 1.0 } },
    ];
    const states = initGateStates(defs);
    const raw: Record<string, boolean> = { p1: false, p2: false };
    const lookup = (id: string) => raw[id] ?? states.get(id)?.output ?? false;

    raw.p1 = true;
    stepLogicGates(defs, states, lookup, 10);
    expect(states.get('sim')?.output).toBe(false);

    // Activate p2 20 ticks (0.33s) later — inside 1.0s window
    raw.p2 = true;
    stepLogicGates(defs, states, lookup, 30);
    expect(states.get('sim')?.output).toBe(true);
  });

  it('evaluates TIMED_HOLD logic after sustained duration', () => {
    const defs: LogicGateDef[] = [
      { id: 'hold', condition: { op: 'TIMED_HOLD', inputs: ['p1'], holdSeconds: 0.5 } },
    ];
    const states = initGateStates(defs);
    const raw: Record<string, boolean> = { p1: true };
    const lookup = (id: string) => raw[id] ?? states.get(id)?.output ?? false;

    const needed = Math.round(0.5 * SIM_HZ);
    for (let t = 1; t < needed; t++) {
      stepLogicGates(defs, states, lookup, t);
      expect(states.get('hold')?.output).toBe(false);
    }
    stepLogicGates(defs, states, lookup, needed);
    expect(states.get('hold')?.output).toBe(true);
  });

  it('guards against cyclic gate definitions without infinite recursion', () => {
    const defs: LogicGateDef[] = [
      { id: 'g1', condition: { op: 'SIGNAL', targetId: 'g2' } },
      { id: 'g2', condition: { op: 'SIGNAL', targetId: 'g1' } },
    ];
    const states = initGateStates(defs);
    const lookup = (id: string) => states.get(id)?.output ?? false;
    expect(() => stepLogicGates(defs, states, lookup, 1)).not.toThrow();
    expect(states.get('g1')?.output).toBe(false);
  });
});

describe('TimelineManager (NLE operations, groups, undo/redo)', () => {
  it('supports rename, recolor, delay clamping, solo, group nudge, replace, delete, and undo/redo', () => {
    const mgr = new TimelineManager(3600);
    mgr.add(makeDummyRecording('t1', 1));
    mgr.add(makeDummyRecording('t2', 2));
    mgr.add(makeDummyRecording('t3', 3));
    expect(mgr.getAll()).toHaveLength(3);

    mgr.rename('t1', 'Bridge Holder');
    mgr.setColor('t1', '#FBBF24');
    expect(mgr.getById('t1')?.name).toBe('Bridge Holder');
    expect(mgr.getById('t1')?.color).toBe('#FBBF24');

    expect(mgr.undo()).toBe(true);
    expect(mgr.getById('t1')?.color).toBe('#22D3EE');
    expect(mgr.redo()).toBe(true);
    expect(mgr.getById('t1')?.color).toBe('#FBBF24');

    mgr.setDelayTicks('t1', -50);
    expect(mgr.getById('t1')?.delayTicks).toBe(0);
    mgr.setDelayTicks('t1', 99999);
    expect(mgr.getById('t1')?.delayTicks).toBeLessThanOrEqual(3600);
    mgr.restoreOriginalTiming('t1');
    expect(mgr.getById('t1')?.delayTicks).toBe(0);

    mgr.setGroup('t1', 'A');
    mgr.setGroup('t2', 'A');
    mgr.nudgeGroupDelay('A', 60);
    expect(mgr.getById('t1')?.delayTicks).toBe(60);
    expect(mgr.getById('t2')?.delayTicks).toBe(60);
    expect(mgr.getById('t3')?.delayTicks).toBe(0);

    mgr.setGroupEnabled('A', false);
    expect(mgr.getActiveCount()).toBe(1);
    mgr.setGroupEnabled('A', true);
    expect(mgr.getActiveCount()).toBe(3);

    mgr.solo('t2');
    expect(mgr.getById('t1')?.enabled).toBe(false);
    expect(mgr.getById('t2')?.enabled).toBe(true);
    expect(mgr.getById('t3')?.enabled).toBe(false);
    mgr.solo('t2');
    expect(mgr.getActiveCount()).toBe(3);

    const fresh = makeDummyRecording('t_fresh', 9, 450);
    expect(mgr.replace('t1', fresh)).toBe(true);
    expect(mgr.getById('t1')?.durationTicks).toBe(450);
    expect(mgr.getById('t1')?.name).toBe('Bridge Holder');

    expect(mgr.remove('t3')).toBe(true);
    expect(mgr.getAll()).toHaveLength(2);
    expect(mgr.undo()).toBe(true);
    expect(mgr.getAll()).toHaveLength(3);
  });
});
