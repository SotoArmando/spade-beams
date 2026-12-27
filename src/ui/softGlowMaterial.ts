/** Escuela: UI. */
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Constants } from "@babylonjs/core/Engines/constants";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import type { Scene } from "@babylonjs/core/scene";

/** Halo suave del resplandor del disparo. Sin borde de cuadrado. */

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
uniform vec3 color;

void main(void) {
  vec2 p = (vUv - vec2(0.5)) * 2.0;
  float r2 = dot(p, p);
  // Fade suave hasta el borde (sin corte duro que se vea como clip).
  float edge = 1.0 - smoothstep(0.75, 1.15, r2);
  if (edge < 0.01) {
    discard;
  }
  float core = exp(-r2 * 7.0);
  float glow = exp(-r2 * 2.0);
  float alpha = (core * 0.4 + glow * 0.75) * edge;
  vec3 hot = mix(color, vec3(1.0), core * 0.7);
  gl_FragColor = vec4(hot, alpha);
}
`;

const VERTEX_LOCAL = `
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

export function createSoftGlowMaterial(name: string, scene: Scene, color: Color3): ShaderMaterial {
  const material = new ShaderMaterial(
    name,
    scene,
    { vertexSource: VERTEX, fragmentSource: FRAGMENT },
    {
      attributes: ["position", "uv", "world0", "world1", "world2", "world3"],
      uniforms: ["viewProjection", "color"],
    },
  );
  return finishGlow(material, color);
}

const RING_FRAGMENT = `
precision highp float;
varying vec2 vUv;
uniform vec3 color;

void main(void) {
  vec2 p = (vUv - vec2(0.5)) * 2.0;
  float r = length(p);
  if (r > 1.0 || r < 0.35) {
    discard;
  }
  float band = smoothstep(0.35, 0.55, r) * (1.0 - smoothstep(0.82, 1.0, r));
  float hot = smoothstep(0.5, 0.72, r) * (1.0 - smoothstep(0.72, 0.9, r));
  vec3 tint = mix(color, vec3(1.0), hot * 0.55);
  gl_FragColor = vec4(tint, band * 0.95);
}
`;

/** Anillo suave expansivo (thin instances). */
export function createRingGlowMaterial(name: string, scene: Scene, color: Color3): ShaderMaterial {
  const material = new ShaderMaterial(
    name,
    scene,
    { vertexSource: VERTEX, fragmentSource: RING_FRAGMENT },
    {
      attributes: ["position", "uv", "world0", "world1", "world2", "world3"],
      uniforms: ["viewProjection", "color"],
    },
  );
  return finishGlow(material, color);
}

/** Mismo halo, sin thin instances (cabeza de estela / un solo proyectil). */
export function createLocalSoftGlowMaterial(name: string, scene: Scene, color: Color3): ShaderMaterial {
  const material = new ShaderMaterial(
    name,
    scene,
    { vertexSource: VERTEX_LOCAL, fragmentSource: FRAGMENT },
    {
      attributes: ["position", "uv"],
      uniforms: ["worldViewProjection", "color"],
    },
  );
  return finishGlow(material, color);
}

function finishGlow(material: ShaderMaterial, color: Color3): ShaderMaterial {
  material.setColor3("color", color);
  material.alphaMode = Constants.ALPHA_ADD;
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  return material;
}
