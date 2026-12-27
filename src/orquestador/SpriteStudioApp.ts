/** Escuela: Orquestador. */
import type { Engine } from "@babylonjs/core/Engines/engine";
import type { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import type { Scene } from "@babylonjs/core/scene";
import type { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { GAME_CONFIG } from "../estado/gameConfig";
import { applyOrthoBounds } from "../rutinas/createScene";
import {
  clipFrame,
  type SpriteAtlas,
  type SpriteClip,
} from "../rutinas/spriteAtlas";
import { createSpriteMaterial, setSpriteFrame } from "../ui/spriteMaterial";
import { applySpriteOrientation } from "../ui/spritePose";
import type { WorldBounds } from "../tipos/world";
import { getDebug } from "./gcDebugger";
import { Starfield } from "../ui/Starfield";
import {
  asScalePercent,
  cloneBindings,
  DEFAULT_BINDINGS,
  readStoredBindings,
  SPRITE_ANGLES,
  SPRITE_SLOTS,
  writeStoredBindings,
  type SpriteAngle,
  type SpriteBindings,
  type SpriteSlot,
} from "../estado/bindings";

const PREVIEW_X: Record<SpriteSlot, number> = {
  player: -2.6,
  enemy: 2.6,
};

/**
 * Asigna un clip del atlas a cada elemento y corrige la orientación.
 */
export class SpriteStudioApp {
  private bounds: WorldBounds;
  private filling = false;
  private bindings: SpriteBindings;
  private readonly previews: Record<SpriteSlot, Preview>;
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
  ) {
    this.bounds = initialBounds;
    this.ui = mustEl("#sprites-ui");
    this.bindings = readStoredBindings();
    this.bindings.player.clipId = this.atlas.clipOrFirst(this.bindings.player.clipId).id;
    this.bindings.enemy.clipId = this.atlas.clipOrFirst(this.bindings.enemy.clipId).id;
    this.starfield = new Starfield(scene, this.bounds, 36);
    this.previews = {
      player: new Preview(scene, atlas, "player", PREVIEW_X.player, GAME_CONFIG.player.spriteSize),
      enemy: new Preview(scene, atlas, "enemy", PREVIEW_X.enemy, GAME_CONFIG.enemy.spriteSize),
    };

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

    this.fillClipSelects();
    this.applyPreviews();
    this.syncPanel();

    scene.onBeforeRenderObservable.add(() => this.tick());
    scene.onAfterRenderObservable.add(() => {
      getDebug()?.markers.end("render");
    });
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
    try {
      const dt = Math.min(rawMs / 1000, GAME_CONFIG.performance.maxDelta);
      this.previews.player.advance(dt);
      this.previews.enemy.advance(dt);
    } finally {
      debug?.endFrame(2, 2);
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
    if (target.dataset.action === "reset-sprites") {
      this.bindings = cloneBindings(DEFAULT_BINDINGS);
      writeStoredBindings(this.bindings);
      this.syncPanel();
      this.applyPreviews();
      return;
    }
    const slot = parseSlot(target.dataset.slot);
    if (!slot) {
      return;
    }
    if (target instanceof HTMLSelectElement && target.dataset.field === "clip") {
      this.bindings[slot].clipId = target.value;
      writeStoredBindings(this.bindings);
      this.applyPreviews();
      this.syncStatus();
      return;
    }
    if (target instanceof HTMLInputElement && target.dataset.field === "scale") {
      this.bindings[slot].scalePercent = asScalePercent(target.value);
      writeStoredBindings(this.bindings);
      this.applyPreviews();
      this.syncScaleLabel(slot);
      this.syncStatus();
      return;
    }
    const angle = parseAngle(target.dataset.angle);
    if (angle !== null && target.dataset.field === "rotation") {
      this.bindings[slot].rotation = angle;
      writeStoredBindings(this.bindings);
      this.syncPanel();
      this.applyPreviews();
    }
  }

  private fillClipSelects(): void {
    const clips = this.atlas.clips();
    const options = clips
      .map((clip) => `<option value="${escapeHtml(clip.id)}">${escapeHtml(clip.label)} (${clip.frames.length})</option>`)
      .join("");
    for (const slot of SPRITE_SLOTS) {
      const select = mustEl(`#spr-${slot}-clip`) as HTMLSelectElement;
      select.innerHTML = options;
    }
  }

  private syncPanel(): void {
    this.filling = true;
    for (const slot of SPRITE_SLOTS) {
      const bind = this.bindings[slot];
      (mustEl(`#spr-${slot}-clip`) as HTMLSelectElement).value = bind.clipId;
      const scale = mustEl(`#spr-${slot}-scale`) as HTMLInputElement;
      scale.value = String(bind.scalePercent);
      this.syncScaleLabel(slot);
      for (const button of this.ui.querySelectorAll<HTMLButtonElement>(`[data-slot="${slot}"][data-field="rotation"]`)) {
        const angle = parseAngle(button.dataset.angle);
        button.classList.toggle("is-selected", angle === bind.rotation);
      }
    }
    this.filling = false;
    this.syncStatus();
  }

  private syncStatus(): void {
    const player = this.previews.player.clip;
    const enemy = this.previews.enemy.clip;
    mustEl("#sprites-status").textContent =
      `Jugador: ${player.label} · ${this.bindings.player.rotation}° · ${this.bindings.player.scalePercent}%  ·  Enemigo: ${enemy.label} · ${this.bindings.enemy.rotation}° · ${this.bindings.enemy.scalePercent}%`;
  }

  private syncScaleLabel(slot: SpriteSlot): void {
    mustEl(`#spr-${slot}-scale-val`).textContent = `${this.bindings[slot].scalePercent}%`;
  }

  private applyPreviews(): void {
    this.previews.player.set(
      this.atlas.clipOrFirst(this.bindings.player.clipId),
      this.bindings.player.rotation,
      this.bindings.player.scalePercent,
    );
    this.previews.enemy.set(
      this.atlas.clipOrFirst(this.bindings.enemy.clipId),
      this.bindings.enemy.rotation,
      this.bindings.enemy.scalePercent,
    );
  }
}

class Preview {
  clip: SpriteClip;
  private time = 0;
  private readonly mesh: Mesh;
  private readonly material: ShaderMaterial;

  constructor(
    scene: Scene,
    atlas: SpriteAtlas,
    name: SpriteSlot,
    x: number,
    size: number,
  ) {
    const first = atlas.clips()[0];
    if (!first) {
      throw new Error("El atlas no tiene clips");
    }
    this.clip = first;
    this.mesh = MeshBuilder.CreatePlane(
      `spr-preview-${name}`,
      { size, sideOrientation: Mesh.DOUBLESIDE },
      scene,
    );
    this.mesh.position.set(x, 0.4, 0);
    this.mesh.isPickable = false;
    this.material = createSpriteMaterial(`spr-preview-${name}Mat`, scene, atlas.texture);
    this.mesh.material = this.material;
    applySpriteOrientation(this.mesh, 0);
    setSpriteFrame(this.material, clipFrame(this.clip, 0));
  }

  set(clip: SpriteClip, rotation: SpriteAngle, scalePercent: number): void {
    this.clip = clip;
    this.time = 0;
    applySpriteOrientation(this.mesh, rotation, scalePercent / 100);
  }

  advance(dt: number): void {
    this.time += dt;
    setSpriteFrame(this.material, clipFrame(this.clip, this.time));
  }
}

function parseSlot(value: string | undefined): SpriteSlot | null {
  return SPRITE_SLOTS.find((slot) => slot === value) ?? null;
}

function parseAngle(value: string | undefined): SpriteAngle | null {
  const n = Number(value);
  return SPRITE_ANGLES.find((angle) => angle === n) ?? null;
}

function mustEl(selector: string): HTMLElement {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) {
    throw new Error(`No se encontró ${selector}`);
  }
  return el;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
