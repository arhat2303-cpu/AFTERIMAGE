import { FIXED_DT, MAX_ACCUMULATOR_DELTA } from '@/game/core/constants';

export interface PauseReasons {
  manualPause: boolean;
  timelineEditor: boolean;
  tabHidden: boolean;
  loading: boolean;
  tutorialBlocking: boolean;
  resetting: boolean;
  terminalOpen: boolean;
  completed: boolean;
}

export class FixedTimestepClock {
  private accumulator = 0;
  private readonly fixedDt: number;
  private readonly maxDelta: number;
  public pauseReasons: PauseReasons = {
    manualPause: false,
    timelineEditor: false,
    tabHidden: false,
    loading: false,
    tutorialBlocking: false,
    resetting: false,
    terminalOpen: false,
    completed: false,
  };

  constructor(fixedDt = FIXED_DT, maxDelta = MAX_ACCUMULATOR_DELTA) {
    this.fixedDt = fixedDt;
    this.maxDelta = maxDelta;
  }

  get isPaused(): boolean {
    const r = this.pauseReasons;
    return (
      r.manualPause ||
      r.timelineEditor ||
      r.tabHidden ||
      r.loading ||
      r.tutorialBlocking ||
      r.resetting ||
      r.terminalOpen ||
      r.completed
    );
  }

  setPauseReason<K extends keyof PauseReasons>(key: K, value: boolean): void {
    this.pauseReasons[key] = value;
  }

  clearAccumulator(): void {
    this.accumulator = 0;
  }

  /**
   * Advances simulation by discrete fixed-dt ticks regardless of rendering FPS.
   * Returns number of ticks executed and interpolation alpha [0, 1).
   */
  advance(frameDeltaSeconds: number, onTick: () => void, speedMultiplier = 1): {
    ticksRun: number;
    alpha: number;
  } {
    if (this.isPaused) {
      return { ticksRun: 0, alpha: this.accumulator / this.fixedDt };
    }
    const clamped = Math.max(0, Math.min(this.maxDelta, frameDeltaSeconds)) * speedMultiplier;
    this.accumulator += clamped;

    let ticksRun = 0;
    const maxTicksPerFrame = 8;
    while (this.accumulator >= this.fixedDt - 1e-9 && ticksRun < maxTicksPerFrame) {
      this.accumulator = Math.max(0, this.accumulator - this.fixedDt);
      onTick();
      ticksRun++;
      if (this.isPaused) break;
    }

    return {
      ticksRun,
      alpha: Math.max(0, Math.min(1, this.accumulator / this.fixedDt)),
    };
  }
}
