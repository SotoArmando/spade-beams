/** Escuela: UI. */
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import type { Scene } from "@babylonjs/core/scene";

/**
 * Color plano. La variante instanced usa world0..3 (thin instances)
 * sin #include de Babylon, que en Vite+Firefox parte el shader.
 */
const VERTEX = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;

void main(void) {
  gl_Position = worldViewProjection * vec4(position, 1.0);
}
`;

const VERTEX_INSTANCED = `
precision highp float;
attribute vec3 position;
attribute vec4 world0;
attribute vec4 world1;
attribute vec4 world2;
attribute vec4 world3;
uniform mat4 viewProjection;

void main(void) {
  mat4 world = mat4(world0, world1, world2, world3);
  gl_Position = viewProjection * world * vec4(position, 1.0);
}
`;

const VERTEX_INSTANCED_COLOR = `
precision highp float;
attribute vec3 position;
attribute vec4 world0;
attribute vec4 world1;
attribute vec4 world2;
attribute vec4 world3;
attribute vec3 instColor;
uniform mat4 viewProjection;
varying vec3 vColor;

void main(void) {
  mat4 world = mat4(world0, world1, world2, world3);
  vColor = instColor;
  gl_Position = viewProjection * world * vec4(position, 1.0);
}
`;

const FRAGMENT = `
precision highp float;
uniform vec3 color;

void main(void) {
  gl_FragColor = vec4(color, 1.0);
}
`;

const FRAGMENT_INSTANCED_COLOR = `
precision highp float;
varying vec3 vColor;

void main(void) {
  gl_FragColor = vec4(vColor, 1.0);
}
`;

export function createUnlitColorMaterial(
  name: string,
  scene: Scene,
  color: Color3,
  instanced = false,
  perInstanceColor = false,
): ShaderMaterial {
  const colored = instanced && perInstanceColor;
  const material = new ShaderMaterial(
    name,
    scene,
    {
      vertexSource: colored
        ? VERTEX_INSTANCED_COLOR
        : instanced
          ? VERTEX_INSTANCED
          : VERTEX,
      fragmentSource: colored ? FRAGMENT_INSTANCED_COLOR : FRAGMENT,
    },
    {
      attributes: colored
        ? ["position", "world0", "world1", "world2", "world3", "instColor"]
        : instanced
          ? ["position", "world0", "world1", "world2", "world3"]
          : ["position"],
      uniforms: colored
        ? ["viewProjection"]
        : instanced
          ? ["viewProjection", "color"]
          : ["worldViewProjection", "color"],
    },
  );
  if (!colored) {
    material.setColor3("color", color);
  }
  material.backFaceCulling = false;
  return material;
}
