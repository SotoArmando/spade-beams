/** Formas de una pieza dibujada. No son una escuela. */

export type SymbolPoint = {
  x: number;
  y: number;
};

export type SymbolPiece =
  | { id: string; kind: "circle"; x: number; y: number; radius: number }
  | { id: string; kind: "line"; ax: number; ay: number; bx: number; by: number }
  | { id: string; kind: "star"; x: number; y: number; radius: number }
  | { id: string; kind: "stroke"; points: readonly SymbolPoint[] };
