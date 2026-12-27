/** Formas compartidas del laboratorio. No son una escuela. */

export const HARMONIC_IDS = ["rigid", "sine", "double", "full", "standing", "snake"] as const;

export type HarmonicId = (typeof HARMONIC_IDS)[number];

export type HarmonicParams = {
  id: HarmonicId;
  label: string;
  amplitude: number;
  timeScale: number;
};

export type HarmonicOffset = {
  along: number;
  side: number;
};

export const TICK_CURVES = ["flat", "linear", "sine", "ease"] as const;

export type TickCurve = (typeof TICK_CURVES)[number];

export type TickParams = {
  minFps: number;
  maxFps: number;
  frequency: number;
  curve: TickCurve;
  stagger: number;
  rate: number;
  regulatorMs: number;
};

export type LabSnake = {
  id: string;
  label: string;
  pathId: string;
  count: number;
  spacing: number;
  speed: number;
  progress: number;
  time: number;
  serpenteo: HarmonicParams;
  ticks: TickParams;
  heldX: Float32Array;
  heldY: Float32Array;
  heldOk: Uint8Array;
  tickAcc: Float32Array;
};
