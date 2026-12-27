/** Escuela: Ejecución. */
import { GAME_CONFIG } from "../estado/gameConfig";
import { ObjectPool } from "../rutinas/objectPool";
import type { WorldBounds } from "../tipos/world";
import type { TrainConfig } from "../tipos/level";
import { EnemyTrain } from "./EnemyTrain";
import type { PathSystem } from "../estado/PathSystem";
import { TrainSpawner } from "./Spawner";

/** Escuela: Ejecución. Spawnea y mueve trenes. No los dibuja. */
export class EnemyManager {
  readonly spawners: TrainSpawner[] = [];
  readonly trains: ObjectPool<EnemyTrain>;

  constructor(
    private readonly paths: PathSystem,
    private readonly getBounds: () => WorldBounds,
  ) {
    this.trains = new ObjectPool(() => new EnemyTrain(), GAME_CONFIG.enemy.trainPoolSize);
  }

  addSpawner(config: TrainConfig): void {
    this.spawners.push(new TrainSpawner(config, this.trains, this.paths));
  }

  removeSpawner(spawnerId: string): void {
    const index = this.spawners.findIndex((spawner) => spawner.config.id === spawnerId);
    if (index >= 0) {
      this.spawners.splice(index, 1);
    }
  }

  removeAllSpawners(): void {
    this.spawners.length = 0;
  }

  update(dt: number): void {
    const bounds = this.getBounds();
    for (const spawner of this.spawners) {
      spawner.update(dt);
    }
    this.trains.forActive((train) => {
      train.update(dt, this.paths, bounds);
    });
  }

  applySpacing(configId: string, spacing: number): void {
    for (const spawner of this.spawners) {
      if (spawner.config.id === configId) {
        spawner.config.spacing = spacing;
      }
    }
    this.trains.forActive((train) => {
      if (train.spawnerId === configId) {
        train.spacing = spacing;
      }
    });
  }

  hasActiveEnemies(): boolean {
    for (const train of this.trains.items) {
      if (train.isActive && train.hasAlive()) {
        return true;
      }
    }
    return false;
  }

  countActiveTrains(): number {
    let count = 0;
    for (const train of this.trains.items) {
      if (train.isActive && train.hasAlive()) {
        count += 1;
      }
    }
    return count;
  }

  countAliveSlots(): number {
    let count = 0;
    for (const train of this.trains.items) {
      if (!train.isActive) {
        continue;
      }
      for (let i = 0; i < train.count; i += 1) {
        if (train.hp[i] > 0) {
          count += 1;
        }
      }
    }
    return count;
  }

  allSpawnersFinished(): boolean {
    if (this.spawners.length === 0) {
      return true;
    }
    return this.spawners.every((spawner) => spawner.isFinished());
  }

  clearAll(): void {
    this.removeAllSpawners();
    this.trains.releaseAll();
  }
}
