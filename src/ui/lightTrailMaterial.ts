/** Escuela: UI. */
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Constants } from "@babylonjs/core/Engines/constants";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import type { Scene } from "@babylonjs/core/scene";

/**
 * Material aditivo para la cinta ya deformada en CPU.
 * Centro más blanco; bordes del tono de la bala.
 */

const VERTEX = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 worldViewProjection;
varying vec2 vUv;

void main(void) {
  vUv = uv;
  gl_Position = worldViewProjection * vec4(position, 1.0);
}
`;

const FRAGMENT = `
precision highp float;
varying vec2 vUv;
uniform vec3 coreColor;
uniform vec3 edgeColor;

void main(void) {
  float along = vUv.y;
  float side = abs(vUv.x - 0.5) * 2.0;
  float edge = 1.0 - smoothstep(0.05, 1.0, side);
  float head = smoothstep(0.55, 1.0, along);
  float body = smoothstep(0.0, 0.12, along);
  float alpha = edge * body * (0.45 + head * 1.1);
  vec3 color = mix(edgeColor, coreColor, 0.35 + head * 0.65);
  color = mix(color, vec3(1.0), head * 0.85);
  if (alpha < 0.02) {
    discard;
  }
  gl_FragColor = vec4(color, min(alpha * 1.6, 2.0));
}
`;

export function createLightTrailMaterial(name: string, scene: Scene): ShaderMaterial {
  const material = new ShaderMaterial(
    name,
    scene,
    { vertexSource: VERTEX, fragmentSource: FRAGMENT },
    {
      attributes: ["position", "uv"],
      uniforms: ["worldViewProjection", "coreColor", "edgeColor"],
    },
  );
  material.setColor3("coreColor", new Color3(1, 1, 1));
  material.setColor3("edgeColor", new Color3(0.2, 0.85, 1));
  material.alphaMode = Constants.ALPHA_ADD;
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  return material;
}
