/** Escuela: UI. */
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import type { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import type { Scene } from "@babylonjs/core/scene";
import { findBirthEffect, isFlameKind, type BirthEffectFamily } from "../estado/birthEffect";
import type { ShotLayer } from "../estado/shotLoadout";
import { BirthEmbers } from "./birthEmbers";
import {
  createFlameMaterial,
  setFlameAge,
  setFlameColors,
  type FlameStyle,
} from "./flameMaterial";
import { createLocalSoftGlowMaterial, createRingGlowMaterial, createSoftGlowMaterial } from "./softGlowMaterial";
import { createUnlitColorMaterial } from "./unlitMaterial";

const AXIS_Z = Vector3.Forward();
const MAX_BURST_RAYS = 12;
const FLAME_POOL = 3;

type BirthPoseView = {
  slotCount: number;
  alive: Uint8Array;
  born: Float32Array;
  spawnX: Float32Array;
  spawnY: Float32Array;
  angle: Float32Array;
  clock: number;
  layerAt(index: number): ShotLayer;
};

type FlameSlot = {
  mesh: Mesh;
  material: ShaderMaterial;
  halo: Mesh;
  haloMat: ShaderMaterial;
};

/**
 * Nacimiento: fuego + patrones de propagación de luz (rayos, abanico, cáustica, racha).
 */
export class ShotBirthView {
  private readonly scene: Scene;
  private readonly flashData: Float32Array;
  private readonly ringData: Float32Array;
  private readonly burstData: Float32Array;
  private readonly flash: Mesh;
  private readonly ring: Mesh;
  private readonly burst: Mesh;
  private readonly flashColor = new Color3(1, 0.85, 0.3);
  private readonly ringColor = new Color3(0.3, 0.9, 1);
  private readonly burstColor = new Color3(1, 1, 1);
  private readonly coolInk = new Color3(0.8, 0.15, 0.02);
  private readonly midInk = new Color3(1, 0.45, 0.08);
  private readonly hotInk = new Color3(1, 0.9, 0.3);
  private readonly haloInk = new Color3(1, 0.55, 0.1);
  private readonly scale = new Vector3(1, 1, 1);
  private readonly place = new Vector3();
  private readonly rotation = new Quaternion();
  private readonly scratch = new Matrix();
  private readonly pools = new Map<FlameStyle, FlameSlot[]>();
  private readonly used = new Map<FlameStyle, number>();
  private readonly embers: BirthEmbers;
  private readonly sparked = new Set<string>();

  constructor(scene: Scene, slots: number, _atlas: unknown = null) {
    this.scene = scene;
    const flashSlots = Math.max(32, slots);
    const burstSlots = Math.max(64, slots * MAX_BURST_RAYS);
    this.flashData = new Float32Array(flashSlots * 16);
    this.ringData = new Float32Array(flashSlots * 16);
    this.burstData = new Float32Array(burstSlots * 16);
    this.flash = makePlane(scene, "shotBirthFlash", this.flashData, this.flashColor, "flash");
    this.ring = makePlane(scene, "shotBirthRing", this.ringData, this.ringColor, "ring");
    this.burst = makeBox(scene, "shotBirthBurst", this.burstData, this.burstColor);
    this.embers = new BirthEmbers(scene);
  }

  clear(): void {
    this.flash.thinInstanceCount = 0;
    this.ring.thinInstanceCount = 0;
    this.burst.thinInstanceCount = 0;
    this.flash.thinInstanceBufferUpdated("matrix");
    this.ring.thinInstanceBufferUpdated("matrix");
    this.burst.thinInstanceBufferUpdated("matrix");
    for (const pool of this.pools.values()) {
      hideAll(pool);
    }
    this.used.clear();
    this.embers.clear();
    this.sparked.clear();
  }

  sync(train: BirthPoseView): void {
    let flashCount = 0;
    let ringCount = 0;
    let burstCount = 0;
    let lastFlash: BirthEffectFamily | null = null;
    let lastRing: BirthEffectFamily | null = null;
    let lastBurst: BirthEffectFamily | null = null;
    this.used.clear();
    const time = train.clock;

    for (let i = 0; i < train.slotCount; i += 1) {
      if (train.alive[i] === 0) {
        continue;
      }
      const layer = train.layerAt(i);
      const effect = findBirthEffect(layer.birthId);
      if (!effect) {
        continue;
      }
      const age = time - (train.born[i] ?? 0);
      if (age < 0 || age >= effect.duration) {
        continue;
      }
      const t = age / Math.max(effect.duration, 0.001);
      const fade = Math.pow(1 - t, Math.max(0.2, effect.fade));
      const x = train.spawnX[i] ?? 0;
      const y = train.spawnY[i] ?? 0;
      const angle = train.angle[i] ?? 0;

      if (isFlameKind(effect.kind)) {
        const style = effect.kind;
        const pool = this.ensurePool(style);
        const index = this.used.get(style) ?? 0;
        const slot = pool[index];
        if (!slot) {
          continue;
        }
        this.placeFlame(slot, effect, age, x, y, angle, fade);
        this.maybeSpark(i, train.born[i] ?? 0, effect, x, y);
        this.used.set(style, index + 1);
        continue;
      }

      if (effect.kind === "flash") {
        if (flashCount >= this.flashData.length / 16) {
          continue;
        }
        const size = effect.scale * (0.55 + 0.7 * fade);
        this.write(this.flashData, flashCount, x, y, 0.12, 0, size * fade, size * fade);
        lastFlash = effect;
        flashCount += 1;
        continue;
      }

      if (effect.kind === "ring") {
        if (ringCount >= this.ringData.length / 16) {
          continue;
        }
        const size = effect.scale * (0.25 + t * 1.6);
        this.write(this.ringData, ringCount, x, y, 0.11, 0, size, size);
        lastRing = effect;
        ringCount += 1;
        continue;
      }

      const rays = Math.min(MAX_BURST_RAYS, Math.max(3, Math.round(effect.count)));
      for (let r = 0; r < rays; r += 1) {
        if (burstCount >= this.burstData.length / 16) {
          break;
        }
        const ang = (r / rays) * Math.PI * 2;
        const reach = effect.scale * (0.15 + t * 0.95) * fade;
        const len = Math.max(0.04, reach * 0.55);
        const mid = reach * 0.55;
        const bx = x + Math.cos(ang) * mid;
        const by = y + Math.sin(ang) * mid;
        this.write(this.burstData, burstCount, bx, by, 0.1, ang + Math.PI / 2, 0.045 * fade, len);
        lastBurst = effect;
        burstCount += 1;
      }
    }

    for (const [style, pool] of this.pools) {
      hideFrom(pool, this.used.get(style) ?? 0);
    }

    if (lastFlash) {
      this.flashColor.set(lastFlash.edgeColor[0], lastFlash.edgeColor[1], lastFlash.edgeColor[2]);
      paintColor(this.flash, this.flashColor);
    }
    if (lastRing) {
      this.ringColor.set(lastRing.edgeColor[0], lastRing.edgeColor[1], lastRing.edgeColor[2]);
      paintColor(this.ring, this.ringColor);
    }
    if (lastBurst) {
      this.burstColor.set(lastBurst.coreColor[0], lastBurst.coreColor[1], lastBurst.coreColor[2]);
      paintColor(this.burst, this.burstColor);
    }

    this.flash.thinInstanceCount = flashCount;
    this.flash.thinInstanceBufferUpdated("matrix");
    this.ring.thinInstanceCount = ringCount;
    this.ring.thinInstanceBufferUpdated("matrix");
    this.burst.thinInstanceCount = burstCount;
    this.burst.thinInstanceBufferUpdated("matrix");

    if (this.sparked.size > 64) {
      this.sparked.clear();
    }
  }

  private ensurePool(style: FlameStyle): FlameSlot[] {
    let pool = this.pools.get(style);
    if (pool) {
      return pool;
    }
    pool = [];
    for (let i = 0; i < FLAME_POOL; i += 1) {
      pool.push(makeFlameSlot(this.scene, style, i));
    }
    this.pools.set(style, pool);
    return pool;
  }

  private maybeSpark(
    slot: number,
    born: number,
    effect: BirthEffectFamily,
    x: number,
    y: number,
  ): void {
    if (!effect.embers) {
      return;
    }
    const key = `${slot}:${born.toFixed(4)}`;
    if (this.sparked.has(key)) {
      return;
    }
    this.sparked.add(key);
    this.embers.burst(x, y, effect.coreColor, effect.edgeColor, effect.kind === "blaze" ? 7 : 5);
  }

  private placeFlame(
    slot: FlameSlot,
    effect: BirthEffectFamily,
    age: number,
    x: number,
    y: number,
    angle: number,
    fade: number,
  ): void {
    this.coolInk.set(effect.coreColor[0], effect.coreColor[1], effect.coreColor[2]);
    this.midInk.set(effect.midColor[0], effect.midColor[1], effect.midColor[2]);
    this.hotInk.set(effect.edgeColor[0], effect.edgeColor[1], effect.edgeColor[2]);
    setFlameColors(slot.material, this.coolInk, this.midInk, this.hotInk);
    setFlameAge(slot.material, age, effect.duration, effect.intensity);

    const kind = effect.kind;
    const upright = kind === "fire" || kind === "blaze" || kind === "streak" || kind === "fan";
    const tall =
      kind === "streak" ? effect.scale * 1.7 : kind === "fan" ? effect.scale * 1.45 : effect.scale * 1.35;
    const wide =
      kind === "streak" ? effect.scale * 0.85 : kind === "rays" || kind === "caustic" || kind === "nova"
        ? effect.scale * 1.25
        : effect.scale * 1.05;

    slot.mesh.position.set(x, y, 0.08);
    slot.mesh.rotation.z = upright ? -angle : 0;
    slot.mesh.scaling.set(wide, tall, 1);
    slot.mesh.isVisible = true;

    // Halo chico: el patrón ya lleva la luz; evita el disco enorme delante.
    const showHalo = kind === "fire" || kind === "blaze" || kind === "streak";
    if (showHalo) {
      const span = effect.scale * 0.75 * (0.85 + 0.25 * fade);
      this.haloInk.set(effect.edgeColor[0], effect.edgeColor[1], effect.edgeColor[2]);
      slot.haloMat.setColor3("color", this.haloInk);
      slot.halo.position.set(x, y, 0.12);
      slot.halo.scaling.set(span, span, 1);
      slot.halo.isVisible = true;
    } else {
      slot.halo.isVisible = false;
    }
  }

  private write(
    data: Float32Array,
    index: number,
    x: number,
    y: number,
    z: number,
    angle: number,
    width: number,
    height: number,
  ): void {
    this.scale.set(width, height, 0.08);
    Quaternion.RotationAxisToRef(AXIS_Z, -angle, this.rotation);
    this.place.set(x, y, z);
    Matrix.ComposeToRef(this.scale, this.rotation, this.place, this.scratch);
    this.scratch.copyToArray(data, index * 16);
  }
}

function makeFlameSlot(scene: Scene, style: FlameStyle, index: number): FlameSlot {
  const cool = new Color3(0.8, 0.15, 0.02);
  const mid = new Color3(1, 0.45, 0.08);
  const hot = new Color3(1, 0.9, 0.3);
  const material = createFlameMaterial(`shotBirth_${style}Mat_${index}`, scene, style, cool, mid, hot);
  const mesh = MeshBuilder.CreatePlane(
    `shotBirth_${style}_${index}`,
    { size: 2.6, sideOrientation: Mesh.DOUBLESIDE },
    scene,
  );
  mesh.material = material;
  mesh.isPickable = false;
  mesh.isVisible = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.position.z = 0.08;

  const haloMat = createLocalSoftGlowMaterial(`shotBirth_${style}HaloMat_${index}`, scene, hot);
  const halo = MeshBuilder.CreatePlane(
    `shotBirth_${style}Halo_${index}`,
    { size: 2.2, sideOrientation: Mesh.DOUBLESIDE },
    scene,
  );
  halo.material = haloMat;
  halo.isPickable = false;
  halo.isVisible = false;
  halo.alwaysSelectAsActiveMesh = true;
  halo.position.z = 0.12;
  return { mesh, material, halo, haloMat };
}

function hideAll(slots: FlameSlot[]): void {
  hideFrom(slots, 0);
}

function hideFrom(slots: FlameSlot[], start: number): void {
  for (let i = start; i < slots.length; i += 1) {
    const slot = slots[i]!;
    slot.mesh.isVisible = false;
    slot.halo.isVisible = false;
  }
}

function makePlane(
  scene: Scene,
  name: string,
  data: Float32Array,
  color: Color3,
  kind: "flash" | "ring",
): Mesh {
  const mesh = MeshBuilder.CreatePlane(name, { size: 1, sideOrientation: Mesh.DOUBLESIDE }, scene);
  mesh.material =
    kind === "ring"
      ? createRingGlowMaterial(`${name}Mat`, scene, color)
      : createSoftGlowMaterial(`${name}Mat`, scene, color);
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.position.z = 78;
  mesh.thinInstanceSetBuffer("matrix", data, 16, false);
  mesh.thinInstanceCount = 0;
  return mesh;
}

function makeBox(scene: Scene, name: string, data: Float32Array, color: Color3): Mesh {
  const mesh = MeshBuilder.CreateBox(name, { width: 1, height: 1, depth: 1 }, scene);
  mesh.material = createUnlitColorMaterial(`${name}Mat`, scene, color, true);
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.position.z = 78;
  mesh.thinInstanceSetBuffer("matrix", data, 16, false);
  mesh.thinInstanceCount = 0;
  return mesh;
}

function paintColor(mesh: Mesh, color: Color3): void {
  const material = mesh.material;
  if (material && "setColor3" in material) {
    (material as ShaderMaterial).setColor3("color", color);
  }
}
