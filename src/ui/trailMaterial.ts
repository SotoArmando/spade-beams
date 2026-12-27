/** Escuela: UI. */
import { Constants } from "@babylonjs/core/Engines/constants";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import type { Scene } from "@babylonjs/core/scene";

/**
 * Quads instanciados, sin #include de Babylon.
 * ALPHA_ADD es SRC_ALPHA * SRC + DEST: el alfa del fragmento decide cuánto se suma.
 */

const VERTEX = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec4 world0;
attribute vec4 world1;
attribute vec4 world2;
attribute vec4 world3;
attribute vec3 instColor;
uniform mat4 viewProjection;
varying vec2 vUv;
varying vec3 vColor;

void main(void) {
  mat4 world = mat4(world0, world1, world2, world3);
  vUv = uv;
  vColor = instColor;
  gl_Position = viewProjection * world * vec4(position, 1.0);
}
`;

const RIBBON = `
precision highp float;
varying vec2 vUv;
varying vec3 vColor;
uniform float coreFrac;

void main(void) {
  float side = abs(vUv.x - 0.5) * 2.0;
  float alpha = 1.0 - smoothstep(coreFrac, 1.0, side);
  float heat = 1.0 - smoothstep(0.0, max(coreFrac, 0.001), side);
  vec3 hot = mix(vColor, vec3(1.0), heat * 0.65);
  gl_FragColor = vec4(hot, alpha);
}
`;

const FIRE = `
precision highp float;
varying vec2 vUv;
varying vec3 vColor;
uniform float time;

void main(void) {
  float sway = sin(vUv.y * 18.0 + time * 6.0) * 0.035;
  sway += sin(vUv.x * 11.0 - time * 4.0) * 0.02;
  vec2 uv = vUv + vec2(sway, sway * 0.35);
  float radius = length(uv - vec2(0.5)) * 2.0;
  float alpha = 1.0 - smoothstep(0.15, 1.0, radius);
  float hot = 1.0 - smoothstep(0.0, 0.45, radius);
  vec3 color = mix(vColor, vec3(1.0), hot * 0.35);
  gl_FragColor = vec4(color, alpha);
}
`;

const ATTRIBUTES = ["position", "uv", "world0", "world1", "world2", "world3", "instColor"];

export function createTrailRibbonMaterial(name: string, scene: Scene): ShaderMaterial {
  const material = new ShaderMaterial(
    name,
    scene,
    { vertexSource: VERTEX, fragmentSource: RIBBON },
    { attributes: ATTRIBUTES, uniforms: ["viewProjection", "coreFrac"] },
  );
  material.setFloat("coreFrac", 0.35);
  finish(material);
  return material;
}

export function createTrailFireMaterial(name: string, scene: Scene): ShaderMaterial {
  const material = new ShaderMaterial(
    name,
    scene,
    { vertexSource: VERTEX, fragmentSource: FIRE },
    { attributes: ATTRIBUTES, uniforms: ["viewProjection", "time"] },
  );
  material.setFloat("time", 0);
  finish(material);
  return material;
}

const MESH_VERTEX = `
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

const NOISE = `
float trailHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float trailNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = trailHash(i);
  float b = trailHash(i + vec2(1.0, 0.0));
  float c = trailHash(i + vec2(0.0, 1.0));
  float d = trailHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float trailFbm(vec2 p) {
  float value = 0.0;
  float weight = 0.5;
  for (int i = 0; i < 4; i++) {
    value += weight * trailNoise(p);
    p = p * 2.02 + vec2(1.7, 9.2);
    weight *= 0.5;
  }
  return value;
}
`;

const MESH_ION = `
precision highp float;
varying vec2 vUv;
uniform vec3 coreColor;
uniform vec3 edgeColor;
uniform float head;
uniform float fade;
uniform float time;
uniform float fire;
${NOISE}

void main(void) {
  float along = 1.0 - clamp(vUv.y, 0.0, 1.0);
  float flame = clamp((fire - 1.0) / 7.0, 0.0, 1.0);
  vec2 drift = vec2(vUv.x * 4.0, along * 5.0 - time * (0.8 + flame * 1.4));
  float n1 = trailFbm(drift);
  float tongue = smoothstep(0.32, 0.78, trailFbm(drift + vec2(n1, n1) * 1.3));
  float alpha = (1.0 - clamp(along * fade, 0.0, 1.0)) * mix(1.0, tongue, flame);
  vec3 color = mix(coreColor, edgeColor, along);
  float hot = (1.0 - smoothstep(0.0, 0.18, along)) * clamp(head, 0.0, 1.0);
  color = mix(color, vec3(1.0), hot);
  vec3 burned = mix(edgeColor, vec3(1.0), tongue);
  color = mix(color, mix(color, burned, 0.85), flame * (1.0 - along * 0.5));
  gl_FragColor = vec4(color, alpha);
}
`;

const COMA = `
precision highp float;
varying vec2 vUv;
uniform vec3 color;
uniform float time;
uniform float fire;
${NOISE}

void main(void) {
  float radius = length(vUv - vec2(0.5)) * 2.0;
  float flame = clamp((fire - 1.0) / 7.0, 0.0, 1.0);
  float n = trailFbm(vUv * 6.0 + vec2(time * 0.9, -time * 1.3));
  float wobble = (n - 0.5) * 0.55 * flame;
  float alpha = 1.0 - smoothstep(0.05, 1.0, radius + wobble);
  float white = mix(1.0 - radius, clamp(1.0 - smoothstep(0.0, 0.4, radius) + wobble, 0.0, 1.0), flame);
  vec3 body = mix(color, vec3(1.0), white);
  body *= mix(1.0, 0.75 + n * 0.5, flame);
  gl_FragColor = vec4(body, alpha);
}
`;

/** Tubo. v=1 es la cabeza que escribe TrailMesh. Fuego 0 y 1 dejan el gas liso. */
export function createTrailMeshMaterial(name: string, scene: Scene): ShaderMaterial {
  const material = new ShaderMaterial(
    name,
    scene,
    { vertexSource: MESH_VERTEX, fragmentSource: MESH_ION },
    {
      attributes: ["position", "uv"],
      uniforms: ["worldViewProjection", "coreColor", "edgeColor", "head", "fade", "time", "fire"],
    },
  );
  material.setFloat("head", 0);
  material.setFloat("fade", 0);
  material.setFloat("time", 0);
  material.setFloat("fire", 0);
  finish(material);
  return material;
}

/** Disco de la coma. Con fuego se rompe el borde y parpadea. */
export function createComaMaterial(name: string, scene: Scene): ShaderMaterial {
  const material = new ShaderMaterial(
    name,
    scene,
    { vertexSource: MESH_VERTEX, fragmentSource: COMA },
    { attributes: ["position", "uv"], uniforms: ["worldViewProjection", "color", "time", "fire"] },
  );
  material.setFloat("time", 0);
  material.setFloat("fire", 0);
  finish(material);
  return material;
}

function finish(material: ShaderMaterial): void {
  material.alphaMode = Constants.ALPHA_ADD;
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
}
