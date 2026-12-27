/** Escuela: UI. */
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Constants } from "@babylonjs/core/Engines/constants";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import type { Scene } from "@babylonjs/core/scene";

/**
 * Un solo glow: centro blanco, contorno del tono de la bala.
 * El alfa muere antes del borde del quad para no verse el cuadrado.
 */

const VERTEX = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec4 world0;
attribute vec4 world1;
attribute vec4 world2;
attribute vec4 world3;
uniform mat4 viewProjection;
varying vec2 vUv;

void main(void) {
  mat4 world = mat4(world0, world1, world2, world3);
  vUv = uv;
  gl_Position = viewProjection * world * vec4(position, 1.0);
}
`;

const FRAGMENT = `
precision highp float;
varying vec2 vUv;
uniform vec3 edgeColor;

void main(void) {
  vec2 p = (vUv - vec2(0.5)) * 2.0;
  float r2 = dot(p, p);
  if (r2 > 0.95) {
    discard;
  }
  float core = exp(-r2 * 9.0);
  float rim = exp(-r2 * 2.4) - core * 0.5;
  rim = max(rim, 0.0);
  float alpha = core * 1.2 + rim * 0.95;
  vec3 color = edgeColor * rim + vec3(1.0) * core;
  gl_FragColor = vec4(color, alpha);
}
`;

export function createAuraShellMaterial(name: string, scene: Scene): ShaderMaterial {
  const material = new ShaderMaterial(
    name,
    scene,
    { vertexSource: VERTEX, fragmentSource: FRAGMENT },
    {
      attributes: ["position", "uv", "world0", "world1", "world2", "world3"],
      uniforms: ["viewProjection", "edgeColor"],
    },
  );
  material.setColor3("edgeColor", new Color3(1, 0.8, 0.2));
  material.alphaMode = Constants.ALPHA_ADD;
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  return material;
}
