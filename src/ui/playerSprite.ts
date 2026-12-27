/** Escuela: UI. */
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import type { Scene } from "@babylonjs/core/scene";
import type { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { GAME_CONFIG } from "../estado/gameConfig";
import { clipFrame, type SpriteAtlas, type SpriteClip } from "../rutinas/spriteAtlas";
import { createSpriteMaterial, setSpriteFrame } from "./spriteMaterial";
import { applySpriteOrientation } from "./spritePose";
import { readStoredBindings } from "../estado/bindings";

/** Escuela: UI. Dibuja la nave en una pose que Ejecución ya decidió. */
export class PlayerSprite {
  readonly mesh: Mesh;
  private readonly idle: SpriteClip;
  private readonly material: ShaderMaterial;

  constructor(scene: Scene, atlas: SpriteAtlas) {
    const bind = readStoredBindings().player;
    this.idle = atlas.clipOrFirst(bind.clipId);
    this.mesh = MeshBuilder.CreatePlane(
      "player",
      {
        size: GAME_CONFIG.player.spriteSize,
        sideOrientation: Mesh.DOUBLESIDE,
      },
      scene,
    );
    this.mesh.isPickable = false;
    applySpriteOrientation(this.mesh, bind.rotation, bind.scalePercent / 100);
    this.material = createSpriteMaterial("playerMat", scene, atlas.texture);
    this.mesh.material = this.material;
    setSpriteFrame(this.material, clipFrame(this.idle, 0));
  }

  place(x: number, y: number): void {
    this.mesh.position.set(x, y, 0);
  }

  sync(x: number, y: number, animTime: number): void {
    this.mesh.position.set(x, y, 0);
    setSpriteFrame(this.material, clipFrame(this.idle, animTime));
  }

  setEnabled(on: boolean): void {
    this.mesh.setEnabled(on);
  }
}
