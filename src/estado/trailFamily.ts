/** Escuela: Estado. */
export type Rgb = readonly [number, number, number];

/** Forma del proyectil / cabeza que deja la estela. */
export type TrailHeadShape = "square" | "circle" | "arrow" | "diamond" | "hex" | "star";

/**
 * Receta de una estela. No es un disparo: es el rastro que puede colgar de uno.
 * El largo es distancia en el mundo, no tiempo.
 */
export type TrailFamily = {
  id: string;
  name: string;
  length: number;
  width: number;
  /** 0 mantiene el grosor (láser). 1 cierra en punta (cometa). */
  taper: number;
  /** 0 sigue encendida hasta el final. 1 se apaga en la cola. */
  fade: number;
  glow: number;
  /** 0 esconde el nudo brillante de la cabeza. */
  head: number;
  /** Silueta del proyectil (si no hay clip). */
  headShape: TrailHeadShape;
  /** Clip de PixelProjectiles. Vacío: usa `headShape`. */
  headClipId: string;
  /** Motas aditivas. 0 las apaga. */
  fire: number;
  speed: number;
  coreColor: Rgb;
  edgeColor: Rgb;
  /** Solo cabeza (pixel/silueta) + glow. Sin cinta ni TrailMesh. */
  soloHead: boolean;
};

export const COMET_TRAIL: TrailFamily = {
  id: "cometa",
  name: "Cometa",
  length: 4.4,
  width: 0.18,
  taper: 0.92,
  fade: 0.82,
  glow: 1.6,
  head: 1.15,
  headShape: "circle",
  headClipId: "",
  fire: 8,
  speed: 9,
  coreColor: [1, 0.98, 0.92],
  edgeColor: [1, 0.42, 0.05],
  soloHead: false,
};

export const SPACE_TRAIL: TrailFamily = {
  id: "exterior",
  name: "Exterior",
  length: 1.7,
  width: 0.08,
  taper: 0.48,
  fade: 0.62,
  glow: 0.9,
  head: 0.75,
  headShape: "diamond",
  headClipId: "",
  fire: 3,
  speed: 16,
  coreColor: [0.92, 0.98, 1],
  edgeColor: [0.22, 0.72, 1],
  soloHead: false,
};

export const CANNON_TRAIL: TrailFamily = {
  id: "canon",
  name: "Cañón",
  length: 0.72,
  width: 0.3,
  taper: 0.28,
  fade: 0.35,
  glow: 0.45,
  head: 1.35,
  headShape: "square",
  headClipId: "",
  fire: 7,
  speed: 7,
  coreColor: [1, 0.9, 0.55],
  edgeColor: [1, 0.32, 0.04],
  soloHead: false,
};

export const LASER_TRAIL: TrailFamily = {
  id: "laser",
  name: "Láser",
  length: 7.2,
  width: 0.03,
  taper: 0,
  fade: 0.04,
  glow: 2.1,
  head: 0.15,
  headShape: "arrow",
  headClipId: "",
  fire: 0,
  speed: 24,
  coreColor: [1, 0.55, 0.5],
  edgeColor: [0.9, 0.05, 0.12],
  soloHead: false,
};

export const BEAM_TRAIL: TrailFamily = {
  id: "haz",
  name: "Haz",
  length: 5.8,
  width: 0.16,
  taper: 0.06,
  fade: 0.1,
  glow: 2.4,
  head: 0.3,
  headShape: "hex",
  headClipId: "",
  fire: 1,
  speed: 18,
  coreColor: [0.9, 0.97, 1],
  edgeColor: [0.18, 0.48, 1],
  soloHead: false,
};

/** Oro vivo con fuego: el rastro que cuelga del disparo al estilo sayayin. */
export const SAIYAN_AURA: TrailFamily = {
  id: "sayayin",
  name: "Sayayin",
  length: 1.55,
  width: 0.26,
  taper: 0.62,
  fade: 0.74,
  glow: 2.4,
  head: 1.7,
  headShape: "star",
  headClipId: "",
  fire: 14,
  speed: 16,
  coreColor: [1, 0.98, 0.78],
  edgeColor: [1, 0.72, 0.05],
  soloHead: false,
};

export const TRAIL_PRESETS: readonly TrailFamily[] = [
  COMET_TRAIL,
  SPACE_TRAIL,
  CANNON_TRAIL,
  LASER_TRAIL,
  BEAM_TRAIL,
  SAIYAN_AURA,
];

export function cloneTrail(source: TrailFamily, id = source.id, name = source.name): TrailFamily {
  return {
    ...source,
    id,
    name,
    coreColor: [source.coreColor[0], source.coreColor[1], source.coreColor[2]],
    edgeColor: [source.edgeColor[0], source.edgeColor[1], source.edgeColor[2]],
  };
}

/** Lado largo de la cabeza: mismo criterio en /trails y al pasar a /shots. */
export function trailHeadSize(trail: Pick<TrailFamily, "width" | "head">): number {
  return Math.max(0.05, trail.width * (1.4 + trail.head));
}

/** Diámetro del halo: mismo criterio en /trails y /shots. */
export function trailHaloSize(headSize: number, glow: number): number {
  return headSize * (2.2 + Math.max(0, glow) * 1.1);
}
