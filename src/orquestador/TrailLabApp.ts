/** Escuela: Orquestador. */
import type { Engine } from "@babylonjs/core/Engines/engine";
import type { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { GlowLayer } from "@babylonjs/core/Layers/glowLayer";
import type { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { TrailMesh } from "@babylonjs/core/Meshes/trailMesh";
import type { Scene } from "@babylonjs/core/scene";
import { GAME_CONFIG } from "../estado/gameConfig";
import { appendTrailSample, trimTrailLength } from "../matematica/trailPath";
import { applyOrthoBounds } from "../rutinas/createScene";
import { PIXEL_CLIP_PREFIX } from "../rutinas/projectileAtlas";
import type { SpriteAtlas } from "../rutinas/spriteAtlas";
import type { WorldBounds } from "../tipos/world";
import { getDebug } from "./gcDebugger";
import { Starfield } from "../ui/Starfield";
import { TrailHead, TRAIL_HEAD_OPTIONS } from "../ui/trailHead";
import { createTrailMeshMaterial } from "../ui/trailMaterial";
import { TrailRibbon } from "../ui/TrailRibbon";
import {
  loadTrailCatalog,
  readStoredTrails,
  removeStoredTrail,
  upsertStoredTrail,
} from "../estado/trailLibrary";
import {
  cloneTrail,
  trailHeadSize,
  type TrailFamily,
  type TrailHeadShape,
} from "../estado/trailFamily";

const SAMPLES = 64;
const INKS = [
  { id: "cometa", label: "Cometa", core: [1, 0.98, 0.92], edge: [1, 0.42, 0.05] },
  { id: "espacio", label: "Espacio", core: [0.92, 0.98, 1], edge: [0.22, 0.72, 1] },
  { id: "canon", label: "Cañón", core: [1, 0.9, 0.55], edge: [1, 0.32, 0.04] },
  { id: "laser", label: "Láser", core: [1, 0.55, 0.5], edge: [0.9, 0.05, 0.12] },
  { id: "haz", label: "Haz", core: [0.9, 0.97, 1], edge: [0.18, 0.48, 1] },
  { id: "sayayin", label: "Sayayin", core: [1, 0.98, 0.78], edge: [1, 0.72, 0.05] },
] as const;

/**
 * Banco de estelas. Una cabeza cruza el campo y deja el rastro de la receta marcada.
 */
export class TrailLabApp {
  private bounds: WorldBounds;
  private time = 0;
  private filling = false;
  private serial = 0;
  private headX = 0;
  private headY = 0;
  private sampleCount = 0;
  private readonly families: TrailFamily[];
  private selected = 0;
  private readonly xs = new Float32Array(SAMPLES);
  private readonly ys = new Float32Array(SAMPLES);
  private nativeOn = false;
  private nativeSegments = -1;
  private readonly ink = new Color3(1, 1, 1);
  private readonly edgeInk = new Color3(1, 0.4, 0.05);
  private readonly ribbon: TrailRibbon;
  private readonly emitter: TransformNode;
  private readonly nativeMat: ShaderMaterial;
  private readonly glow: GlowLayer;
  private fireTrail!: TrailMesh;
  private readonly headMesh: TrailHead;
  private readonly starfield: Starfield;
  private readonly ui: HTMLElement;
  private readonly onResize: () => void;
  private readonly onUi: (event: Event) => void;

  constructor(
    private readonly engine: Engine,
    private readonly scene: Scene,
    private readonly camera: FreeCamera,
    initialBounds: WorldBounds,
    private readonly atlas: SpriteAtlas | null = null,
  ) {
    this.bounds = initialBounds;
    this.ui = mustEl("#trails-ui");
    this.families = loadTrailCatalog();
    this.serial = this.families.length;
    this.ribbon = new TrailRibbon(scene);
    this.starfield = new Starfield(scene, this.bounds, 42);
    this.headY = -initialBounds.halfHeight * 0.55;
    this.emitter = new TransformNode("trailEmitter", scene);
    this.emitter.position.set(0, this.headY, 0);
    this.nativeMat = createTrailMeshMaterial("trailMeshMat", scene);
    this.glow = new GlowLayer("trailGlow", scene, { blurKernelSize: 16 });
    this.glow.intensity = 0;
    this.glow.isEnabled = false;
    this.glow.customEmissiveColorSelector = (_mesh, _subMesh, _material, result) => {
      result.set(this.ink.r, this.ink.g, this.ink.b, 1);
    };
    this.headMesh = new TrailHead(scene, atlas);
    this.headMesh.includeInGlow(this.glow);
    this.rebuildNative(this.current);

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
    this.fillInkSelect();
    this.fillHeadShapeSelect();
    this.fillHeadClipSelect();
    this.renderList();
    this.fillControls();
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

  private get current(): TrailFamily {
    return this.families[this.selected] ?? this.families[0]!;
  }

  private tick(): void {
    const rawMs = this.engine.getDeltaTime();
    const debug = getDebug();
    debug?.beginFrame(rawMs);
    const dt = Math.min(rawMs / 1000, GAME_CONFIG.performance.maxDelta);
    try {
      this.time += dt;
      const family = this.current;
      const sway = Math.sin(this.time * 0.7) * Math.min(1.8, this.bounds.halfWidth * 0.28);
      this.headX = sway;
      this.headY += family.speed * dt;
      let wrapped = false;
      if (this.headY > this.bounds.halfHeight + 0.4) {
        this.headY = -this.bounds.halfHeight - 0.3;
        this.sampleCount = 0;
        wrapped = true;
      }
      this.emitter.position.set(this.headX, this.headY, 0);
      this.rebuildNative(family);
      this.fireTrail.diameter = family.width;
      this.paintNative(family);
      this.note(this.headX, this.headY, Math.max(0.035, family.length / 32));
      this.trim(family.length);
      const aim = headAim(this.xs, this.ys, this.sampleCount);
      const headSize = trailHeadSize(family);
      const solo = family.soloHead;
      if (solo) {
        this.glow.isEnabled = family.glow > 0.001;
        this.glow.intensity = family.glow;
        this.hideNative();
        this.ribbon.clear();
      } else if (checkedValue("trail-native")) {
        this.glow.isEnabled = family.glow > 0.001;
        this.glow.intensity = family.glow;
        this.showNative(wrapped);
        this.ribbon.syncDust(this.xs, this.ys, this.sampleCount, family, this.time);
      } else {
        this.glow.isEnabled = family.glow > 0.001;
        this.glow.intensity = family.glow * 0.85;
        this.hideNative();
        // La cinta no dibuja el cuadrado: la forma la pone TrailHead.
        this.ribbon.sync(this.xs, this.ys, this.sampleCount, { ...family, head: 0 }, this.time);
      }
      this.headMesh.sync(
        this.headX,
        this.headY,
        aim,
        headSize,
        family.coreColor,
        family.edgeColor,
        family.glow,
        family.headShape,
        family.headClipId,
        this.time,
      );
    } finally {
      debug?.endFrame(1, this.sampleCount);
      debug?.markers.start("render");
    }
  }

  private showNative(wrapped: boolean): void {
    if (!this.nativeOn) {
      this.fireTrail.reset();
      this.fireTrail.isVisible = true;
      this.fireTrail.start();
      this.nativeOn = true;
      return;
    }
    if (wrapped) {
      this.fireTrail.reset();
    }
  }

  private hideNative(): void {
    if (!this.nativeOn) {
      return;
    }
    this.fireTrail.stop();
    this.fireTrail.isVisible = false;
    this.fireTrail.reset();
    this.nativeOn = false;
    this.sampleCount = 0;
  }

  private dropPath(): void {
    this.sampleCount = 0;
    if (this.nativeOn) {
      this.fireTrail.reset();
    }
  }

  private rebuildNative(family: TrailFamily): void {
    const segments = Math.max(8, Math.min(64, Math.round(family.length * 8)));
    if (this.nativeSegments === segments) {
      return;
    }
    if (this.nativeSegments >= 0) {
      if (this.nativeOn) {
        this.fireTrail.stop();
      }
      this.fireTrail.dispose();
    }
    this.nativeSegments = segments;
    this.fireTrail = new TrailMesh("fireTrail", this.emitter, this.scene, {
      diameter: family.width,
      length: segments,
      segments,
      doNotTaper: true,
      autoStart: false,
    });
    this.fireTrail.material = this.nativeMat;
    this.fireTrail.isPickable = false;
    this.fireTrail.isVisible = this.nativeOn;
    if (this.nativeOn) {
      this.fireTrail.start();
    }
  }

  private paintNative(family: TrailFamily): void {
    this.ink.set(family.coreColor[0], family.coreColor[1], family.coreColor[2]);
    this.nativeMat.setColor3("coreColor", this.ink);
    this.edgeInk.set(family.edgeColor[0], family.edgeColor[1], family.edgeColor[2]);
    this.nativeMat.setColor3("edgeColor", this.edgeInk);
    this.nativeMat.setFloat("head", Math.min(1, Math.max(0, family.head)));
    this.nativeMat.setFloat("fade", family.fade);
    this.nativeMat.setFloat("time", this.time);
    this.nativeMat.setFloat("fire", family.fire);
  }

  private note(x: number, y: number, minStep: number): void {
    this.sampleCount = appendTrailSample(this.xs, this.ys, this.sampleCount, SAMPLES, x, y, minStep);
  }

  private trim(maxLength: number): void {
    this.sampleCount = trimTrailLength(this.xs, this.ys, this.sampleCount, maxLength);
  }

  private handleUi(event: Event): void {
    if (this.filling) {
      return;
    }
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }
    if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement) {
      this.readControls();
      this.paintLabels();
      return;
    }
    if (!(target instanceof HTMLButtonElement)) {
      return;
    }
    const action = target.dataset.action;
    if (action === "add") {
      this.serial += 1;
      const copy = cloneTrail(this.current, `estela-${this.serial}`, `${this.current.name} copia`);
      this.families.push(copy);
      this.selected = this.families.length - 1;
      this.dropPath();
      this.renderList();
      this.fillControls();
      return;
    }
    if (action === "save") {
      upsertStoredTrail(this.current);
      this.renderList();
      this.paintLabels();
      return;
    }
    if (action === "unsave") {
      removeStoredTrail(this.current.id);
      this.renderList();
      this.paintLabels();
      return;
    }
    if (action === "remove" && this.families.length > 1) {
      removeStoredTrail(this.current.id);
      this.families.splice(this.selected, 1);
      this.selected = Math.min(this.selected, this.families.length - 1);
      this.dropPath();
      this.renderList();
      this.fillControls();
      return;
    }
    const id = target.dataset.id;
    if (!id) {
      return;
    }
    const index = this.families.findIndex((family) => family.id === id);
    if (index < 0 || index === this.selected) {
      return;
    }
    this.selected = index;
    this.dropPath();
    this.renderList();
    this.fillControls();
  }

  private readControls(): void {
    const family = this.current;
    family.name = textValue("trail-name") || family.name;
    family.length = clamp(numValue("trail-length"), 0.3, 8);
    family.width = clamp(numValue("trail-width"), 0.02, 0.5);
    family.taper = clamp(numValue("trail-taper"), 0, 1);
    family.fade = clamp(numValue("trail-fade"), 0, 1);
    family.glow = clamp(numValue("trail-glow"), 0, 3);
    family.head = clamp(numValue("trail-head"), 0, 2);
    family.fire = clamp(Math.round(numValue("trail-fire")), 0, 16);
    family.speed = clamp(numValue("trail-speed"), 4, 28);
    const shape = textValue("trail-head-shape");
    if (isHeadShape(shape)) {
      family.headShape = shape;
    }
    family.headClipId = textValue("trail-head-clip");
    family.soloHead = checkedValue("trail-solo");
    const ink = INKS.find((item) => item.id === textValue("trail-ink"));
    if (ink) {
      family.coreColor = [ink.core[0], ink.core[1], ink.core[2]];
      family.edgeColor = [ink.edge[0], ink.edge[1], ink.edge[2]];
    }
  }

  private fillControls(): void {
    const family = this.current;
    this.filling = true;
    setValue("trail-name", family.name);
    setValue("trail-length", String(family.length));
    setValue("trail-width", String(family.width));
    setValue("trail-taper", String(family.taper));
    setValue("trail-fade", String(family.fade));
    setValue("trail-glow", String(family.glow));
    setValue("trail-head", String(family.head));
    setValue("trail-head-shape", family.headShape);
    setValue("trail-head-clip", family.headClipId);
    setValue("trail-fire", String(family.fire));
    setValue("trail-speed", String(family.speed));
    setChecked("trail-solo", family.soloHead);
    const ink = INKS.find(
      (item) =>
        item.core[0] === family.coreColor[0] &&
        item.edge[0] === family.edgeColor[0] &&
        item.edge[2] === family.edgeColor[2],
    );
    setValue("trail-ink", ink?.id ?? "cometa");
    this.filling = false;
    this.paintLabels();
  }

  private paintLabels(): void {
    const family = this.current;
    setText("trail-length-val", family.length.toFixed(2));
    setText("trail-width-val", family.width.toFixed(3));
    setText("trail-taper-val", family.taper.toFixed(2));
    setText("trail-fade-val", family.fade.toFixed(2));
    setText("trail-glow-val", family.glow.toFixed(1));
    setText("trail-head-val", family.head.toFixed(2));
    setText("trail-fire-val", String(family.fire));
    setText("trail-speed-val", family.speed.toFixed(1));
    const shapeLabel = family.headClipId
      ? (this.atlas?.clips().find((clip) => clip.id === family.headClipId)?.label ?? "pixel")
      : (TRAIL_HEAD_OPTIONS.find((item) => item.id === family.headShape)?.label ?? family.headShape);
    const saved = readStoredTrails().some((item) => item.id === family.id);
    const mode = family.soloHead ? "solo proyectil" : `cola ${family.length.toFixed(1)}`;
    setText(
      "trails-status",
      `${family.name} · ${shapeLabel} · ${mode}${saved ? " · guardada" : ""}`,
    );
    const button = this.ui.querySelector<HTMLButtonElement>(`button[data-id="${family.id}"]`);
    if (button) {
      button.textContent = saved ? `★ ${family.name}` : family.name;
    }
  }

  private renderList(): void {
    const list = mustEl("#trail-list");
    list.replaceChildren();
    const savedIds = new Set(readStoredTrails().map((item) => item.id));
    for (const family of this.families) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "list-item";
      button.dataset.id = family.id;
      button.textContent = savedIds.has(family.id) ? `★ ${family.name}` : family.name;
      button.classList.toggle("is-selected", family === this.current);
      list.appendChild(button);
    }
  }

  private fillInkSelect(): void {
    const select = mustEl<HTMLSelectElement>("#trail-ink");
    select.replaceChildren();
    for (const ink of INKS) {
      const option = document.createElement("option");
      option.value = ink.id;
      option.textContent = ink.label;
      select.appendChild(option);
    }
  }

  private fillHeadShapeSelect(): void {
    const select = mustEl<HTMLSelectElement>("#trail-head-shape");
    select.replaceChildren();
    for (const option of TRAIL_HEAD_OPTIONS) {
      const node = document.createElement("option");
      node.value = option.id;
      node.textContent = option.label;
      select.appendChild(node);
    }
  }

  private fillHeadClipSelect(): void {
    const select = mustEl<HTMLSelectElement>("#trail-head-clip");
    select.replaceChildren();
    const none = document.createElement("option");
    none.value = "";
    none.textContent = "Geometría";
    select.appendChild(none);
    if (!this.atlas) {
      return;
    }
    const clips = this.atlas.clips().filter((clip) => clip.id.startsWith(PIXEL_CLIP_PREFIX));
    for (const clip of clips) {
      const option = document.createElement("option");
      option.value = clip.id;
      option.textContent = clip.label;
      select.appendChild(option);
    }
  }
}

function headAim(xs: Float32Array, ys: Float32Array, count: number): number {
  if (count < 2) {
    return 0;
  }
  const i = count - 1;
  const dx = (xs[i] ?? 0) - (xs[i - 1] ?? 0);
  const dy = (ys[i] ?? 0) - (ys[i - 1] ?? 0);
  if (dx * dx + dy * dy < 1e-8) {
    return 0;
  }
  return Math.atan2(dx, dy);
}

function isHeadShape(value: string): value is TrailHeadShape {
  return TRAIL_HEAD_OPTIONS.some((option) => option.id === value);
}

function mustEl<T extends HTMLElement>(selector: string): T {
  const node = document.querySelector<T>(selector);
  if (!node) {
    throw new Error(`Falta ${selector}`);
  }
  return node;
}

function numValue(id: string): number {
  const node = document.querySelector<HTMLInputElement>(`#${id}`);
  return Number(node?.value ?? 0);
}

function textValue(id: string): string {
  const node = document.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`);
  return node?.value ?? "";
}

function checkedValue(id: string): boolean {
  const node = document.querySelector<HTMLInputElement>(`#${id}`);
  return node?.checked ?? false;
}

function setChecked(id: string, checked: boolean): void {
  const node = document.querySelector<HTMLInputElement>(`#${id}`);
  if (node) {
    node.checked = checked;
  }
}

function setValue(id: string, value: string): void {
  const node = document.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`);
  if (node) {
    node.value = value;
  }
}

function setText(id: string, text: string): void {
  const node = document.querySelector(`#${id}`);
  if (node) {
    node.textContent = text;
  }
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}
