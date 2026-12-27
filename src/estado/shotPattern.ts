/** Escuela: Estado. */

export type ShotPatternKind =
  | "line"
  | "fan"
  | "parallel"
  | "dna"
  | "wave"
  | "laser"
  | "ring"
  | "cross"
  | "spiral"
  | "scatter";

/**
 * Cómo nace y se mueve un eslabón dentro de una capa.
 * `laser` es como `line`: un proyectil que viaja, pero la receta lo dibuja muy alargado.
 */
export type ShotPattern = {
  kind: ShotPatternKind;
  /** Rayos / carriles. */
  count: number;
  /** Abanico o paso angular en radianes. */
  spread: number;
  /** Anchura lateral del patrón. */
  width: number;
  /** Oscilación (ADN/onda) o paso de espiral. */
  twist: number;
  /** Fase base en radianes. */
  phase: number;
  /** Desplazamiento lateral fijo al nacer (para combinar capas). */
  bias: number;
};

export type PatternSpawn = {
  angle: number;
  /** Lateral al nacer (perpendicular al rumbo 0 = arriba). */
  lateral: number;
  strand: number;
};

export const PATTERN_OPTIONS: readonly { id: ShotPatternKind; label: string }[] = [
  { id: "line", label: "Línea" },
  { id: "laser", label: "Láser" },
  { id: "fan", label: "Abanico" },
  { id: "parallel", label: "Paralelo" },
  { id: "dna", label: "ADN" },
  { id: "wave", label: "Onda" },
  { id: "ring", label: "Anillo" },
  { id: "cross", label: "Cruz" },
  { id: "spiral", label: "Espiral" },
  { id: "scatter", label: "Dispersión" },
];

export function defaultPattern(kind: ShotPatternKind = "line"): ShotPattern {
  switch (kind) {
    case "fan":
      return { kind, count: 7, spread: (22 * Math.PI) / 180, width: 0.4, twist: 0, phase: 0, bias: 0 };
    case "parallel":
      return { kind, count: 3, spread: 0, width: 0.55, twist: 0, phase: 0, bias: 0 };
    case "dna":
      return { kind, count: 2, spread: 0, width: 0.42, twist: 9, phase: 0, bias: 0 };
    case "wave":
      return { kind, count: 1, spread: 0, width: 0.35, twist: 7, phase: 0, bias: 0 };
    case "laser":
      return { kind, count: 1, spread: 0, width: 0, twist: 0, phase: 0, bias: 0 };
    case "ring":
      return { kind, count: 8, spread: Math.PI * 2, width: 0, twist: 0, phase: 0, bias: 0 };
    case "cross":
      return { kind, count: 4, spread: Math.PI / 2, width: 0, twist: 0, phase: 0, bias: 0 };
    case "spiral":
      return { kind, count: 1, spread: (18 * Math.PI) / 180, width: 0, twist: (28 * Math.PI) / 180, phase: 0, bias: 0 };
    case "scatter":
      return { kind, count: 5, spread: (8 * Math.PI) / 180, width: 0.7, twist: 0, phase: 0, bias: 0 };
    case "line":
    default:
      return { kind: "line", count: 1, spread: 0, width: 0, twist: 0, phase: 0, bias: 0 };
  }
}

export function clonePattern(source: ShotPattern): ShotPattern {
  return { ...source };
}

export function patternSpawnCount(pattern: ShotPattern): number {
  switch (pattern.kind) {
    case "line":
    case "wave":
    case "laser":
    case "spiral":
      return 1;
    case "dna":
      return 2;
    case "cross":
      return 4;
    default:
      return Math.max(1, Math.round(pattern.count));
  }
}

/** Pose al nacer relativa a la boca (rumbo base 0 = +Y). */
export function patternSpawn(pattern: ShotPattern, index: number, emitPhase = 0): PatternSpawn {
  const n = patternSpawnCount(pattern);
  const i = ((index % n) + n) % n;
  const bias = pattern.bias;
  switch (pattern.kind) {
    case "fan": {
      const t = n <= 1 ? 0 : i / (n - 1) - 0.5;
      return { angle: t * pattern.spread, lateral: bias, strand: i };
    }
    case "parallel": {
      const t = n <= 1 ? 0 : i / (n - 1) - 0.5;
      return { angle: 0, lateral: bias + t * pattern.width, strand: i };
    }
    case "dna":
      return { angle: 0, lateral: bias, strand: i };
    case "wave":
    case "laser":
      return { angle: 0, lateral: bias, strand: 0 };
    case "ring": {
      const span = pattern.spread > 0.001 ? pattern.spread : Math.PI * 2;
      return { angle: (i / n) * span + pattern.phase, lateral: bias, strand: i };
    }
    case "cross":
      return { angle: i * (Math.PI / 2) + pattern.phase, lateral: bias, strand: i };
    case "spiral":
      return { angle: emitPhase + pattern.phase, lateral: bias, strand: 0 };
    case "scatter": {
      const jitter = pseudo(i + 1) - 0.5;
      const ang = jitter * pattern.spread;
      const lat = bias + (pseudo(i + 17) - 0.5) * pattern.width;
      return { angle: ang, lateral: lat, strand: i };
    }
    case "line":
    default:
      return { angle: 0, lateral: bias, strand: 0 };
  }
}

/**
 * Extra lateral en vuelo. Hacia la derecha del rumbo `(sin a, cos a)`.
 */
export function patternFlightLateral(pattern: ShotPattern, age: number, strand: number): number {
  if (pattern.kind === "dna") {
    const phase = pattern.phase + strand * Math.PI;
    return Math.sin(age * pattern.twist + phase) * pattern.width;
  }
  if (pattern.kind === "wave") {
    return Math.sin(age * pattern.twist + pattern.phase) * pattern.width;
  }
  return 0;
}

/** Al elegir patrón láser, la capa pasa a ser un proyectil fino y largo. */
export function applyLaserLook(layer: {
  width: number;
  height: number;
  halfWidth: number;
  halfHeight: number;
  glow: number;
  sparks: number;
}): void {
  layer.width = 0.055;
  layer.height = 2.4;
  layer.halfWidth = 0.035;
  layer.halfHeight = 1.1;
  layer.glow = Math.max(layer.glow, 2);
  layer.sparks = 0;
}

export function isPatternKind(value: string): value is ShotPatternKind {
  return PATTERN_OPTIONS.some((item) => item.id === value);
}

function pseudo(n: number): number {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}
