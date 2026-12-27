/** Escuela: Rutinas. */
import type {
  LevelData,
  PathDef,
  PathPoint,
  PathType,
  TrainConfig,
  WaveConfig,
} from "../tipos/level";

const PATH_TYPES: readonly PathType[] = ["linear", "sinusoidal", "cyclic", "waypoint"];

export function parseLevelData(raw: unknown, maxLinks: number): LevelData {
  if (!isRecord(raw)) {
    throw new Error("El nivel no es un objeto JSON.");
  }
  const paths = asArray(raw.paths).map(parsePath);
  const pathIds = new Set(paths.map((path) => path.id));
  if (pathIds.size !== paths.length) {
    throw new Error("Hay rutas con id duplicado.");
  }
  return {
    id: asString(raw.id, "nivel"),
    name: asString(raw.name, "Nivel sin nombre"),
    paths,
    waves: asArray(raw.waves).map((wave) => parseWave(wave, pathIds, maxLinks)),
  };
}

function parsePath(raw: unknown): PathDef {
  if (!isRecord(raw)) {
    throw new Error("Una ruta no es un objeto.");
  }
  const type = asString(raw.type, "linear") as PathType;
  if (!PATH_TYPES.includes(type)) {
    throw new Error(`Tipo de ruta desconocido: ${type}`);
  }
  return {
    id: asString(raw.id, "path"),
    type,
    points: asArray(raw.points).map(parsePoint),
    duration: asFinite(raw.duration, 4),
    loop: Boolean(raw.loop),
    amplitude: asFinite(raw.amplitude, 1.4),
    frequency: asFinite(raw.frequency, 2),
    radiusX: asFinite(raw.radiusX, 1.8),
    radiusY: asFinite(raw.radiusY, 1.8),
  };
}

function parsePoint(raw: unknown): PathPoint {
  if (!isRecord(raw)) {
    throw new Error("Un punto de ruta no es un objeto.");
  }
  return {
    x: asFinite(raw.x, 0),
    y: asFinite(raw.y, 0),
    time: asFinite(raw.time, 0),
  };
}

function parseWave(raw: unknown, pathIds: Set<string>, maxLinks: number): WaveConfig {
  if (!isRecord(raw)) {
    throw new Error("Una oleada no es un objeto.");
  }
  const trainsRaw = Array.isArray(raw.trains) ? raw.trains : raw.spawners;
  return {
    id: asString(raw.id, "wave"),
    startTime: asFinite(raw.startTime, 0),
    nextWaveDelay: asFinite(raw.nextWaveDelay, 1),
    trains: asArray(trainsRaw).map((train) => parseTrain(train, pathIds, maxLinks)),
  };
}

function parseTrain(raw: unknown, pathIds: Set<string>, maxLinks: number): TrainConfig {
  if (!isRecord(raw)) {
    throw new Error("Un tren no es un objeto.");
  }
  const pathId = asString(raw.pathId, "");
  if (!pathIds.has(pathId)) {
    throw new Error(`El tren apunta a una ruta inexistente: ${pathId}`);
  }
  const durationRaw = raw.duration;
  const legacySpeed = asFinite(raw.enemySpeed, Number.NaN);
  const legacyHealth = asFinite(raw.enemyHealth, Number.NaN);
  return {
    id: asString(raw.id, "train"),
    pathId,
    enemyCount: Math.min(
      maxLinks,
      Math.max(1, Math.floor(asFinite(raw.enemyCount, 8))),
    ),
    spacing: Math.max(0.02, asFinite(raw.spacing, 0.1)),
    speed: Math.max(0.05, Number.isFinite(legacySpeed) ? legacySpeed : asFinite(raw.speed, 1)),
    health: Math.max(
      1,
      Math.floor(Number.isFinite(legacyHealth) ? legacyHealth : asFinite(raw.health, 1)),
    ),
    spawnInterval: Math.max(0.05, asFinite(raw.spawnInterval, 2)),
    maxActive: Math.max(1, Math.floor(asFinite(raw.maxActive, 3))),
    startDelay: Math.max(0, asFinite(raw.startDelay, 0)),
    duration:
      durationRaw === null || durationRaw === undefined
        ? null
        : Math.max(0.1, asFinite(durationRaw, 8)),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown, fallback: string): string {
  return typeof value === "string" && value.length > 0 ? value : fallback;
}

function asFinite(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}
