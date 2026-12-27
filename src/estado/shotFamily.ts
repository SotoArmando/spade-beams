/** Escuela: Estado. */
import { GAME_CONFIG } from "./gameConfig";
import { trailHeadSize, type TrailFamily } from "./trailFamily";

/** Prefijo de clips de PixelProjectiles (mismo que `projectileAtlas`). */
const PIXEL_CLIP_PREFIX = "pixel-";

export type Rgb = readonly [number, number, number];

/**
 * Números de una cinta de disparo.
 * El tren no cambia: hornea cada eslabón y lo avanza.
 * La familia dice cuántos salen juntos, hacia dónde y cómo se ven.
 */
export type ShotFamily = {
  id: string;
  name: string;
  speed: number;
  spacing: number;
  halfWidth: number;
  halfHeight: number;
  /** Rayos de una misma ráfaga. 1 es la línea del juego. */
  beams: number;
  /** Abanico total, en radianes, centrado hacia arriba. */
  spread: number;
  width: number;
  height: number;
  /** 0 esconde el resplandor. 1 lo deja del mismo grosor que el núcleo. */
  glow: number;
  sparks: number;
  coreColor: Rgb;
  glowColor: Rgb;
  /** Vacío: la cinta se dibuja con cajas. Si no, un clip de `src/assets/shooting`. */
  clipId: string;
  /** Grados extra del dibujo, encima del rumbo. 0 deja el arte como viene. */
  turn: number;
  /** El sprite conserva el alto y el ancho del PNG. Si no, largo y grosor lo estiran. */
  keepAspect: boolean;
  /** Id de `AuraFamily`. Vacío: sin aura. */
  auraId: string;
  maxSlots: number;
};

const PROJECTILE = GAME_CONFIG.projectile;

/** La línea que ya usa la partida. */
export const LINE_FAMILY: ShotFamily = {
  id: "linea",
  name: "Línea",
  speed: PROJECTILE.speed,
  spacing: PROJECTILE.spacing,
  halfWidth: PROJECTILE.halfWidth,
  halfHeight: PROJECTILE.halfHeight,
  beams: 1,
  spread: 0,
  width: 0.1,
  height: 0.42,
  glow: 0,
  sparks: 0,
  coreColor: [0.95, 0.95, 0.35],
  glowColor: [0.95, 0.95, 0.35],
  clipId: "",
  turn: 0,
  keepAspect: true,
  auraId: "",
  maxSlots: PROJECTILE.maxSlots,
};

/** Siete haces estrechos, blanco caliente con resplandor dorado. */
export const FAN_FAMILY: ShotFamily = {
  id: "abanico",
  name: "Abanico",
  speed: 16,
  spacing: 0.26,
  halfWidth: 0.05,
  halfHeight: 0.28,
  beams: 7,
  spread: (22 * Math.PI) / 180,
  width: 0.045,
  height: 0.92,
  glow: 2.2,
  sparks: 2,
  coreColor: [1, 0.97, 0.82],
  glowColor: [1, 0.72, 0.12],
  clipId: "",
  turn: 0,
  keepAspect: true,
  auraId: "sayayin",
  maxSlots: 384,
};

export const SHOT_PRESETS: readonly ShotFamily[] = [LINE_FAMILY, FAN_FAMILY];

export function cloneFamily(source: ShotFamily, id = source.id, name = source.name): ShotFamily {
  return {
    ...source,
    id,
    name,
    coreColor: [source.coreColor[0], source.coreColor[1], source.coreColor[2]],
    glowColor: [source.glowColor[0], source.glowColor[1], source.glowColor[2]],
  };
}

/**
 * Estela guardada → familia de disparo.
 * Grosor/cabeza y glow siguen la misma fórmula que /trails.
 */
export function shotFromTrail(trail: TrailFamily, maxSlots: number): ShotFamily {
  const size = trailHeadSize(trail);
  const pixel = trail.headClipId.startsWith(PIXEL_CLIP_PREFIX);
  return {
    id: `trail-${trail.id}`,
    name: trail.name,
    speed: trail.speed,
    spacing: Math.max(0.14, size * 0.85),
    halfWidth: size * 0.45,
    halfHeight: size * 0.55,
    beams: 1,
    spread: 0,
    // Lado largo = headSize de trails; keepAspect reparte el aspect del PNG.
    width: size,
    height: size,
    glow: trail.glow,
    sparks: trail.soloHead ? 0 : Math.min(4, Math.round(trail.fire / 4)),
    coreColor: [trail.coreColor[0], trail.coreColor[1], trail.coreColor[2]],
    glowColor: [trail.edgeColor[0], trail.edgeColor[1], trail.edgeColor[2]],
    clipId: trail.headClipId,
    // Arte PixelProjectiles mira a +X; el rumbo 0 del tren es +Y.
    turn: pixel ? 270 : 0,
    keepAspect: true,
    auraId: "",
    maxSlots,
  };
}
