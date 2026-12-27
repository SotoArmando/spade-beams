export type PulseKind = "melody" | "rate";

export type Note = {
  /** Carril 0..n-1. Ignorado si `rest`. */
  pitch: number;
  beats: number;
  rest: boolean;
};

export type Score = {
  id: string;
  label: string;
  bpm: number;
  notes: Note[];
};

export type Pulse = {
  lane: number;
  accent: number;
};

export type PlayerPulse = {
  kills: number;
  hits: number;
};

export type ConductorConfig = {
  kind: PulseKind;
  rate: number;
  bpm: number;
  impulseStability: number;
  /** Constante de tiempo del olvido, en segundos. */
  decayRate: number;
  lanes: number;
  killWeight: number;
  damageWeight: number;
  /** Cuánto estira el tempo el impulso cuando la estabilidad es 0. */
  bpmWarp: number;
};

export type ConductorInfo = {
  kind: PulseKind;
  impulse: number;
  warp: number;
  bpm: number;
  rate: number;
  noteIndex: number;
  noteCount: number;
};
