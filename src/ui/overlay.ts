/** Escuela: UI. */
import type { FrameMetrics, GameDebugStats, MarkerStats, MemoryMetrics, TestMode, WatchMode } from "../tipos/debug";

type OverlayRefs = {
  root: HTMLElement;
  fps: HTMLElement;
  frame: HTMLElement;
  pauses: HTMLElement;
  memory: HTMLElement;
  entities: HTMLElement;
  markers: HTMLElement;
  mode: HTMLElement;
  logs: HTMLElement;
};

const MAX_LOGS = 8;

export class DebugOverlay {
  private readonly refs: OverlayRefs;
  private visible = false;
  private readonly logs: string[] = [];

  constructor() {
    this.refs = bindOverlay(mustEl("#debug-overlay"));
    this.refs.root.hidden = true;
  }

  toggle(): void {
    this.visible = !this.visible;
    this.refs.root.hidden = !this.visible;
  }

  isVisible(): boolean {
    return this.visible;
  }

  log(message: string): void {
    this.logs.unshift(message);
    if (this.logs.length > MAX_LOGS) {
      this.logs.pop();
    }
  }

  render(
    frame: FrameMetrics,
    memory: MemoryMetrics,
    game: GameDebugStats,
    markers: MarkerStats[],
    mode: TestMode,
    watch: WatchMode,
  ): void {
    if (!this.visible) {
      return;
    }
    const fpsClass = frame.fps > 55 ? "ok" : frame.fps > 30 ? "warn" : "bad";
    this.refs.fps.className = fpsClass;
    this.refs.fps.textContent = `FPS ${frame.fps.toFixed(0)}`;
    this.refs.frame.textContent = `frame ${frame.frameMs.toFixed(2)} ms  max ${frame.maxFrameMs.toFixed(1)}`;

    const pauseClass = frame.lastPauseMs >= 50 ? "bad" : frame.stutterCount > 0 ? "warn" : "ok";
    this.refs.pauses.className = pauseClass;
    const kind = frame.lastPauseKind ? `  last ${frame.lastPauseMs.toFixed(1)} (${frame.lastPauseKind})` : "";
    this.refs.pauses.textContent = `hitch ${frame.stutterCount}  sospecha GC ${frame.suspectGcCount}${kind}`;

    if (!memory.available) {
      this.refs.memory.className = "muted";
      this.refs.memory.textContent = "memoria: no disponible (usa Chromium)";
    } else {
      const memClass = memory.usedPercent > 0.8 ? "bad" : memory.trend === "growing" ? "warn" : "ok";
      this.refs.memory.className = memClass;
      this.refs.memory.textContent = `heap ${memory.usedMb.toFixed(1)} / ${memory.limitMb.toFixed(0)} MB  ${memory.trend}  ${memory.growthMbPerSec.toFixed(2)} MB/s`;
    }

    this.refs.entities.textContent =
      `trenes ${game.trains}  eslabones ${game.enemies}  logic ${game.logicSteps}  α ${game.alpha.toFixed(2)}`;
    this.refs.mode.textContent = `modo ${mode} · auto-log ${watchLabel(watch)}`;
    this.refs.markers.textContent = markers
      .map((item) => `${item.name} last ${item.last.toFixed(2)} avg ${item.avg.toFixed(2)} p95 ${item.p95.toFixed(2)}`)
      .join(" · ") || "markers —";
    this.refs.logs.textContent = this.logs.join("\n") || "sin eventos";
  }
}

function bindOverlay(root: HTMLElement): OverlayRefs {
  return {
    root,
    fps: mustChild(root, "#debug-fps"),
    frame: mustChild(root, "#debug-frame"),
    pauses: mustChild(root, "#debug-pauses"),
    memory: mustChild(root, "#debug-memory"),
    entities: mustChild(root, "#debug-entities"),
    markers: mustChild(root, "#debug-markers"),
    mode: mustChild(root, "#debug-mode"),
    logs: mustChild(root, "#debug-logs"),
  };
}

function mustChild(root: HTMLElement, selector: string): HTMLElement {
  const el = root.querySelector<HTMLElement>(selector);
  if (!el) {
    throw new Error(`Falta ${selector} en el overlay de debug`);
  }
  return el;
}

function mustEl(selector: string): HTMLElement {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) {
    throw new Error(`No se encontró ${selector}`);
  }
  return el;
}

function watchLabel(watch: WatchMode): string {
  if (watch === "off") {
    return "apagado";
  }
  if (watch === "suspect-gc") {
    return "sospecha GC";
  }
  if (watch === "stutter") {
    return "hitch";
  }
  if (watch === "memory-growing") {
    return "heap creciendo";
  }
  return "todos";
}
