/** Escuela: Estado. */
import { GAME_CONFIG } from "./gameConfig";
import { FAN_FAMILY, LINE_FAMILY, type Rgb, type ShotFamily } from "./shotFamily";
import {
  clonePattern,
  defaultPattern,
  type ShotPattern,
  type ShotPatternKind,
} from "./shotPattern";

/** Dónde sale el disparo en X respecto a la nave (2 cañones por lado + centro). */
export type MuzzleSlot =
  | "center"
  | "outerLeft"
  | "innerLeft"
  | "innerRight"
  | "outerRight"
  | "manual";

export const MUZZLE_OPTIONS: readonly { id: MuzzleSlot; label: string }[] = [
  { id: "center", label: "Centro" },
  { id: "outerLeft", label: "Exterior izquierdo" },
  { id: "innerLeft", label: "Interior izquierdo" },
  { id: "innerRight", label: "Interior derecho" },
  { id: "outerRight", label: "Exterior derecho" },
  { id: "manual", label: "Manual" },
];

/**
 * Una cinta visual + un patrón.
 * Varias capas en el mismo loadout disparan a la vez.
 */
export type ShotLayer = {
  id: string;
  name: string;
  speed: number;
  spacing: number;
  halfWidth: number;
  halfHeight: number;
  width: number;
  height: number;
  glow: number;
  sparks: number;
  coreColor: Rgb;
  glowColor: Rgb;
  clipId: string;
  turn: number;
  keepAspect: boolean;
  auraId: string;
  /** Preset de efecto al nacer (vacío = ninguno). */
  birthId: string;
  /** Preset de boca horizontal. */
  muzzleSlot: MuzzleSlot;
  /**
   * Posición manual normalizada: -1 izquierda … 0 centro … +1 derecha
   * (borde del collider de la nave). Solo aplica si muzzleSlot === "manual".
   */
  muzzleAlong: number;
  pattern: ShotPattern;
};

export type ShotLoadout = {
  id: string;
  name: string;
  layers: ShotLayer[];
  maxSlots: number;
};

const PROJECTILE = GAME_CONFIG.projectile;

export function layerFromFamily(family: ShotFamily, layerId = family.id): ShotLayer {
  const kind: ShotPatternKind =
    family.beams <= 1 && family.spread < 0.001 ? "line" : "fan";
  const pattern =
    kind === "fan"
      ? {
          ...defaultPattern("fan"),
          count: Math.max(1, Math.round(family.beams)),
          spread: family.spread,
        }
      : defaultPattern("line");
  return {
    id: layerId,
    name: family.name,
    speed: family.speed,
    spacing: family.spacing,
    halfWidth: family.halfWidth,
    halfHeight: family.halfHeight,
    width: family.width,
    height: family.height,
    glow: family.glow,
    sparks: family.sparks,
    coreColor: [family.coreColor[0], family.coreColor[1], family.coreColor[2]],
    glowColor: [family.glowColor[0], family.glowColor[1], family.glowColor[2]],
    clipId: family.clipId,
    turn: family.turn,
    keepAspect: family.keepAspect,
    auraId: family.auraId,
    birthId: "",
    muzzleSlot: "center",
    muzzleAlong: 0,
    pattern,
  };
}

/** Semi-ancho usable para boca manual (cubre hasta el cañón exterior). */
export function muzzleSpan(): number {
  const { halfWidth, cannonOuterX } = GAME_CONFIG.player;
  return Math.max(halfWidth, cannonOuterX);
}

/** Offset X en mundo desde el centro de la nave. */
export function resolveMuzzleOffset(layer: ShotLayer): number {
  const span = muzzleSpan();
  const inner = GAME_CONFIG.player.cannonInnerX;
  const outer = GAME_CONFIG.player.cannonOuterX;
  switch (layer.muzzleSlot) {
    case "outerLeft":
      return -outer;
    case "innerLeft":
      return -inner;
    case "innerRight":
      return inner;
    case "outerRight":
      return outer;
    case "manual":
      return Math.min(1, Math.max(-1, layer.muzzleAlong)) * span;
    case "center":
    default:
      return 0;
  }
}

export function isMuzzleSlot(value: string): value is MuzzleSlot {
  return MUZZLE_OPTIONS.some((item) => item.id === value);
}

/** Migra ids viejos (`left` / `right`) a interiores. */
export function normalizeMuzzleSlot(raw: string): MuzzleSlot {
  if (raw === "left") {
    return "innerLeft";
  }
  if (raw === "right") {
    return "innerRight";
  }
  return isMuzzleSlot(raw) ? raw : "center";
}

/** Valor -1…1 equivalente al preset (para no saltar al pasar a Manual). */
export function muzzleAlongForSlot(slot: MuzzleSlot, current = 0): number {
  const span = Math.max(muzzleSpan(), 0.001);
  const inner = GAME_CONFIG.player.cannonInnerX / span;
  const outer = GAME_CONFIG.player.cannonOuterX / span;
  switch (slot) {
    case "outerLeft":
      return -Math.min(1, outer);
    case "innerLeft":
      return -Math.min(1, inner);
    case "innerRight":
      return Math.min(1, inner);
    case "outerRight":
      return Math.min(1, outer);
    case "center":
      return 0;
    case "manual":
    default:
      return Math.min(1, Math.max(-1, current));
  }
}

export function familyFromLayer(layer: ShotLayer, maxSlots: number): ShotFamily {
  const pattern = layer.pattern;
  const beams = pattern.kind === "fan" ? Math.max(1, Math.round(pattern.count)) : 1;
  const spread = pattern.kind === "fan" ? pattern.spread : 0;
  return {
    id: layer.id,
    name: layer.name,
    speed: layer.speed,
    spacing: layer.spacing,
    halfWidth: layer.halfWidth,
    halfHeight: layer.halfHeight,
    beams,
    spread,
    width: layer.width,
    height: layer.height,
    glow: layer.glow,
    sparks: layer.sparks,
    coreColor: [layer.coreColor[0], layer.coreColor[1], layer.coreColor[2]],
    glowColor: [layer.glowColor[0], layer.glowColor[1], layer.glowColor[2]],
    clipId: layer.clipId,
    turn: layer.turn,
    keepAspect: layer.keepAspect,
    auraId: layer.auraId,
    maxSlots,
  };
}

export function loadoutFromFamily(family: ShotFamily): ShotLoadout {
  return {
    id: family.id,
    name: family.name,
    layers: [layerFromFamily(family)],
    maxSlots: family.maxSlots,
  };
}

export function cloneLayer(source: ShotLayer, id = source.id, name = source.name): ShotLayer {
  return {
    ...source,
    id,
    name,
    coreColor: [source.coreColor[0], source.coreColor[1], source.coreColor[2]],
    glowColor: [source.glowColor[0], source.glowColor[1], source.glowColor[2]],
    pattern: clonePattern(source.pattern),
  };
}

export function cloneLoadout(source: ShotLoadout, id = source.id, name = source.name): ShotLoadout {
  return {
    id,
    name,
    maxSlots: source.maxSlots,
    layers: source.layers.map((layer, index) =>
      cloneLayer(layer, layer.id || `capa-${index}`, layer.name),
    ),
  };
}

export function primaryLayer(loadout: ShotLoadout): ShotLayer {
  return loadout.layers[0] ?? layerFromFamily(LINE_FAMILY);
}

/** Línea clásica del juego. */
export const LINE_LOADOUT: ShotLoadout = loadoutFromFamily(LINE_FAMILY);

/** Abanico sayayin. */
export const FAN_LOADOUT: ShotLoadout = loadoutFromFamily({
  ...FAN_FAMILY,
  maxSlots: PROJECTILE.maxSlots,
});

/** Dos hebras que se trenzan. */
export const DNA_LOADOUT: ShotLoadout = {
  id: "adn",
  name: "ADN",
  maxSlots: PROJECTILE.maxSlots,
  layers: [
    {
      ...layerFromFamily({
        ...LINE_FAMILY,
        id: "adn-hebra",
        name: "Hebra",
        speed: 14,
        spacing: 0.22,
        width: 0.12,
        height: 0.12,
        glow: 1.8,
        sparks: 0,
        coreColor: [0.85, 1, 1],
        glowColor: [0.2, 0.85, 1],
        clipId: "",
        auraId: "",
      }),
      pattern: defaultPattern("dna"),
    },
  ],
};

/** Haz + proyectil a la vez, cada uno en su carril. */
export const DUAL_LOADOUT: ShotLoadout = {
  id: "doble",
  name: "Doble",
  maxSlots: PROJECTILE.maxSlots,
  layers: [
    {
      ...layerFromFamily({
        ...FAN_FAMILY,
        id: "doble-laser",
        name: "Láser",
        beams: 1,
        spread: 0,
        width: 0.04,
        height: 0.85,
        glow: 2,
        sparks: 0,
        auraId: "",
      }),
      muzzleSlot: "innerLeft",
      muzzleAlong: muzzleAlongForSlot("innerLeft"),
      pattern: defaultPattern("line"),
    },
    {
      ...layerFromFamily({
        ...LINE_FAMILY,
        id: "doble-pixel",
        name: "Proyectil",
        speed: 16,
        spacing: 0.28,
        width: 0.28,
        height: 0.28,
        glow: 1.4,
        halfWidth: 0.12,
        halfHeight: 0.14,
        coreColor: [1, 0.97, 0.82],
        glowColor: [1, 0.72, 0.12],
      }),
      muzzleSlot: "innerRight",
      muzzleAlong: muzzleAlongForSlot("innerRight"),
      pattern: defaultPattern("line"),
    },
  ],
};

/** Proyectil fino y muy largo que viaja como un haz. */
export const LASER_LOADOUT: ShotLoadout = {
  id: "laser",
  name: "Láser",
  maxSlots: PROJECTILE.maxSlots,
  layers: [
    {
      ...layerFromFamily({
        ...LINE_FAMILY,
        id: "laser-haz",
        name: "Haz",
        speed: 22,
        spacing: 0.55,
        width: 0.055,
        height: 2.4,
        halfWidth: 0.035,
        halfHeight: 1.1,
        glow: 2.4,
        sparks: 0,
        coreColor: [0.85, 1, 1],
        glowColor: [0.15, 0.75, 1],
        clipId: "",
        auraId: "",
      }),
      pattern: defaultPattern("laser"),
    },
  ],
};

/** Explosión radial. */
export const RING_LOADOUT: ShotLoadout = {
  id: "anillo",
  name: "Anillo",
  maxSlots: PROJECTILE.maxSlots,
  layers: [
    {
      ...layerFromFamily({
        ...LINE_FAMILY,
        id: "anillo-rayo",
        name: "Rayo",
        speed: 12,
        spacing: 0.55,
        width: 0.1,
        height: 0.28,
        glow: 1.6,
        sparks: 1,
        coreColor: [1, 0.9, 0.55],
        glowColor: [1, 0.45, 0.1],
      }),
      pattern: defaultPattern("ring"),
    },
  ],
};

export const LOADOUT_PRESETS: readonly ShotLoadout[] = [
  LINE_LOADOUT,
  FAN_LOADOUT,
  LASER_LOADOUT,
  DNA_LOADOUT,
  DUAL_LOADOUT,
  RING_LOADOUT,
];
