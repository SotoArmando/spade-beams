/** Escuela: Estado. */
export const SPRITE_SLOTS = ["player", "enemy"] as const;
export type SpriteSlot = (typeof SPRITE_SLOTS)[number];

export const SPRITE_ANGLES = [0, 90, 180, 270] as const;
export type SpriteAngle = (typeof SPRITE_ANGLES)[number];

export const SPRITE_SCALE_MIN = 25;
export const SPRITE_SCALE_MAX = 300;
export const SPRITE_SCALE_DEFAULT = 100;

export type SpriteBinding = {
  clipId: string;
  rotation: SpriteAngle;
  /** 100 = tamaño de GAME_CONFIG (jugador 1.05, enemigo 0.88). */
  scalePercent: number;
};

export type SpriteBindings = Record<SpriteSlot, SpriteBinding>;

const STORAGE_KEY = "spade-beams.sprite-bindings";

export const DEFAULT_BINDINGS: SpriteBindings = {
  player: { clipId: "idle-player", rotation: 0, scalePercent: SPRITE_SCALE_DEFAULT },
  enemy: { clipId: "idle-enemy-ship", rotation: 0, scalePercent: SPRITE_SCALE_DEFAULT },
};

export const SLOT_LABELS: Record<SpriteSlot, string> = {
  player: "Jugador",
  enemy: "Enemigo",
};

export function readStoredBindings(): SpriteBindings {
  const fallback = cloneBindings(DEFAULT_BINDINGS);
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return fallback;
    }
    return parseBindings(JSON.parse(raw) as unknown, fallback);
  } catch {
    return fallback;
  }
}

export function writeStoredBindings(bindings: SpriteBindings): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(bindings));
}

export function clearStoredBindings(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export function cloneBindings(bindings: SpriteBindings): SpriteBindings {
  return {
    player: { ...bindings.player },
    enemy: { ...bindings.enemy },
  };
}

function parseBindings(raw: unknown, fallback: SpriteBindings): SpriteBindings {
  if (!raw || typeof raw !== "object") {
    return fallback;
  }
  const data = raw as Record<string, unknown>;
  return {
    player: parseBinding(data.player, fallback.player),
    enemy: parseBinding(data.enemy, fallback.enemy),
  };
}

function parseBinding(raw: unknown, fallback: SpriteBinding): SpriteBinding {
  if (!raw || typeof raw !== "object") {
    return { ...fallback };
  }
  const data = raw as Record<string, unknown>;
  const clipId = typeof data.clipId === "string" && data.clipId ? data.clipId : fallback.clipId;
  const rotation = asAngle(data.rotation, fallback.rotation);
  const scalePercent = asScalePercent(data.scalePercent, fallback.scalePercent);
  return { clipId, rotation, scalePercent };
}

export function asScalePercent(raw: unknown, fallback = SPRITE_SCALE_DEFAULT): number {
  const value = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(SPRITE_SCALE_MAX, Math.max(SPRITE_SCALE_MIN, Math.round(value)));
}

function asAngle(raw: unknown, fallback: SpriteAngle): SpriteAngle {
  const value = typeof raw === "number" ? raw : Number(raw);
  if (value === 0 || value === 90 || value === 180 || value === 270) {
    return value;
  }
  return fallback;
}
