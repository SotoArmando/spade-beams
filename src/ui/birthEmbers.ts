/** Escuela: UI. */
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Constants } from "@babylonjs/core/Engines/constants";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { ParticleSystem } from "@babylonjs/core/Particles/particleSystem";
import type { Scene } from "@babylonjs/core/scene";

/**
 * Chispas aditivas cortas (con tope para no saturar el frame).
 */
export class BirthEmbers {
  private readonly system: ParticleSystem;
  private readonly origin = new Vector3();
  private readonly colorA = new Color4(1, 0.85, 0.35, 1);
  private readonly colorB = new Color4(1, 0.35, 0.05, 0);
  private lastBurstMs = 0;

  constructor(scene: Scene) {
    const texture = softDot(scene);
    this.system = new ParticleSystem("shotBirthEmbers", 48, scene);
    this.system.particleTexture = texture;
    this.system.emitter = this.origin;
    this.system.createPointEmitter(new Vector3(-0.25, 0.15, 0), new Vector3(0.25, 0.9, 0));
    this.system.emitRate = 0;
    this.system.manualEmitCount = 0;
    this.system.minLifeTime = 0.06;
    this.system.maxLifeTime = 0.2;
    this.system.minSize = 0.03;
    this.system.maxSize = 0.09;
    this.system.minEmitPower = 1;
    this.system.maxEmitPower = 2.6;
    this.system.updateSpeed = 1 / 60;
    this.system.gravity = new Vector3(0, 1.8, 0);
    this.system.blendMode = ParticleSystem.BLENDMODE_ADD;
    this.system.color1 = this.colorA;
    this.system.color2 = this.colorB;
    this.system.colorDead = new Color4(0, 0, 0, 0);
    this.system.start();
  }

  burst(
    x: number,
    y: number,
    cool: readonly [number, number, number],
    hot: readonly [number, number, number],
    count = 8,
  ): void {
    const now = performance.now();
    // Máx. 1 ráfaga cada 70 ms (el lab dispara en ráfaga continua).
    if (now - this.lastBurstMs < 70) {
      return;
    }
    this.lastBurstMs = now;
    this.origin.set(x, y, 0.09);
    this.colorA.set(hot[0], hot[1], hot[2], 1);
    this.colorB.set(cool[0], cool[1], cool[2], 0);
    this.system.color1 = this.colorA;
    this.system.color2 = this.colorB;
    this.system.manualEmitCount = Math.max(3, Math.min(8, count));
  }

  clear(): void {
    this.system.manualEmitCount = 0;
    this.system.reset();
  }

  dispose(): void {
    this.system.dispose();
  }
}

function softDot(scene: Scene): DynamicTexture {
  const size = 16;
  const tex = new DynamicTexture("birthEmberDot", { width: size, height: size }, scene, false);
  tex.hasAlpha = true;
  const ctx = tex.getContext();
  const g = ctx.createRadialGradient(size / 2, size / 2, 0.5, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.4, "rgba(255,220,120,0.65)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  tex.update(true);
  tex.wrapU = Constants.TEXTURE_CLAMP_ADDRESSMODE;
  tex.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE;
  return tex;
}
