/** Escuela: Estado. */
import { GAME_CONFIG } from "./gameConfig";
import {
  cloneFamily,
  LINE_FAMILY,
  type ShotFamily,
} from "./shotFamily";
import {
  cloneLoadout,
  layerFromFamily,
  LINE_LOADOUT,
  loadoutFromFamily,
  muzzleAlongForSlot,
  normalizeMuzzleSlot,
  type ShotLayer,
  type ShotLoadout,
} from "./shotLoadout";
import { defaultPattern, isPatternKind, type ShotPattern } from "./shotPattern";

const STORAGE_KEY = "spade-beams.default-shot";

/** Loadout activo de Jugar. Migra recetas planas antiguas. */
export function readDefaultLoadout(): ShotLoadout {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return cloneLoadout(LINE_LOADOUT);
    }
    const parsed = parseLoadout(JSON.parse(raw) as unknown);
    return parsed ?? cloneLoadout(LINE_LOADOUT);
  } catch {
    return cloneLoadout(LINE_LOADOUT);
  }
}

/** @deprecated Preferir readDefaultLoadout; se conserva por compat. */
export function readDefaultShot(): ShotFamily {
  const loadout = readDefaultLoadout();
  const layer = loadout.layers[0];
  if (!layer) {
    return cloneFamily(LINE_FAMILY);
  }
  return {
    ...cloneFamily(LINE_FAMILY),
    id: loadout.id,
    name: loadout.name,
    speed: layer.speed,
    spacing: layer.spacing,
    halfWidth: layer.halfWidth,
    halfHeight: layer.halfHeight,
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
    beams: layer.pattern.kind === "fan" ? layer.pattern.count : 1,
    spread: layer.pattern.kind === "fan" ? layer.pattern.spread : 0,
    maxSlots: GAME_CONFIG.projectile.maxSlots,
  };
}

export function writeDefaultLoadout(loadout: ShotLoadout): ShotLoadout {
  const copy = cloneLoadout(loadout);
  copy.maxSlots = GAME_CONFIG.projectile.maxSlots;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(copy));
  return copy;
}

/** @deprecated Preferir writeDefaultLoadout. */
export function writeDefaultShot(family: ShotFamily): ShotFamily {
  writeDefaultLoadout(loadoutFromFamily(family));
  return readDefaultShot();
}

export function clearDefaultShot(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export function defaultShotLabel(): string {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) {
    return `${LINE_LOADOUT.name} (fábrica)`;
  }
  return readDefaultLoadout().name;
}

function parseLoadout(raw: unknown): ShotLoadout | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const data = raw as Record<string, unknown>;
  if (Array.isArray(data.layers)) {
    const id = asString(data.id);
    const name = asString(data.name);
    if (!id || !name) {
      return null;
    }
    const layers = data.layers
      .map((item, index) => parseLayer(item, `capa-${index}`))
      .filter((item): item is ShotLayer => item !== null);
    if (layers.length === 0) {
      return null;
    }
    return {
      id,
      name,
      layers,
      maxSlots: GAME_CONFIG.projectile.maxSlots,
    };
  }
  // Receta plana antigua (ShotFamily).
  const family = parseFlatFamily(data);
  return family ? loadoutFromFamily(family) : null;
}

function parseFlatFamily(data: Record<string, unknown>): ShotFamily | null {
  const id = asString(data.id);
  const name = asString(data.name);
  if (!id || !name) {
    return null;
  }
  return {
    id,
    name,
    speed: asNum(data.speed, LINE_FAMILY.speed, 4, 32),
    spacing: asNum(data.spacing, LINE_FAMILY.spacing, 0.08, 20),
    halfWidth: asNum(data.halfWidth, LINE_FAMILY.halfWidth, 0.01, 2),
    halfHeight: asNum(data.halfHeight, LINE_FAMILY.halfHeight, 0.01, 2),
    beams: Math.round(asNum(data.beams, 1, 1, 9)),
    spread: asNum(data.spread, 0, 0, Math.PI),
    width: asNum(data.width, LINE_FAMILY.width, 0.02, 2),
    height: asNum(data.height, LINE_FAMILY.height, 0.16, 2),
    glow: asNum(data.glow, 0, 0, 3),
    sparks: Math.round(asNum(data.sparks, 0, 0, 4)),
    coreColor: asRgb(data.coreColor, LINE_FAMILY.coreColor),
    glowColor: asRgb(data.glowColor, LINE_FAMILY.glowColor),
    clipId: typeof data.clipId === "string" ? data.clipId : "",
    turn: Math.round(asNum(data.turn, 0, 0, 359)),
    keepAspect: data.keepAspect !== false,
    auraId: typeof data.auraId === "string" ? data.auraId : "",
    maxSlots: GAME_CONFIG.projectile.maxSlots,
  };
}

function parseLayer(raw: unknown, fallbackId: string): ShotLayer | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const data = raw as Record<string, unknown>;
  const id = asString(data.id) || fallbackId;
  const name = asString(data.name) || id;
  const base = layerFromFamily(LINE_FAMILY, id);
  const slotRaw = typeof data.muzzleSlot === "string" ? data.muzzleSlot : "center";
  const muzzleSlot = normalizeMuzzleSlot(slotRaw);
  const muzzleAlong = asNum(
    data.muzzleAlong,
    muzzleAlongForSlot(muzzleSlot),
    -1,
    1,
  );
  return {
    id,
    name,
    speed: asNum(data.speed, base.speed, 4, 32),
    spacing: asNum(data.spacing, base.spacing, 0.08, 20),
    halfWidth: asNum(data.halfWidth, base.halfWidth, 0.01, 2),
    halfHeight: asNum(data.halfHeight, base.halfHeight, 0.01, 2),
    width: asNum(data.width, base.width, 0.02, 2),
    height: asNum(data.height, base.height, 0.16, 4),
    glow: asNum(data.glow, base.glow, 0, 3),
    sparks: Math.round(asNum(data.sparks, base.sparks, 0, 4)),
    coreColor: asRgb(data.coreColor, base.coreColor),
    glowColor: asRgb(data.glowColor, base.glowColor),
    clipId: typeof data.clipId === "string" ? data.clipId : "",
    turn: Math.round(asNum(data.turn, 0, 0, 359)),
    keepAspect: data.keepAspect !== false,
    auraId: typeof data.auraId === "string" ? data.auraId : "",
    birthId: typeof data.birthId === "string" ? data.birthId : "",
    muzzleSlot,
    muzzleAlong,
    pattern: parsePattern(data.pattern),
  };
}

function parsePattern(raw: unknown): ShotPattern {
  if (!raw || typeof raw !== "object") {
    return defaultPattern("line");
  }
  const data = raw as Record<string, unknown>;
  const kind = typeof data.kind === "string" && isPatternKind(data.kind) ? data.kind : "line";
  const base = defaultPattern(kind);
  return {
    kind,
    count: Math.round(asNum(data.count, base.count, 1, 12)),
    spread: asNum(data.spread, base.spread, 0, Math.PI),
    width: asNum(data.width, base.width, 0, 8),
    twist: asNum(data.twist, base.twist, 0, 24),
    phase: asNum(data.phase, base.phase, -Math.PI * 2, Math.PI * 2),
    bias: asNum(data.bias, base.bias, -2, 2),
  };
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asNum(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, n));
}

function asRgb(value: unknown, fallback: readonly [number, number, number]): [number, number, number] {
  if (!Array.isArray(value) || value.length < 3) {
    return [fallback[0], fallback[1], fallback[2]];
  }
  return [
    asNum(value[0], fallback[0], 0, 1),
    asNum(value[1], fallback[1], 0, 1),
    asNum(value[2], fallback[2], 0, 1),
  ];
}
