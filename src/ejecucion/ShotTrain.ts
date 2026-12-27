/** Escuela: Ejecución. */
import type { Collider, WorldBounds } from "../tipos/world";
import { lerp } from "../matematica/lerp";
import type { ShotFamily } from "../estado/shotFamily";
import {
  LINE_LOADOUT,
  loadoutFromFamily,
  primaryLayer,
  resolveMuzzleOffset,
  type ShotLayer,
  type ShotLoadout,
} from "../estado/shotLoadout";
import { patternFlightLateral, patternSpawn, patternSpawnCount } from "../estado/shotPattern";

const TOP_MARGIN = 0.6;
const SIDE_MARGIN = 1;

/**
 * Un tren de disparo: muchas capas, muchos eslabones.
 * Cada capa tiene su patrón y su ritmo; al nacer se hornea ángulo y strand.
 */
export class ShotTrain {
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly prevX: Float32Array;
  readonly prevY: Float32Array;
  readonly angle: Float32Array;
  readonly alive: Uint8Array;
  readonly layerIndex: Uint8Array;
  readonly strand: Uint8Array;
  readonly born: Float32Array;
  /** Pose de boca al nacer (efecto birth anclado aquí). */
  readonly spawnX: Float32Array;
  readonly spawnY: Float32Array;
  readonly spawnLateral: Float32Array;
  readonly slotCount: number;
  loadout: ShotLoadout;
  private time = 0;
  private readonly layerAcc: Float32Array;
  private readonly spiralPhase: Float32Array;
  private wasFiring = false;

  /** Reloj interno del tren (edad al nacer). */
  get clock(): number {
    return this.time;
  }

  get family(): ShotFamily {
    return familyView(primaryLayer(this.loadout), this.loadout.maxSlots);
  }

  set family(value: ShotFamily) {
    this.loadout = loadoutFromFamily(value);
    this.layerAcc.fill(0);
    this.spiralPhase.fill(0);
  }

  constructor(seed: ShotLoadout | ShotFamily = LINE_LOADOUT) {
    this.loadout = isLoadout(seed) ? seed : loadoutFromFamily(seed);
    this.slotCount = this.loadout.maxSlots;
    this.x = new Float32Array(this.slotCount);
    this.y = new Float32Array(this.slotCount);
    this.prevX = new Float32Array(this.slotCount);
    this.prevY = new Float32Array(this.slotCount);
    this.angle = new Float32Array(this.slotCount);
    this.alive = new Uint8Array(this.slotCount);
    this.layerIndex = new Uint8Array(this.slotCount);
    this.strand = new Uint8Array(this.slotCount);
    this.born = new Float32Array(this.slotCount);
    this.spawnX = new Float32Array(this.slotCount);
    this.spawnY = new Float32Array(this.slotCount);
    this.spawnLateral = new Float32Array(this.slotCount);
    this.layerAcc = new Float32Array(16);
    this.spiralPhase = new Float32Array(16);
  }

  layerAt(index: number): ShotLayer {
    return this.loadout.layers[this.layerIndex[index] ?? 0] ?? primaryLayer(this.loadout);
  }

  visual(index: number, alpha: number): { x: number; y: number; angle: number } {
    const angle = this.angle[index] ?? 0;
    const layer = this.layerAt(index);
    const age = Math.max(0, this.time - (this.born[index] ?? 0));
    const flight = patternFlightLateral(layer.pattern, age, this.strand[index] ?? 0);
    const lateral = (this.spawnLateral[index] ?? 0) + flight;
    const bx = lerp(this.prevX[index] ?? 0, this.x[index] ?? 0, alpha);
    const by = lerp(this.prevY[index] ?? 0, this.y[index] ?? 0, alpha);
    return {
      x: bx + Math.cos(angle) * lateral,
      y: by - Math.sin(angle) * lateral,
      angle,
    };
  }

  visualSize(index: number): { width: number; height: number } {
    const layer = this.layerAt(index);
    return { width: layer.width, height: layer.height };
  }

  update(
    dt: number,
    firing: boolean,
    muzzleX: number,
    muzzleY: number,
    bounds: WorldBounds,
  ): void {
    this.time += dt;
    const layers = this.loadout.layers;
    if (firing) {
      if (!this.wasFiring) {
        for (let L = 0; L < layers.length; L += 1) {
          this.layerAcc[L] = 0;
          this.emitLayer(L, muzzleX, muzzleY, 0);
        }
      } else {
        for (let L = 0; L < layers.length; L += 1) {
          const layer = layers[L];
          if (!layer) {
            continue;
          }
          const interval = layer.spacing / Math.max(layer.speed, 0.001);
          this.layerAcc[L] = (this.layerAcc[L] ?? 0) + dt;
          let along = 0;
          while ((this.layerAcc[L] ?? 0) >= interval) {
            this.layerAcc[L] = (this.layerAcc[L] ?? 0) - interval;
            if (!this.emitLayer(L, muzzleX, muzzleY, along)) {
              break;
            }
            along += layer.spacing;
          }
        }
      }
    } else {
      this.layerAcc.fill(0);
    }
    this.wasFiring = firing;

    const top = bounds.halfHeight + TOP_MARGIN;
    const side = bounds.halfWidth + SIDE_MARGIN;
    const bottom = -bounds.halfHeight - SIDE_MARGIN;
    for (let i = 0; i < this.slotCount; i += 1) {
      if (this.alive[i] === 0) {
        continue;
      }
      const layer = this.layerAt(i);
      const step = layer.speed * dt;
      const angle = this.angle[i] ?? 0;
      this.prevX[i] = this.x[i] ?? 0;
      this.prevY[i] = this.y[i] ?? 0;
      this.x[i] = (this.x[i] ?? 0) + Math.sin(angle) * step;
      this.y[i] = (this.y[i] ?? 0) + Math.cos(angle) * step;
      const pose = this.visual(i, 1);
      if (pose.y > top || pose.y < bottom || pose.x > side || pose.x < -side) {
        this.alive[i] = 0;
      }
    }
  }

  writeCollider(index: number, out: Collider): boolean {
    if (this.alive[index] === 0) {
      return false;
    }
    const pose = this.visual(index, 1);
    const layer = this.layerAt(index);
    out.x = pose.x;
    out.y = pose.y;
    out.halfWidth = layer.halfWidth;
    out.halfHeight = layer.halfHeight;
    return true;
  }

  kill(index: number): void {
    this.alive[index] = 0;
  }

  clear(): void {
    this.alive.fill(0);
    this.layerAcc.fill(0);
    this.wasFiring = false;
  }

  private emitLayer(layerIndex: number, muzzleX: number, muzzleY: number, along: number): boolean {
    const layer = this.loadout.layers[layerIndex];
    if (!layer) {
      return true;
    }
    const phase = this.spiralPhase[layerIndex] ?? 0;
    const mouthX = muzzleX + resolveMuzzleOffset(layer);
    const n = patternSpawnCount(layer.pattern);
    for (let i = 0; i < n; i += 1) {
      const spawn = patternSpawn(layer.pattern, i, phase);
      const angle = spawn.angle;
      // El centro del proyectil largo sale delante de la boca para no atravesar la nave.
      const nose = layer.pattern.kind === "laser" ? layer.height * 0.5 : 0;
      if (
        !this.tryEmit(
          mouthX + Math.sin(angle) * (along + nose),
          muzzleY + Math.cos(angle) * (along + nose),
          angle,
          layerIndex,
          spawn.strand,
          spawn.lateral,
        )
      ) {
        return false;
      }
    }
    if (layer.pattern.kind === "spiral") {
      const step = layer.pattern.twist > 0.001 ? layer.pattern.twist : layer.pattern.spread;
      this.spiralPhase[layerIndex] = phase + step;
    }
    return true;
  }

  private tryEmit(
    muzzleX: number,
    muzzleY: number,
    angle: number,
    layerIndex: number,
    strand: number,
    lateral: number,
  ): boolean {
    for (let i = 0; i < this.slotCount; i += 1) {
      if (this.alive[i] !== 0) {
        continue;
      }
      this.x[i] = muzzleX;
      this.y[i] = muzzleY;
      this.prevX[i] = muzzleX;
      this.prevY[i] = muzzleY;
      this.angle[i] = angle;
      this.alive[i] = 1;
      this.layerIndex[i] = layerIndex;
      this.strand[i] = strand;
      this.born[i] = this.time;
      this.spawnX[i] = muzzleX;
      this.spawnY[i] = muzzleY;
      this.spawnLateral[i] = lateral;
      return true;
    }
    return false;
  }
}

function isLoadout(value: ShotLoadout | ShotFamily): value is ShotLoadout {
  return Array.isArray((value as ShotLoadout).layers);
}

function familyView(layer: ShotLayer, maxSlots: number): ShotFamily {
  return {
    id: layer.id,
    name: layer.name,
    speed: layer.speed,
    spacing: layer.spacing,
    halfWidth: layer.halfWidth,
    halfHeight: layer.halfHeight,
    beams: layer.pattern.kind === "fan" ? layer.pattern.count : 1,
    spread: layer.pattern.kind === "fan" ? layer.pattern.spread : 0,
    width: layer.width,
    height: layer.height,
    glow: layer.glow,
    sparks: layer.sparks,
    coreColor: layer.coreColor,
    glowColor: layer.glowColor,
    clipId: layer.clipId,
    turn: layer.turn,
    keepAspect: layer.keepAspect,
    auraId: layer.auraId,
    maxSlots,
  };
}
