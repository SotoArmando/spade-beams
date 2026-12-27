/** Escuela: Matemática. */
import type { Collider } from "../tipos/world";

/** Escuela: Matemática. Solape de dos cajas. No sabe qué objeto es. */
export function aabbOverlap(a: Collider, b: Collider): boolean {
  return (
    Math.abs(a.x - b.x) <= a.halfWidth + b.halfWidth &&
    Math.abs(a.y - b.y) <= a.halfHeight + b.halfHeight
  );
}
