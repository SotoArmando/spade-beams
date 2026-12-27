/** Escuela: Matemática. */
import { TICK_CURVES, type TickCurve, type TickParams } from "../tipos/lab";

export { TICK_CURVES, type TickCurve, type TickParams };

export const DISPLAY_HZ = 60;
export const SLOT_MS = 1000 / DISPLAY_HZ;

export function defaultTicks(
  minFps = 15,
  maxFps = 60,
  frequency = 0,
  curve: TickCurve = "linear",
  regulatorMs = SLOT_MS,
): TickParams {
  const lo = Math.min(minFps, maxFps);
  const hi = Math.max(minFps, maxFps);
  return {
    minFps: lo,
    maxFps: hi,
    frequency,
    curve,
    stagger: frequency,
    rate: hi,
    regulatorMs: Math.max(SLOT_MS, regulatorMs),
  };
}

export function tickFrequency(ticks: TickParams): number {
  return ticks.frequency ?? ticks.stagger ?? 0;
}

export function fpsRange(ticks: TickParams): { min: number; max: number } {
  const min = Math.max(1, Math.min(DISPLAY_HZ, ticks.minFps || 1));
  const max = Math.max(min, Math.min(DISPLAY_HZ, ticks.maxFps || DISPLAY_HZ));
  return { min, max };
}

export function regulatorMsOf(ticks: TickParams): number {
  if (ticks.regulatorMs > 0) {
    return Math.max(SLOT_MS, ticks.regulatorMs);
  }
  return SLOT_MS;
}

export function regulatorHzOf(ticks: TickParams): number {
  return 1000 / regulatorMsOf(ticks);
}

export function timeUnit(timeMs: number): number {
  return (((timeMs % 1000) + 1000) % 1000) / 1000;
}

/** 0 = min FPS, 1 = max FPS. Seno: 1 a los 500 ms (30 Hz de la regla). */
export function curveWeightAtTime(timeMs: number, ticks: TickParams): number {
  const step = regulatorMsOf(ticks);
  const held = Math.floor(timeMs / step) * step;
  const u = timeUnit(held);
  if (ticks.curve === "flat") {
    return 0;
  }
  if (ticks.curve === "linear") {
    return 0.5;
  }
  const wave = 0.5 - 0.5 * Math.cos(u * Math.PI * 2);
  const p = 1 + tickFrequency(ticks) * (ticks.curve === "sine" ? 2.4 : 1.1);
  return Math.pow(wave, p);
}

export function fpsAtTime(timeMs: number, ticks: TickParams): number {
  const { min, max } = fpsRange(ticks);
  return min + (max - min) * curveWeightAtTime(timeMs, ticks);
}

export function intervalMsAt(timeMs: number, ticks: TickParams): number {
  return 1000 / Math.max(fpsAtTime(timeMs, ticks), 1);
}

export function seedTickAcc(acc: Float32Array, count: number, ticks: TickParams): void {
  acc.fill(0);
  if (ticks.curve === "flat") {
    return;
  }
  const { max } = fpsRange(ticks);
  const interval = 1000 / max;
  const n = Math.max(count, 1);
  for (let i = 0; i < count; i += 1) {
    acc[i] = (i / n) * interval;
  }
}

/**
 * Avanza el acumulador en milisegundos reales.
 * 60 FPS lógico = un tick cada ~16.7 ms, da igual el Hz de la pantalla.
 */
export function stepLinkDue(
  acc: Float32Array,
  timeMs: number,
  index: number,
  ticks: TickParams,
  dtMs: number,
): boolean {
  const interval = intervalMsAt(timeMs, ticks);
  const next = (acc[index] ?? 0) + dtMs;
  if (next >= interval) {
    acc[index] = next - interval;
    return true;
  }
  acc[index] = next;
  return false;
}

export function curveLabel(curve: TickCurve): string {
  if (curve === "sine") {
    return "seno";
  }
  if (curve === "ease") {
    return "suave";
  }
  if (curve === "linear") {
    return "lineal";
  }
  return "plana";
}

export function slotFromTime(timeMs: number): number {
  return Math.floor((((timeMs % 1000) + 1000) % 1000) / SLOT_MS) % DISPLAY_HZ;
}
