/** Escuela: Ejecución. */
import { appendTrailSample, trimTrailLength } from "../matematica/trailPath";

const SAMPLES = 20;

type PoseSource = {
  readonly slotCount: number;
  readonly alive: Uint8Array;
  visual(index: number, alpha: number): { x: number; y: number };
};

type WakeRecipe = {
  wakeLength: number;
  wakeWidth: number;
};

/**
 * Historia de puntos por eslabón vivo. Sin mallas: solo el rastro suave detrás.
 */
export class AuraWake {
  readonly samples = SAMPLES;
  readonly counts: Uint8Array;
  readonly xs: Float32Array;
  readonly ys: Float32Array;
  readonly slotCount: number;

  constructor(slotCount: number) {
    this.slotCount = slotCount;
    this.counts = new Uint8Array(slotCount);
    this.xs = new Float32Array(slotCount * SAMPLES);
    this.ys = new Float32Array(slotCount * SAMPLES);
  }

  clear(): void {
    this.counts.fill(0);
  }

  /**
   * Anota la pose de cada eslabón vivo y limpia los muertos.
   * Sin receta o sin largo: apaga el rastro.
   */
  track(source: PoseSource, recipe: WakeRecipe | null, alpha = 1): void {
    if (!recipe || recipe.wakeLength <= 0.02) {
      this.clear();
      return;
    }
    const minStep = Math.max(0.04, recipe.wakeLength / 18);
    for (let i = 0; i < this.slotCount; i += 1) {
      if (!source.alive[i]) {
        this.counts[i] = 0;
        continue;
      }
      const pose = source.visual(i, alpha);
      const base = i * SAMPLES;
      const sliceX = this.xs.subarray(base, base + SAMPLES);
      const sliceY = this.ys.subarray(base, base + SAMPLES);
      let count = appendTrailSample(
        sliceX,
        sliceY,
        this.counts[i] ?? 0,
        SAMPLES,
        pose.x,
        pose.y,
        minStep,
      );
      count = trimTrailLength(sliceX, sliceY, count, recipe.wakeLength);
      this.counts[i] = count;
    }
  }
}
