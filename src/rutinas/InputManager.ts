/** Escuela: Rutinas. */
/**
 * Input unificado: teclado (WASD / flechas / espacio) y puntero táctil/ratón.
 * El jugador sigue el drag; disparo automático mientras hay contacto o se mantiene espacio.
 */
function isFormControl(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target instanceof HTMLButtonElement
  );
}

export class InputManager {
  readonly keys = new Set<string>();
  pointerActive = false;
  pointerX = 0;
  pointerY = 0;
  restartRequested = false;

  private readonly canvas: HTMLCanvasElement;
  private readonly onKeyDown: (event: KeyboardEvent) => void;
  private readonly onKeyUp: (event: KeyboardEvent) => void;
  private readonly onPointerDown: (event: PointerEvent) => void;
  private readonly onPointerMove: (event: PointerEvent) => void;
  private readonly onPointerUp: (event: PointerEvent) => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    this.onKeyDown = (event: KeyboardEvent): void => {
      if (isFormControl(event.target)) {
        return;
      }
      this.keys.add(event.code);
      if (event.code === "Space") {
        event.preventDefault();
        this.restartRequested = true;
      }
    };
    this.onKeyUp = (event: KeyboardEvent): void => {
      if (isFormControl(event.target)) {
        return;
      }
      this.keys.delete(event.code);
    };
    this.onPointerDown = (event: PointerEvent): void => {
      this.pointerActive = true;
      this.syncPointer(event);
      this.restartRequested = true;
      this.canvas.setPointerCapture(event.pointerId);
    };
    this.onPointerMove = (event: PointerEvent): void => {
      if (this.pointerActive) {
        this.syncPointer(event);
      }
    };
    this.onPointerUp = (event: PointerEvent): void => {
      this.pointerActive = false;
      if (this.canvas.hasPointerCapture(event.pointerId)) {
        this.canvas.releasePointerCapture(event.pointerId);
      }
    };

    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointermove", this.onPointerMove);
    canvas.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("pointercancel", this.onPointerUp);
  }

  get axisX(): number {
    const left = this.keys.has("ArrowLeft") || this.keys.has("KeyA");
    const right = this.keys.has("ArrowRight") || this.keys.has("KeyD");
    return Number(right) - Number(left);
  }

  get axisY(): number {
    const down = this.keys.has("ArrowDown") || this.keys.has("KeyS");
    const up = this.keys.has("ArrowUp") || this.keys.has("KeyW");
    return Number(up) - Number(down);
  }

  get isFiring(): boolean {
    return this.pointerActive || this.keys.has("Space");
  }

  consumeRestart(): boolean {
    const requested = this.restartRequested;
    this.restartRequested = false;
    return requested;
  }

  dispose(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("pointercancel", this.onPointerUp);
  }

  private syncPointer(event: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    this.pointerX = (event.clientX - rect.left) * scaleX;
    this.pointerY = (event.clientY - rect.top) * scaleY;
  }
}
