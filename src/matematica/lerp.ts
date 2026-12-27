/** Escuela: Matemática. Interpolación. No sabe de poses ni de frames. */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
