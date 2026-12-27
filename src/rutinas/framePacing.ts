/** Escuela: Rutinas. */
/**
 * Lógica a paso fijo. El render sigue el vsync (rAF / Babylon).
 * alpha = fracción hacia el próximo update, para interpolar poses.
 */
export class FramePacing {
  accumulator = 0;
  alpha = 0;
  steps = 0;

  constructor(
    readonly step: number,
    readonly maxSteps: number,
  ) {}

  /** Cuántos updates de `step` caben en este frame de pantalla. */
  consume(dtSec: number): number {
    const maxAcc = this.step * this.maxSteps;
    this.accumulator += Math.min(dtSec, maxAcc);
    this.steps = 0;
    while (this.accumulator >= this.step && this.steps < this.maxSteps) {
      this.accumulator -= this.step;
      this.steps += 1;
    }
    this.alpha = this.accumulator / this.step;
    return this.steps;
  }
}
