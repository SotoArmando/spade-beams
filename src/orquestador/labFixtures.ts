/** Escuela: Orquestador. */
import type { PathDef } from "../tipos/level";
import type { HarmonicParams, LabSnake, TickParams } from "../tipos/lab";
import { defaultHarmonic } from "../matematica/organic";
import { defaultTicks, seedTickAcc } from "../matematica/ticks";

export type { LabSnake };

const MAX_LINKS = 32;

export function createLabPaths(): PathDef[] {
  return [
    dive("lab-left", -3.6),
    dive("lab-center", 0),
    dive("lab-right", 3.6),
  ];
}

export function createLabSnakes(): LabSnake[] {
  return [
    snake("juntos", "lab-left", defaultHarmonic("rigid"), defaultTicks(15, 15, 0, "flat", 16.67)),
    snake("lineal", "lab-center", defaultHarmonic("rigid"), defaultTicks(30, 30, 0, "linear", 16.67)),
    snake("seno", "lab-right", defaultHarmonic("rigid"), defaultTicks(15, 60, 2, "sine", 66.67)),
  ];
}

function dive(id: string, x: number): PathDef {
  return {
    id,
    type: "linear",
    points: [
      { x, y: 7.4, time: 0 },
      { x, y: -7.4, time: 5 },
    ],
    duration: 5,
    loop: false,
    amplitude: 0,
    frequency: 1,
    radiusX: 1,
    radiusY: 1,
  };
}

function snake(
  label: string,
  pathId: string,
  serpenteo: HarmonicParams,
  ticks: TickParams,
): LabSnake {
  const created: LabSnake = {
    id: pathId,
    label,
    pathId,
    count: 10,
    spacing: 0.08,
    speed: 0.85,
    progress: 0,
    time: 0,
    serpenteo,
    ticks,
    heldX: new Float32Array(MAX_LINKS),
    heldY: new Float32Array(MAX_LINKS),
    heldOk: new Uint8Array(MAX_LINKS),
    tickAcc: new Float32Array(MAX_LINKS),
  };
  seedTickAcc(created.tickAcc, created.count, ticks);
  return created;
}
