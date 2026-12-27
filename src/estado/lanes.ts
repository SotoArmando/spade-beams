/** Escuela: Estado. */
import type { PathDef } from "../tipos/level";

/** Escuela: Estado. Geometría fija de los carriles. */
export const LANE_COUNT = 5;
export const LANE_XS = [-4.2, -2.1, 0, 2.1, 4.2] as const;

export function createMelodyPaths(): PathDef[] {
  return LANE_XS.map((x, i) => ({
    id: `mel-${i}`,
    type: "linear" as const,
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
  }));
}

