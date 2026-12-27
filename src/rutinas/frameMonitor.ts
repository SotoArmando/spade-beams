/** Escuela: Rutinas. */
import type { FrameMetrics, FramePauseKind } from "../tipos/debug";

const STUTTER_MS = 24;
const SUSPECT_GC_MS = 50;
const PAUSE_HISTORY = 48;

/**
 * No hay evento de GC en el navegador. Un frame largo es una hipótesis
 * (GC, GPU, shader, hitch del SO).
 */
export class FrameMonitor {
  private fps = 60;
  private frameMs = 16.7;
  private maxFrameMs = 0;
  private stutterCount = 0;
  private suspectGcCount = 0;
  private lastPauseMs = 0;
  private lastPauseKind: FramePauseKind | null = null;
  private readonly pauses: number[] = [];

  record(rawMs: number): FramePauseKind | null {
    const clamped = Math.max(rawMs, 0.01);
    this.frameMs = clamped;
    this.fps = this.fps * 0.9 + (1000 / clamped) * 0.1;
    if (clamped > this.maxFrameMs) {
      this.maxFrameMs = clamped;
    }

    let kind: FramePauseKind | null = null;
    if (clamped >= SUSPECT_GC_MS) {
      kind = "suspect-gc";
      this.suspectGcCount += 1;
    } else if (clamped >= STUTTER_MS) {
      kind = "stutter";
    }

    if (kind) {
      this.stutterCount += 1;
      this.lastPauseMs = clamped;
      this.lastPauseKind = kind;
      this.pauses.push(clamped);
      if (this.pauses.length > PAUSE_HISTORY) {
        this.pauses.shift();
      }
    }
    return kind;
  }

  snapshot(): FrameMetrics {
    return {
      fps: this.fps,
      frameMs: this.frameMs,
      maxFrameMs: this.maxFrameMs,
      stutterCount: this.stutterCount,
      suspectGcCount: this.suspectGcCount,
      lastPauseMs: this.lastPauseMs,
      lastPauseKind: this.lastPauseKind,
    };
  }
}
