/** Escuela: UI. */
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import type { LinesMesh } from "@babylonjs/core/Meshes/linesMesh";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { createUnlitColorMaterial } from "./unlitMaterial";
import type { PathDef } from "../tipos/level";
import type { WorldBounds } from "../tipos/world";

const SAMPLE_STEPS = 64;

export type PathSample = (path: PathDef, progress: number) => { x: number; y: number };

/**
 * Dibuja rutas, marco del campo y puntos editables.
 * Se reconstruye al cambiar el nivel, no cada frame.
 */
export class PathView {
  private readonly lines = new Map<string, LinesMesh>();
  private readonly gizmos: Mesh[] = [];
  private frame: LinesMesh | null = null;
  readonly ghost: Mesh;
  private readonly gizmoMat;
  private readonly gizmoSelMat;

  constructor(
    private readonly scene: Scene,
    private readonly sample: PathSample,
  ) {
    this.gizmoMat = createUnlitColorMaterial(
      "gizmoMat",
      scene,
      new Color3(1, 0.85, 0.25),
    );
    this.gizmoSelMat = createUnlitColorMaterial(
      "gizmoSelMat",
      scene,
      new Color3(0.4, 1, 1),
    );
    this.ghost = MeshBuilder.CreateBox("pathGhost", { size: 0.42 }, scene);
    this.ghost.rotation.z = Math.PI / 4;
    this.ghost.material = createUnlitColorMaterial(
      "ghostMat",
      scene,
      new Color3(0.55, 0.95, 1),
    );
    this.ghost.isPickable = false;
    this.ghost.setEnabled(false);

    const proto = MeshBuilder.CreateBox("gizmoProto", { size: 0.28 }, scene);
    proto.material = this.gizmoMat;
    proto.isPickable = true;
    proto.setEnabled(false);
    proto.metadata = { kind: "gizmo", index: 0 };
    this.gizmos.push(proto);
    for (let i = 1; i < 24; i += 1) {
      const gizmo = proto.clone(`gizmo${i}`);
      if (!gizmo) {
        continue;
      }
      gizmo.isPickable = true;
      gizmo.setEnabled(false);
      gizmo.metadata = { kind: "gizmo", index: i };
      this.gizmos.push(gizmo);
    }
  }

  sync(
    paths: PathDef[],
    selectedPathId: string | null,
    selectedPoint: number,
    bounds: WorldBounds,
  ): void {
    this.drawFrame(bounds);
    const keep = new Set(paths.map((path) => path.id));
    for (const [id, mesh] of this.lines) {
      if (!keep.has(id)) {
        mesh.dispose();
        this.lines.delete(id);
      }
    }
    for (const path of paths) {
      this.drawPath(path, path.id === selectedPathId);
    }
    this.syncGizmos(paths.find((path) => path.id === selectedPathId), selectedPoint);
  }

  setGhost(path: PathDef | undefined, progress: number): void {
    if (!path || path.points.length === 0) {
      this.ghost.setEnabled(false);
      return;
    }
    const pos = this.sample(path, progress);
    this.ghost.position.set(pos.x, pos.y, 0.2);
    this.ghost.setEnabled(true);
  }

  pickGizmoIndex(canvasX: number, canvasY: number): number | null {
    const hit = this.scene.pick(
      canvasX,
      canvasY,
      (mesh) => mesh.isEnabled() && mesh.metadata?.kind === "gizmo",
    );
    if (!hit?.hit || !hit.pickedMesh) {
      return null;
    }
    const index = hit.pickedMesh.metadata?.index;
    return typeof index === "number" ? index : null;
  }

  dispose(): void {
    for (const mesh of this.lines.values()) {
      mesh.dispose();
    }
    this.lines.clear();
    this.frame?.dispose();
    this.ghost.dispose();
    for (const gizmo of this.gizmos) {
      gizmo.dispose();
    }
  }

  private drawPath(path: PathDef, selected: boolean): void {
    const points = sampleVectors(path, this.sample);
    const color = selected
      ? new Color4(0.45, 0.95, 1, 1)
      : new Color4(1, 0.32, 0.38, 0.7);
    const colors = points.map(() => color);
    const existing = this.lines.get(path.id);
    if (existing) {
      existing.dispose();
    }
    const line = MeshBuilder.CreateLines(
      `pathLine-${path.id}`,
      { points, colors },
      this.scene,
    );
    line.isPickable = false;
    this.lines.set(path.id, line);
  }

  private syncGizmos(path: PathDef | undefined, selectedPoint: number): void {
    for (const gizmo of this.gizmos) {
      gizmo.setEnabled(false);
    }
    if (!path) {
      return;
    }
    path.points.forEach((point, index) => {
      const gizmo = this.gizmos[index];
      if (!gizmo) {
        return;
      }
      gizmo.position.set(point.x, point.y, 0.25);
      gizmo.material = index === selectedPoint ? this.gizmoSelMat : this.gizmoMat;
      gizmo.scaling.setAll(index === selectedPoint ? 1.25 : 1);
      gizmo.metadata = { kind: "gizmo", index };
      gizmo.setEnabled(true);
    });
  }

  private drawFrame(bounds: WorldBounds): void {
    const { halfWidth: w, halfHeight: h } = bounds;
    const points = [
      new Vector3(-w, -h, 0.4),
      new Vector3(w, -h, 0.4),
      new Vector3(w, h, 0.4),
      new Vector3(-w, h, 0.4),
      new Vector3(-w, -h, 0.4),
    ];
    this.frame?.dispose();
    this.frame = MeshBuilder.CreateLines(
      "playfield",
      {
        points,
        colors: points.map(() => new Color4(0.2, 0.45, 0.6, 0.8)),
      },
      this.scene,
    );
    this.frame.isPickable = false;
  }
}

function sampleVectors(path: PathDef, sample: PathSample): Vector3[] {
  if (path.points.length === 0) {
    return [Vector3.Zero(), new Vector3(0, 0.01, 0)];
  }
  const points: Vector3[] = [];
  for (let i = 0; i <= SAMPLE_STEPS; i += 1) {
    const pos = sample(path, i / SAMPLE_STEPS);
    points.push(new Vector3(pos.x, pos.y, 0.08));
  }
  return points;
}
