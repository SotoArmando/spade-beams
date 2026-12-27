/** Escuela: UI. */
import type { Scene } from "@babylonjs/core/scene";
import { AURA_PRESETS, type AuraFamily } from "../estado/auraFamily";
import type { ShotLayer } from "../estado/shotLoadout";
import type { TrailFamily } from "../estado/trailFamily";
import { TrailRibbon } from "./TrailRibbon";

const SAMPLES = 32;
const MAX_TRAILS = 64;
const MIN_STEP = 0.06;

type ShotPoseView = {
  slotCount: number;
  alive: Uint8Array;
  layerAt(index: number): ShotLayer;
  visual(index: number, alpha: number): { x: number; y: number; angle: number };
};

type PathSlot = {
  xs: Float32Array;
  ys: Float32Array;
  count: number;
  shotIndex: number;
};

/**
 * Estela de luz detrás de cada bala con aura.
 * Solo dibuja eslabones cuya capa tenga `auraId`.
 */
export class ShotAuraView {
  private readonly ribbon: TrailRibbon;
  private readonly paths: PathSlot[] = [];
  private readonly drawList: { xs: Float32Array; ys: Float32Array; count: number }[] = [];
  private readonly recipe: TrailFamily = {
    id: "shot-light-trail",
    name: "Shot light",
    length: 3,
    width: 0.35,
    taper: 0.75,
    fade: 0.7,
    glow: 1.8,
    head: 1.5,
    headShape: "circle",
    headClipId: "",
    fire: 0,
    speed: 0,
    coreColor: [1, 1, 1],
    edgeColor: [1, 0.75, 0.15],
    soloHead: false,
  };

  constructor(scene: Scene, _slots: number) {
    this.ribbon = new TrailRibbon(scene);
    for (let i = 0; i < MAX_TRAILS; i += 1) {
      this.paths.push({
        xs: new Float32Array(SAMPLES),
        ys: new Float32Array(SAMPLES),
        count: 0,
        shotIndex: -1,
      });
    }
  }

  clear(): void {
    for (const path of this.paths) {
      path.count = 0;
      path.shotIndex = -1;
    }
    this.ribbon.clear();
  }

  /**
   * `fallback` se usa si la capa no trae auraId (compat lab antiguo).
   * Preferente: aura de cada capa.
   */
  sync(train: ShotPoseView, fallback: AuraFamily | null, time: number, alpha = 1): void {
    const alive: number[] = [];
    for (let i = 0; i < train.slotCount; i += 1) {
      if (!train.alive[i]) {
        continue;
      }
      const layer = train.layerAt(i);
      if (auraOf(layer, fallback)) {
        alive.push(i);
      }
    }
    if (alive.length === 0) {
      this.clear();
      return;
    }

    // Tono / grosor de la primera bala con aura (aprox. si hay varias).
    const sample = train.layerAt(alive[0]!);
    const aura = auraOf(sample, fallback)!;
    const tone = sample.glow > 0.01 ? sample.glowColor : sample.coreColor;
    this.recipe.coreColor = [1, 1, 1];
    this.recipe.edgeColor = [tone[0], tone[1], tone[2]];
    this.recipe.width = Math.max(0.28, Math.max(sample.width, 0.06) * aura.scale * 1.4);
    this.recipe.head = 1.4 + aura.flicker * 0.3;
    this.recipe.glow = 1.6 + aura.flicker * 0.4;

    const used = new Set<number>();
    this.drawList.length = 0;

    for (const shotIndex of alive) {
      if (used.size >= MAX_TRAILS) {
        break;
      }
      let path = this.paths.find((item) => item.shotIndex === shotIndex);
      if (!path) {
        path = this.paths.find((item) => item.shotIndex < 0);
      }
      if (!path) {
        break;
      }
      used.add(this.paths.indexOf(path));
      const pose = train.visual(shotIndex, alpha);
      if (path.shotIndex !== shotIndex) {
        path.shotIndex = shotIndex;
        path.count = 0;
      }
      note(path, pose.x, pose.y);
      if (path.count >= 2) {
        this.drawList.push({ xs: path.xs, ys: path.ys, count: path.count });
      }
    }

    for (let i = 0; i < this.paths.length; i += 1) {
      if (used.has(i)) {
        continue;
      }
      const path = this.paths[i]!;
      path.shotIndex = -1;
      path.count = 0;
    }

    if (this.drawList.length === 0) {
      this.ribbon.clear();
      return;
    }
    this.ribbon.syncMany(this.drawList, this.recipe, time);
  }
}

function auraOf(layer: ShotLayer, fallback: AuraFamily | null): AuraFamily | null {
  if (layer.auraId) {
    return AURA_PRESETS.find((preset) => preset.id === layer.auraId) ?? fallback;
  }
  return fallback;
}

function note(path: PathSlot, x: number, y: number): void {
  if (path.count > 0) {
    const last = path.count - 1;
    const dx = x - (path.xs[last] ?? x);
    const dy = y - (path.ys[last] ?? y);
    if (dx * dx + dy * dy < MIN_STEP * MIN_STEP) {
      path.xs[last] = x;
      path.ys[last] = y;
      return;
    }
  }
  if (path.count >= SAMPLES) {
    path.xs.copyWithin(0, 1);
    path.ys.copyWithin(0, 1);
    path.count = SAMPLES - 1;
  }
  path.xs[path.count] = x;
  path.ys[path.count] = y;
  path.count += 1;
}
