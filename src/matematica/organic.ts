/** Escuela: Matemática. */
import {
  HARMONIC_IDS,
  type HarmonicId,
  type HarmonicOffset,
  type HarmonicParams,
} from "../tipos/lab";

export { HARMONIC_IDS, type HarmonicId, type HarmonicOffset, type HarmonicParams };

/**
 * Serpenteo: empuja la muestra en el espacio (lado / along).
 * No cambia el reloj ni ahorra ticks; eso es desfase temporal (`ticks.ts`).
 */
export function writeHarmonicOffset(
  out: HarmonicOffset,
  index: number,
  count: number,
  time: number,
  params: HarmonicParams,
): HarmonicOffset {
  if (params.id === "rigid" || params.amplitude === 0) {
    out.along = 0;
    out.side = 0;
    return out;
  }

  const n = Math.max(count, 1);
  const u = index / n;
  const tau = time * params.timeScale;
  const a = params.amplitude;
  const twoPi = Math.PI * 2;

  if (params.id === "sine") {
    const wave = Math.sin(tau + u * twoPi);
    out.along = 0;
    out.side = wave * a;
    return out;
  }

  if (params.id === "double") {
    const slow = Math.sin(tau * 0.7 + u * twoPi) * a;
    const fast = Math.sin(tau * 2.1 + u * twoPi * 2 + 1.2) * a * 0.35;
    out.along = fast * 0.4;
    out.side = slow + fast;
    return out;
  }

  if (params.id === "standing") {
    out.along = 0;
    out.side = Math.sin(u * Math.PI) * Math.sin(tau) * a;
    return out;
  }

  if (params.id === "snake") {
    const body = Math.sin(tau - index * 0.45) * a;
    const micro = Math.sin(tau * 2.4 + u * 3.7) * a * 0.18;
    out.along = body * 0.12;
    out.side = body + micro;
    return out;
  }

  const h1 = Math.sin(tau * 0.55 + u * twoPi) * a * 0.55;
  const h2 = Math.sin(tau * 1.4 + u * twoPi * 2 + 0.5) * a * 0.28;
  const h3 = Math.sin(tau * 3.1 + u * 5.2 + 1.7) * a * 0.12;
  out.along = h2 * 0.25;
  out.side = h1 + h2 + h3;
  return out;
}

export function defaultHarmonic(id: HarmonicId): HarmonicParams {
  if (id === "rigid") {
    return { id, label: "sin onda", amplitude: 0, timeScale: 1.6 };
  }
  if (id === "sine") {
    return { id, label: "seno", amplitude: 0.9, timeScale: 2.2 };
  }
  if (id === "double") {
    return { id, label: "doble onda", amplitude: 0.75, timeScale: 1.8 };
  }
  if (id === "standing") {
    return { id, label: "estacionaria", amplitude: 0.95, timeScale: 1.6 };
  }
  if (id === "snake") {
    return { id, label: "serpiente", amplitude: 0.85, timeScale: 2.4 };
  }
  return { id, label: "armónico", amplitude: 0.8, timeScale: 1.9 };
}
