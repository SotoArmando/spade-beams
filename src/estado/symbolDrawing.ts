/** Escuela: Estado. */
import type { SymbolPiece } from "../tipos/symbol";

/** Un símbolo dibujado en la sesión. La partida no lo dispara. */
export type SymbolDrawing = {
  id: string;
  name: string;
  pieces: SymbolPiece[];
};

export function emptyDrawing(id: string, name: string): SymbolDrawing {
  return { id, name, pieces: [] };
}
