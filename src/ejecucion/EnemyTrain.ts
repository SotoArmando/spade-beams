/** Escuela: Ejecución. */
import { GAME_CONFIG } from "../estado/gameConfig";
import type { Collider, WorldBounds } from "../tipos/world";
import type { TrainConfig } from "../tipos/level";
import { samplePath } from "../matematica/pathSample";
import type { PathSystem } from "../estado/PathSystem";

const MARGIN = 1.4;

/**
 * Un tren: un progress de cabeza, N eslabones calculados y un byte de vida
 * por pieza. Sin mesh propio.
 */
export class EnemyTrain {
  isActive = false;
  pathId = "";
  spawnerId = "";
  progress = 0;
  prevProgress = 0;
  spacing = 0.1;
  speed = 1;
  pathDuration = 4;
  pathLoop = false;
  hp = new Uint8Array(GAME_CONFIG.enemy.maxLinksPerTrain);
  tintR = 1;
  tintG = 1;
  tintB = 1;
  private linkCount = 0;

  spawn(config: TrainConfig, paths: PathSystem): void {
    const path = paths.get(config.pathId);
    if (!path || path.points.length === 0) {
      this.deactivate();
      return;
    }
    const n = Math.min(this.hp.length, Math.max(1, Math.floor(config.enemyCount)));
    this.isActive = true;
    this.pathId = config.pathId;
    this.spawnerId = config.id;
    this.progress = 0;
    this.prevProgress = 0;
    this.spacing = config.spacing;
    this.speed = config.speed;
    this.pathDuration = Math.max(path.duration, 1e-4);
    this.pathLoop = path.loop;
    this.linkCount = n;
    this.hp.fill(0);
    const health = Math.min(255, Math.max(1, config.health));
    this.hp.fill(health, 0, n);
    this.tintR = 1;
    this.tintG = 1;
    this.tintB = 1;
  }

  get count(): number {
    return this.linkCount;
  }

  update(dt: number, paths: PathSystem, bounds: WorldBounds): void {
    if (!this.isActive) {
      return;
    }
    const path = paths.get(this.pathId);
    if (!path) {
      this.deactivate();
      return;
    }

    this.prevProgress = this.progress;
    this.progress += (dt * this.speed) / this.pathDuration;
    this.pathLoop = path.loop;
    this.pathDuration = Math.max(path.duration, 1e-4);

    let anyAlive = false;
    for (let i = 0; i < this.linkCount; i += 1) {
      if (this.hp[i] === 0) {
        continue;
      }
      const t = this.slotProgress(i);
      if (!this.pathLoop && t >= 1) {
        this.hp[i] = 0;
        continue;
      }
      if (!this.pathLoop && t < 0) {
        anyAlive = true;
        continue;
      }
      const pos = samplePath(path, t);
      if (isOutside(pos.x, pos.y, bounds)) {
        this.hp[i] = 0;
        continue;
      }
      anyAlive = true;
    }

    if (!anyAlive) {
      this.deactivate();
    }
  }

  slotProgress(index: number): number {
    return this.progress - index * this.spacing;
  }

  slotProgressAt(index: number, alpha: number): number {
    return this.prevProgress + (this.progress - this.prevProgress) * alpha - index * this.spacing;
  }

  /** Escribe el AABB de un eslabón visible. False = no colisiona (muerto o aún no entra). */
  writeCollider(index: number, out: Collider, paths: PathSystem): boolean {
    if (!this.isActive || this.hp[index] === 0) {
      return false;
    }
    const path = paths.get(this.pathId);
    if (!path) {
      return false;
    }
    const t = this.slotProgress(index);
    if (!this.pathLoop && (t < 0 || t >= 1)) {
      return false;
    }
    const pos = samplePath(path, t);
    out.x = pos.x;
    out.y = pos.y;
    out.halfWidth = GAME_CONFIG.enemy.halfWidth;
    out.halfHeight = GAME_CONFIG.enemy.halfHeight;
    return true;
  }

  /** Cabeza del tren para el halo. null si ya no se muestra. */
  headPoint(alpha: number, paths: PathSystem): { x: number; y: number } | null {
    if (!this.isActive) {
      return null;
    }
    const path = paths.get(this.pathId);
    if (!path) {
      return null;
    }
    const t = Math.max(0, this.slotProgressAt(0, alpha));
    if (!this.pathLoop && t >= 1) {
      return null;
    }
    return samplePath(path, this.pathLoop ? t : Math.min(t, 0.999));
  }

  /** -1 hp. True si el eslabón acaba de morir. */
  hit(index: number, amount = 1): boolean {
    if (this.hp[index] === 0) {
      return false;
    }
    const next = this.hp[index] - amount;
    this.hp[index] = next < 0 ? 0 : next;
    return this.hp[index] === 0;
  }

  hasAlive(): boolean {
    for (let i = 0; i < this.linkCount; i += 1) {
      if (this.hp[i] > 0) {
        return true;
      }
    }
    return false;
  }

  deactivate(): void {
    this.isActive = false;
    this.hp.fill(0);
    this.linkCount = 0;
  }
}

function isOutside(x: number, y: number, bounds: WorldBounds): boolean {
  return (
    x < -bounds.halfWidth - MARGIN ||
    x > bounds.halfWidth + MARGIN ||
    y < -bounds.halfHeight - MARGIN ||
    y > bounds.halfHeight + MARGIN
  );
}
