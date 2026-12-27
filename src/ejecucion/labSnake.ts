/** Escuela: Ejecución. */
import type { PathDef } from "../tipos/level";
import type { LabSnake } from "../tipos/lab";

export function updateLabSnake(snake: LabSnake, path: PathDef, dt: number): void {
  snake.time += dt;
  snake.progress += (dt * snake.speed) / Math.max(path.duration, 1e-4);
  const tail = snake.progress - (snake.count - 1) * snake.spacing;
  if (!path.loop && tail >= 1) {
    snake.progress = 0;
    snake.heldOk.fill(0);
  }
}

export function slotProgress(snake: LabSnake, index: number): number {
  return snake.progress - index * snake.spacing;
}
