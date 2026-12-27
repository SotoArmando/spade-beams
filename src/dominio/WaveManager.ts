/** Escuela: Dominio. */
import type { TrainConfig, WaveConfig } from "../tipos/level";

type WavePhase = "idle" | "waiting" | "active" | "gap" | "complete";

export type WaveOrder =
  | { kind: "clear" }
  | { kind: "spawn"; trains: TrainConfig[] };

/**
 * Escuela: Dominio. Cuándo pasa la oleada.
 * No spawnea: deja órdenes y Ejecución las cumple.
 */
export class WaveManager {
  waves: WaveConfig[] = [];
  currentWaveIndex = -1;
  private phase: WavePhase = "idle";
  private timer = 0;
  private gapDelay = 0;
  private orders: WaveOrder[] = [];
  private spawnersFinished = true;
  private enemiesAlive = false;

  /** Lo que Ejecución ve ahora, antes de decidir la fase. */
  see(spawnersFinished: boolean, enemiesAlive: boolean): void {
    this.spawnersFinished = spawnersFinished;
    this.enemiesAlive = enemiesAlive;
  }

  drain(): WaveOrder[] {
    const orders = this.orders;
    this.orders = [];
    return orders;
  }

  load(waves: WaveConfig[]): void {
    this.waves = waves;
    this.phase = "idle";
    this.currentWaveIndex = -1;
    this.timer = 0;
    this.orders = [];
  }

  start(): void {
    this.order({ kind: "clear" });
    this.currentWaveIndex = 0;
    this.timer = 0;
    if (this.waves.length === 0) {
      this.phase = "complete";
      return;
    }
    this.phase = "waiting";
  }

  update(dt: number): void {
    if (this.phase === "idle" || this.phase === "complete") {
      return;
    }

    if (this.phase === "waiting") {
      this.timer += dt;
      const wave = this.waves[this.currentWaveIndex];
      if (wave && this.timer >= wave.startTime) {
        this.activateCurrent();
      }
      return;
    }

    if (this.phase === "active") {
      if (this.isWaveComplete()) {
        const wave = this.waves[this.currentWaveIndex];
        this.gapDelay = wave?.nextWaveDelay ?? 0;
        this.phase = "gap";
        this.timer = 0;
        if (this.gapDelay <= 0) {
          this.advanceAfterGap();
        }
      }
      return;
    }

    this.timer += dt;
    if (this.timer >= this.gapDelay) {
      this.advanceAfterGap();
    }
  }

  isWaveComplete(): boolean {
    return this.spawnersFinished && !this.enemiesAlive;
  }

  isLevelComplete(): boolean {
    return this.phase === "complete";
  }

  get displayIndex(): number {
    return Math.max(0, this.currentWaveIndex);
  }

  nextWave(): void {
    this.advanceAfterGap();
  }

  startWave(index: number): void {
    if (index < 0 || index >= this.waves.length) {
      this.phase = "complete";
      return;
    }
    this.currentWaveIndex = index;
    this.timer = 0;
    this.phase = "waiting";
  }

  private activateCurrent(): void {
    const wave = this.waves[this.currentWaveIndex];
    if (!wave) {
      this.phase = "complete";
      return;
    }
    this.order({ kind: "clear" });
    this.order({ kind: "spawn", trains: wave.trains });
    this.phase = "active";
    this.timer = 0;
  }

  private advanceAfterGap(): void {
    if (this.currentWaveIndex + 1 >= this.waves.length) {
      this.phase = "complete";
      this.order({ kind: "clear" });
      return;
    }
    this.startWave(this.currentWaveIndex + 1);
  }

  private order(order: WaveOrder): void {
    this.orders.push(order);
  }
}
