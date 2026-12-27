/** Escuela: Estado. */
import type { PathDef } from "../tipos/level";

/**
 * Escuela: Estado. Mapa de rutas. El punto en el recorrido lo calcula Matemática.
 */
export class PathSystem {
  readonly paths = new Map<string, PathDef>();

  addPath(path: PathDef): void {
    this.paths.set(path.id, path);
  }

  replaceAll(paths: PathDef[]): void {
    this.paths.clear();
    for (const path of paths) {
      this.addPath(path);
    }
  }

  get(pathId: string): PathDef | undefined {
    return this.paths.get(pathId);
  }

  loadPathsFromJSON(data: PathDef[]): void {
    this.replaceAll(data);
  }
}
