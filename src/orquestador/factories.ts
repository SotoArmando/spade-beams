/** Escuela: Orquestador. */
import type { PathType, PathDef, TrainConfig, WaveConfig } from "../tipos/level";
import { createId } from "../rutinas/ids";

export function createPath(type: PathType): PathDef {
  const id = createId("ruta");
  if (type === "cyclic") {
    return {
      id,
      type,
      points: [{ x: 0, y: 2.2, time: 0 }],
      duration: 4,
      loop: true,
      amplitude: 1.4,
      frequency: 2,
      radiusX: 1.8,
      radiusY: 1.8,
    };
  }
  return {
    id,
    type,
    points: [
      { x: 0, y: 8.4, time: 0 },
      { x: type === "sinusoidal" ? 3.2 : 0, y: -8.4, time: 4 },
    ],
    duration: 4,
    loop: false,
    amplitude: 1.4,
    frequency: 2,
    radiusX: 1.8,
    radiusY: 1.8,
  };
}

export function createWave(pathId: string): WaveConfig {
  return {
    id: createId("wave"),
    startTime: 0.2,
    nextWaveDelay: 1,
    trains: [createTrain(pathId)],
  };
}

export function createTrain(pathId: string): TrainConfig {
  return {
    id: createId("tren"),
    pathId,
    enemyCount: 8,
    spacing: 0.1,
    speed: 1,
    health: 1,
    spawnInterval: 2,
    maxActive: 3,
    startDelay: 0,
    duration: 10,
  };
}

export function maxPointsFor(type: PathType): number {
  switch (type) {
    case "waypoint":
      return 24;
    case "cyclic":
      return 2;
    default:
      return 2;
  }
}
