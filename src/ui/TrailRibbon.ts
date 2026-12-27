/** Escuela: UI. */
import { Matrix } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import type { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import type { Scene } from "@babylonjs/core/scene";
import { createTrailFireMaterial, createTrailRibbonMaterial } from "./trailMaterial";
import type { TrailFamily } from "../estado/trailFamily";

const MAX_LINKS = 2048;
const MAX_FIRE = 2048;

/**
 * Una cinta de quads. El resplandor es el borde del mismo plano.
 * El fuego es el mismo quad, en otra llamada aditiva.
 */
export class TrailRibbon {
  private readonly ribbon: Mesh;
  private readonly ribbonMat: ShaderMaterial;
  private readonly ribbonMatrix: Float32Array;
  private readonly ribbonColor: Float32Array;
  private readonly fire: Mesh;
  private readonly fireMat: ShaderMaterial;
  private readonly fireMatrix: Float32Array;
  private readonly fireColor: Float32Array;
  private readonly face = Matrix.RotationY(Math.PI);
  private readonly spinM = Matrix.Identity();
  private readonly scaled = Matrix.Identity();
  private readonly posed = Matrix.Identity();
  private readonly scratch = Matrix.Identity();

  constructor(scene: Scene) {
    const body = makeQuads(scene, "trailRibbon", MAX_LINKS, createTrailRibbonMaterial("trailRibbonMat", scene));
    const motes = makeQuads(scene, "trailFire", MAX_FIRE, createTrailFireMaterial("trailFireMat", scene));
    this.ribbon = body.mesh;
    this.ribbonMat = body.material;
    this.ribbonMatrix = body.matrices;
    this.ribbonColor = body.colors;
    this.fire = motes.mesh;
    this.fireMat = motes.material;
    this.fireMatrix = motes.matrices;
    this.fireColor = motes.colors;
  }

  clear(): void {
    this.ribbon.thinInstanceCount = 0;
    this.fire.thinInstanceCount = 0;
  }

  sync(xs: Float32Array, ys: Float32Array, count: number, family: TrailFamily, time: number): void {
    this.syncMany([{ xs, ys, count }], family, time);
  }

  /**
   * Varias polilíneas en la misma cinta. No une un camino con el siguiente.
   * Si se acaba el cupo de quads, deja de dibujar caminos viejos.
   */
  syncMany(
    paths: readonly { xs: Float32Array; ys: Float32Array; count: number }[],
    family: TrailFamily,
    time: number,
  ): void {
    const glow = Math.max(0, family.glow);
    this.ribbonMat.setFloat("coreFrac", glow <= 0.001 ? 0.98 : Math.min(0.92, 1 / (1 + glow)));
    this.fireMat.setFloat("time", time);

    let body = 0;
    let mote = 0;
    const firePerPath = Math.max(0, Math.min(16, Math.round(family.fire)));

    for (let p = paths.length - 1; p >= 0 && body < MAX_LINKS; p -= 1) {
      const path = paths[p];
      if (!path) {
        continue;
      }
      const n = Math.max(0, path.count);
      if (n < 1) {
        continue;
      }
      const xs = path.xs;
      const ys = path.ys;
      const start = Math.max(0, n - (MAX_LINKS - body));
      const shown = n - start;

      if (n >= 1 && family.head > 0.02 && body < MAX_LINKS) {
        const head = n - 1;
        let aim = 0;
        if (n >= 2) {
          aim = Math.atan2((xs[head] ?? 0) - (xs[head - 1] ?? 0), (ys[head] ?? 0) - (ys[head - 1] ?? 0));
        }
        const size = family.width * (0.85 + family.head) * (1 + glow * 0.35);
        this.write(
          this.ribbonMatrix,
          this.ribbonColor,
          body,
          xs[head] ?? 0,
          ys[head] ?? 0,
          -0.05,
          aim,
          size,
          size,
          family.coreColor[0],
          family.coreColor[1],
          family.coreColor[2],
        );
        body += 1;
      }

      const segments = Math.max(1, shown - 1);
      for (let i = n - 1; i > start && body < MAX_LINKS; i -= 1) {
        const x1 = xs[i] ?? 0;
        const y1 = ys[i] ?? 0;
        const x0 = xs[i - 1] ?? 0;
        const y0 = ys[i - 1] ?? 0;
        const dx = x1 - x0;
        const dy = y1 - y0;
        const span = Math.hypot(dx, dy);
        if (span < 0.0001) {
          continue;
        }
        const t = (n - 1 - i) / segments;
        const along = 1 - family.taper * t;
        const dim = 1 - family.fade * t;
        const width = Math.max(0.004, family.width * along * (1 + glow));
        const angle = Math.atan2(dx, dy);
        this.write(
          this.ribbonMatrix,
          this.ribbonColor,
          body,
          (x0 + x1) * 0.5,
          (y0 + y1) * 0.5,
          0,
          angle,
          width,
          span * 1.08,
          mix(family.coreColor[0], family.edgeColor[0], t) * dim,
          mix(family.coreColor[1], family.edgeColor[1], t) * dim,
          mix(family.coreColor[2], family.edgeColor[2], t) * dim,
        );
        body += 1;
      }

      if (firePerPath > 0 && n >= 2 && mote < MAX_FIRE) {
        const budget = Math.min(firePerPath, MAX_FIRE - mote);
        for (let s = 0; s < budget; s += 1) {
          const life = (time * (0.85 + s * 0.17) + s * 0.13 + p * 0.07) % 1;
          const index = Math.max(1, Math.min(n - 1, Math.floor((1 - life) * (n - 1))));
          const x1 = xs[index] ?? 0;
          const y1 = ys[index] ?? 0;
          const x0 = xs[index - 1] ?? x1;
          const y0 = ys[index - 1] ?? y1;
          const angle = Math.atan2(x1 - x0, y1 - y0);
          const dirX = Math.sin(angle);
          const dirY = Math.cos(angle);
          const side = Math.sin(time * 9 + s * 2.1 + p) * family.width * (1.6 + glow * 0.25);
          const lift = life * Math.max(0.18, family.width * 1.8);
          const size = Math.max(0.05, family.width * (1.15 - life * 0.45) + 0.06);
          this.write(
            this.fireMatrix,
            this.fireColor,
            mote,
            x1 - dirY * side + dirX * lift * 0.2,
            y1 + dirX * side + lift,
            -0.08,
            angle * 0.2 + s,
            size,
            size,
            mix(1, 0.82, life),
            mix(0.95, 0.1, life),
            mix(0.45, 0.02, life),
          );
          mote += 1;
        }
      }
    }

    this.ribbon.thinInstanceCount = body;
    this.ribbon.thinInstanceBufferUpdated("matrix");
    this.ribbon.thinInstanceBufferUpdated("instColor");
    this.fire.thinInstanceCount = mote;
    this.fire.thinInstanceBufferUpdated("matrix");
    this.fire.thinInstanceBufferUpdated("instColor");
  }

  /** Solo el polvo. La cinta de quads queda en cero. */
  syncDust(xs: Float32Array, ys: Float32Array, count: number, family: TrailFamily, time: number): void {
    this.fireMat.setFloat("time", time);
    const n = Math.max(0, count);
    const fireCount = Math.max(0, Math.min(16, Math.round(family.fire)));
    let mote = 0;
    if (fireCount > 0 && n >= 2) {
      const span = n - 1;
      for (let s = 0; s < fireCount; s += 1) {
        const life = (time * (0.35 + s * 0.07) + s * 0.17) % 1;
        const index = Math.max(1, Math.min(span, n - 1 - Math.floor(life * span)));
        const x1 = xs[index] ?? 0;
        const y1 = ys[index] ?? 0;
        const x0 = xs[index - 1] ?? x1;
        const y0 = ys[index - 1] ?? y1;
        const angle = Math.atan2(x1 - x0, y1 - y0);
        const dirX = Math.sin(angle);
        const dirY = Math.cos(angle);
        const spread = life * family.width * (0.8 + family.taper * 6);
        const side = Math.sin(s * 2.4 + time * 0.6) * spread;
        const size = Math.max(0.04, family.width * (0.35 + life * 1.8));
        const dim = 1 - life * 0.7;
        this.write(
          this.fireMatrix,
          this.fireColor,
          mote,
          x1 - dirY * side,
          y1 + dirX * side,
          -0.08,
          angle * 0.15,
          size,
          size,
          mix(family.coreColor[0], family.edgeColor[0], life) * dim,
          mix(family.coreColor[1], family.edgeColor[1], life) * dim,
          mix(family.coreColor[2], family.edgeColor[2], life) * dim,
        );
        mote += 1;
      }
    }
    this.ribbon.thinInstanceCount = 0;
    this.fire.thinInstanceCount = mote;
    this.fire.thinInstanceBufferUpdated("matrix");
    this.fire.thinInstanceBufferUpdated("instColor");
  }

  /** Escala en el plano del dibujo, luego el rumbo, luego de cara a la cámara. */
  private write(
    matrices: Float32Array,
    colors: Float32Array,
    index: number,
    x: number,
    y: number,
    z: number,
    angle: number,
    width: number,
    height: number,
    r: number,
    g: number,
    b: number,
  ): void {
    Matrix.ScalingToRef(width, height, 1, this.scaled);
    Matrix.RotationZToRef(-angle, this.spinM);
    this.spinM.multiplyToRef(this.scaled, this.posed);
    this.face.multiplyToRef(this.posed, this.scratch);
    this.scratch.setTranslationFromFloats(x, y, z);
    this.scratch.copyToArray(matrices, index * 16);
    const c = index * 3;
    colors[c] = r;
    colors[c + 1] = g;
    colors[c + 2] = b;
  }
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function makeQuads(
  scene: Scene,
  name: string,
  slots: number,
  material: ShaderMaterial,
): { mesh: Mesh; material: ShaderMaterial; matrices: Float32Array; colors: Float32Array } {
  const matrices = new Float32Array(slots * 16);
  const colors = new Float32Array(slots * 3);
  const mesh = MeshBuilder.CreatePlane(name, { size: 1, sideOrientation: Mesh.DOUBLESIDE }, scene);
  mesh.material = material;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.position.z = 80;
  mesh.thinInstanceSetBuffer("matrix", matrices, 16, false);
  mesh.thinInstanceSetBuffer("instColor", colors, 3, false);
  mesh.thinInstanceCount = 0;
  return { mesh, material, matrices, colors };
}
