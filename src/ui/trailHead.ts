/** Escuela: UI. */
import type { GlowLayer } from "@babylonjs/core/Layers/glowLayer";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import type { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import type { Scene } from "@babylonjs/core/scene";
import { trailHaloSize, type TrailHeadShape } from "../estado/trailFamily";
import {
  clipFrame,
  type SpriteAtlas,
  type SpriteClip,
} from "../rutinas/spriteAtlas";
import { createLocalSoftGlowMaterial } from "./softGlowMaterial";
import { createSpriteMaterial, setSpriteFrame } from "./spriteMaterial";
import { createUnlitColorMaterial } from "./unlitMaterial";

export const TRAIL_HEAD_OPTIONS: readonly { id: TrailHeadShape; label: string }[] = [
  { id: "square", label: "Cuadrado" },
  { id: "circle", label: "Círculo" },
  { id: "arrow", label: "Flecha" },
  { id: "diamond", label: "Diamante" },
  { id: "hex", label: "Hexágono" },
  { id: "star", label: "Estrella" },
];

/**
 * Cabeza del proyectil: geometría o clip de PixelProjectiles.
 * El resplandor del pixel es un halo aditivo (GlowLayer no respeta el alpha del sprite).
 */
export class TrailHead {
  private readonly meshes = new Map<TrailHeadShape, Mesh>();
  private readonly ink = new Color3(1, 1, 1);
  private readonly glowInk = new Color3(1, 0.6, 0.2);
  private shape: TrailHeadShape = "square";
  private readonly sprite: Mesh | null;
  private readonly spriteMat: ShaderMaterial | null;
  private readonly atlas: SpriteAtlas | null;
  private readonly halo: Mesh;
  private readonly haloMat: ShaderMaterial;

  constructor(scene: Scene, atlas: SpriteAtlas | null = null) {
    this.atlas = atlas;
    for (const option of TRAIL_HEAD_OPTIONS) {
      const mesh = buildShape(option.id, scene);
      mesh.material = createUnlitColorMaterial(`trailHeadMat_${option.id}`, scene, this.ink);
      mesh.isPickable = false;
      mesh.isVisible = false;
      mesh.alwaysSelectAsActiveMesh = true;
      mesh.position.z = -0.06;
      this.meshes.set(option.id, mesh);
    }
    this.halo = MeshBuilder.CreatePlane("trailHeadHalo", { size: 1, sideOrientation: Mesh.DOUBLESIDE }, scene);
    this.haloMat = createLocalSoftGlowMaterial("trailHeadHaloMat", scene, this.glowInk);
    this.halo.material = this.haloMat;
    this.halo.isPickable = false;
    this.halo.isVisible = false;
    this.halo.alwaysSelectAsActiveMesh = true;
    this.halo.position.z = -0.02;
    if (atlas) {
      this.sprite = MeshBuilder.CreatePlane("trailHeadSprite", { size: 1, sideOrientation: Mesh.DOUBLESIDE }, scene);
      this.spriteMat = createSpriteMaterial("trailHeadSpriteMat", scene, atlas.texture, false);
      this.sprite.material = this.spriteMat;
      this.sprite.isPickable = false;
      this.sprite.isVisible = false;
      this.sprite.alwaysSelectAsActiveMesh = true;
      this.sprite.position.z = -0.06;
    } else {
      this.sprite = null;
      this.spriteMat = null;
    }
  }

  clear(): void {
    for (const mesh of this.meshes.values()) {
      mesh.isVisible = false;
    }
    if (this.sprite) {
      this.sprite.isVisible = false;
    }
    this.halo.isVisible = false;
  }

  includeInGlow(glow: GlowLayer): void {
    // Solo siluetas geométricas: el sprite usa halo aditivo propio.
    for (const mesh of this.meshes.values()) {
      glow.addIncludedOnlyMesh(mesh);
    }
  }

  /**
   * `angle` 0 = arriba (+Y). Los PixelProjectiles miran a la derecha:
   * se rota para alinear esa punta con el rumbo.
   */
  sync(
    x: number,
    y: number,
    angle: number,
    size: number,
    color: readonly [number, number, number],
    glowColor: readonly [number, number, number],
    glow: number,
    shape: TrailHeadShape,
    clipId: string,
    time: number,
  ): void {
    if (size < 0.02) {
      this.clear();
      return;
    }

    this.paintHalo(x, y, size, glowColor, glow);

    const clip = this.resolveClip(clipId);
    if (clip && this.sprite && this.spriteMat) {
      this.hideShapes();
      setSpriteFrame(this.spriteMat, clipFrame(clip, time));
      const fitted = fitSprite(size, clip.aspect);
      this.sprite.position.set(x, y, -0.06);
      // Arte mira +X; rumbo 0 es +Y → -π/2.
      this.sprite.rotation.z = -angle - Math.PI / 2;
      this.sprite.scaling.set(fitted.width, fitted.height, 1);
      this.sprite.isVisible = true;
      return;
    }

    if (this.sprite) {
      this.sprite.isVisible = false;
    }
    if (shape !== this.shape) {
      const previous = this.meshes.get(this.shape);
      if (previous) {
        previous.isVisible = false;
      }
      this.shape = shape;
    }
    const mesh = this.meshes.get(shape) ?? this.meshes.get("square")!;
    this.ink.set(color[0], color[1], color[2]);
    paint(mesh, this.ink);
    mesh.position.set(x, y, -0.06);
    mesh.rotation.z = -angle;
    mesh.scaling.set(size, size, 1);
    mesh.isVisible = true;
  }

  private paintHalo(
    x: number,
    y: number,
    size: number,
    glowColor: readonly [number, number, number],
    glow: number,
  ): void {
    if (glow < 0.02) {
      this.halo.isVisible = false;
      return;
    }
    this.glowInk.set(glowColor[0], glowColor[1], glowColor[2]);
    this.haloMat.setColor3("color", this.glowInk);
    const span = trailHaloSize(size, glow);
    this.halo.position.set(x, y, -0.02);
    this.halo.scaling.set(span, span, 1);
    this.halo.isVisible = true;
  }

  private resolveClip(id: string): SpriteClip | null {
    if (!this.atlas || !id) {
      return null;
    }
    return this.atlas.clips().find((clip) => clip.id === id) ?? null;
  }

  private hideShapes(): void {
    for (const mesh of this.meshes.values()) {
      mesh.isVisible = false;
    }
  }
}

function fitSprite(size: number, aspect: number): { width: number; height: number } {
  const ratio = aspect > 0 ? aspect : 1;
  if (ratio >= 1) {
    return { width: size, height: size / ratio };
  }
  return { width: size * ratio, height: size };
}

function paint(mesh: Mesh, color: Color3): void {
  const material = mesh.material;
  if (material && "setColor3" in material) {
    (material as ShaderMaterial).setColor3("color", color);
  }
}

function buildShape(shape: TrailHeadShape, scene: Scene): Mesh {
  switch (shape) {
    case "circle":
      return MeshBuilder.CreateDisc(`trailHead_${shape}`, { radius: 0.5, tessellation: 28 }, scene);
    case "arrow":
      return flatPoly(`trailHead_${shape}`, arrowRing(), scene);
    case "diamond":
      return flatPoly(`trailHead_${shape}`, diamondRing(), scene);
    case "hex":
      return flatPoly(`trailHead_${shape}`, regularRing(6, 0.5), scene);
    case "star":
      return flatPoly(`trailHead_${shape}`, starRing(5, 0.52, 0.22), scene);
    case "square":
    default:
      return MeshBuilder.CreatePlane(`trailHead_${shape}`, { size: 1, sideOrientation: Mesh.DOUBLESIDE }, scene);
  }
}

function flatPoly(name: string, ring: readonly { x: number; y: number }[], scene: Scene): Mesh {
  const mesh = new Mesh(name, scene);
  const positions: number[] = [];
  const indices: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  for (const point of ring) {
    positions.push(point.x, point.y, 0);
    normals.push(0, 0, -1);
    uvs.push(point.x + 0.5, point.y + 0.5);
  }
  for (let i = 1; i < ring.length - 1; i += 1) {
    indices.push(0, i, i + 1);
    indices.push(0, i + 1, i);
  }
  const vertexData = new VertexData();
  vertexData.positions = positions;
  vertexData.indices = indices;
  vertexData.normals = normals;
  vertexData.uvs = uvs;
  vertexData.applyToMesh(mesh);
  return mesh;
}

function arrowRing(): { x: number; y: number }[] {
  return [
    { x: 0, y: 0.55 },
    { x: 0.42, y: -0.05 },
    { x: 0.16, y: -0.05 },
    { x: 0.16, y: -0.5 },
    { x: -0.16, y: -0.5 },
    { x: -0.16, y: -0.05 },
    { x: -0.42, y: -0.05 },
  ];
}

function diamondRing(): { x: number; y: number }[] {
  return [
    { x: 0, y: 0.55 },
    { x: 0.4, y: 0 },
    { x: 0, y: -0.55 },
    { x: -0.4, y: 0 },
  ];
}

function regularRing(sides: number, radius: number): { x: number; y: number }[] {
  const points: { x: number; y: number }[] = [];
  for (let i = 0; i < sides; i += 1) {
    const angle = -Math.PI / 2 + (i / sides) * Math.PI * 2;
    points.push({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius });
  }
  return points;
}

function starRing(points: number, outer: number, inner: number): { x: number; y: number }[] {
  const ring: { x: number; y: number }[] = [];
  const total = points * 2;
  for (let i = 0; i < total; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (i / total) * Math.PI * 2;
    ring.push({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius });
  }
  return ring;
}
