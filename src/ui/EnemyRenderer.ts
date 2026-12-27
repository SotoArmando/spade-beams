/** Escuela: UI. */
import { Matrix } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import type { Scene } from "@babylonjs/core/scene";
import type { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { GAME_CONFIG } from "../estado/gameConfig";
import { clipFrame, type SpriteAtlas, type SpriteClip } from "../rutinas/spriteAtlas";
import { createSpriteMaterial, setSpriteFrame } from "./spriteMaterial";
import { spriteWorldMatrix } from "./spritePose";
import type { PathDef } from "../tipos/level";
import { readStoredBindings } from "../estado/bindings";
import type { PathSystem } from "../estado/PathSystem";

type DrawnTrain = {
  isActive: boolean;
  pathId: string;
  count: number;
  hp: Uint8Array;
  pathLoop: boolean;
  tintR: number;
  tintG: number;
  tintB: number;
  slotProgressAt(index: number, alpha: number): number;
};

export type PathSample = (path: PathDef, progress: number) => { x: number; y: number };

/**
 * Un mesh, N thin instances. Compacta solo eslabones vivos cada frame.
 * UV del atlas es uniforme: el idle va a coro.
 */
export class EnemyRenderer {
  private readonly mesh: Mesh;
  private readonly material: ShaderMaterial;
  private readonly idle: SpriteClip;
  private readonly matrixData: Float32Array;
  private readonly colorData: Float32Array;
  private readonly scratch = Matrix.Identity();
  private readonly face: Matrix;
  private animTime = 0;

  constructor(
    scene: Scene,
    atlas: SpriteAtlas,
    private readonly sample: PathSample,
  ) {
    const max = GAME_CONFIG.enemy.maxInstances;
    const bind = readStoredBindings().enemy;
    this.idle = atlas.clipOrFirst(bind.clipId);
    this.face = spriteWorldMatrix(bind.rotation, bind.scalePercent / 100);
    this.matrixData = new Float32Array(max * 16);
    this.colorData = new Float32Array(max * 3);
    this.colorData.fill(1);
    this.mesh = MeshBuilder.CreatePlane(
      "enemyProto",
      {
        size: GAME_CONFIG.enemy.spriteSize,
        sideOrientation: Mesh.DOUBLESIDE,
      },
      scene,
    );
    this.material = createSpriteMaterial("enemyInstMat", scene, atlas.texture, true);
    this.mesh.material = this.material;
    setSpriteFrame(this.material, clipFrame(this.idle, 0));
    this.mesh.isPickable = false;
    this.mesh.alwaysSelectAsActiveMesh = true;
    this.mesh.position.z = 80;
    this.mesh.thinInstanceSetBuffer("matrix", this.matrixData, 16, false);
    this.mesh.thinInstanceSetBuffer("instColor", this.colorData, 3, false);
    this.mesh.thinInstanceCount = 0;
  }

  advance(dt: number): void {
    this.animTime += dt;
  }

  sync(trains: { items: readonly DrawnTrain[] }, paths: PathSystem, alpha = 1): void {
    setSpriteFrame(this.material, clipFrame(this.idle, this.animTime));
    const max = GAME_CONFIG.enemy.maxInstances;
    let count = 0;
    for (const train of trains.items) {
      if (!train.isActive) {
        continue;
      }
      const path = paths.get(train.pathId);
      if (!path) {
        continue;
      }
      for (let i = 0; i < train.count; i += 1) {
        if (train.hp[i] === 0) {
          continue;
        }
        const t = train.slotProgressAt(i, alpha);
        if (!train.pathLoop && (t < 0 || t >= 1)) {
          continue;
        }
        if (count >= max) {
          break;
        }
        const pos = this.sample(path, t);
        this.scratch.copyFrom(this.face);
        this.scratch.setTranslationFromFloats(pos.x, pos.y, 0);
        this.scratch.copyToArray(this.matrixData, count * 16);
        const c = count * 3;
        this.colorData[c] = train.tintR;
        this.colorData[c + 1] = train.tintG;
        this.colorData[c + 2] = train.tintB;
        count += 1;
      }
      if (count >= max) {
        break;
      }
    }
    this.mesh.thinInstanceCount = count;
    this.mesh.thinInstanceBufferUpdated("matrix");
    this.mesh.thinInstanceBufferUpdated("instColor");
  }

  hide(): void {
    this.mesh.thinInstanceCount = 0;
  }
}
