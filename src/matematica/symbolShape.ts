/** Escuela: Matemática. */
import type { SymbolPiece, SymbolPoint } from "../tipos/symbol";

const HIT = 0.2;

/** Contorno cerrado de una estrella de cinco puntas. */
export function starOutline(x: number, y: number, radius: number): SymbolPoint[] {
  const outer = Math.max(radius, 0);
  const inner = outer * 0.4;
  const points: SymbolPoint[] = [];
  for (let i = 0; i < 10; i += 1) {
    const arm = i % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    points.push({ x: x + Math.cos(angle) * arm, y: y + Math.sin(angle) * arm });
  }
  const first = points[0];
  if (first) {
    points.push({ x: first.x, y: first.y });
  }
  return points;
}

/** La misma pieza, desplazada. No muta la original. */
export function movedPiece(piece: SymbolPiece, dx: number, dy: number): SymbolPiece {
  switch (piece.kind) {
    case "circle":
    case "star":
      return { ...piece, x: piece.x + dx, y: piece.y + dy };
    case "line":
      return {
        ...piece,
        ax: piece.ax + dx,
        ay: piece.ay + dy,
        bx: piece.bx + dx,
        by: piece.by + dy,
      };
    case "stroke":
      return {
        ...piece,
        points: piece.points.map((point) => ({ x: point.x + dx, y: point.y + dy })),
      };
  }
}

/** True si el punto del mundo cae sobre la pieza. */
export function pieceHits(piece: SymbolPiece, x: number, y: number): boolean {
  switch (piece.kind) {
    case "circle":
    case "star":
      return Math.hypot(x - piece.x, y - piece.y) <= piece.radius + HIT;
    case "line":
      return segmentDistance(x, y, piece.ax, piece.ay, piece.bx, piece.by) <= HIT;
    case "stroke":
      return strokeHits(piece.points, x, y);
  }
}

function strokeHits(points: readonly SymbolPoint[], x: number, y: number): boolean {
  const first = points[0];
  if (!first) {
    return false;
  }
  if (points.length === 1) {
    return Math.hypot(x - first.x, y - first.y) <= HIT;
  }
  for (let i = 1; i < points.length; i += 1) {
    const previous = points[i - 1];
    const current = points[i];
    if (previous && current && segmentDistance(x, y, previous.x, previous.y, current.x, current.y) <= HIT) {
      return true;
    }
  }
  return false;
}

function segmentDistance(
  x: number,
  y: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy;
  if (length < 1e-8) {
    return Math.hypot(x - ax, y - ay);
  }
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / length));
  return Math.hypot(x - (ax + dx * t), y - (ay + dy * t));
}
