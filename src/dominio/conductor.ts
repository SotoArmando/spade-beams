/** Escuela: Dominio. */
import { wrapLane } from "../matematica/wrap";
import { scoreById, SCORES } from "../estado/scores";
import type {
  ConductorConfig,
  ConductorInfo,
  PlayerPulse,
  Pulse,
  PulseKind,
  Score,
} from "../tipos/melody";

export const DEFAULT_CONDUCTOR: ConductorConfig = {
  kind: "melody",
  rate: 1.5,
  bpm: 112,
  impulseStability: 0.7,
  decayRate: 4,
  lanes: 5,
  killWeight: 0.18,
  damageWeight: 0.28,
  bpmWarp: 0.55,
};

/**
 * Reloj del lab: o bien un Hz plano, o una partitura.
 * El impulso del combate solo se cuela según `impulseStability`.
 */
export class Conductor {
  impulse = 0;
  noteIndex = 0;
  readonly config: ConductorConfig;
  private score: Score;
  private noteElapsed = 0;
  private started = false;
  private rateAcc = 0;
  private laneCursor = 0;

  constructor(config: ConductorConfig = { ...DEFAULT_CONDUCTOR }) {
    this.config = { ...config };
    this.score = scoreById("riff");
    this.config.bpm = this.score.bpm;
  }

  getScore(): Score {
    return this.score;
  }

  setKind(kind: PulseKind): void {
    this.config.kind = kind;
    this.rateAcc = 0;
    this.resetPlayhead();
  }

  setScore(id: string): void {
    this.score = scoreById(id);
    this.config.bpm = this.score.bpm;
    this.resetPlayhead();
  }

  setBpm(bpm: number): void {
    this.config.bpm = Math.min(180, Math.max(48, bpm));
  }

  setRate(rate: number): void {
    this.config.rate = Math.min(8, Math.max(0.25, rate));
  }

  setStability(value: number): void {
    this.config.impulseStability = clamp(value, 0, 1);
  }

  setDecay(seconds: number): void {
    this.config.decayRate = Math.max(0.2, seconds);
  }

  update(dt: number, actions: PlayerPulse): Pulse[] {
    const tau = this.config.decayRate;
    this.impulse *= Math.exp(-dt / tau);
    this.impulse += actions.kills * this.config.killWeight;
    this.impulse -= actions.hits * this.config.damageWeight;
    this.impulse = clamp(this.impulse, -1, 1);

    const warp = this.impulse * (1 - this.config.impulseStability);
    const pulses: Pulse[] = [];
    if (this.config.kind === "rate") {
      const freq = clamp(this.config.rate * (1 + warp * this.config.bpmWarp), 0.25, 8);
      this.rateAcc += dt * freq;
      while (this.rateAcc >= 1) {
        this.rateAcc -= 1;
        pulses.push({
          lane: wrapLane(this.laneCursor, this.config.lanes),
          accent: 1,
        });
        this.laneCursor += 1;
      }
    } else {
      const bpm = this.config.bpm * (1 + warp * this.config.bpmWarp);
      const beats = dt * (Math.max(24, bpm) / 60);
      this.advanceMelody(beats, warp, pulses);
    }
    return pulses;
  }

  info(): ConductorInfo {
    const warp = this.impulse * (1 - this.config.impulseStability);
    return {
      kind: this.config.kind,
      impulse: this.impulse,
      warp,
      bpm: this.config.bpm * (1 + warp * this.config.bpmWarp),
      rate: clamp(this.config.rate * (1 + warp * this.config.bpmWarp), 0.25, 8),
      noteIndex: this.noteIndex,
      noteCount: this.score.notes.length,
    };
  }

  private resetPlayhead(): void {
    this.noteIndex = 0;
    this.noteElapsed = 0;
    this.started = false;
  }

  private advanceMelody(beats: number, warp: number, pulses: Pulse[]): void {
    const notes = this.score.notes;
    if (notes.length === 0) {
      return;
    }
    if (!this.started) {
      this.started = true;
      this.emitCurrent(warp, pulses);
    }
    this.noteElapsed += beats;
    while (true) {
      const note = notes[this.noteIndex];
      if (!note) {
        this.noteIndex = 0;
        continue;
      }
      if (this.noteElapsed < note.beats) {
        break;
      }
      this.noteElapsed -= note.beats;
      this.noteIndex = (this.noteIndex + 1) % notes.length;
      this.emitCurrent(warp, pulses);
    }
  }

  private emitCurrent(warp: number, pulses: Pulse[]): void {
    const note = this.score.notes[this.noteIndex];
    if (!note || note.rest) {
      return;
    }
    const shift = Math.round(warp * 2);
    pulses.push({
      lane: wrapLane(note.pitch + shift, this.config.lanes),
      accent: note.beats >= 1 ? 1 : 0.55,
    });
  }
}

export function defaultScoreId(): string {
  return SCORES[2]?.id ?? "riff";
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
