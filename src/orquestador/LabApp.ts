/** Escuela: Orquestador. */
import type { Engine } from "@babylonjs/core/Engines/engine";
import type { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import type { Scene } from "@babylonjs/core/scene";
import { GAME_CONFIG } from "../estado/gameConfig";
import { applyOrthoBounds } from "../rutinas/createScene";
import type { WorldBounds } from "../tipos/world";
import { getDebug } from "./gcDebugger";
import { PathSystem } from "../estado/PathSystem";
import { Starfield } from "../ui/Starfield";
import { samplePath } from "../matematica/pathSample";
import { createLabPaths, createLabSnakes, type LabSnake } from "./labFixtures";
import { LabRenderer } from "../ui/LabRenderer";
import { slotProgress, updateLabSnake } from "../ejecucion/labSnake";
import { defaultHarmonic, HARMONIC_IDS, type HarmonicId, writeHarmonicOffset } from "../matematica/organic";
import {
  DISPLAY_HZ,
  SLOT_MS,
  TICK_CURVES,
  curveLabel,
  fpsAtTime,
  fpsRange,
  regulatorHzOf,
  regulatorMsOf,
  seedTickAcc,
  slotFromTime,
  stepLinkDue,
  type TickCurve,
  type TickParams,
} from "../matematica/ticks";

export class LabApp {
  private bounds: WorldBounds;
  private selected = 1;
  private filling = false;
  private statusAcc = 0;
  private timeMs = 0;
  private tickLineKey = "";
  private lastNowSlot = -1;
  private tickSlotEls: HTMLElement[] = [];
  private readonly paths = new PathSystem();
  private readonly snakes: LabSnake[];
  private readonly renderer: LabRenderer;
  private readonly starfield: Starfield;
  private readonly ui: HTMLElement;
  private readonly onResize: () => void;
  private readonly onUi: (event: Event) => void;

  constructor(
    private readonly engine: Engine,
    private readonly scene: Scene,
    private readonly camera: FreeCamera,
    initialBounds: WorldBounds,
  ) {
    this.bounds = initialBounds;
    this.ui = mustEl("#lab-ui");
    this.snakes = createLabSnakes();
    this.paths.replaceAll(createLabPaths());
    this.renderer = new LabRenderer(scene, {
      sample: samplePath,
      slotProgress,
      stepLinkDue,
      writeHarmonicOffset,
    });
    this.starfield = new Starfield(scene, this.bounds, 36);

    this.onResize = (): void => {
      this.engine.resize();
      this.bounds = applyOrthoBounds(this.camera, this.engine, GAME_CONFIG.worldHeight);
      this.starfield.scatter(this.bounds);
    };
    this.onUi = (event) => this.handleUi(event);

    window.addEventListener("resize", this.onResize);
    this.ui.addEventListener("click", this.onUi);
    this.ui.addEventListener("input", this.onUi);
    this.ui.addEventListener("change", this.onUi);

    scene.onBeforeRenderObservable.add(() => this.tick());
    scene.onAfterRenderObservable.add(() => {
      getDebug()?.markers.end("render");
    });
    this.syncPanel();
  }

  start(): void {
    this.engine.runRenderLoop(() => {
      this.scene.render();
    });
  }

  dispose(): void {
    window.removeEventListener("resize", this.onResize);
    this.ui.removeEventListener("click", this.onUi);
    this.ui.removeEventListener("input", this.onUi);
    this.ui.removeEventListener("change", this.onUi);
    this.engine.stopRenderLoop();
    this.scene.dispose();
  }

  private tick(): void {
    const rawMs = this.engine.getDeltaTime();
    const debug = getDebug();
    debug?.beginFrame(rawMs);
    const dt = Math.min(rawMs / 1000, GAME_CONFIG.performance.maxDelta);
    try {
      debug?.markers.start("lab");
      for (const snake of this.snakes) {
        const path = this.paths.get(snake.pathId);
        if (path) {
          updateLabSnake(snake, path, dt);
        }
      }
      const dtMs = Math.min(rawMs, GAME_CONFIG.performance.maxDelta * 1000);
      this.timeMs += dtMs;
      this.renderer.sync(this.snakes, this.paths, this.selected, this.timeMs, dtMs);
      const selected = this.snakes[this.selected];
      this.markTickNow();
      this.statusAcc += dt;
      if (selected && this.statusAcc >= 0.25) {
        this.statusAcc = 0;
        this.syncStatus(selected);
      }
      debug?.markers.end("lab");
    } finally {
      let links = 0;
      for (const snake of this.snakes) {
        links += snake.count;
      }
      debug?.endFrame(this.snakes.length, links);
      debug?.markers.start("render");
    }
  }

  private handleUi(event: Event): void {
    if (this.filling) {
      return;
    }
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }

    const snakeBtn = target.closest("[data-snake]");
    if (snakeBtn instanceof HTMLElement && event.type === "click") {
      this.selected = Number(snakeBtn.getAttribute("data-snake")) || 0;
      this.syncPanel();
      return;
    }

    const snake = this.snakes[this.selected];
    if (!snake) {
      return;
    }

    const select = target.closest("#lab-serpenteo, #lab-tick-curve");
    if (select instanceof HTMLSelectElement && (event.type === "change" || event.type === "input")) {
      if (select.id === "lab-serpenteo") {
        this.applySerpenteo(snake, parseHarmonic(select.value));
      } else {
        snake.ticks.curve = parseTickCurve(select.value);
        if (snake.ticks.curve !== "flat" && snake.ticks.curve !== "linear" && snake.ticks.frequency <= 0) {
          snake.ticks.frequency = 1.5;
          snake.ticks.stagger = 1.5;
        }
        seedTickAcc(snake.tickAcc, snake.count, snake.ticks);
      }
      this.syncPanel();
      return;
    }

    const slider = target.closest("#lab-amplitude, #lab-timescale, #lab-tick-min, #lab-tick-max, #lab-tick-reg, #lab-tick-freq");
    if (!(slider instanceof HTMLInputElement) || event.type === "click") {
      return;
    }
    const value = Number(slider.value);
    if (slider.id === "lab-amplitude") {
      if (snake.serpenteo.id === "rigid" && value > 0) {
        this.applySerpenteo(snake, "sine");
      }
      snake.serpenteo.amplitude = value;
    } else if (slider.id === "lab-timescale") {
      snake.serpenteo.timeScale = value;
    } else if (slider.id === "lab-tick-min") {
      snake.ticks.minFps = value;
      if (snake.ticks.maxFps < value) {
        snake.ticks.maxFps = value;
      }
      snake.ticks.rate = snake.ticks.maxFps;
      seedTickAcc(snake.tickAcc, snake.count, snake.ticks);
    } else if (slider.id === "lab-tick-max") {
      snake.ticks.maxFps = value;
      if (snake.ticks.minFps > value) {
        snake.ticks.minFps = value;
      }
      snake.ticks.rate = snake.ticks.maxFps;
      seedTickAcc(snake.tickAcc, snake.count, snake.ticks);
    } else if (slider.id === "lab-tick-reg") {
      snake.ticks.regulatorMs = Math.max(SLOT_MS, value);
      seedTickAcc(snake.tickAcc, snake.count, snake.ticks);
    } else {
      snake.ticks.frequency = value;
      snake.ticks.stagger = value;
      if (value > 0 && snake.ticks.curve === "flat") {
        snake.ticks.curve = "sine";
      }
      seedTickAcc(snake.tickAcc, snake.count, snake.ticks);
    }
    this.syncSliders(snake);
    this.syncTickLine(snake);
    this.syncStatus(snake);
  }

  private applySerpenteo(snake: LabSnake, id: HarmonicId): void {
    const keepAmp = snake.serpenteo.amplitude;
    const keepTime = snake.serpenteo.timeScale;
    const next = defaultHarmonic(id);
    if (next.id !== "rigid" && snake.serpenteo.id !== "rigid") {
      next.amplitude = keepAmp;
      next.timeScale = keepTime;
    }
    snake.serpenteo = next;
  }

  private syncPanel(): void {
    this.filling = true;
    const list = mustEl("#lab-snake-list");
    list.innerHTML = this.snakes
      .map((snake, index) => {
        const selected = index === this.selected ? " is-selected" : "";
        return `<button type="button" class="list-item${selected}" data-snake="${index}">${escapeHtml(snake.label)} · ${escapeHtml(tickSummary(snake.ticks))}</button>`;
      })
      .join("");
    const snake = this.snakes[this.selected];
    if (snake) {
      (mustEl("#lab-serpenteo") as HTMLSelectElement).value = snake.serpenteo.id;
      (mustEl("#lab-tick-curve") as HTMLSelectElement).value = snake.ticks.curve;
      this.syncSliders(snake);
    }
    this.filling = false;
    if (snake) {
      this.syncTickLine(snake);
      this.syncStatus(snake);
    }
  }

  private syncStatus(snake: LabSnake): void {
    const { min, max } = fpsRange(snake.ticks);
    const now = Math.round(fpsAtTime(this.timeMs, snake.ticks));
    const ms = regulatorMsOf(snake.ticks);
    mustEl("#lab-status").textContent =
      `${snake.label} · ${min}–${max} FPS · reg. ${ms.toFixed(0)} ms · ahora ${now} · ${this.renderer.sampled}/${this.renderer.held}`;
  }

  private syncSliders(snake: LabSnake): void {
    const amp = document.querySelector<HTMLInputElement>("#lab-amplitude");
    const time = document.querySelector<HTMLInputElement>("#lab-timescale");
    const minFps = document.querySelector<HTMLInputElement>("#lab-tick-min");
    const maxFps = document.querySelector<HTMLInputElement>("#lab-tick-max");
    const reg = document.querySelector<HTMLInputElement>("#lab-tick-reg");
    const freq = document.querySelector<HTMLInputElement>("#lab-tick-freq");
    if (amp) {
      amp.value = String(snake.serpenteo.amplitude);
    }
    if (time) {
      time.value = String(snake.serpenteo.timeScale);
    }
    if (minFps) {
      minFps.value = String(snake.ticks.minFps);
    }
    if (maxFps) {
      maxFps.value = String(snake.ticks.maxFps);
    }
    if (reg) {
      reg.value = String(Math.round(regulatorMsOf(snake.ticks)));
    }
    if (freq) {
      freq.value = String(snake.ticks.frequency);
    }
    mustEl("#lab-amp-val").textContent = snake.serpenteo.amplitude.toFixed(2);
    mustEl("#lab-time-val").textContent = snake.serpenteo.timeScale.toFixed(2);
    const { min, max } = fpsRange(snake.ticks);
    mustEl("#lab-min-val").textContent = `${min} FPS`;
    mustEl("#lab-max-val").textContent = `${max} FPS`;
    const ms = regulatorMsOf(snake.ticks);
    mustEl("#lab-reg-val").textContent = `${ms.toFixed(0)} ms · ${regulatorHzOf(snake.ticks).toFixed(0)} Hz`;
    const freqText =
      snake.ticks.curve === "flat" || snake.ticks.curve === "linear"
        ? "intervalo fijo"
        : `agudeza ${snake.ticks.frequency.toFixed(1)}`;
    mustEl("#lab-freq-val").textContent = freqText;
    const stale = document.querySelector("#lab-stagger-val");
    if (stale) {
      stale.textContent = freqText;
    }
  }

  private syncTickLine(snake: LabSnake): void {
    const cols = DISPLAY_HZ;
    const key = `${snake.count}:${snake.ticks.minFps}:${snake.ticks.maxFps}:${snake.ticks.curve}:${snake.ticks.frequency}:${regulatorMsOf(snake.ticks)}`;
    if (key === this.tickLineKey) {
      this.markTickNow();
      return;
    }
    this.tickLineKey = key;
    this.lastNowSlot = -1;

    const cap = document.querySelector("#lab-tick-line-cap");
    if (cap) {
      cap.textContent =
        "Cada columna es ~16.7 ms (1 s a 60 Hz). El intervalo real va en milisegundos, no en frames de pantalla.";
    }

    const preview = new Float32Array(snake.count);
    seedTickAcc(preview, snake.count, snake.ticks);
    const dues: boolean[][] = [];
    const loads = new Uint8Array(cols);
    for (let col = 0; col < cols; col += 1) {
      const row: boolean[] = [];
      for (let i = 0; i < snake.count; i += 1) {
        const due = stepLinkDue(preview, col * SLOT_MS, i, snake.ticks, SLOT_MS);
        row.push(due);
        if (due) {
          loads[col] = (loads[col] ?? 0) + 1;
        }
      }
      dues.push(row);
    }

    const grid = mustEl("#lab-tick-line-grid");
    grid.style.gridTemplateColumns = `18px repeat(${cols}, minmax(3px, 1fr))`;
    const parts: string[] = ['<span class="tick-lab">n</span>'];
    for (let col = 0; col < cols; col += 1) {
      const mid = col === 30 ? " is-mid" : "";
      const label = col % 10 === 0 ? String(col) : "";
      parts.push(`<span class="tick-head${mid}" data-slot="${col}">${label}</span>`);
    }
    parts.push('<span class="tick-lab">Σ</span>');
    for (let col = 0; col < cols; col += 1) {
      const load = loads[col] ?? 0;
      const mid = col === 30 ? " is-mid" : "";
      parts.push(
        `<span class="tick-cell tick-load${load > 0 ? " is-due" : ""}${load > 2 ? " is-hot" : ""}${mid}" data-slot="${col}"></span>`,
      );
    }
    for (let i = 0; i < snake.count; i += 1) {
      parts.push(`<span class="tick-lab">${i}</span>`);
      for (let col = 0; col < cols; col += 1) {
        const due = dues[col]?.[i] ?? false;
        const mid = col === 30 ? " is-mid" : "";
        parts.push(`<span class="tick-cell${due ? " is-due" : ""}${mid}" data-slot="${col}"></span>`);
      }
    }
    grid.innerHTML = parts.join("");
    this.tickSlotEls = [...grid.querySelectorAll<HTMLElement>("[data-slot]")];
    this.markTickNow();
  }

  private markTickNow(): void {
    const slot = slotFromTime(this.timeMs);
    if (slot === this.lastNowSlot) {
      return;
    }
    this.lastNowSlot = slot;
    for (const el of this.tickSlotEls) {
      el.classList.toggle("is-now", Number(el.dataset.slot) === slot);
    }
  }
}

function tickSummary(ticks: TickParams): string {
  const { min, max } = fpsRange(ticks);
  const range = min === max ? `${min} FPS` : `${min}–${max} FPS`;
  return `${range} · ${curveLabel(ticks.curve)} · ${regulatorMsOf(ticks).toFixed(0)} ms`;
}

function parseTickCurve(value: string): TickCurve {
  return TICK_CURVES.find((id) => id === value) ?? "flat";
}

function parseHarmonic(value: string): HarmonicId {
  return HARMONIC_IDS.find((id) => id === value) ?? "rigid";
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    if (char === "&") {
      return "&amp;";
    }
    if (char === "<") {
      return "&lt;";
    }
    if (char === ">") {
      return "&gt;";
    }
    if (char === "\"") {
      return "&quot;";
    }
    return "&#39;";
  });
}

function mustEl(selector: string): HTMLElement {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) {
    throw new Error(`No se encontró ${selector}`);
  }
  return el;
}
