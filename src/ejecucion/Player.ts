/** Escuela: Ejecución. */
import { GAME_CONFIG } from "../estado/gameConfig";
import type { WorldBounds } from "../tipos/world";
import type { InputManager } from "../rutinas/InputManager";

/**
 * Escuela: Ejecución. Mueve la nave y recuerda la pose anterior.
 * El sprite lo dibuja UI.
 */
export class Player {
  x = 0;
  y = 0;
  prevX = 0;
  prevY = 0;
  animTime = 0;
  private readonly muzzlePoint = { x: 0, y: 0.55 };
  readonly collider = {
    x: 0,
    y: 0,
    halfWidth: GAME_CONFIG.player.halfWidth,
    halfHeight: GAME_CONFIG.player.halfHeight,
  };

  reset(bounds: WorldBounds): void {
    this.x = 0;
    this.y = -bounds.halfHeight * GAME_CONFIG.player.startYFactor;
    this.prevX = this.x;
    this.prevY = this.y;
    this.animTime = 0;
    this.collider.x = this.x;
    this.collider.y = this.y;
  }

  update(
    dt: number,
    input: InputManager,
    bounds: WorldBounds,
    pointerWorld: { x: number; y: number } | null,
  ): void {
    this.prevX = this.x;
    this.prevY = this.y;
    this.animTime += dt;

    const { speed, touchFollow } = GAME_CONFIG.player;
    if (pointerWorld) {
      const follow = Math.min(1, touchFollow * dt);
      this.x += (pointerWorld.x - this.x) * follow;
      this.y += (pointerWorld.y - this.y) * follow;
    } else {
      this.x += input.axisX * speed * dt;
      this.y += input.axisY * speed * dt;
    }

    this.clampToBounds(bounds);
    this.collider.x = this.x;
    this.collider.y = this.y;
  }

  get muzzle(): { x: number; y: number } {
    this.muzzlePoint.x = this.x;
    this.muzzlePoint.y = this.y + 0.55;
    return this.muzzlePoint;
  }

  private clampToBounds(bounds: WorldBounds): void {
    const { halfWidth, halfHeight } = GAME_CONFIG.player;
    this.x = clamp(this.x, -bounds.halfWidth + halfWidth, bounds.halfWidth - halfWidth);
    this.y = clamp(this.y, -bounds.halfHeight + halfHeight, bounds.halfHeight - halfHeight);
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
