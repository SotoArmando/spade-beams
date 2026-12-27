/** Escuela: Orquestador. */
import type { Engine } from "@babylonjs/core/Engines/engine";
import type { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { GAME_CONFIG } from "../estado/gameConfig";
import { applyOrthoBounds, pointerToWorld } from "../rutinas/createScene";
import { InputManager } from "../rutinas/InputManager";
import { PIXEL_CLIP_PREFIX } from "../rutinas/projectileAtlas";
import { SHOT_CLIP_PREFIX, type SpriteAtlas } from "../rutinas/spriteAtlas";
import type { WorldBounds } from "../tipos/world";
import { getDebug } from "./gcDebugger";
import { AURA_PRESETS } from "../estado/auraFamily";
import { BIRTH_OPTIONS } from "../estado/birthEffect";
import {
  clearDefaultShot,
  defaultShotLabel,
  writeDefaultLoadout,
} from "../estado/shotLibrary";
import {
  cloneLayer,
  cloneLoadout,
  LOADOUT_PRESETS,
  loadoutFromFamily,
  MUZZLE_OPTIONS,
  muzzleAlongForSlot,
  normalizeMuzzleSlot,
  type ShotLayer,
  type ShotLoadout,
} from "../estado/shotLoadout";
import {
  applyLaserLook,
  defaultPattern,
  isPatternKind,
  PATTERN_OPTIONS,
  type ShotPatternKind,
} from "../estado/shotPattern";
import { readStoredTrails } from "../estado/trailLibrary";
import { shotFromTrail } from "../estado/shotFamily";
import { Player } from "../ejecucion/Player";
import { ShotAuraView } from "../ui/ShotAuraView";
import { ShotBirthView } from "../ui/ShotBirthView";
import { ShotRenderer } from "../ui/ShotRenderer";
import { ShotTrain } from "../ejecucion/ShotTrain";
import { PlayerSprite } from "../ui/playerSprite";
import { Starfield } from "../ui/Starfield";

const LAB_SLOTS = 384;
const SPACING_MIN = 0.08;
const SPACING_HARD = 20;
const INKS = [
  { id: "juego", label: "Amarillo de juego", core: [0.95, 0.95, 0.35], glow: [0.95, 0.78, 0.2] },
  { id: "oro", label: "Blanco y oro", core: [1, 0.97, 0.82], glow: [1, 0.72, 0.12] },
  { id: "cian", label: "Cian", core: [0.85, 1, 1], glow: [0.2, 0.85, 1] },
] as const;

/**
 * Banco de loadouts: varias capas + patrón por capa.
 */
export class ShotLabApp {
  private bounds: WorldBounds;
  private time = 0;
  private filling = false;
  private piloting = false;
  private serial = 0;
  private layerSerial = 0;
  private readonly loadouts: ShotLoadout[];
  private selected = 0;
  private selectedLayer = 0;
  private readonly pointerWorld = new Vector3();
  private readonly player: Player;
  private readonly playerSprite: PlayerSprite;
  private readonly shots: ShotTrain;
  private readonly shotView: ShotRenderer;
  private readonly auraView: ShotAuraView;
  private readonly birthView: ShotBirthView;
  private readonly starfield: Starfield;
  private readonly ui: HTMLElement;
  private readonly onResize: () => void;
  private readonly onUi: (event: Event) => void;

  constructor(
    private readonly engine: Engine,
    private readonly scene: Scene,
    private readonly camera: FreeCamera,
    initialBounds: WorldBounds,
    private readonly atlas: SpriteAtlas,
    private readonly input: InputManager,
    private readonly projectiles: SpriteAtlas | null = null,
  ) {
    this.bounds = initialBounds;
    this.ui = mustEl("#shots-ui");
    this.loadouts = LOADOUT_PRESETS.map((preset) => {
      const copy = cloneLoadout(preset);
      copy.maxSlots = LAB_SLOTS;
      return copy;
    });
    for (const trail of readStoredTrails()) {
      const fromTrail = loadoutFromFamily(shotFromTrail(trail, LAB_SLOTS));
      fromTrail.maxSlots = LAB_SLOTS;
      this.loadouts.push(fromTrail);
    }
    this.serial = this.loadouts.length;
    this.selected = Math.min(2, this.loadouts.length - 1);
    this.player = new Player();
    this.player.reset(this.bounds);
    this.playerSprite = new PlayerSprite(scene, atlas);
    this.playerSprite.setEnabled(true);
    this.playerSprite.place(this.player.x, this.player.y);
    this.shots = new ShotTrain(this.current);
    this.shotView = new ShotRenderer(scene, this.shots.slotCount, atlas, projectiles);
    this.auraView = new ShotAuraView(scene, this.shots.slotCount);
    this.birthView = new ShotBirthView(scene, this.shots.slotCount, projectiles);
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
    this.fillInkSelect();
    this.fillSpriteSelect();
    this.fillAuraSelect();
    this.fillBirthSelect();
    this.fillPatternSelect();
    this.fillMuzzleSelect();
    this.renderList();
    this.renderLayerList();
    this.fillControls();
    this.paintDefaultStatus();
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
    this.input.dispose();
    this.engine.stopRenderLoop();
    this.scene.dispose();
  }

  private get current(): ShotLoadout {
    return this.loadouts[this.selected] ?? this.loadouts[0]!;
  }

  private get currentLayer(): ShotLayer {
    const layers = this.current.layers;
    return layers[this.selectedLayer] ?? layers[0]!;
  }

  private tick(): void {
    const rawMs = this.engine.getDeltaTime();
    const debug = getDebug();
    debug?.beginFrame(rawMs);
    const dt = Math.min(rawMs / 1000, GAME_CONFIG.performance.maxDelta);
    try {
      this.time += dt;
      this.shots.loadout = this.current;
      if (this.piloting) {
        const aim = this.input.pointerActive
          ? pointerToWorld(
              this.scene,
              this.camera,
              this.input.pointerX,
              this.input.pointerY,
              this.pointerWorld,
            )
          : null;
        this.player.update(dt, this.input, this.bounds, aim);
        const muzzle = this.player.muzzle;
        this.shots.update(dt, this.input.isFiring, muzzle.x, muzzle.y, this.bounds);
        this.playerSprite.sync(this.player.x, this.player.y, this.player.animTime);
      } else {
        const sway = Math.sin(this.time * 0.65) * Math.min(2.4, this.bounds.halfWidth * 0.34);
        const muzzleY = -this.bounds.halfHeight * 0.62;
        // Misma relación boca↔nave que Player.muzzle (y + 0.55).
        const shipY = muzzleY - 0.55;
        this.player.x = sway;
        this.player.y = shipY;
        this.player.animTime += dt;
        this.shots.update(dt, true, sway, muzzleY, this.bounds);
        this.playerSprite.sync(sway, shipY, this.player.animTime);
      }
      this.shotView.sync(this.shots, 1, this.time);
      this.auraView.sync(this.shots, null, this.time, 1);
      this.birthView.sync(this.shots);
    } finally {
      debug?.endFrame(1, this.shots.slotCount);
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
    if (target.id === "shot-spacing-val") {
      this.bumpSpacingCap();
      return;
    }
    if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement) {
      if (
        target instanceof HTMLInputElement &&
        (target.id === "shot-spacing" || target.id === "shot-spacing-num")
      ) {
        this.syncSpacingFrom(target);
      }
      if (
        target instanceof HTMLInputElement &&
        (target.id === "shot-muzzle-along" || target.id === "shot-muzzle-along-num")
      ) {
        this.syncMuzzleAlongFrom(target);
      }
      if (target instanceof HTMLSelectElement && target.id === "shot-muzzle") {
        this.applyMuzzleSlot(target.value);
      }
      this.readControls();
      this.paintLabels();
      this.togglePatternFields();
      this.toggleMuzzleFields();
      return;
    }
    if (!(target instanceof HTMLButtonElement)) {
      return;
    }
    const action = target.dataset.action;
    if (action === "add") {
      this.serial += 1;
      const copy = cloneLoadout(this.current, `receta-${this.serial}`, `${this.current.name} copia`);
      copy.maxSlots = LAB_SLOTS;
      this.loadouts.push(copy);
      this.selected = this.loadouts.length - 1;
      this.selectedLayer = 0;
      this.resetShots();
      this.renderList();
      this.renderLayerList();
      this.fillControls();
      return;
    }
    if (action === "add-layer") {
      this.layerSerial += 1;
      const base = cloneLayer(this.currentLayer, `capa-${this.layerSerial}`, `Capa ${this.layerSerial}`);
      this.current.layers.push(base);
      this.selectedLayer = this.current.layers.length - 1;
      this.resetShots();
      this.renderLayerList();
      this.fillControls();
      return;
    }
    if (action === "remove-layer" && this.current.layers.length > 1) {
      this.current.layers.splice(this.selectedLayer, 1);
      this.selectedLayer = Math.min(this.selectedLayer, this.current.layers.length - 1);
      this.resetShots();
      this.renderLayerList();
      this.fillControls();
      return;
    }
    if (action === "use-default") {
      writeDefaultLoadout(this.current);
      this.paintDefaultStatus();
      return;
    }
    if (action === "clear-default") {
      clearDefaultShot();
      this.paintDefaultStatus();
      return;
    }
    if (action === "remove" && this.loadouts.length > 1) {
      this.loadouts.splice(this.selected, 1);
      this.selected = Math.min(this.selected, this.loadouts.length - 1);
      this.selectedLayer = 0;
      this.resetShots();
      this.renderList();
      this.renderLayerList();
      this.fillControls();
      return;
    }
    const layerId = target.dataset.layerId;
    if (layerId) {
      const index = this.current.layers.findIndex((layer) => layer.id === layerId);
      if (index >= 0 && index !== this.selectedLayer) {
        this.selectedLayer = index;
        this.renderLayerList();
        this.fillControls();
      }
      return;
    }
    const id = target.dataset.id;
    if (!id) {
      return;
    }
    const index = this.loadouts.findIndex((item) => item.id === id);
    if (index < 0 || index === this.selected) {
      return;
    }
    this.selected = index;
    this.selectedLayer = 0;
    this.resetShots();
    this.renderList();
    this.renderLayerList();
    this.fillControls();
  }

  private resetShots(): void {
    this.shots.clear();
    this.shotView.sync(this.shots, 1, this.time);
    this.auraView.clear();
    this.birthView.clear();
  }

  private readControls(): void {
    const loadout = this.current;
    const layer = this.currentLayer;
    loadout.name = textValue("shot-name") || loadout.name;
    layer.name = textValue("shot-layer-name") || layer.name;
    layer.speed = clamp(numValue("shot-speed"), 4, 32);
    layer.spacing = clamp(numValue("shot-spacing"), SPACING_MIN, SPACING_HARD);
    layer.height = clamp(numValue("shot-length"), 0.16, 4);
    layer.width = clamp(numValue("shot-width"), 0.02, 2);
    layer.halfHeight = layer.height * 0.32;
    layer.halfWidth = layer.width * 0.7;
    layer.glow = clamp(numValue("shot-glow"), 0, 3);
    layer.sparks = clamp(Math.round(numValue("shot-sparks")), 0, 4);
    const ink = INKS.find((item) => item.id === textValue("shot-ink"));
    if (ink) {
      layer.coreColor = [ink.core[0], ink.core[1], ink.core[2]];
      layer.glowColor = [ink.glow[0], ink.glow[1], ink.glow[2]];
    }
    layer.clipId = textValue("shot-sprite");
    layer.turn = Math.round(clamp(numValue("shot-turn"), 0, 359));
    layer.keepAspect = checkedValue("shot-aspect");
    const nextAura = textValue("shot-aura");
    if (nextAura !== layer.auraId) {
      layer.auraId = nextAura;
      this.auraView.clear();
    }
    layer.birthId = textValue("shot-birth");

    const kindRaw = textValue("shot-pattern");
    const kind: ShotPatternKind = isPatternKind(kindRaw) ? kindRaw : layer.pattern.kind;
    const kindChanged = kind !== layer.pattern.kind;
    if (kindChanged) {
      const bias = layer.pattern.bias;
      layer.pattern = { ...defaultPattern(kind), bias };
      if (kind === "laser") {
        applyLaserLook(layer);
      }
    }
    layer.pattern.count = clamp(Math.round(numValue("shot-count")), 1, 12);
    layer.pattern.spread = (clamp(numValue("shot-spread"), 0, 70) * Math.PI) / 180;
    layer.pattern.width = clamp(numValue("shot-pat-width"), 0, 8);
    layer.pattern.twist = clamp(numValue("shot-twist"), 0, 18);
    layer.pattern.bias = clamp(numValue("shot-bias"), -1, 1);

    layer.muzzleSlot = normalizeMuzzleSlot(textValue("shot-muzzle"));
    layer.muzzleAlong = clamp(numValue("shot-muzzle-along"), -1, 1);

    this.setPiloting(checkedValue("shot-pilot"));
    if (kindChanged && kind === "laser") {
      this.fillControls();
    }
  }

  private fillControls(): void {
    const loadout = this.current;
    const layer = this.currentLayer;
    this.filling = true;
    setValue("shot-name", loadout.name);
    setValue("shot-layer-name", layer.name);
    setValue("shot-speed", String(layer.speed));
    ensureRangeCap("shot-spacing", layer.spacing, SPACING_HARD);
    setValue("shot-spacing", String(layer.spacing));
    setValue("shot-spacing-num", String(layer.spacing));
    setValue("shot-length", String(layer.height));
    setValue("shot-width", String(layer.width));
    setValue("shot-glow", String(layer.glow));
    setValue("shot-sparks", String(layer.sparks));
    const ink = INKS.find(
      (item) =>
        item.core[0] === layer.coreColor[0] &&
        item.core[1] === layer.coreColor[1] &&
        item.core[2] === layer.coreColor[2],
    );
    setValue("shot-ink", ink?.id ?? "oro");
    setValue("shot-sprite", layer.clipId);
    setValue("shot-aura", layer.auraId);
    setValue("shot-birth", layer.birthId);
    setValue("shot-turn", String(layer.turn));
    setChecked("shot-aspect", layer.keepAspect);
    setChecked("shot-pilot", this.piloting);
    setValue("shot-pattern", layer.pattern.kind);
    setValue("shot-count", String(layer.pattern.count));
    setValue("shot-spread", String(Math.round((layer.pattern.spread * 180) / Math.PI)));
    setValue("shot-pat-width", String(layer.pattern.width));
    setValue("shot-twist", String(layer.pattern.twist));
    setValue("shot-bias", String(layer.pattern.bias));
    setValue("shot-muzzle", layer.muzzleSlot);
    setValue("shot-muzzle-along", String(layer.muzzleAlong));
    setValue("shot-muzzle-along-num", String(layer.muzzleAlong));
    this.filling = false;
    this.paintLabels();
    this.togglePatternFields();
    this.toggleMuzzleFields();
  }

  private paintLabels(): void {
    const loadout = this.current;
    const layer = this.currentLayer;
    const pattern = layer.pattern;
    const degrees = Math.round((pattern.spread * 180) / Math.PI);
    const rate = layer.speed / Math.max(layer.spacing, 0.001);
    setText("shot-count-val", String(pattern.count));
    setText("shot-spread-val", `${degrees}°`);
    setText("shot-pat-width-val", pattern.width.toFixed(2));
    setText("shot-twist-val", pattern.twist.toFixed(1));
    setText("shot-bias-val", pattern.bias.toFixed(2));
    setText("shot-muzzle-along-val", layer.muzzleAlong.toFixed(2));
    setText("shot-speed-val", layer.speed.toFixed(1));
    const spacingCap = Number(document.querySelector<HTMLInputElement>("#shot-spacing")?.max ?? 4);
    setText("shot-spacing-val", `${layer.spacing.toFixed(2)} / ${spacingCap.toFixed(2)}`);
    setText("shot-length-val", layer.height.toFixed(2));
    setText("shot-width-val", layer.width.toFixed(3));
    setText("shot-glow-val", layer.glow.toFixed(1));
    setText("shot-sparks-val", String(layer.sparks));
    setText("shot-turn-val", `${layer.turn}°`);
    const patternLabel =
      PATTERN_OPTIONS.find((item) => item.id === pattern.kind)?.label ?? pattern.kind;
    setText(
      "shots-status",
      `${loadout.name} · ${loadout.layers.length} capas · ${patternLabel} · ${rate.toFixed(0)}/s`,
    );
    const button = this.ui.querySelector<HTMLButtonElement>(`#shot-list button[data-id="${loadout.id}"]`);
    if (button) {
      button.textContent = loadout.name;
    }
    const layerBtn = this.ui.querySelector<HTMLButtonElement>(
      `#shot-layer-list button[data-layer-id="${layer.id}"]`,
    );
    if (layerBtn) {
      layerBtn.textContent = layer.name;
    }
  }

  private togglePatternFields(): void {
    const kind = this.currentLayer.pattern.kind;
    const hideCount =
      kind === "line" || kind === "wave" || kind === "dna" || kind === "laser" || kind === "spiral" || kind === "cross";
    setHidden("shot-count-wrap", hideCount);
    setHidden("shot-spread-wrap", kind !== "fan" && kind !== "scatter" && kind !== "spiral" && kind !== "ring");
    setHidden(
      "shot-pat-width-wrap",
      kind === "line" || kind === "laser" || kind === "fan" || kind === "cross" || kind === "spiral" || kind === "ring",
    );
    setHidden("shot-twist-wrap", kind !== "dna" && kind !== "wave" && kind !== "spiral");
    setText("shot-pat-width-label", "Anchura");
    setText("shot-twist-label", "Giro");
  }

  private toggleMuzzleFields(): void {
    setHidden("shot-muzzle-along-wrap", this.currentLayer.muzzleSlot !== "manual");
  }

  private applyMuzzleSlot(raw: string): void {
    const slot = normalizeMuzzleSlot(raw);
    const layer = this.currentLayer;
    layer.muzzleSlot = slot;
    if (slot !== "manual") {
      layer.muzzleAlong = muzzleAlongForSlot(slot);
      setValue("shot-muzzle-along", String(layer.muzzleAlong));
      setValue("shot-muzzle-along-num", String(layer.muzzleAlong));
    }
  }

  private syncMuzzleAlongFrom(input: HTMLInputElement): void {
    const value = clamp(Number(input.value), -1, 1);
    setValue("shot-muzzle-along", String(value));
    setValue("shot-muzzle-along-num", String(value));
  }

  private renderList(): void {
    const list = mustEl("#shot-list");
    list.replaceChildren();
    for (const loadout of this.loadouts) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "list-item";
      button.dataset.id = loadout.id;
      button.textContent = loadout.name;
      button.classList.toggle("is-selected", loadout === this.current);
      list.appendChild(button);
    }
  }

  private renderLayerList(): void {
    const list = mustEl("#shot-layer-list");
    list.replaceChildren();
    for (const layer of this.current.layers) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "list-item";
      button.dataset.layerId = layer.id;
      button.textContent = layer.name;
      button.classList.toggle("is-selected", layer === this.currentLayer);
      list.appendChild(button);
    }
  }

  private setPiloting(on: boolean): void {
    if (on === this.piloting) {
      return;
    }
    this.piloting = on;
    this.playerSprite.setEnabled(true);
    if (on) {
      this.player.reset(this.bounds);
      this.playerSprite.place(this.player.x, this.player.y);
      document.querySelector<HTMLCanvasElement>("#renderCanvas")?.focus();
    }
  }

  private fillInkSelect(): void {
    const select = mustEl<HTMLSelectElement>("#shot-ink");
    select.replaceChildren();
    for (const ink of INKS) {
      const option = document.createElement("option");
      option.value = ink.id;
      option.textContent = ink.label;
      select.appendChild(option);
    }
  }

  private fillSpriteSelect(): void {
    const select = mustEl<HTMLSelectElement>("#shot-sprite");
    select.replaceChildren();
    const box = document.createElement("option");
    box.value = "";
    box.textContent = "Caja";
    select.appendChild(box);
    const shots = this.atlas.clips().filter((clip) => clip.id.startsWith(SHOT_CLIP_PREFIX));
    for (const clip of shots) {
      const option = document.createElement("option");
      option.value = clip.id;
      option.textContent = clip.label;
      select.appendChild(option);
    }
    if (!this.projectiles) {
      return;
    }
    const pixels = this.projectiles.clips().filter((clip) => clip.id.startsWith(PIXEL_CLIP_PREFIX));
    for (const clip of pixels) {
      const option = document.createElement("option");
      option.value = clip.id;
      option.textContent = `Pixel · ${clip.label}`;
      select.appendChild(option);
    }
  }

  private fillAuraSelect(): void {
    const select = mustEl<HTMLSelectElement>("#shot-aura");
    select.replaceChildren();
    const none = document.createElement("option");
    none.value = "";
    none.textContent = "Ninguna";
    select.appendChild(none);
    for (const preset of AURA_PRESETS) {
      const option = document.createElement("option");
      option.value = preset.id;
      option.textContent = preset.name;
      select.appendChild(option);
    }
  }

  private fillBirthSelect(): void {
    const select = mustEl<HTMLSelectElement>("#shot-birth");
    select.replaceChildren();
    const none = document.createElement("option");
    none.value = "";
    none.textContent = "Ninguno";
    select.appendChild(none);
    for (const option of BIRTH_OPTIONS) {
      const node = document.createElement("option");
      node.value = option.id;
      node.textContent = option.label;
      select.appendChild(node);
    }
  }

  private fillPatternSelect(): void {
    const select = mustEl<HTMLSelectElement>("#shot-pattern");
    select.replaceChildren();
    for (const option of PATTERN_OPTIONS) {
      const node = document.createElement("option");
      node.value = option.id;
      node.textContent = option.label;
      select.appendChild(node);
    }
  }

  private fillMuzzleSelect(): void {
    const select = mustEl<HTMLSelectElement>("#shot-muzzle");
    select.replaceChildren();
    for (const option of MUZZLE_OPTIONS) {
      const node = document.createElement("option");
      node.value = option.id;
      node.textContent = option.label;
      select.appendChild(node);
    }
  }

  private paintDefaultStatus(): void {
    setText("shot-default-status", `Disparo actual: ${defaultShotLabel()}`);
  }

  private syncSpacingFrom(input: HTMLInputElement): void {
    const value = clamp(Number(input.value), SPACING_MIN, SPACING_HARD);
    ensureRangeCap("shot-spacing", value, SPACING_HARD);
    setValue("shot-spacing", String(value));
    setValue("shot-spacing-num", String(value));
  }

  /** Clic en el valor: sube el tope del deslizador (y pone el valor ahí). */
  private bumpSpacingCap(): void {
    const range = mustEl<HTMLInputElement>("#shot-spacing");
    const currentMax = Number(range.max) || 4;
    const next = Math.min(SPACING_HARD, Math.max(currentMax + 1, currentMax * 1.5));
    const rounded = Math.round(next * 100) / 100;
    range.max = String(rounded);
    range.value = String(rounded);
    setValue("shot-spacing-num", String(rounded));
    this.readControls();
    this.paintLabels();
  }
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

function setHidden(id: string, hidden: boolean): void {
  const node = document.querySelector<HTMLElement>(`#${id}`);
  if (node) {
    node.hidden = hidden;
  }
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

function ensureRangeCap(id: string, value: number, hardMax: number): void {
  const range = document.querySelector<HTMLInputElement>(`#${id}`);
  if (!range) {
    return;
  }
  const needed = Math.min(hardMax, Math.max(Number(range.max) || 0, value));
  if (needed > Number(range.max)) {
    range.max = String(Math.round(needed * 100) / 100);
  }
}
