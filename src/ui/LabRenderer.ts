/** Escuela: UI. */
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Matrix } from "@babylonjs/core/Maths/math.vector";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import type { Scene } from "@babylonjs/core/scene";
import { createUnlitColorMaterial } from "./unlitMaterial";
import type { PathDef, Vec2 } from "../tipos/level";
import type { PathSystem } from "../estado/PathSystem";
import type { LabSnake } from "../tipos/lab";

const MAX = 64;
const ALONG_SCALE = 0.08;

type LabMath = {
  sample(path: PathDef, progress: number): Vec2;
  slotProgress(snake: LabSnake, index: number): number;
  stepLinkDue(
    acc: Float32Array,
    timeMs: number,
    index: number,
    ticks: LabSnake["ticks"],
    dtMs: number,
  ): boolean;
  writeHarmonicOffset(
    out: { along: number; side: number },
    index: number,
    count: number,
    time: number,
    params: LabSnake["serpenteo"],
  ): void;
};

/**
 * Serpenteo mueve la muestra. Desfase decide si este frame samplea o retiene.
 */
export class LabRenderer {
  sampled = 0;
  held = 0;
  private readonly mesh: Mesh;
  private readonly matrixData = new Float32Array(MAX * 16);
  private readonly scratch = Matrix.Identity();
  private readonly scaleM = Matrix.Identity();
  private readonly rotZ = Matrix.RotationZ(Math.PI / 4);
  private readonly normal: Vec2 = { x: 0, y: 1 };
  private readonly wave = { along: 0, side: 0 };

  constructor(
    scene: Scene,
    private readonly math: LabMath,
  ) {
    this.mesh = MeshBuilder.CreateBox("labProto", { size: 0.58 }, scene);
    this.mesh.material = createUnlitColorMaterial(
      "labInstMat",
      scene,
      new Color3(0.95, 0.72, 0.28),
      true,
    );
    this.mesh.isPickable = false;
    this.mesh.alwaysSelectAsActiveMesh = true;
    this.mesh.position.z = 80;
    this.mesh.thinInstanceSetBuffer("matrix", this.matrixData, 16, false);
    this.mesh.thinInstanceCount = 0;
  }

  sync(snakes: LabSnake[], paths: PathSystem, selected = 0, timeMs = 0, dtMs = 1000 / 60): void {
    let count = 0;
    this.sampled = 0;
    this.held = 0;
    for (let s = 0; s < snakes.length; s += 1) {
      const snake = snakes[s];
      if (!snake) {
        continue;
      }
      const path = paths.get(snake.pathId);
      if (!path) {
        continue;
      }
      const baseScale = s === selected ? 1.18 : 0.9;
      for (let i = 0; i < snake.count; i += 1) {
        const baseT = this.math.slotProgress(snake, i);
        if (!path.loop && (baseT < 0 || baseT >= 1) && !snake.heldOk[i]) {
          continue;
        }
        if (count >= MAX) {
          break;
        }
        const due = this.math.stepLinkDue(snake.tickAcc, timeMs, i, snake.ticks, dtMs);
        let x: number;
        let y: number;
        if (due) {
          this.math.writeHarmonicOffset(this.wave, i, snake.count, snake.time, snake.serpenteo);
          const t = baseT + this.wave.along * ALONG_SCALE;
          if (!path.loop && (t < 0 || t >= 1) && (baseT < 0 || baseT >= 1)) {
            snake.heldOk[i] = 0;
            continue;
          }
          const sampleT = path.loop ? t : clamp01(t);
          const pos = this.math.sample(path, sampleT);
          const ahead = this.math.sample(path, path.loop ? sampleT + 0.012 : clamp01(sampleT + 0.012));
          const dx = ahead.x - pos.x;
          const dy = ahead.y - pos.y;
          const len = Math.hypot(dx, dy) || 1;
          this.normal.x = -dy / len;
          this.normal.y = dx / len;
          x = pos.x + this.normal.x * this.wave.side;
          y = pos.y + this.normal.y * this.wave.side;
          snake.heldX[i] = x;
          snake.heldY[i] = y;
          snake.heldOk[i] = 1;
          if (s === selected) {
            this.sampled += 1;
          }
        } else if (snake.heldOk[i]) {
          x = snake.heldX[i] ?? 0;
          y = snake.heldY[i] ?? 0;
          if (s === selected) {
            this.held += 1;
          }
        } else {
          continue;
        }
        const scale = baseScale * (due ? 1.16 : 1);
        Matrix.ScalingToRef(scale, scale, scale, this.scaleM);
        this.rotZ.multiplyToRef(this.scaleM, this.scratch);
        this.scratch.setTranslationFromFloats(x, y, 0);
        this.scratch.copyToArray(this.matrixData, count * 16);
        count += 1;
      }
    }
    this.mesh.thinInstanceCount = count;
    this.mesh.thinInstanceBufferUpdated("matrix");
  }
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}
