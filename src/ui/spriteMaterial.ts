/** Escuela: UI. */
import { Constants } from "@babylonjs/core/Engines/constants";
import { Material } from "@babylonjs/core/Materials/material";
import { Vector4 } from "@babylonjs/core/Maths/math.vector";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import type { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { Scene } from "@babylonjs/core/scene";
import type { UvRect } from "../rutinas/spriteAtlas";

const VERTEX = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 worldViewProjection;
uniform vec4 uvRect;
varying vec2 vUV;

void main(void) {
  vUV = mix(uvRect.xy, uvRect.zw, uv);
  gl_Position = worldViewProjection * vec4(position, 1.0);
}
`;

const VERTEX_INSTANCED = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec4 world0;
attribute vec4 world1;
attribute vec4 world2;
attribute vec4 world3;
attribute vec3 instColor;
uniform mat4 viewProjection;
uniform vec4 uvRect;
varying vec2 vUV;
varying vec3 vColor;

void main(void) {
  vUV = mix(uvRect.xy, uvRect.zw, uv);
  vColor = instColor;
  mat4 world = mat4(world0, world1, world2, world3);
  gl_Position = viewProjection * world * vec4(position, 1.0);
}
`;

const FRAGMENT = `
precision highp float;
uniform sampler2D atlas;
varying vec2 vUV;

void main(void) {
  vec4 texel = texture2D(atlas, vUV);
  if (texel.a < 0.08) {
    discard;
  }
  gl_FragColor = texel;
}
`;

const FRAGMENT_INSTANCED = `
precision highp float;
uniform sampler2D atlas;
varying vec2 vUV;
varying vec3 vColor;

void main(void) {
  vec4 texel = texture2D(atlas, vUV);
  if (texel.a < 0.08) {
    discard;
  }
  gl_FragColor = vec4(texel.rgb * vColor, texel.a);
}
`;

export function createSpriteMaterial(
  name: string,
  scene: Scene,
  atlas: Texture,
  instanced = false,
): ShaderMaterial {
  const material = new ShaderMaterial(
    name,
    scene,
    {
      vertexSource: instanced ? VERTEX_INSTANCED : VERTEX,
      fragmentSource: instanced ? FRAGMENT_INSTANCED : FRAGMENT,
    },
    {
      attributes: instanced
        ? ["position", "uv", "world0", "world1", "world2", "world3", "instColor"]
        : ["position", "uv"],
      uniforms: instanced
        ? ["viewProjection", "uvRect"]
        : ["worldViewProjection", "uvRect"],
      samplers: ["atlas"],
    },
  );
  material.setTexture("atlas", atlas);
  material.setVector4("uvRect", new Vector4(0, 0, 1, 1));
  material.backFaceCulling = false;
  // Alpha-test: el plano no rellena un cuadrado opaco (ni en GlowLayer).
  material.transparencyMode = Material.MATERIAL_ALPHATEST;
  material.alphaMode = Constants.ALPHA_DISABLE;
  material.needAlphaTesting = () => true;
  material.needAlphaBlending = () => false;
  return material;
}

const FRAMES = new WeakMap<ShaderMaterial, Vector4>();

export function setSpriteFrame(material: ShaderMaterial, rect: UvRect): void {
  let frame = FRAMES.get(material);
  if (!frame) {
    frame = new Vector4(rect.u0, rect.v0, rect.u1, rect.v1);
    FRAMES.set(material, frame);
  } else {
    frame.set(rect.u0, rect.v0, rect.u1, rect.v1);
  }
  material.setVector4("uvRect", frame);
}
