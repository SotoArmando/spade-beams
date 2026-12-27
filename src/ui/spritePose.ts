/** Escuela: UI. */
import { Matrix, Quaternion } from "@babylonjs/core/Maths/math.vector";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";

/** Mira a la cámara (-Z) y gira el arte en el plano del juego. */
export function spriteOrientation(rotationDeg: number): Matrix {
  const spin = Matrix.RotationZ((rotationDeg * Math.PI) / 180);
  const face = Matrix.RotationY(Math.PI);
  return spin.multiply(face);
}

/** Orientación más escala uniforme (thin instances). */
export function spriteWorldMatrix(rotationDeg: number, scale: number): Matrix {
  const orient = spriteOrientation(rotationDeg);
  if (scale === 1) {
    return orient;
  }
  return Matrix.Scaling(scale, scale, scale).multiply(orient);
}

export function applySpriteOrientation(mesh: Mesh, rotationDeg: number, scale = 1): void {
  mesh.rotationQuaternion = Quaternion.FromRotationMatrix(spriteOrientation(rotationDeg));
  mesh.scaling.setAll(scale);
}
