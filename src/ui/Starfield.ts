/** Escuela: UI. */
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { createUnlitColorMaterial } from "./unlitMaterial";
import type { WorldBounds } from "../tipos/world";

/**
 * Estrellas como clones de una caja (misma geometría, un material).
 * Sin thin instances: más simple y estable en el pipeline de Vite.
 */
export class Starfield {
  private readonly stars: Mesh[] = [];

  constructor(scene: Scene, bounds: WorldBounds, count = 48) {
    const proto = MeshBuilder.CreateBox("starProto", { size: 0.035 }, scene);
    proto.isPickable = false;
    proto.material = createUnlitColorMaterial("starMat", scene, new Color3(0.72, 0.8, 1));
    this.stars.push(proto);

    for (let i = 1; i < count; i += 1) {
      const star = proto.clone(`star${i}`);
      if (!star) {
        continue;
      }
      star.isPickable = false;
      this.stars.push(star);
    }

    this.scatter(bounds);
  }

  scatter(bounds: WorldBounds): void {
    for (const star of this.stars) {
      star.position.set(
        (Math.random() * 2 - 1) * bounds.halfWidth,
        (Math.random() * 2 - 1) * bounds.halfHeight,
        2 + Math.random() * 6,
      );
    }
  }
}
