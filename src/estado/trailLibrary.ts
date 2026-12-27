/** Escuela: Estado. */
import {
  cloneTrail,
  TRAIL_PRESETS,
  type TrailFamily,
  type TrailHeadShape,
} from "./trailFamily";

const STORAGE_KEY = "spade-beams.trail-library";

const HEAD_SHAPES: readonly TrailHeadShape[] = [
  "square",
  "circle",
  "arrow",
  "diamond",
  "hex",
  "star",
];

/** Estelas guardadas desde el laboratorio. Sobreviven al recargar. */
export function readStoredTrails(): TrailFamily[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .map((item) => parseTrail(item))
      .filter((item): item is TrailFamily => item !== null);
  } catch {
    return [];
  }
}

export function writeStoredTrails(trails: readonly TrailFamily[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(trails.map((trail) => cloneTrail(trail))));
}

export function upsertStoredTrail(trail: TrailFamily): TrailFamily[] {
  const list = readStoredTrails();
  const copy = cloneTrail(trail);
  const index = list.findIndex((item) => item.id === copy.id);
  if (index >= 0) {
    list[index] = copy;
  } else {
    list.push(copy);
  }
  writeStoredTrails(list);
  return list;
}

export function removeStoredTrail(id: string): TrailFamily[] {
  const list = readStoredTrails().filter((item) => item.id !== id);
  writeStoredTrails(list);
  return list;
}

/** Presets de fábrica + guardados (los guardados pisan el mismo id). */
export function loadTrailCatalog(): TrailFamily[] {
  const byId = new Map<string, TrailFamily>();
  for (const preset of TRAIL_PRESETS) {
    byId.set(preset.id, cloneTrail(preset));
  }
  for (const saved of readStoredTrails()) {
    byId.set(saved.id, cloneTrail(saved));
  }
  return [...byId.values()];
}

function parseTrail(raw: unknown): TrailFamily | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const data = raw as Record<string, unknown>;
  const id = asString(data.id);
  const name = asString(data.name);
  if (!id || !name) {
    return null;
  }
  const headShape = asHeadShape(data.headShape) ?? "circle";
  return {
    id,
    name,
    length: asNum(data.length, 2, 0.3, 8),
    width: asNum(data.width, 0.18, 0.02, 0.5),
    taper: asNum(data.taper, 0.5, 0, 1),
    fade: asNum(data.fade, 0.5, 0, 1),
    glow: asNum(data.glow, 1, 0, 3),
    head: asNum(data.head, 1, 0, 2),
    headShape,
    headClipId: typeof data.headClipId === "string" ? data.headClipId : "",
    fire: Math.round(asNum(data.fire, 0, 0, 16)),
    speed: asNum(data.speed, 12, 4, 28),
    coreColor: asRgb(data.coreColor, [1, 0.98, 0.92]),
    edgeColor: asRgb(data.edgeColor, [1, 0.42, 0.05]),
    soloHead: Boolean(data.soloHead),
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

function asHeadShape(value: unknown): TrailHeadShape | null {
  return typeof value === "string" && HEAD_SHAPES.includes(value as TrailHeadShape)
    ? (value as TrailHeadShape)
    : null;
}
