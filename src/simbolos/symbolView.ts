/** Escuela: Símbolos. */
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import { starOutline } from "../matematica/symbolShape";
import type { SymbolPiece, SymbolPoint } from "../tipos/symbol";

const INK = new Color3(1, 0.93, 0.72);
/** Grosor en el mundo. CreateLines de un píxel no se ve en este campo. */
const STROKE = 0.28;

const VERTEX = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;

void main(void) {
  gl_Position = worldViewProjection * vec4(position, 1.0);
}
`;

const FRAGMENT = `
precision highp float;
uniform vec3 color;

void main(void) {
  gl_FragColor = vec4(color, 1.0);
}
`;

/**
 * Dibuja las piezas que recibe. No elige el puntero ni decide qué se añade.
 * La tinta es un shader plano: StandardMaterial no se ve con el pipeline de Vite.
 */
export class SymbolView {
  private readonly root: TransformNode;
  private readonly material: ShaderMaterial;
  private readonly meshes: Mesh[] = [];

  constructor(scene: Scene) {
    this.root = new TransformNode("symbol-drawing", scene);
    this.material = new ShaderMaterial(
      "symbol-ink",
      scene,
      { vertexSource: VERTEX, fragmentSource: FRAGMENT },
      { attributes: ["position"], uniforms: ["worldViewProjection", "color"] },
    );
    this.material.setColor3("color", INK);
    this.material.backFaceCulling = false;
  }

  sync(pieces: readonly SymbolPiece[]): void {
    this.clearMeshes();
    for (const piece of pieces) {
      this.addPiece(piece);
    }
  }

  dispose(): void {
    this.clearMeshes();
    this.material.dispose();
    this.root.dispose();
  }

  private addPiece(piece: SymbolPiece): void {
    const scene = this.root.getScene();
    if (piece.kind === "circle") {
      if (piece.radius <= 0.001) {
        return;
      }
      const disc = MeshBuilder.CreateDisc(
        `symbol-${piece.id}`,
        { radius: piece.radius, tessellation: 48, sideOrientation: Mesh.DOUBLESIDE },
        scene,
      );
      disc.position.set(piece.x, piece.y, 0);
      this.keep(disc);
      return;
    }
    if (piece.kind === "star") {
      if (piece.radius <= 0.001) {
        return;
      }
      this.keep(fillStar(`symbol-${piece.id}`, piece.x, piece.y, piece.radius, scene));
      return;
    }
    const points = outlineOf(piece);
    if (points.length < 2) {
      return;
    }
    this.keep(ribbon(`symbol-${piece.id}`, points, scene));
  }

  private keep(mesh: Mesh): void {
    mesh.material = this.material;
    mesh.parent = this.root;
    mesh.isPickable = false;
    this.meshes.push(mesh);
  }

  private clearMeshes(): void {
    for (const mesh of this.meshes) {
      mesh.dispose();
    }
    this.meshes.length = 0;
  }
}

function outlineOf(piece: SymbolPiece): readonly SymbolPoint[] {
  switch (piece.kind) {
    case "circle":
      return [];
    case "line":
      return [
        { x: piece.ax, y: piece.ay },
        { x: piece.bx, y: piece.by },
      ];
    case "star":
      return starOutline(piece.x, piece.y, piece.radius);
    case "stroke":
      return piece.points;
  }
}

function fillStar(name: string, x: number, y: number, radius: number, scene: Scene): Mesh {
  const outline = starOutline(x, y, radius);
  const positions = [x, y, 0];
  const indices: number[] = [];
  for (let i = 0; i < 10; i += 1) {
    const point = outline[i];
    if (!point) {
      continue;
    }
    positions.push(point.x, point.y, 0);
    indices.push(0, 1 + i, 1 + ((i + 1) % 10));
  }
  const mesh = new Mesh(name, scene);
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.applyToMesh(mesh);
  return mesh;
}

function ribbon(name: string, points: readonly SymbolPoint[], scene: Scene): Mesh {
  const half = STROKE / 2;
  const left: Vector3[] = [];
  const right: Vector3[] = [];
  for (let i = 0; i < points.length; i += 1) {
    const current = points[i];
    const previous = points[i - 1] ?? current;
    const next = points[i + 1] ?? current;
    if (!current || !previous || !next) {
      continue;
    }
    let dx = next.x - previous.x;
    let dy = next.y - previous.y;
    const length = Math.hypot(dx, dy);
    if (length < 1e-6) {
      dx = 0;
      dy = 1;
    } else {
      dx /= length;
      dy /= length;
    }
    left.push(new Vector3(current.x - dy * half, current.y + dx * half, 0));
    right.push(new Vector3(current.x + dy * half, current.y - dx * half, 0));
  }
  return MeshBuilder.CreateRibbon(
    name,
    { pathArray: [left, right], sideOrientation: Mesh.DOUBLESIDE },
    scene,
  );
}
