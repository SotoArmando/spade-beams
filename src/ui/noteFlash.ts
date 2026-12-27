/** Escuela: UI. */
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Matrix } from "@babylonjs/core/Maths/math.vector";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import type { Scene } from "@babylonjs/core/scene";
import { createUnlitColorMaterial } from "./unlitMaterial";
import type { PathSystem } from "../estado/PathSystem";
import { LANE_COUNT, LANE_XS } from "../estado/lanes";

const HALO_MAX = 16;
const HALO_LIFE = 0.55;
const MOUTH_LIFE = 0.28;
const SPAWN_Y = 7.4;

type BeaconTrain = {
  isActive: boolean;
  tintR: number;
  tintG: number;
  tintB: number;
  headPoint(alpha: number, paths: PathSystem): { x: number; y: number } | null;
};

type BeaconPool = { items: readonly BeaconTrain[] };

type LaneColor = (lane: number, dest: Float32Array, offset: number) => void;

/**
 * Cyan que parpadea con la nota: boca del carril + halo en la cabeza del tren.
 * Así se ve qué pulso acaba de nacer y qué objeto es.
 */
export class NoteBeacon {
  private readonly mouth: Mesh;
  private readonly halo: Mesh;
  private readonly mouthData = new Float32Array(LANE_COUNT * 16);
  private readonly haloData = new Float32Array(HALO_MAX * 16);
  private readonly mouthColor = new Float32Array(LANE_COUNT * 3);
  private readonly haloColor = new Float32Array(HALO_MAX * 3);
  private readonly mouthLife = new Float32Array(LANE_COUNT);
  private readonly haloLife = new Float32Array(HALO_MAX);
  private readonly haloTrain = new Int16Array(HALO_MAX);
  private readonly scratch = Matrix.Identity();
  private readonly rotZ = Matrix.RotationZ(Math.PI / 4);
  private readonly scaleM = Matrix.Identity();

  constructor(
    scene: Scene,
    private readonly colorLane: LaneColor,
  ) {
    this.mouth = makeProto("melMouth", scene, 0.42);
    this.halo = makeProto("melHalo", scene, 0.95);
    this.mouth.thinInstanceSetBuffer("matrix", this.mouthData, 16, false);
    this.mouth.thinInstanceSetBuffer("instColor", this.mouthColor, 3, false);
    this.halo.thinInstanceSetBuffer("matrix", this.haloData, 16, false);
    this.halo.thinInstanceSetBuffer("instColor", this.haloColor, 3, false);
    this.haloTrain.fill(-1);
  }

  pulseLane(lane: number): void {
    const i = ((lane % LANE_COUNT) + LANE_COUNT) % LANE_COUNT;
    this.mouthLife[i] = 1;
  }

  followTrain(train: BeaconTrain, trains: BeaconPool): void {
    const index = trains.items.indexOf(train);
    if (index < 0) {
      return;
    }
    for (let i = 0; i < HALO_MAX; i += 1) {
      if ((this.haloLife[i] ?? 0) > 0) {
        continue;
      }
      this.haloLife[i] = 1;
      this.haloTrain[i] = index;
      return;
    }
  }

  update(dt: number, trains: BeaconPool): void {
    const mouthDecay = dt / MOUTH_LIFE;
    for (let i = 0; i < LANE_COUNT; i += 1) {
      this.mouthLife[i] = Math.max(0, (this.mouthLife[i] ?? 0) - mouthDecay);
    }
    const haloDecay = dt / HALO_LIFE;
    for (let i = 0; i < HALO_MAX; i += 1) {
      const trainIndex = this.haloTrain[i] ?? -1;
      const train = trainIndex >= 0 ? trains.items[trainIndex] : undefined;
      if (!train?.isActive) {
        this.haloLife[i] = 0;
        this.haloTrain[i] = -1;
        continue;
      }
      this.haloLife[i] = Math.max(0, (this.haloLife[i] ?? 0) - haloDecay);
      if ((this.haloLife[i] ?? 0) <= 0) {
        this.haloTrain[i] = -1;
      }
    }
  }

  render(trains: BeaconPool, paths: PathSystem, alpha: number): void {
    this.renderMouths();
    this.renderHalos(trains, paths, alpha);
  }

  private renderMouths(): void {
    for (let i = 0; i < LANE_COUNT; i += 1) {
      const pop = this.mouthLife[i] ?? 0;
      const blink = 0.55 + 0.45 * Math.sin(pop * Math.PI);
      const scale = 0.55 + pop * 1.35 * blink;
      const x = LANE_XS[i] ?? 0;
      Matrix.ScalingToRef(scale, scale, scale, this.scaleM);
      this.rotZ.multiplyToRef(this.scaleM, this.scratch);
      this.scratch.setTranslationFromFloats(x, SPAWN_Y, 0);
      this.scratch.copyToArray(this.mouthData, i * 16);
      this.colorLane(i, this.mouthColor, i * 3);
    }
    this.mouth.thinInstanceCount = LANE_COUNT;
    this.mouth.thinInstanceBufferUpdated("matrix");
    this.mouth.thinInstanceBufferUpdated("instColor");
  }

  private renderHalos(trains: BeaconPool, paths: PathSystem, alpha: number): void {
    let count = 0;
    for (let i = 0; i < HALO_MAX; i += 1) {
      const life = this.haloLife[i] ?? 0;
      const trainIndex = this.haloTrain[i] ?? -1;
      if (life <= 0 || trainIndex < 0) {
        continue;
      }
      const train = trains.items[trainIndex];
      const pos = train?.isActive ? train.headPoint(alpha, paths) : null;
      if (!pos) {
        continue;
      }
      const blink = 0.5 + 0.5 * Math.sin(life * Math.PI * 6);
      const scale = (0.7 + 1.5 * life) * (0.65 + 0.35 * blink);
      Matrix.ScalingToRef(scale, scale, scale, this.scaleM);
      this.rotZ.multiplyToRef(this.scaleM, this.scratch);
      this.scratch.setTranslationFromFloats(pos.x, pos.y, 0);
      this.scratch.copyToArray(this.haloData, count * 16);
      const c = count * 3;
      this.haloColor[c] = Math.min(1, train.tintR + 0.25);
      this.haloColor[c + 1] = Math.min(1, train.tintG + 0.25);
      this.haloColor[c + 2] = Math.min(1, train.tintB + 0.25);
      count += 1;
    }
    this.halo.thinInstanceCount = count;
    this.halo.thinInstanceBufferUpdated("matrix");
    this.halo.thinInstanceBufferUpdated("instColor");
  }
}

function makeProto(name: string, scene: Scene, size: number): Mesh {
  const mesh = MeshBuilder.CreateBox(name, { size }, scene);
  mesh.material = createUnlitColorMaterial(
    `${name}Mat`,
    scene,
    new Color3(1, 1, 1),
    true,
    true,
  );
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.position.z = 80;
  mesh.thinInstanceCount = 0;
  return mesh;
}
