/** Escuela: Ejecución. */
import type { ObjectPool } from "../rutinas/objectPool";
import type { TrainConfig } from "../tipos/level";
import { EnemyTrain } from "./EnemyTrain";
import type { PathSystem } from "../estado/PathSystem";

/**
 * Fábrica de trenes atada a una ruta. Respeta intervalo, tope
 * de trenes activos y una duración opcional.
 */
export class TrainSpawner {
  readonly config: TrainConfig;
  timer = 0;
  elapsed = 0;
  isActive = true;
  private spawned = false;

  constructor(
    config: TrainConfig,
    private readonly pool: ObjectPool<EnemyTrain>,
    private readonly paths: PathSystem,
  ) {
    this.config = config;
  }

  update(dt: number): void {
    this.elapsed += dt;
    if (!this.isActive) {
      return;
    }
    if (this.elapsed < this.config.startDelay) {
      return;
    }
    if (
      this.config.duration !== null &&
      this.elapsed >= this.config.startDelay + this.config.duration
    ) {
      this.isActive = false;
      return;
    }

    if (!this.spawned) {
      this.spawned = true;
      this.trySpawn();
      this.timer = this.config.spawnInterval;
      return;
    }

    this.timer -= dt;
    while (this.timer <= 0 && this.isActive) {
      this.trySpawn();
      this.timer += this.config.spawnInterval;
    }
  }

  getActiveCount(): number {
    let count = 0;
    for (const train of this.pool.items) {
      if (train.isActive && train.spawnerId === this.config.id) {
        count += 1;
      }
    }
    return count;
  }

  isFinished(): boolean {
    if (this.config.duration === null) {
      return false;
    }
    const expired = this.elapsed >= this.config.startDelay + this.config.duration;
    return expired && this.getActiveCount() === 0;
  }

  private trySpawn(): void {
    if (this.getActiveCount() >= this.config.maxActive) {
      return;
    }
    const path = this.paths.get(this.config.pathId);
    if (!path || path.points.length === 0) {
      return;
    }
    const train = this.pool.acquire();
    if (!train) {
      return;
    }
    train.spawn(this.config, this.paths);
  }
}
