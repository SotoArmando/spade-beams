/** Escuela: Rutinas. */
import { Engine } from "@babylonjs/core/Engines/engine";

/**
 * Motor Babylon. El tope de DPR lo pasa el orquestador: esta rutina no lee la config.
 */
export function createEngine(canvas: HTMLCanvasElement, maxDevicePixelRatio: number): Engine {
  const engine = new Engine(canvas, false, {
    alpha: true,
    adaptToDeviceRatio: false,
    preserveDrawingBuffer: false,
    stencil: false,
    antialias: false,
    powerPreference: "high-performance",
    audioEngine: false,
    doNotHandleTouchAction: true,
  });

  const dpr = Math.min(window.devicePixelRatio || 1, maxDevicePixelRatio);
  engine.setHardwareScalingLevel(1 / dpr);

  return engine;
}
