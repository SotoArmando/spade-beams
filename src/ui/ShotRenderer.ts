/** Escuela: UI. */
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import type { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import type { Scene } from "@babylonjs/core/scene";
import type { ShotLayer } from "../estado/shotLoadout";
import { trailHaloSize } from "../estado/trailFamily";
import { clipFrame, type SpriteAtlas, type SpriteClip } from "../rutinas/spriteAtlas";
import { createSoftGlowMaterial } from "./softGlowMaterial";
import { createSpriteMaterial, setSpriteFrame } from "./spriteMaterial";
import { createUnlitColorMaterial } from "./unlitMaterial";

const AXIS_Z = new Vector3(0, 0, 1);

export type ShotView = {
  slotCount: number;
  alive: Uint8Array;
  layerAt(index: number): ShotLayer;
  visual(index: number, alpha: number): { x: number; y: number; angle: number };
  visualSize?(index: number): { width: number; height: number };
};

type ClipMesh = {
  mesh: Mesh;
  material: ShaderMaterial;
  data: Float32Array;
  count: number;
};

/**
 * Dibuja el tren agrupando por estilo de capa (clip, glow, color).
 * Cada clipId tiene su propia malla para no pelear el uvRect.
 */
export class ShotRenderer {
  private readonly scene: Scene;
  private readonly slots: number;
  private readonly core: Mesh;
  private readonly glow: Mesh;
  private readonly sparks: Mesh;
  private readonly coreData: Float32Array;
  private readonly glowData: Float32Array;
  private readonly sparkData: Float32Array;
  private readonly coreColor = new Color3(1, 1, 1);
  private readonly glowColor = new Color3(1, 0.8, 0.2);
  private readonly scale = new Vector3(1, 1, 0.08);
  private readonly rotation = Quaternion.Identity();
  private readonly place = new Vector3();
  private readonly scratch = Matrix.Identity();
  private readonly face = Matrix.RotationY(Math.PI);
  private readonly spinM = Matrix.Identity();
  private readonly scaled = Matrix.Identity();
  private readonly posed = Matrix.Identity();
  private readonly atlases: SpriteAtlas[] = [];
  private readonly clipMeshes = new Map<string, ClipMesh>();

  constructor(
    scene: Scene,
    slots: number,
    atlas: SpriteAtlas | null = null,
    projectiles: SpriteAtlas | null = null,
  ) {
    this.scene = scene;
    this.slots = slots;
    this.coreData = new Float32Array(slots * 16);
    this.glowData = new Float32Array(slots * 16);
    this.sparkData = new Float32Array(slots * 4 * 16);
    this.core = makeRibbon(scene, "shotCore", this.coreData, this.coreColor);
    this.glow = makeSoftGlow(scene, "shotGlow", this.glowData, this.glowColor);
    this.sparks = makeRibbon(scene, "shotSparks", this.sparkData, this.glowColor);
    if (atlas) {
      this.atlases.push(atlas);
    }
    if (projectiles) {
      this.atlases.push(projectiles);
    }
  }

  sync(train: ShotView, alpha = 1, time = 0): void {
    const max = train.slotCount;
    for (const clipMesh of this.clipMeshes.values()) {
      clipMesh.count = 0;
    }

    let coreCount = 0;
    let glowCount = 0;
    let sparkCount = 0;
    let lastCore: readonly [number, number, number] | null = null;
    let lastGlow: readonly [number, number, number] | null = null;

    for (let i = 0; i < max; i += 1) {
      if (train.alive[i] === 0) {
        continue;
      }
      const layer = train.layerAt(i);
      const pose = train.visual(i, alpha);
      const { x, y, angle } = pose;
      const sized = train.visualSize?.(i) ?? { width: layer.width, height: layer.height };
      const hit = this.resolveClip(layer.clipId);
      let bodyW = sized.width;
      let bodyH = sized.height;

      if (hit) {
        const fitted = fitSprite(sized.width, sized.height, hit.clip.aspect, layer.keepAspect);
        bodyW = fitted.width;
        bodyH = fitted.height;
        const drawn = this.ensureClipMesh(hit.clip, hit.atlas);
        setSpriteFrame(drawn.material, clipFrame(hit.clip, time));
        this.writeSprite(drawn.data, drawn.count, x, y, -0.05, angle, bodyW, bodyH, layer.turn);
        drawn.count += 1;
      } else {
        this.write(this.coreData, coreCount, x, y, 0, angle, bodyW, bodyH);
        lastCore = layer.coreColor;
        coreCount += 1;
      }

      const glowScale = layer.glow > 0 ? layer.glow : 0;
      if (glowScale > 0) {
        const span = trailHaloSize(Math.max(bodyW, bodyH), glowScale);
        this.write(this.glowData, glowCount, x, y, 0.15, angle, span, span);
        lastGlow = layer.glowColor;
        glowCount += 1;
      }

      const sparks = Math.max(0, Math.min(4, Math.round(layer.sparks)));
      for (let s = 0; s < sparks; s += 1) {
        const along = ((time * 7 + i * 0.17 + s * 0.41) % 1) - 0.5;
        const lateral = Math.sin(time * 16 + i * 1.3 + s * 2.2) * layer.width * (2.2 + glowScale);
        const dirX = Math.sin(angle);
        const dirY = Math.cos(angle);
        this.write(
          this.sparkData,
          sparkCount,
          x + dirX * along * layer.height * 0.85 - dirY * lateral,
          y + dirY * along * layer.height * 0.85 + dirX * lateral,
          -0.05,
          angle * 0.2 + s,
          0.035,
          0.035,
        );
        lastGlow = layer.glowColor;
        sparkCount += 1;
      }
    }

    if (lastCore) {
      this.coreColor.set(lastCore[0], lastCore[1], lastCore[2]);
      paintColor(this.core, this.coreColor);
    }
    if (lastGlow) {
      this.glowColor.set(lastGlow[0], lastGlow[1], lastGlow[2]);
      paintColor(this.glow, this.glowColor);
      paintColor(this.sparks, this.glowColor);
    }

    this.core.thinInstanceCount = coreCount;
    this.core.thinInstanceBufferUpdated("matrix");
    this.glow.thinInstanceCount = glowCount;
    this.glow.thinInstanceBufferUpdated("matrix");
    this.sparks.thinInstanceCount = sparkCount;
    this.sparks.thinInstanceBufferUpdated("matrix");
    for (const drawn of this.clipMeshes.values()) {
      drawn.mesh.thinInstanceCount = drawn.count;
      drawn.mesh.thinInstanceBufferUpdated("matrix");
    }
  }

  private resolveClip(id: string): { clip: SpriteClip; atlas: SpriteAtlas } | null {
    if (!id) {
      return null;
    }
    for (const atlas of this.atlases) {
      const clip = atlas.clips().find((item) => item.id === id);
      if (clip) {
        return { clip, atlas };
      }
    }
    return null;
  }

  private ensureClipMesh(clip: SpriteClip, atlas: SpriteAtlas): ClipMesh {
    let found = this.clipMeshes.get(clip.id);
    if (found) {
      return found;
    }
    const data = new Float32Array(this.slots * 16);
    const mesh = MeshBuilder.CreatePlane(
      `shotClip_${clip.id}`,
      { size: 1, sideOrientation: Mesh.DOUBLESIDE },
      this.scene,
    );
    const material = createSpriteMaterial(`shotClipMat_${clip.id}`, this.scene, atlas.texture, true);
    const colors = new Float32Array(this.slots * 3);
    colors.fill(1);
    mesh.material = material;
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.position.z = 80;
    mesh.thinInstanceSetBuffer("matrix", data, 16, false);
    mesh.thinInstanceSetBuffer("instColor", colors, 3, false);
    mesh.thinInstanceCount = 0;
    found = { mesh, material, data, count: 0 };
    this.clipMeshes.set(clip.id, found);
    return found;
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

  private writeSprite(
    data: Float32Array,
    index: number,
    x: number,
    y: number,
    z: number,
    angle: number,
    width: number,
    height: number,
    turn: number,
  ): void {
    Matrix.ScalingToRef(width, height, 1, this.scaled);
    Matrix.RotationZToRef(-angle + (turn * Math.PI) / 180, this.spinM);
    this.spinM.multiplyToRef(this.scaled, this.posed);
    this.face.multiplyToRef(this.posed, this.scratch);
    this.scratch.setTranslationFromFloats(x, y, z);
    this.scratch.copyToArray(data, index * 16);
  }
}

function fitSprite(
  width: number,
  height: number,
  aspect: number,
  keepAspect: boolean,
): { width: number; height: number } {
  if (!keepAspect) {
    return { width, height };
  }
  const ratio = aspect > 0 ? aspect : 1;
  const long = Math.max(width, height);
  if (ratio >= 1) {
    return { width: long, height: long / ratio };
  }
  return { width: long * ratio, height: long };
}

function makeRibbon(scene: Scene, name: string, data: Float32Array, color: Color3): Mesh {
  const mesh = MeshBuilder.CreateBox(name, { width: 1, height: 1, depth: 1 }, scene);
  mesh.material = createUnlitColorMaterial(`${name}Mat`, scene, color, true);
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.position.z = 80;
  mesh.thinInstanceSetBuffer("matrix", data, 16, false);
  mesh.thinInstanceCount = 0;
  return mesh;
}

function makeSoftGlow(scene: Scene, name: string, data: Float32Array, color: Color3): Mesh {
  const mesh = MeshBuilder.CreatePlane(name, { size: 1, sideOrientation: Mesh.DOUBLESIDE }, scene);
  mesh.material = createSoftGlowMaterial(`${name}Mat`, scene, color);
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.position.z = 82;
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
