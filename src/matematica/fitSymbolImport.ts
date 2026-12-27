/** Escuela: Matemática. */
import type { SymbolPiece, SymbolPoint } from "../tipos/symbol";

export type SymbolImport = {
  strokes: readonly (readonly SymbolPoint[])[];
  circles: readonly { x: number; y: number; radius: number }[];
  lines: readonly { ax: number; ay: number; bx: number; by: number }[];
};

export type SymbolBounds = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
};

/** Caja que encierra todos los puntos del import. */
export function importBounds(source: SymbolImport): SymbolBounds | null {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let any = false;
  const touch = (x: number, y: number): void => {
    any = true;
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  };
  for (const stroke of source.strokes) {
    for (const point of stroke) {
      touch(point.x, point.y);
    }
  }
  for (const circle of source.circles) {
    touch(circle.x - circle.radius, circle.y - circle.radius);
    touch(circle.x + circle.radius, circle.y + circle.radius);
  }
  for (const line of source.lines) {
    touch(line.ax, line.ay);
    touch(line.bx, line.by);
  }
  if (!any) {
    return null;
  }
  return { minX, minY, maxX, maxY };
}

/**
 * Lleva el import al centro del mundo, con el eje Y al revés del SVG,
 * y lo escala para que quepa en `size`.
 */
export function fitImportToWorld(
  source: SymbolImport,
  size: number,
  nextId: () => string,
): SymbolPiece[] {
  const box = importBounds(source);
  if (!box) {
    return [];
  }
  const width = Math.max(box.maxX - box.minX, 1e-6);
  const height = Math.max(box.maxY - box.minY, 1e-6);
  const scale = size / Math.max(width, height);
  const midX = (box.minX + box.maxX) / 2;
  const midY = (box.minY + box.maxY) / 2;
  const map = (x: number, y: number): SymbolPoint => ({
    x: (x - midX) * scale,
    y: -(y - midY) * scale,
  });
  const pieces: SymbolPiece[] = [];
  for (const stroke of source.strokes) {
    if (stroke.length < 2) {
      continue;
    }
    pieces.push({
      id: nextId(),
      kind: "stroke",
      points: stroke.map((point) => map(point.x, point.y)),
    });
  }
  for (const circle of source.circles) {
    const center = map(circle.x, circle.y);
    pieces.push({
      id: nextId(),
      kind: "circle",
      x: center.x,
      y: center.y,
      radius: Math.max(circle.radius * scale, 0.05),
    });
  }
  for (const line of source.lines) {
    const a = map(line.ax, line.ay);
    const b = map(line.bx, line.by);
    if (Math.hypot(b.x - a.x, b.y - a.y) < 0.05) {
      continue;
    }
    pieces.push({
      id: nextId(),
      kind: "line",
      ax: a.x,
      ay: a.y,
      bx: b.x,
      by: b.y,
    });
  }
  return pieces;
}
