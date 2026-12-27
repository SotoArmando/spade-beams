/** Escuela: Orquestador. */
import { FrameMonitor } from "../rutinas/frameMonitor";
import { PerformanceMarkers } from "../rutinas/markers";
import { MemoryTracker } from "../rutinas/memoryTracker";
import { DebugOverlay } from "../ui/overlay";
import type { DebugHit, GameDebugStats, MemoryMetrics, TestMode, WatchMode, WatchTrigger } from "../tipos/debug";

const EMPTY_STATS: GameDebugStats = { trains: 0, enemies: 0, logicSteps: 0, alpha: 0 };
const DUMP_COOLDOWN_MS: Record<WatchTrigger, number> = {
  stutter: 1000,
  "suspect-gc": 0,
  "memory-growing": 0,
};

export class GCDebugger {
  readonly markers = new PerformanceMarkers();
  readonly overlay = new DebugOverlay();
  private readonly frames = new FrameMonitor();
  private readonly memory = new MemoryTracker();
  private mode: TestMode = "normal";
  private watch: WatchMode = "suspect-gc";
  private stats: GameDebugStats = EMPTY_STATS;
  private lastForceGcAt = 0;
  private lastMemoryTrend: MemoryMetrics["trend"] = "unknown";
  private readonly lastDumpAt: Record<WatchTrigger, number> = {
    stutter: 0,
    "suspect-gc": 0,
    "memory-growing": 0,
  };
  private readonly onKey: (event: KeyboardEvent) => void;

  constructor() {
    this.onKey = (event) => this.handleKey(event);
    window.addEventListener("keydown", this.onKey);
  }

  beginFrame(rawMs: number): void {
    const kind = this.frames.record(rawMs);
    const sampledMemory = this.memory.tick(rawMs);
    if (this.mode !== "no-gc") {
      if (kind === "suspect-gc") {
        this.noteHit("suspect-gc", `${rawMs.toFixed(1)} ms`);
      } else if (kind === "stutter") {
        this.noteHit("stutter", `${rawMs.toFixed(1)} ms`);
      }
      if (sampledMemory) {
        this.checkMemoryWatch();
      }
    }
    if (this.mode === "stress" && performance.now() - this.lastForceGcAt > 1000) {
      this.forceGC();
    }
  }

  endFrame(trains: number, enemies: number, logicSteps = 0, alpha = 1): void {
    this.stats.trains = trains;
    this.stats.enemies = enemies;
    this.stats.logicSteps = logicSteps;
    this.stats.alpha = alpha;
    if (!this.overlay.isVisible()) {
      return;
    }
    this.paintOverlay();
  }

  forceGC(): number {
    const gc = window.gc;
    if (typeof gc !== "function") {
      this.overlay.log("GC no expuesto. Chrome: --js-flags=--expose-gc");
      this.lastForceGcAt = performance.now();
      return 0;
    }
    const start = performance.now();
    gc();
    const elapsed = performance.now() - start;
    this.lastForceGcAt = performance.now();
    this.overlay.log(`GC forzado ${elapsed.toFixed(2)} ms`);
    return elapsed;
  }

  setTestMode(mode: TestMode): void {
    this.mode = mode;
    this.overlay.log(`modo ${mode}`);
  }

  setWatch(watch: WatchMode): void {
    this.watch = watch;
    this.overlay.log(`auto-log ${watchLabel(watch)}`);
  }

  generateReport(): string {
    const frame = this.frames.snapshot();
    const mem = this.memory.snapshot();
    const markerLines = this.markers
      .allStats()
      .map(
        (item) =>
          `  ${item.name}: avg ${item.avg.toFixed(2)}  p95 ${item.p95.toFixed(2)}  max ${item.max.toFixed(2)}  n=${item.count}`,
      )
      .join("\n");
    const report = [
      "=== DEBUG FRAME / MEMORIA ===",
      `FPS ${frame.fps.toFixed(1)}  frame ${frame.frameMs.toFixed(2)} ms  max ${frame.maxFrameMs.toFixed(1)}`,
      `hitches ${frame.stutterCount}  sospecha GC ${frame.suspectGcCount}  last ${frame.lastPauseMs.toFixed(1)}`,
      mem.available
        ? `heap ${mem.usedMb.toFixed(2)} / ${mem.limitMb.toFixed(0)} MB  ${mem.trend}  ${mem.growthMbPerSec.toFixed(2)} MB/s`
        : "heap: performance.memory no disponible",
      `trenes ${this.stats.trains}  eslabones ${this.stats.enemies}  modo ${this.mode}  auto-log ${watchLabel(this.watch)}`,
      "markers:",
      markerLines || "  (sin muestras)",
    ].join("\n");
    return report;
  }

  dispose(): void {
    window.removeEventListener("keydown", this.onKey);
  }

  private paintOverlay(): void {
    this.overlay.render(
      this.frames.snapshot(),
      this.memory.snapshot(),
      this.stats,
      this.markers.allStats(),
      this.mode,
      this.watch,
    );
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    if (event.code === "F3") {
      event.preventDefault();
      this.overlay.toggle();
      if (this.overlay.isVisible()) {
        this.paintOverlay();
      }
      return;
    }
    if (!this.overlay.isVisible() || isTypingTarget(event.target)) {
      return;
    }
    if (event.code === "KeyG") {
      event.preventDefault();
      this.forceGC();
      this.paintOverlay();
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      const report = this.generateReport();
      console.info(report);
      this.overlay.log("reporte en consola");
      this.paintOverlay();
      return;
    }
    if (event.code === "F4") {
      event.preventDefault();
      this.setTestMode(nextMode(this.mode));
      this.paintOverlay();
      return;
    }
    if (event.code === "KeyL") {
      event.preventDefault();
      this.setWatch(nextWatch(this.watch));
      this.paintOverlay();
    }
  }

  private noteHit(trigger: WatchTrigger, detail: string): void {
    this.overlay.log(`${trigger} ${detail}`);
    if (!this.isWatching(trigger)) {
      return;
    }
    const now = performance.now();
    if (now - this.lastDumpAt[trigger] < DUMP_COOLDOWN_MS[trigger]) {
      return;
    }
    this.lastDumpAt[trigger] = now;
    console.info(`[debug] ${trigger} ${detail}`, this.captureHit(trigger, detail));
  }

  private checkMemoryWatch(): void {
    const mem = this.memory.snapshot();
    const trend = mem.trend;
    const wasGrowing = this.lastMemoryTrend === "growing";
    this.lastMemoryTrend = trend;
    if (trend === "growing" && !wasGrowing) {
      this.noteHit("memory-growing", `${mem.growthMbPerSec.toFixed(2)} MB/s`);
    }
  }

  private isWatching(trigger: WatchTrigger): boolean {
    return this.watch === "all" || this.watch === trigger;
  }

  private captureHit(trigger: WatchTrigger, detail: string): DebugHit {
    return {
      trigger,
      detail,
      at: performance.now(),
      frame: this.frames.snapshot(),
      memory: this.memory.snapshot(),
      trains: this.stats.trains,
      enemies: this.stats.enemies,
      mode: this.mode,
      markers: this.markers.allStats(),
    };
  }
}

function nextMode(mode: TestMode): TestMode {
  if (mode === "normal") {
    return "stress";
  }
  if (mode === "stress") {
    return "no-gc";
  }
  return "normal";
}

function nextWatch(watch: WatchMode): WatchMode {
  if (watch === "off") {
    return "suspect-gc";
  }
  if (watch === "suspect-gc") {
    return "stutter";
  }
  if (watch === "stutter") {
    return "memory-growing";
  }
  if (watch === "memory-growing") {
    return "all";
  }
  return "off";
}

function watchLabel(watch: WatchMode): string {
  if (watch === "off") {
    return "apagado";
  }
  if (watch === "suspect-gc") {
    return "sospecha GC (≥50 ms)";
  }
  if (watch === "stutter") {
    return "hitch (≥24 ms)";
  }
  if (watch === "memory-growing") {
    return "heap creciendo";
  }
  return "todos";
}

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

let session: GCDebugger | null = null;

export function installDebug(): GCDebugger {
  session ??= new GCDebugger();
  window.gcDebug = session;
  return session;
}

export function getDebug(): GCDebugger | null {
  return session;
}
