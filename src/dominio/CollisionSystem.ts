/** Escuela: Dominio. */
import type { Collider } from "../tipos/world";
import { GAME_CONFIG } from "../estado/gameConfig";
import type { PathSystem } from "../estado/PathSystem";
import { aabbOverlap } from "../matematica/overlap";

/**
 * Escuela: Dominio. Decide qué solapes cuentan.
 * No mata: el orquestador aplica el golpe en Ejecución.
 */
export type Strike = {
  trainIndex: number;
  linkIndex: number;
  damage: number;
  /** null cuando choca el cuerpo del jugador, no un disparo. */
  shotSlot: number | null;
};

export type StrikePort = (strike: Strike) => boolean;

type ShotProbe = {
  slotCount: number;
  writeCollider(index: number, out: Collider): boolean;
};

type TrainProbe = {
  isActive: boolean;
  count: number;
  hp: Uint8Array;
  writeCollider(index: number, out: Collider, paths: PathSystem): boolean;
};

export type CollisionOutcome = {
  hits: number;
  playerHit: boolean;
};

const SLOT: Collider = {
  x: 0,
  y: 0,
  halfWidth: GAME_CONFIG.enemy.halfWidth,
  halfHeight: GAME_CONFIG.enemy.halfHeight,
};

const SHOT: Collider = {
  x: 0,
  y: 0,
  halfWidth: GAME_CONFIG.projectile.halfWidth,
  halfHeight: GAME_CONFIG.projectile.halfHeight,
};

export class CollisionSystem {
  resolve(
    player: { collider: Collider },
    shots: ShotProbe,
    trains: { items: readonly TrainProbe[] },
    paths: PathSystem,
    port: StrikePort,
    checkPlayer = true,
  ): CollisionOutcome {
    let hits = 0;
    let playerHit = false;

    for (let trainIndex = 0; trainIndex < trains.items.length; trainIndex += 1) {
      const train = trains.items[trainIndex];
      if (!train || !train.isActive) {
        continue;
      }
      for (let i = 0; i < train.count; i += 1) {
        if (!train.writeCollider(i, SLOT, paths)) {
          continue;
        }

        if (checkPlayer && aabbOverlap(player.collider, SLOT)) {
          port({
            trainIndex,
            linkIndex: i,
            damage: train.hp[i] || 1,
            shotSlot: null,
          });
          playerHit = true;
          continue;
        }

        for (let s = 0; s < shots.slotCount; s += 1) {
          if (!shots.writeCollider(s, SHOT)) {
            continue;
          }
          if (aabbOverlap(SHOT, SLOT)) {
            const killed = port({
              trainIndex,
              linkIndex: i,
              damage: 1,
              shotSlot: s,
            });
            if (killed) {
              hits += 1;
            }
            break;
          }
        }
      }
    }

    return { hits, playerHit };
  }
}
