/** Escuela: Matemática. */

/**
 * Añade un punto si se alejó lo bastante del último.
 * Devuelve el nuevo conteo (puede ser igual).
 */
export function appendTrailSample(
  xs: Float32Array,
  ys: Float32Array,
  count: number,
  capacity: number,
  x: number,
  y: number,
  minStep: number,
): number {
  if (count > 0) {
    const last = count - 1;
    const dx = x - (xs[last] ?? x);
    const dy = y - (ys[last] ?? y);
    if (dx * dx + dy * dy < minStep * minStep) {
      return count;
    }
  }
  let next = count;
  if (next >= capacity) {
    xs.copyWithin(0, 1, capacity);
    ys.copyWithin(0, 1, capacity);
    next = capacity - 1;
  }
  xs[next] = x;
  ys[next] = y;
  return next + 1;
}

/** Recorta la cola hasta que el camino midido quepa en `maxLength`. */
export function trimTrailLength(
  xs: Float32Array,
  ys: Float32Array,
  count: number,
  maxLength: number,
): number {
  let walked = 0;
  let keepFrom = 0;
  for (let i = count - 1; i > 0; i -= 1) {
    const dx = (xs[i] ?? 0) - (xs[i - 1] ?? 0);
    const dy = (ys[i] ?? 0) - (ys[i - 1] ?? 0);
    walked += Math.hypot(dx, dy);
    if (walked > maxLength) {
      keepFrom = i;
      break;
    }
  }
  if (keepFrom <= 0) {
    return count;
  }
  xs.copyWithin(0, keepFrom, count);
  ys.copyWithin(0, keepFrom, count);
  return count - keepFrom;
}
