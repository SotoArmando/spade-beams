/** Escuela: Matemática. Tono a RGB. El carril entra como número, no como regla. */

const SCRATCH: [number, number, number] = [0, 0, 0];

export function laneTint(
  lane: number,
  stack: number,
  lanes: number,
): readonly [number, number, number] {
  hslToRgb(((lane + 0.08) / lanes + stack * 0.381) % 1, 0.74, 0.56, SCRATCH);
  return [SCRATCH[0], SCRATCH[1], SCRATCH[2]];
}

export function writeLaneRgb(
  lane: number,
  lanes: number,
  dest: Float32Array,
  offset: number,
): void {
  hslToRgb(((lane + 0.08) / lanes) % 1, 0.7, 0.58, SCRATCH);
  dest[offset] = SCRATCH[0];
  dest[offset + 1] = SCRATCH[1];
  dest[offset + 2] = SCRATCH[2];
}

function hslToRgb(h: number, s: number, l: number, out: [number, number, number]): void {
  const hue = ((h % 1) + 1) % 1;
  if (s <= 0) {
    out[0] = l;
    out[1] = l;
    out[2] = l;
    return;
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  out[0] = hueToRgb(p, q, hue + 1 / 3);
  out[1] = hueToRgb(p, q, hue);
  out[2] = hueToRgb(p, q, hue - 1 / 3);
}

function hueToRgb(p: number, q: number, t: number): number {
  let u = t;
  if (u < 0) {
    u += 1;
  }
  if (u > 1) {
    u -= 1;
  }
  if (u < 1 / 6) {
    return p + (q - p) * 6 * u;
  }
  if (u < 1 / 2) {
    return q;
  }
  if (u < 2 / 3) {
    return p + (q - p) * (2 / 3 - u) * 6;
  }
  return p;
}
