/** Escuela: Estado. */

export type Rgb = readonly [number, number, number];

export type BirthEffectKind =
  | "flash"
  | "ring"
  | "burst"
  | "fire"
  | "blaze"
  | "rays"
  | "fan"
  | "caustic"
  | "streak"
  | "nova";

/**
 * Efecto al nacer. Luz = patrones de propagación (rayos/abanico/cáustica/racha), no solo círculos.
 */
export type BirthEffectFamily = {
  id: string;
  name: string;
  kind: BirthEffectKind;
  duration: number;
  scale: number;
  fade: number;
  count: number;
  intensity: number;
  embers: boolean;
  coreColor: Rgb;
  midColor: Rgb;
  edgeColor: Rgb;
};

export const FIRE_ORANGE: BirthEffectFamily = {
  id: "fuego-naranja",
  name: "Fuego naranja",
  kind: "fire",
  duration: 0.4,
  scale: 1.25,
  fade: 1.35,
  count: 1,
  intensity: 1.4,
  embers: true,
  coreColor: [0.55, 0.04, 0.01],
  midColor: [1, 0.35, 0.05],
  edgeColor: [1, 0.92, 0.45],
};

export const FIRE_BLUE: BirthEffectFamily = {
  id: "fuego-azul",
  name: "Fuego azul",
  kind: "fire",
  duration: 0.36,
  scale: 1.2,
  fade: 1.4,
  count: 1,
  intensity: 1.35,
  embers: true,
  coreColor: [0.02, 0.12, 0.55],
  midColor: [0.15, 0.55, 1],
  edgeColor: [0.75, 0.95, 1],
};

export const BLAZE_GOLD: BirthEffectFamily = {
  id: "blaze-oro",
  name: "Llama + haz",
  kind: "blaze",
  duration: 0.4,
  scale: 1.35,
  fade: 1.25,
  count: 1,
  intensity: 1.45,
  embers: true,
  coreColor: [0.7, 0.08, 0.01],
  midColor: [1, 0.55, 0.08],
  edgeColor: [1, 0.95, 0.7],
};

export const RAYS_CYAN: BirthEffectFamily = {
  id: "rayos-cian",
  name: "Rayos cian",
  kind: "rays",
  duration: 0.28,
  scale: 1.35,
  fade: 1.35,
  count: 1,
  intensity: 1.5,
  embers: false,
  coreColor: [0.02, 0.35, 0.7],
  midColor: [0.2, 0.9, 1],
  edgeColor: [0.9, 1, 1],
};

export const RAYS_GOLD: BirthEffectFamily = {
  id: "rayos-oro",
  name: "Rayos oro",
  kind: "rays",
  duration: 0.26,
  scale: 1.3,
  fade: 1.4,
  count: 1,
  intensity: 1.45,
  embers: false,
  coreColor: [0.5, 0.15, 0.02],
  midColor: [1, 0.65, 0.12],
  edgeColor: [1, 0.95, 0.7],
};

export const FAN_WHITE: BirthEffectFamily = {
  id: "abanico-blanco",
  name: "Abanico de luz",
  kind: "fan",
  duration: 0.32,
  scale: 1.4,
  fade: 1.3,
  count: 1,
  intensity: 1.5,
  embers: false,
  coreColor: [0.35, 0.45, 0.75],
  midColor: [0.7, 0.85, 1],
  edgeColor: [1, 1, 1],
};

export const FAN_FIRE: BirthEffectFamily = {
  id: "abanico-fuego",
  name: "Abanico fuego",
  kind: "fan",
  duration: 0.3,
  scale: 1.35,
  fade: 1.35,
  count: 1,
  intensity: 1.45,
  embers: true,
  coreColor: [0.55, 0.05, 0.01],
  midColor: [1, 0.4, 0.05],
  edgeColor: [1, 0.9, 0.45],
};

export const CAUSTIC_CYAN: BirthEffectFamily = {
  id: "caustica-cian",
  name: "Cáustica cian",
  kind: "caustic",
  duration: 0.36,
  scale: 1.4,
  fade: 1.25,
  count: 1,
  intensity: 1.4,
  embers: false,
  coreColor: [0.02, 0.4, 0.65],
  midColor: [0.15, 0.9, 1],
  edgeColor: [0.85, 1, 1],
};

export const CAUSTIC_VIOLET: BirthEffectFamily = {
  id: "caustica-violeta",
  name: "Cáustica violeta",
  kind: "caustic",
  duration: 0.36,
  scale: 1.4,
  fade: 1.25,
  count: 1,
  intensity: 1.35,
  embers: false,
  coreColor: [0.3, 0.02, 0.55],
  midColor: [0.75, 0.3, 1],
  edgeColor: [1, 0.85, 1],
};

export const STREAK_CYAN: BirthEffectFamily = {
  id: "racha-cian",
  name: "Racha / haz",
  kind: "streak",
  duration: 0.28,
  scale: 1.45,
  fade: 1.4,
  count: 1,
  intensity: 1.5,
  embers: false,
  coreColor: [0.05, 0.4, 0.7],
  midColor: [0.3, 0.9, 1],
  edgeColor: [0.9, 1, 1],
};

export const NOVA_WHITE: BirthEffectFamily = {
  id: "nova-blanca",
  name: "Nova (anillo+rayos)",
  kind: "nova",
  duration: 0.4,
  scale: 1.5,
  fade: 1.2,
  count: 1,
  intensity: 1.45,
  embers: false,
  coreColor: [0.4, 0.55, 0.85],
  midColor: [0.75, 0.9, 1],
  edgeColor: [1, 1, 1],
};

export const GOLD_FLASH: BirthEffectFamily = {
  id: "flash-oro",
  name: "Destello oro",
  kind: "flash",
  duration: 0.14,
  scale: 0.75,
  fade: 1.6,
  count: 1,
  intensity: 1,
  embers: false,
  coreColor: [1, 0.98, 0.9],
  midColor: [1, 0.85, 0.4],
  edgeColor: [1, 0.72, 0.12],
};

export const CYAN_RING: BirthEffectFamily = {
  id: "anillo-cian",
  name: "Anillo cian",
  kind: "ring",
  duration: 0.3,
  scale: 1.15,
  fade: 1.2,
  count: 1,
  intensity: 1,
  embers: false,
  coreColor: [0.9, 1, 1],
  midColor: [0.4, 0.9, 1],
  edgeColor: [0.15, 0.8, 1],
};

export const WHITE_BURST: BirthEffectFamily = {
  id: "rafaga-blanca",
  name: "Ráfaga blanca",
  kind: "burst",
  duration: 0.2,
  scale: 0.9,
  fade: 1.4,
  count: 10,
  intensity: 1,
  embers: false,
  coreColor: [1, 1, 1],
  midColor: [0.95, 0.97, 1],
  edgeColor: [0.85, 0.92, 1],
};

export const BIRTH_PRESETS: readonly BirthEffectFamily[] = [
  FIRE_ORANGE,
  FIRE_BLUE,
  BLAZE_GOLD,
  RAYS_CYAN,
  RAYS_GOLD,
  FAN_WHITE,
  FAN_FIRE,
  CAUSTIC_CYAN,
  CAUSTIC_VIOLET,
  STREAK_CYAN,
  NOVA_WHITE,
  GOLD_FLASH,
  CYAN_RING,
  WHITE_BURST,
];

export const BIRTH_OPTIONS: readonly { id: string; label: string }[] = BIRTH_PRESETS.map(
  (item) => ({ id: item.id, label: item.name }),
);

export function findBirthEffect(id: string): BirthEffectFamily | null {
  if (!id) {
    return null;
  }
  return BIRTH_PRESETS.find((item) => item.id === id) ?? null;
}

export function cloneBirthEffect(
  source: BirthEffectFamily,
  id = source.id,
  name = source.name,
): BirthEffectFamily {
  return {
    ...source,
    id,
    name,
    coreColor: [source.coreColor[0], source.coreColor[1], source.coreColor[2]],
    midColor: [source.midColor[0], source.midColor[1], source.midColor[2]],
    edgeColor: [source.edgeColor[0], source.edgeColor[1], source.edgeColor[2]],
  };
}

/** Estilos que usan el pool de planos procedurales. */
export function isFlameKind(
  kind: BirthEffectKind,
): kind is "fire" | "blaze" | "rays" | "fan" | "caustic" | "streak" | "nova" {
  return (
    kind === "fire" ||
    kind === "blaze" ||
    kind === "rays" ||
    kind === "fan" ||
    kind === "caustic" ||
    kind === "streak" ||
    kind === "nova"
  );
}
