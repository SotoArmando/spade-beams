/** Escuela: Matemática. Índice circular. */
export function wrapLane(pitch: number, lanes: number): number {
  const n = Math.trunc(pitch);
  return ((n % lanes) + lanes) % lanes;
}
