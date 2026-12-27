/** Escuela: Orquestador. */
import type { Engine } from "@babylonjs/core/Engines/engine";
import type { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import type { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { GAME_CONFIG } from "../estado/gameConfig";
import { applyOrthoBounds, pointerToWorld } from "../rutinas/createScene";
import { navigate } from "../rutinas/router";
import type { SpriteAtlas } from "../rutinas/spriteAtlas";
import type { WorldBounds } from "../tipos/world";
import { createBlankLevel, DEFAULT_LEVEL } from "../estado/defaultLevel";
import { createId } from "../rutinas/ids";
import { loadLevel } from "./loadLevel";
import { cloneLevel, clearStoredLevel, readStoredLevel, writeStoredLevel } from "../rutinas/storage";
import type { LevelData, PathDef, PathType } from "../tipos/level";
import { parseLevelData } from "../rutinas/validateLevel";
import { getDebug } from "./gcDebugger";
import { samplePath } from "../matematica/pathSample";
import { EnemyManager } from "../ejecucion/EnemyManager";
import { EnemyRenderer } from "../ui/EnemyRenderer";
import { flushWaves } from "./flushWaves";
import { PathSystem } from "../estado/PathSystem";
import { Starfield } from "../ui/Starfield";
import { WaveManager } from "../dominio/WaveManager";
import { createPath, createTrain, createWave, maxPointsFor } from "./factories";
import { PathView } from "../ui/pathView";

const PATH_TYPES: readonly PathType[] = ["linear", "sinusoidal", "cyclic", "waypoint"];
const MAX_LINKS = GAME_CONFIG.enemy.maxLinksPerTrain;

export class EditorApp {
  private level: LevelData;
  private selectedPathId = "";
  private selectedPoint = 0;
  private selectedWave = 0;
  private selectedTrain = 0;
  private simulating = false;
  private previewT = 0;
  private filling = false;
  private dragging = false;
  private dragMoved = false;
  private bounds: WorldBounds;
  private readonly paths = new PathSystem();
  private readonly enemyManager: EnemyManager;
  private readonly enemyView: EnemyRenderer;
  private readonly waveManager: WaveManager;
  private readonly view: PathView;
  private readonly starfield: Starfield;
  private readonly pointerWorld = new Vector3();
  private readonly ui: HTMLElement;
  private readonly onResize: () => void;
  private readonly onPointerDown: (event: PointerEvent) => void;
  private readonly onPointerMove: (event: PointerEvent) => void;
  private readonly onPointerUp: (event: PointerEvent) => void;
  private readonly onUiClick: (event: Event) => void;
  private readonly onUiInput: (event: Event) => void;
  private readonly onUiChange: (event: Event) => void;

  constructor(
    private readonly engine: Engine,
    private readonly scene: Scene,
    private readonly camera: FreeCamera,
    initialBounds: WorldBounds,
    private readonly canvas: HTMLCanvasElement,
    atlas: SpriteAtlas,
  ) {
    this.bounds = initialBounds;
    this.ui = mustEl("#editor-ui");
    this.level = cloneLevel(readStoredLevel(MAX_LINKS) ?? DEFAULT_LEVEL, MAX_LINKS);
    this.selectedPathId = this.level.paths[0]?.id ?? "";

    this.enemyManager = new EnemyManager(this.paths, () => this.bounds);
    this.enemyView = new EnemyRenderer(scene, atlas, samplePath);
    this.waveManager = new WaveManager();
    this.view = new PathView(scene, samplePath);
    this.starfield = new Starfield(scene, this.bounds, 36);

    this.onResize = (): void => {
      this.engine.resize();
      this.bounds = applyOrthoBounds(this.camera, this.engine, GAME_CONFIG.worldHeight);
      this.starfield.scatter(this.bounds);
      this.refreshView();
    };
    this.onPointerDown = (event) => this.handlePointerDown(event);
    this.onPointerMove = (event) => this.handlePointerMove(event);
    this.onPointerUp = (event) => this.handlePointerUp(event);
    this.onUiClick = (event) => this.handleUiClick(event);
    this.onUiInput = (event) => this.handleUiField(event);
    this.onUiChange = (event) => this.handleUiField(event);

    window.addEventListener("resize", this.onResize);
    canvas.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    this.ui.addEventListener("click", this.onUiClick);
    this.ui.addEventListener("input", this.onUiInput);
    this.ui.addEventListener("change", this.onUiChange);

    scene.skipPointerMovePicking = false;
    scene.onBeforeRenderObservable.add(() => this.tick());
    scene.onAfterRenderObservable.add(() => {
      getDebug()?.markers.end("render");
    });
    this.syncAll();
  }

  start(): void {
    this.engine.runRenderLoop(() => {
      this.scene.render();
    });
  }

  dispose(): void {
    try {
      writeStoredLevel(parseLevelData(this.level, MAX_LINKS));
    } catch {
      // Si el nivel está a medias, no pisamos el último JSON válido.
    }
    window.removeEventListener("resize", this.onResize);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    this.ui.removeEventListener("click", this.onUiClick);
    this.ui.removeEventListener("input", this.onUiInput);
    this.ui.removeEventListener("change", this.onUiChange);
    this.engine.stopRenderLoop();
    this.view.dispose();
    this.scene.dispose();
  }

  private tick(): void {
    const rawMs = this.engine.getDeltaTime();
    const debug = getDebug();
    debug?.beginFrame(rawMs);
    const dt = Math.min(rawMs / 1000, GAME_CONFIG.performance.maxDelta);
    try {
      const path = this.currentPath();
      if (path) {
        this.previewT += dt / Math.max(path.duration, 0.2);
        this.view.setGhost(path, this.previewT);
      } else {
        this.view.setGhost(undefined, 0);
      }
      if (this.simulating) {
        this.waveManager.see(
          this.enemyManager.allSpawnersFinished(),
          this.enemyManager.hasActiveEnemies(),
        );
        this.waveManager.update(dt);
        flushWaves(this.waveManager, this.enemyManager);
        debug?.markers.start("trains");
        this.enemyManager.update(dt);
        this.enemyView.advance(dt);
        this.enemyView.sync(this.enemyManager.trains, this.paths, 1);
        debug?.markers.end("trains");
        if (this.waveManager.isLevelComplete()) {
          this.setSimulating(false);
          this.setStatus("Simulación terminada.");
        }
      }
    } finally {
      debug?.endFrame(
        this.enemyManager.countActiveTrains(),
        this.enemyManager.countAliveSlots(),
      );
      debug?.markers.start("render");
    }
  }

  private currentPath(): PathDef | undefined {
    return this.level.paths.find((path) => path.id === this.selectedPathId);
  }

  private handlePointerDown(event: PointerEvent): void {
    if (event.button !== 0) {
      return;
    }
    const coords = canvasCoords(this.canvas, event);
    const gizmo = this.view.pickGizmoIndex(coords.x, coords.y);
    this.dragMoved = false;
    if (gizmo !== null) {
      this.selectedPoint = gizmo;
      this.dragging = true;
      this.canvas.setPointerCapture(event.pointerId);
      this.refreshView();
      this.fillPathFields();
      return;
    }
    this.dragging = true;
    this.selectedPoint = -1;
  }

  private handlePointerMove(event: PointerEvent): void {
    if (!this.dragging || this.selectedPoint < 0) {
      return;
    }
    this.dragMoved = true;
    const path = this.currentPath();
    const point = path?.points[this.selectedPoint];
    if (!point) {
      return;
    }
    const coords = canvasCoords(this.canvas, event);
    pointerToWorld(this.scene, this.camera, coords.x, coords.y, this.pointerWorld);
    point.x = round2(this.pointerWorld.x);
    point.y = round2(this.pointerWorld.y);
    this.stopSimulation();
    this.refreshView();
    this.fillPointList();
    this.fillJson();
  }

  private handlePointerUp(event: PointerEvent): void {
    if (!this.dragging) {
      return;
    }
    const wasDrag = this.dragMoved;
    const adding = this.selectedPoint < 0;
    this.dragging = false;
    this.dragMoved = false;
    if (this.canvas.hasPointerCapture(event.pointerId)) {
      this.canvas.releasePointerCapture(event.pointerId);
    }
    if (wasDrag || !adding) {
      return;
    }
    const path = this.currentPath();
    if (!path || path.points.length >= maxPointsFor(path.type)) {
      this.setStatus("Esta ruta ya tiene el máximo de puntos.");
      return;
    }
    const coords = canvasCoords(this.canvas, event);
    pointerToWorld(this.scene, this.camera, coords.x, coords.y, this.pointerWorld);
    path.points.push({
      x: round2(this.pointerWorld.x),
      y: round2(this.pointerWorld.y),
      time: path.duration,
    });
    redistributeTimes(path);
    this.selectedPoint = path.points.length - 1;
    this.stopSimulation();
    this.syncAll();
  }

  private handleUiClick(event: Event): void {
    const target = (event.target as HTMLElement | null)?.closest("[data-action], [data-path], [data-wave], [data-train]");
    if (!target) {
      return;
    }
    const action = target.getAttribute("data-action");
    const pathId = target.getAttribute("data-path");
    const waveIndex = target.getAttribute("data-wave");
    const trainIndex = target.getAttribute("data-train");
    if (pathId) {
      this.selectedPathId = pathId;
      this.selectedPoint = 0;
      this.syncAll();
      return;
    }
    if (waveIndex !== null) {
      this.selectedWave = Number(waveIndex);
      this.selectedTrain = 0;
      this.syncAll();
      return;
    }
    if (trainIndex !== null) {
      this.selectedTrain = Number(trainIndex);
      this.syncAll();
      return;
    }
    if (action) {
      this.runAction(action);
    }
  }

  private handleUiField(event: Event): void {
    if (this.filling) {
      return;
    }
    const target = event.target as HTMLElement | null;
    if (!target) {
      return;
    }
    if (!target.id && !target.dataset.point) {
      return;
    }
    this.applyField(target, event.type);
  }

  private runAction(action: string): void {
    switch (action) {
      case "add-path":
        this.addPath();
        break;
      case "delete-path":
        this.deletePath();
        break;
      case "add-wave":
        this.addWave();
        break;
      case "delete-wave":
        this.deleteWave();
        break;
      case "add-train":
        this.addTrain();
        break;
      case "delete-train":
        this.deleteTrain();
        break;
      case "play":
        this.playLevel();
        break;
      case "new":
        this.level = createBlankLevel();
        this.selectedPathId = this.level.paths[0]?.id ?? "";
        this.selectedWave = 0;
        this.selectedTrain = 0;
        this.stopSimulation();
        this.syncAll();
        this.setStatus("Nivel en blanco.");
        break;
      case "reset":
        clearStoredLevel();
        this.level = cloneLevel(DEFAULT_LEVEL, MAX_LINKS);
        this.selectedPathId = this.level.paths[0]?.id ?? "";
        this.selectedWave = 0;
        this.selectedTrain = 0;
        this.stopSimulation();
        this.syncAll();
        this.setStatus("Nivel de muestra restaurado.");
        break;
      case "simulate":
        this.toggleSimulation();
        break;
      case "export":
        this.exportJson();
        break;
      case "import":
        mustEl("#file-import").click();
        break;
      case "apply-json":
        this.applyJson();
        break;
      default:
        break;
    }
  }

  private applyField(target: HTMLElement, eventType: string): void {
    if (target.id === "file-import" && target instanceof HTMLInputElement) {
      void this.importFile(target);
      return;
    }
    if (target.id === "level-name" && target instanceof HTMLInputElement) {
      this.level.name = target.value;
      this.level.id = slugId(target.value);
      this.fillJson();
      return;
    }
    const path = this.currentPath();
    if (path) {
      if (
        target.id === "path-id" &&
        target instanceof HTMLInputElement &&
        eventType === "change"
      ) {
        this.renamePath(path, target.value);
        return;
      }
      if (target.id === "path-type" && target instanceof HTMLSelectElement) {
        const type = target.value as PathType;
        if (PATH_TYPES.includes(type)) {
          path.type = type;
          path.loop = type === "cyclic";
          path.points = path.points.slice(0, maxPointsFor(type));
          if (path.points.length === 0) {
            const created = createPath(type);
            path.points = created.points;
          }
          this.selectedPoint = 0;
        }
      }
      if (target.id === "path-duration" && target instanceof HTMLInputElement) {
        const next = Math.max(0.2, Number(target.value) || path.duration);
        const scale = next / Math.max(path.duration, 1e-4);
        path.duration = next;
        for (const point of path.points) {
          point.time = round2(point.time * scale);
        }
      }
      if (target.id === "path-loop" && target instanceof HTMLInputElement) {
        path.loop = target.checked;
      }
      if (target.id === "path-amplitude" && target instanceof HTMLInputElement) {
        path.amplitude = Number(target.value) || 0;
      }
      if (target.id === "path-frequency" && target instanceof HTMLInputElement) {
        path.frequency = Number(target.value) || 0;
      }
      if (target.id === "path-radius-x" && target instanceof HTMLInputElement) {
        path.radiusX = Number(target.value) || 0;
      }
      if (target.id === "path-radius-y" && target instanceof HTMLInputElement) {
        path.radiusY = Number(target.value) || 0;
      }
    }
    const wave = this.level.waves[this.selectedWave];
    if (wave) {
      if (target.id === "wave-start" && target instanceof HTMLInputElement) {
        wave.startTime = Math.max(0, Number(target.value) || 0);
      }
      if (target.id === "wave-gap" && target instanceof HTMLInputElement) {
        wave.nextWaveDelay = Math.max(0, Number(target.value) || 0);
      }
      const train = wave.trains[this.selectedTrain];
      if (train) {
        if (target.id === "train-path" && target instanceof HTMLSelectElement) {
          train.pathId = target.value;
        }
        if (target.id === "train-count" && target instanceof HTMLInputElement) {
          train.enemyCount = Math.max(1, Math.min(32, Math.floor(Number(target.value) || 1)));
        }
        if (
          (target.id === "train-spacing" || target.id === "train-spacing-num") &&
          target instanceof HTMLInputElement
        ) {
          const spacing = Math.max(0.02, Math.min(0.4, Number(target.value) || 0.1));
          train.spacing = spacing;
          this.enemyManager.applySpacing(train.id, spacing);
          this.fillJson();
          this.filling = true;
          setInput("#train-spacing", String(spacing));
          setInput("#train-spacing-num", String(spacing));
          this.filling = false;
          return;
        }
        if (target.id === "train-interval" && target instanceof HTMLInputElement) {
          train.spawnInterval = Math.max(0.05, Number(target.value) || 0.05);
        }
        if (target.id === "train-max" && target instanceof HTMLInputElement) {
          train.maxActive = Math.max(1, Math.floor(Number(target.value) || 1));
        }
        if (target.id === "train-speed" && target instanceof HTMLInputElement) {
          train.speed = Math.max(0.05, Number(target.value) || 0.05);
        }
        if (target.id === "train-health" && target instanceof HTMLInputElement) {
          train.health = Math.max(1, Math.floor(Number(target.value) || 1));
        }
        if (target.id === "train-delay" && target instanceof HTMLInputElement) {
          train.startDelay = Math.max(0, Number(target.value) || 0);
        }
        if (target.id === "train-duration" && target instanceof HTMLInputElement) {
          const raw = target.value.trim();
          train.duration = raw === "" ? null : Math.max(0.1, Number(raw) || 0.1);
        }
      }
    }
    if (target.dataset.point && path) {
      const [indexRaw, field] = target.dataset.point.split(":");
      const index = Number(indexRaw);
      const point = path.points[index];
      if (point && target instanceof HTMLInputElement) {
        const value = Number(target.value) || 0;
        if (field === "x") point.x = value;
        if (field === "y") point.y = value;
        if (field === "time") point.time = Math.max(0, value);
        this.selectedPoint = index;
      }
    }
    this.stopSimulation();
    if (target.dataset.point) {
      this.refreshView();
      this.fillJson();
      return;
    }
    this.syncAll();
  }

  private addPath(): void {
    const typeInput = mustEl("#new-path-type") as HTMLSelectElement;
    const type = PATH_TYPES.includes(typeInput.value as PathType)
      ? (typeInput.value as PathType)
      : "linear";
    const path = createPath(type);
    this.level.paths.push(path);
    this.selectedPathId = path.id;
    this.selectedPoint = 0;
    this.stopSimulation();
    this.syncAll();
  }

  private deletePath(): void {
    if (this.level.paths.length <= 1) {
      this.setStatus("Deja al menos una ruta.");
      return;
    }
    this.level.paths = this.level.paths.filter((path) => path.id !== this.selectedPathId);
    const fallback = this.level.paths[0]?.id ?? "";
    for (const wave of this.level.waves) {
      wave.trains = wave.trains.filter((train) =>
        this.level.paths.some((path) => path.id === train.pathId),
      );
    }
    this.selectedPathId = fallback;
    this.selectedPoint = 0;
    this.stopSimulation();
    this.syncAll();
  }

  private renamePath(path: PathDef, nextId: string): void {
    const trimmed = nextId.trim();
    if (!trimmed || trimmed === path.id) {
      return;
    }
    if (this.level.paths.some((item) => item.id === trimmed)) {
      this.setStatus("Ese id de ruta ya existe.");
      return;
    }
    const previous = path.id;
    path.id = trimmed;
    for (const wave of this.level.waves) {
      for (const train of wave.trains) {
        if (train.pathId === previous) {
          train.pathId = trimmed;
        }
      }
    }
    this.selectedPathId = trimmed;
    this.stopSimulation();
    this.syncAll();
  }

  private addWave(): void {
    const pathId = this.selectedPathId || this.level.paths[0]?.id || createId("ruta");
    this.level.waves.push(createWave(pathId));
    this.selectedWave = this.level.waves.length - 1;
    this.selectedTrain = 0;
    this.stopSimulation();
    this.syncAll();
  }

  private deleteWave(): void {
    if (this.level.waves.length <= 1) {
      this.setStatus("Deja al menos una oleada.");
      return;
    }
    this.level.waves.splice(this.selectedWave, 1);
    this.selectedWave = Math.min(this.selectedWave, this.level.waves.length - 1);
    this.selectedTrain = 0;
    this.stopSimulation();
    this.syncAll();
  }

  private addTrain(): void {
    const wave = this.level.waves[this.selectedWave];
    const pathId = this.selectedPathId || this.level.paths[0]?.id;
    if (!wave || !pathId) {
      return;
    }
    wave.trains.push(createTrain(pathId));
    this.selectedTrain = wave.trains.length - 1;
    this.stopSimulation();
    this.syncAll();
  }

  private deleteTrain(): void {
    const wave = this.level.waves[this.selectedWave];
    if (!wave || wave.trains.length <= 1) {
      this.setStatus("Deja al menos un tren en la oleada.");
      return;
    }
    wave.trains.splice(this.selectedTrain, 1);
    this.selectedTrain = Math.min(this.selectedTrain, wave.trains.length - 1);
    this.stopSimulation();
    this.syncAll();
  }

  private playLevel(): void {
    try {
      const level = parseLevelData(this.level, MAX_LINKS);
      writeStoredLevel(level);
      navigate("game");
    } catch (error) {
      this.setStatus(error instanceof Error ? error.message : "Nivel inválido.");
    }
  }

  private toggleSimulation(): void {
    if (this.simulating) {
      this.stopSimulation();
      this.setStatus("Simulación detenida.");
      return;
    }
    try {
      const level = parseLevelData(this.level, MAX_LINKS);
      loadLevel(level, {
        paths: this.paths,
        enemies: this.enemyManager,
        waves: this.waveManager,
      });
      this.enemyView.hide();
      this.setSimulating(true);
      this.setStatus("Simulando oleadas (sin jugador).");
    } catch (error) {
      this.setStatus(error instanceof Error ? error.message : "No se pudo simular.");
    }
  }

  private stopSimulation(): void {
    if (!this.simulating && !this.enemyManager.hasActiveEnemies()) {
      this.enemyManager.clearAll();
      this.enemyView.hide();
      this.setSimulating(false);
      return;
    }
    this.enemyManager.clearAll();
    this.enemyView.hide();
    this.setSimulating(false);
  }

  private setSimulating(value: boolean): void {
    this.simulating = value;
    const button = document.querySelector("[data-action='simulate']");
    if (button) {
      button.textContent = value ? "Detener simulación" : "Simular oleadas";
    }
  }

  private exportJson(): void {
    const blob = new Blob([JSON.stringify(this.level, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${this.level.id || "nivel"}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  private async importFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = "";
    if (!file) {
      return;
    }
    try {
      const text = await file.text();
      this.level = parseLevelData(JSON.parse(text) as unknown, MAX_LINKS);
      this.selectedPathId = this.level.paths[0]?.id ?? "";
      this.selectedWave = 0;
      this.selectedTrain = 0;
      this.stopSimulation();
      this.syncAll();
      this.setStatus(`Importado: ${this.level.name}`);
    } catch (error) {
      this.setStatus(error instanceof Error ? error.message : "JSON inválido.");
    }
  }

  private applyJson(): void {
    const area = mustEl("#json-view") as HTMLTextAreaElement;
    try {
      this.level = parseLevelData(JSON.parse(area.value) as unknown, MAX_LINKS);
      this.selectedPathId = this.level.paths[0]?.id ?? "";
      this.selectedWave = 0;
      this.selectedTrain = 0;
      this.stopSimulation();
      this.syncAll();
      this.setStatus("JSON aplicado.");
    } catch (error) {
      this.setStatus(error instanceof Error ? error.message : "JSON inválido.");
    }
  }

  private syncAll(): void {
    this.fillLists();
    this.fillPathFields();
    this.fillWaveFields();
    this.fillJson();
    this.refreshView();
  }

  private refreshView(): void {
    this.view.sync(this.level.paths, this.selectedPathId, this.selectedPoint, this.bounds);
  }

  private fillLists(): void {
    this.filling = true;
    mustEl("#path-list").innerHTML = this.level.paths
      .map(
        (path) =>
          `<button type="button" class="list-item${path.id === this.selectedPathId ? " is-selected" : ""}" data-path="${escapeHtml(path.id)}">${escapeHtml(path.id)} · ${path.type}</button>`,
      )
      .join("");
    mustEl("#wave-list").innerHTML = this.level.waves
      .map(
        (wave, index) =>
          `<button type="button" class="list-item${index === this.selectedWave ? " is-selected" : ""}" data-wave="${index}">${index + 1}. ${escapeHtml(wave.id)}</button>`,
      )
      .join("");
    const wave = this.level.waves[this.selectedWave];
    mustEl("#train-list").innerHTML = (wave?.trains ?? [])
      .map(
        (train, index) =>
          `<button type="button" class="list-item${index === this.selectedTrain ? " is-selected" : ""}" data-train="${index}">${escapeHtml(train.id)} → ${escapeHtml(train.pathId)} · ${train.enemyCount}</button>`,
      )
      .join("");
    this.filling = false;
  }

  private fillPathFields(): void {
    this.filling = true;
    setInput("#level-name", this.level.name);
    const path = this.currentPath();
    const hasPath = Boolean(path);
    setDisabled("#path-fields", !hasPath);
    if (path) {
      setInput("#path-id", path.id);
      setSelect("#path-type", path.type);
      setInput("#path-duration", String(path.duration));
      (mustEl("#path-loop") as HTMLInputElement).checked = path.loop;
      setInput("#path-amplitude", String(path.amplitude));
      setInput("#path-frequency", String(path.frequency));
      setInput("#path-radius-x", String(path.radiusX));
      setInput("#path-radius-y", String(path.radiusY));
      mustEl("#extra-sine").hidden = path.type !== "sinusoidal";
      mustEl("#extra-cyclic").hidden = path.type !== "cyclic";
    }
    this.fillPointList();
    this.filling = false;
  }

  private fillPointList(): void {
    if (document.activeElement instanceof HTMLElement && document.activeElement.dataset.point) {
      return;
    }
    const path = this.currentPath();
    const mount = mustEl("#point-list");
    if (!path) {
      mount.innerHTML = "";
      return;
    }
    mount.innerHTML = path.points
      .map(
        (point, index) => `
        <div class="point-row${index === this.selectedPoint ? " is-selected" : ""}">
          <span>P${index + 1}</span>
          <label>x<input type="number" step="0.1" data-point="${index}:x" value="${point.x}" /></label>
          <label>y<input type="number" step="0.1" data-point="${index}:y" value="${point.y}" /></label>
          <label>t<input type="number" step="0.1" data-point="${index}:time" value="${point.time}" /></label>
        </div>`,
      )
      .join("");
  }

  private fillWaveFields(): void {
    this.filling = true;
    const wave = this.level.waves[this.selectedWave];
    setDisabled("#wave-fields", !wave);
    if (wave) {
      setInput("#wave-start", String(wave.startTime));
      setInput("#wave-gap", String(wave.nextWaveDelay));
    }
    const train = wave?.trains[this.selectedTrain];
    const pathSelect = mustEl("#train-path") as HTMLSelectElement;
    pathSelect.innerHTML = this.level.paths
      .map(
        (path) =>
          `<option value="${escapeHtml(path.id)}"${path.id === train?.pathId ? " selected" : ""}>${escapeHtml(path.id)}</option>`,
      )
      .join("");
    setDisabled("#train-fields", !train);
    if (train) {
      setInput("#train-count", String(train.enemyCount));
      setInput("#train-spacing", String(train.spacing));
      setInput("#train-spacing-num", String(train.spacing));
      setInput("#train-interval", String(train.spawnInterval));
      setInput("#train-max", String(train.maxActive));
      setInput("#train-speed", String(train.speed));
      setInput("#train-health", String(train.health));
      setInput("#train-delay", String(train.startDelay));
      setInput("#train-duration", train.duration === null ? "" : String(train.duration));
    }
    this.filling = false;
  }

  private fillJson(): void {
    this.filling = true;
    const area = mustEl("#json-view") as HTMLTextAreaElement;
    if (document.activeElement !== area) {
      area.value = JSON.stringify(this.level, null, 2);
    }
    this.filling = false;
  }

  private setStatus(message: string): void {
    mustEl("#editor-status").textContent = message;
  }
}

function canvasCoords(canvas: HTMLCanvasElement, event: PointerEvent): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (canvas.width / rect.width),
    y: (event.clientY - rect.top) * (canvas.height / rect.height),
  };
}

function redistributeTimes(path: PathDef): void {
  const last = path.points.length - 1;
  path.points.forEach((point, index) => {
    point.time = last <= 0 ? 0 : round2((index / last) * path.duration);
  });
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function slugId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return slug || "nivel";
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function setInput(selector: string, value: string): void {
  const el = mustEl(selector) as HTMLInputElement;
  if (document.activeElement === el) {
    return;
  }
  el.value = value;
}

function setSelect(selector: string, value: string): void {
  const el = mustEl(selector) as HTMLSelectElement;
  if (document.activeElement === el) {
    return;
  }
  el.value = value;
}

function setDisabled(selector: string, disabled: boolean): void {
  const root = mustEl(selector);
  root.querySelectorAll("input, select, button, textarea").forEach((node) => {
    (node as HTMLInputElement).disabled = disabled;
  });
}

function mustEl(selector: string): HTMLElement {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) {
    throw new Error(`No se encontró ${selector}`);
  }
  return el;
}
