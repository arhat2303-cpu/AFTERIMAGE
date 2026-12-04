import { SIM_HZ } from '@/game/core/constants';
import type { ConditionDef, LogicGateDef, LogicGateRuntimeState } from '@/game/core/types';

export type SignalLookup = (id: string) => boolean;

export function evaluateCondition(
  cond: ConditionDef | undefined,
  getSignal: SignalLookup,
  gateStates?: Map<string, LogicGateRuntimeState>,
  gateId?: string,
  tick = 0,
  visited = new Set<string>()
): boolean {
  if (!cond) return true;

  const evalInput = (inp: string | ConditionDef): boolean => {
    if (typeof inp === 'string') {
      if (visited.has(inp)) return false;
      visited.add(inp);
      const val = getSignal(inp);
      visited.delete(inp);
      return val;
    }
    return evaluateCondition(inp, getSignal, gateStates, undefined, tick, visited);
  };

  switch (cond.op) {
    case 'SIGNAL': {
      if (!cond.targetId) return false;
      return evalInput(cond.targetId);
    }
    case 'AND': {
      const inputs = cond.inputs ?? [];
      if (inputs.length === 0) return true;
      return inputs.every(evalInput);
    }
    case 'OR': {
      const inputs = cond.inputs ?? [];
      if (inputs.length === 0) return false;
      return inputs.some(evalInput);
    }
    case 'NOT': {
      const inputs = cond.inputs ?? [];
      if (cond.targetId) return !evalInput(cond.targetId);
      if (inputs.length === 0) return true;
      return !evalInput(inputs[0]);
    }
    case 'XOR': {
      const inputs = cond.inputs ?? [];
      let count = 0;
      for (const inp of inputs) if (evalInput(inp)) count++;
      return count % 2 === 1;
    }
    case 'SIMULTANEOUS': {
      const inputs = cond.inputs ?? [];
      if (inputs.length === 0) return false;
      // Either all currently active OR all activated within grace window
      if (inputs.every(evalInput)) return true;
      if (gateId && gateStates) {
        const gs = gateStates.get(gateId);
        if (gs) {
          const windowTicks = Math.max(1, Math.round((cond.windowSeconds ?? 1.5) * SIM_HZ));
          return inputs.every((_, i) => {
            const last = gs.lastActivatedTicks[`i_${i}`];
            return last !== undefined && tick - last <= windowTicks;
          });
        }
      }
      return false;
    }
    case 'SEQUENTIAL': {
      if (gateId && gateStates) {
        const gs = gateStates.get(gateId);
        const total = cond.inputs?.length ?? 0;
        return gs ? gs.seqProgress >= total && total > 0 : false;
      }
      return (cond.inputs ?? []).every(evalInput);
    }
    case 'TIMED_HOLD': {
      if (gateId && gateStates) {
        const gs = gateStates.get(gateId);
        const needed = Math.max(1, Math.round((cond.holdSeconds ?? 1.5) * SIM_HZ));
        return gs ? gs.holdTicks >= needed : false;
      }
      return (cond.inputs ?? []).every(evalInput);
    }
    default:
      return false;
  }
}

export function stepLogicGates(
  defs: LogicGateDef[],
  states: Map<string, LogicGateRuntimeState>,
  getSignal: SignalLookup,
  tick: number
): void {
  // Two passes allow chained gates to propagate cleanly in a single tick
  for (let pass = 0; pass < 2; pass++) {
    for (const def of defs) {
      const st = states.get(def.id);
      if (!st) continue;
      const cond = def.condition;
      const inputs = cond.inputs ?? [];

      if (pass === 0) {
        if (cond.op === 'SIMULTANEOUS') {
          inputs.forEach((inp, idx) => {
            const active =
              typeof inp === 'string'
                ? getSignal(inp)
                : evaluateCondition(inp, getSignal, states, undefined, tick);
            if (active) {
              st.lastActivatedTicks[`i_${idx}`] = tick;
            }
          });
        } else if (cond.op === 'SEQUENTIAL') {
          if (st.seqProgress < inputs.length) {
            const expected = inputs[st.seqProgress];
            const expectedActive =
              typeof expected === 'string'
                ? getSignal(expected)
                : evaluateCondition(expected, getSignal, states, undefined, tick);
            if (expectedActive) {
              st.seqProgress += 1;
            } else {
              // Check if a FUTURE step in the sequence was triggered prematurely -> reset sequence
              for (let j = st.seqProgress + 1; j < inputs.length; j++) {
                const later = inputs[j];
                const laterActive =
                  typeof later === 'string'
                    ? getSignal(later)
                    : evaluateCondition(later, getSignal, states, undefined, tick);
                if (laterActive) {
                  st.seqProgress = 0;
                  break;
                }
              }
            }
          }
        } else if (cond.op === 'TIMED_HOLD') {
          const allActive = inputs.every((inp) =>
            typeof inp === 'string'
              ? getSignal(inp)
              : evaluateCondition(inp, getSignal, states, undefined, tick)
          );
          const needed = Math.max(1, Math.round((cond.holdSeconds ?? 1.5) * SIM_HZ));
          if (allActive) {
            st.holdTicks = Math.min(needed, st.holdTicks + 1);
          } else {
            st.holdTicks = 0;
          }
        }
      }

      st.output = evaluateCondition(cond, getSignal, states, def.id, tick);
    }
  }
}

export function extractConditionTargetIds(cond: ConditionDef | undefined): string[] {
  if (!cond) return [];
  const ids: string[] = [];
  if (cond.targetId) ids.push(cond.targetId);
  if (cond.inputs) {
    for (const inp of cond.inputs) {
      if (typeof inp === 'string') ids.push(inp);
      else ids.push(...extractConditionTargetIds(inp));
    }
  }
  return ids;
}
