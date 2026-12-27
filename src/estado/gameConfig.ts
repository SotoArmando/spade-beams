/** Escuela: Estado. */
/**
 * Ajustes jugables y de rendimiento.
 * Toda la tunación del prototipo vive aquí para no buscar números mágicos.
 */
export const GAME_CONFIG = {
  /** Alto del mundo en unidades Babylon. El ancho sigue el aspect ratio. */
  worldHeight: 16,

  player: {
    speed: 11,
    touchFollow: 18,
    halfWidth: 0.32,
    halfHeight: 0.42,
    startYFactor: 0.78,
    spriteSize: 1.05,
    /** Cañones interiores (cerca del fuselaje), mundo. */
    cannonInnerX: 0.22,
    /** Cañones exteriores (punta de ala), mundo. */
    cannonOuterX: 0.42,
  },

  enemy: {
    halfWidth: 0.36,
    halfHeight: 0.36,
    spriteSize: 0.88,
    maxInstances: 256,
    trainPoolSize: 32,
    maxLinksPerTrain: 32,
  },

  projectile: {
    speed: 18,
    halfWidth: 0.07,
    halfHeight: 0.22,
    /** Distancia en mundo entre eslabones. El intervalo de boca es spacing / speed. */
    spacing: 0.32,
    /** Más que la altura visible: los de fuera no se instancian. */
    maxSlots: 96,
  },

  performance: {
    /** Lógica fija. El render sigue el vsync del monitor. */
    logicHz: 60,
    /** Tope de updates lógicos por frame de pantalla (anti spiral of death). */
    maxLogicSteps: 5,
    /** Evita saltos enormes si la pestaña se duerme (lab / editor). */
    maxDelta: 1 / 30,
    /** Tope de DPR para no pintar a 3x en móviles. */
    maxDevicePixelRatio: 2,
  },
} as const;

export type GameConfig = typeof GAME_CONFIG;
