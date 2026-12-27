/** Escuela: Estado. */
import { LANE_COUNT } from "./lanes";
import type { Note, Score } from "../tipos/melody";

function n(pitch: number, beats = 1): Note {
  return { pitch, beats: Math.max(0.125, beats), rest: false };
}

function rest(beats = 1): Note {
  return { pitch: 0, beats: Math.max(0.125, beats), rest: true };
}

/** Partituras de 5 carriles. El metrónomo es el caso “solo frecuencia”. */
export const SCORES: Score[] = [
  {
    id: "click",
    label: "Metrónomo",
    bpm: 90,
    notes: [n(2), n(2), n(2), n(2)],
  },
  {
    id: "scale",
    label: "Escala",
    bpm: 100,
    notes: [n(0), n(1), n(2), n(3), n(4), n(3), n(2), n(1)],
  },
  {
    id: "riff",
    label: "Motivo",
    bpm: 112,
    notes: [
      n(0, 0.5),
      n(0, 0.5),
      rest(0.5),
      n(2, 0.5),
      n(4, 1),
      n(2, 0.5),
      n(4, 0.5),
      n(3, 1),
      rest(0.5),
      n(1, 0.5),
      n(0, 2),
    ],
  },
  {
    id: "call",
    label: "Pregunta / respuesta",
    bpm: 96,
    notes: [
      n(4, 0.5),
      n(2, 0.5),
      n(0, 1),
      rest(1),
      n(0, 0.5),
      n(2, 0.5),
      n(4, 1),
      rest(1),
    ],
  },
  {
    id: "syncopa",
    label: "Síncopa",
    bpm: 120,
    notes: [
      n(1, 0.5),
      rest(0.5),
      n(3, 0.25),
      n(3, 0.25),
      n(4, 0.5),
      rest(0.5),
      n(0, 1),
      n(2, 0.5),
      rest(0.25),
      n(2, 0.25),
      n(1, 1),
    ],
  },
];

export function scoreById(id: string): Score {
  return SCORES.find((score) => score.id === id) ?? SCORES[0] ?? metronomeFallback();
}

function metronomeFallback(): Score {
  const notes: Note[] = [];
  for (let i = 0; i < LANE_COUNT; i += 1) {
    notes.push(n(2));
  }
  return { id: "click", label: "Metrónomo", bpm: 90, notes };
}
