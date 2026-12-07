import { WORLD_THEMES } from '@/data/worlds';
import type {
  SettingsData,
  SimulationAudioVisualEvent,
  WorldThemeId,
} from '@/game/core/types';

/**
 * Procedural Web Audio API sound & ambience engine for AFTERIMAGE.
 * Respects browser autoplay restrictions, provides independent Master/Music/SFX gains,
 * and requires zero external audio file requests.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private ambienceNodes: Array<{ osc: OscillatorNode; gain: GainNode }> = [];
  private stemFilter: BiquadFilterNode | null = null;
  private activeEchoCount = 0;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private currentWorld: WorldThemeId = 'vault';
  private unlocked = false;

  private masterVol = 0.72;
  private musicVol = 0.45;
  private sfxVol = 0.8;
  private muted = false;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.musicGain.connect(this.masterGain);
        this.sfxGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
        this.applyGains();
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.unlocked) {
      this.unlocked = true;
      this.startWorldAmbience(this.currentWorld);
    }
  }

  public syncSettings(settings: SettingsData): void {
    this.masterVol = settings.masterVolume;
    this.musicVol = settings.musicVolume;
    this.sfxVol = settings.sfxVolume;
    this.muted = settings.muted;
    this.applyGains();
  }

  private applyGains(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const m = this.muted ? 0 : this.masterVol;
    this.masterGain.gain.setTargetAtTime(m, now, 0.04);
    this.musicGain.gain.setTargetAtTime(this.musicVol * 0.28, now, 0.08);
    this.sfxGain.gain.setTargetAtTime(this.sfxVol * 0.55, now, 0.03);
  }

  public setWorld(worldId: WorldThemeId): void {
    if (this.currentWorld === worldId && this.ambienceNodes.length > 0) return;
    this.currentWorld = worldId;
    if (this.unlocked) {
      this.startWorldAmbience(worldId);
    }
  }

  /**
   * Dynamically swells upper harmonic pad stems & lowpass brightness as more
   * Afterimages cooperate inside the chamber (0..6+ active echoes).
   */
  public setActiveEchoCount(count: number): void {
    const clamped = Math.max(0, Math.min(12, Math.round(count)));
    if (clamped === this.activeEchoCount) return;
    this.activeEchoCount = clamped;
    this.applyHarmonicStemLevels();
  }

  private applyHarmonicStemLevels(): void {
    if (!this.ctx || this.ambienceNodes.length === 0) return;
    const now = this.ctx.currentTime;
    const baseCutoff =
      this.currentWorld === 'void' || this.currentWorld === 'foundry'
        ? 380
        : this.currentWorld === 'sky' || this.currentWorld === 'mirror'
          ? 680
          : 520;
    const boost = Math.min(1, this.activeEchoCount / 5);
    this.stemFilter?.frequency.setTargetAtTime(baseCutoff + boost * 520, now, 0.45);

    this.ambienceNodes.forEach((node, idx) => {
      let target = idx === 0 ? 0.14 : 0.06;
      if (idx === 2) target = 0.05 + (this.activeEchoCount >= 1 ? 0.045 : 0);
      if (idx === 3) target = 0.03 + (this.activeEchoCount >= 2 ? 0.05 : 0);
      if (idx === 4) target = this.activeEchoCount >= 3 ? 0.042 : 0.0001;
      if (idx === 5) target = this.activeEchoCount >= 5 ? 0.036 : 0.0001;
      node.gain.gain.setTargetAtTime(target, now, 0.65);
    });
  }

  private stopAmbience(): void {
    const now = this.ctx?.currentTime ?? 0;
    for (const node of this.ambienceNodes) {
      try {
        node.gain.gain.setTargetAtTime(0, now, 0.15);
        node.osc.stop(now + 0.5);
      } catch {
        // ignore stopped oscillator
      }
    }
    this.ambienceNodes = [];
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private startWorldAmbience(worldId: WorldThemeId): void {
    if (!this.ctx || !this.musicGain) return;
    this.stopAmbience();

    const theme = WORLD_THEMES[worldId];
    const now = this.ctx.currentTime;

    // Warm lowpass-filtered pad drone unique to each world + dynamic echo harmonic stems
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(
      worldId === 'void' || worldId === 'foundry'
        ? 380
        : worldId === 'sky' || worldId === 'mirror'
          ? 680
          : 520,
      now
    );
    filter.connect(this.musicGain);
    this.stemFilter = filter;

    const root = theme.ambienceFreqs[0] ?? 110;
    const stemFreqs = [...theme.ambienceFreqs, root * 4.5, root * 6.0]; // 9th & high 5th echo stems
    stemFreqs.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((idx - 2) * 4.0, now);
      g.gain.setValueAtTime(0.0001, now);
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      this.ambienceNodes.push({ osc, gain: g });
    });
    this.applyHarmonicStemLevels();

    // Minimalist ambient glass-harp arpeggio
    const pattern = [0, 2, 4, 3, 5, 2, 1, 4];
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.muted || this.ctx.state !== 'running') return;
      if (this.musicVol < 0.02 || this.masterVol < 0.02) return;
      const scale = WORLD_THEMES[this.currentWorld].musicScale;
      const noteIdx = pattern[this.musicStep % pattern.length] % scale.length;
      this.musicStep += 1;
      // Leave gentle breath rests
      if (this.musicStep % 5 === 0) return;
      const freq = scale[noteIdx] * (this.musicStep % 8 === 0 ? 2 : 1);
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.11, t + 0.04);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
      osc.connect(env);
      env.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 2.3);
    }, 1150);
  }

  public playUiClick(): void {
    this.tone(660, 880, 0.055, 'sine', 0.14);
  }

  public playUiSuccess(): void {
    this.chord([523.25, 659.25, 783.99, 1046.5], 0.55, 'triangle', 0.13, 0.05);
  }

  // ---------- Temporal Assistance SFX (all gated on audio being unlocked & unmuted) ----------

  /** Soft rising shimmer when the Temporal Assistance panel opens. */
  public playAssistanceOpen(): void {
    if (!this.audioReady()) return;
    this.tone(392, 587.33, 0.16, 'sine', 0.09);
    this.chord([783.99, 987.77, 1174.66], 0.3, 'sine', 0.07, 0.035);
  }

  /** Golden arpeggio confirming an assistance purchase. */
  public playAssistancePurchase(): void {
    if (!this.audioReady()) return;
    this.chord([523.25, 783.99, 1046.5, 1318.5], 0.6, 'triangle', 0.12, 0.06);
    this.tone(1567.98, 2093, 0.22, 'sine', 0.05, 0.26);
  }

  /** Fifth-failure unlock sting: warm, hopeful, never punitive. */
  public playAssistanceUnlock(): void {
    if (!this.audioReady()) return;
    this.tone(261.63, 392, 0.34, 'sine', 0.1);
    this.chord([523.25, 659.25, 880], 0.7, 'triangle', 0.11, 0.09);
  }

  /** Gentle denial cue for insufficient GlitchCoins — informative, not scolding. */
  public playAssistanceDenied(): void {
    if (!this.audioReady()) return;
    this.tone(330, 262, 0.16, 'sine', 0.08);
    this.tone(247, 196, 0.22, 'sine', 0.06, 0.1);
  }

  /** Purple sweep used when a Temporal Bypass rewrites the chamber's timeline. */
  public playAssistanceBypass(): void {
    if (!this.audioReady()) return;
    this.tone(880, 220, 0.5, 'sawtooth', 0.07);
    this.noiseBurst(0.22, 2200, 0.045);
    this.chord([329.63, 493.88, 659.25], 0.5, 'triangle', 0.09, 0.05);
  }

  /** Stage transition chirp inside the Echo Guide. */
  public playGuideStep(): void {
    if (!this.audioReady()) return;
    this.tone(660, 990, 0.1, 'sine', 0.06);
  }

  private audioReady(): boolean {
    return Boolean(this.ctx && this.sfxGain && !this.muted && this.ctx.state === 'running');
  }

  public handleEvent(ev: SimulationAudioVisualEvent): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;

    switch (ev.type) {
      case 'footstep': {
        const gain = (ev.value ?? 0.65) * 0.08;
        this.tone(125 + Math.random() * 25, 80, 0.045, 'triangle', gain);
        this.noiseBurst(0.03, 1400, gain * 0.45);
        break;
      }
      case 'jump': {
        const scale = ev.value ?? 1;
        this.tone(240, 480, 0.12, 'sine', 0.18 * scale);
        break;
      }
      case 'land': {
        this.tone(130, 52, 0.1, 'triangle', 0.22);
        this.noiseBurst(0.05, 600, 0.09);
        break;
      }
      case 'plate_on': {
        this.tone(330, 523.25, 0.14, 'triangle', 0.24);
        this.tone(659.25, 659.25, 0.2, 'sine', 0.12, 0.04);
        break;
      }
      case 'plate_off': {
        this.tone(392, 247, 0.12, 'sine', 0.15);
        break;
      }
      case 'switch_on': {
        this.chord([440, 659.25, 880], 0.22, 'sine', 0.18, 0.025);
        break;
      }
      case 'switch_off': {
        this.tone(440, 293.66, 0.14, 'triangle', 0.16);
        break;
      }
      case 'door_open': {
        this.tone(140, 280, 0.34, 'sawtooth', 0.07);
        this.noiseBurst(0.28, 900, 0.08);
        this.tone(587.33, 783.99, 0.25, 'sine', 0.11, 0.05);
        break;
      }
      case 'door_close': {
        this.tone(240, 110, 0.28, 'triangle', 0.11);
        break;
      }
      case 'grab': {
        this.tone(280, 420, 0.09, 'triangle', 0.22);
        break;
      }
      case 'release': {
        this.tone(220, 120, 0.09, 'triangle', 0.2);
        break;
      }
      case 'socket_insert': {
        this.chord([523.25, 659.25, 987.77], 0.42, 'sine', 0.2, 0.04);
        break;
      }
      case 'structure_built': {
        this.chord([261.63, 392.0, 523.25, 659.25, 783.99], 0.85, 'triangle', 0.18, 0.06);
        break;
      }
      case 'teleport': {
        this.tone(280, 1120, 0.28, 'sine', 0.2);
        this.tone(560, 1480, 0.24, 'triangle', 0.1, 0.03);
        break;
      }
      case 'machine_start': {
        this.tone(160, 320, 0.25, 'sawtooth', 0.07);
        break;
      }
      case 'machine_done': {
        this.chord([587.33, 880, 1174.66], 0.4, 'sine', 0.18, 0.05);
        break;
      }
      case 'generator_spawn': {
        this.tone(360, 540, 0.12, 'sine', 0.17);
        break;
      }
      case 'conflict': {
        this.tone(220, 165, 0.16, 'sawtooth', 0.14);
        this.tone(233, 155, 0.16, 'square', 0.08, 0.04);
        break;
      }
      case 'countdown_tick': {
        const urgent = (ev.value ?? 10) <= 3;
        this.tone(urgent ? 880 : 660, urgent ? 990 : 660, 0.07, 'sine', urgent ? 0.2 : 0.11);
        break;
      }
      case 'reset_start': {
        // Iconic temporal rewind sweep + crystalline chime
        this.tone(680, 110, 0.42, 'sine', 0.28);
        this.tone(180, 920, 0.36, 'triangle', 0.14, 0.08);
        this.noiseBurst(0.32, 1800, 0.09);
        break;
      }
      case 'materialize': {
        this.chord([440, 554.37, 659.25, 880], 0.46, 'sine', 0.12, 0.045);
        break;
      }
      case 'exit_unlock': {
        this.chord([392, 493.88, 587.33, 783.99], 0.65, 'sine', 0.18, 0.05);
        break;
      }
      case 'level_complete': {
        this.chord([261.63, 329.63, 392.0, 493.88, 587.33, 783.99], 1.35, 'triangle', 0.2, 0.075);
        break;
      }
      case 'terminal_open': {
        this.chord([523.25, 783.99], 0.22, 'sine', 0.15, 0.04);
        break;
      }
      case 'quota_up': {
        this.chord([440, 554.37, 659.25, 880, 1108.73], 0.75, 'triangle', 0.18, 0.05);
        break;
      }
      case 'gravity_shift': {
        this.tone(160, 540, 0.34, 'sine', 0.22);
        this.tone(320, 180, 0.28, 'triangle', 0.12, 0.06);
        break;
      }
      case 'cell_insert': {
        this.tone(180, 360, 0.18, 'sawtooth', 0.11);
        this.chord([293.66, 440, 587.33], 0.48, 'triangle', 0.18, 0.04);
        break;
      }
      case 'mirror_rotate': {
        this.tone(720, 1080, 0.12, 'sine', 0.16);
        this.tone(1280, 1480, 0.09, 'triangle', 0.09, 0.03);
        break;
      }
      case 'beam_activate': {
        this.chord([523.25, 783.99, 1046.5], 0.42, 'sine', 0.15, 0.03);
        break;
      }
      case 'phase_shift': {
        this.tone(420, 260, 0.18, 'sine', 0.14);
        this.noiseBurst(0.14, 2400, 0.06);
        break;
      }
      case 'memory_collect': {
        this.chord([587.33, 739.99, 880, 1174.66], 0.62, 'sine', 0.17, 0.045);
        break;
      }
      case 'reconstruct_on': {
        this.chord([261.63, 392.0, 523.25, 659.25], 0.55, 'triangle', 0.16, 0.035);
        this.noiseBurst(0.18, 1600, 0.05);
        break;
      }
      case 'temporal_lock_on': {
        this.tone(880, 440, 0.22, 'sine', 0.2);
        this.chord([293.66, 440, 659.25], 0.55, 'sine', 0.16, 0.03);
        break;
      }
      case 'temporal_lock_off': {
        this.tone(440, 660, 0.18, 'sine', 0.13);
        break;
      }
      case 'reality_transform': {
        this.tone(140, 210, 0.22, 'triangle', 0.12);
        break;
      }
    }
  }

  public playWorldComplete(): void {
    if (!this.ctx || !this.sfxGain) return;
    this.chord([293.66, 369.99, 440, 587.33, 739.99, 880], 1.45, 'triangle', 0.22, 0.065);
  }

  public playChapterComplete(): void {
    if (!this.ctx || !this.sfxGain) return;
    this.chord([220, 277.18, 329.63, 440, 554.37, 659.25, 880], 2.2, 'sine', 0.24, 0.085);
    this.chord([293.66, 440, 587.33, 880, 1174.66], 2.0, 'triangle', 0.16, 0.09);
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), t);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + duration);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(volume, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + duration + 0.03);
  }

  private chord(
    freqs: number[],
    duration: number,
    type: OscillatorType,
    volume: number,
    stagger = 0.04
  ): void {
    freqs.forEach((f, i) => {
      this.tone(f, f, duration, type, volume / Math.sqrt(freqs.length), i * stagger);
    });
  }

  private noiseBurst(duration: number, cutoffHz: number, volume: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const length = Math.max(64, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = cutoffHz;
    filter.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.value = volume;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start();
  }

  public dispose(): void {
    this.stopAmbience();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

export const soundEngine = new SoundEngine();
