/** Escuela: Estado. */
export type Rgb = readonly [number, number, number];

/**
 * Receta del aura que envuelve un disparo.
 * No es una estela de /trails: es la cáscara de ki alrededor de la bala.
 */
export type AuraFamily = {
  id: string;
  name: string;
  /** Multiplica el tamaño del proyectil para el envoltorio. */
  scale: number;
  /** 0 casi quieto. 1 flamea fuerte. */
  flicker: number;
  coreColor: Rgb;
  edgeColor: Rgb;
  /** Distancia del rastro de ecos detrás. 0 lo apaga. */
  wakeLength: number;
  /** Reservado: el grosor lo marca la cáscara. */
  wakeWidth: number;
};

/** Oro dentado como el de la transformación sayayin. */
export const SAIYAN_AURA: AuraFamily = {
  id: "sayayin",
  name: "Sayayin",
  scale: 2.4,
  flicker: 1,
  coreColor: [1, 0.99, 0.94],
  edgeColor: [1, 0.84, 0.18],
  wakeLength: 0,
  wakeWidth: 0,
};

export const CYAN_AURA: AuraFamily = {
  id: "cian",
  name: "Cian",
  scale: 2.3,
  flicker: 1,
  coreColor: [0.95, 1, 1],
  edgeColor: [0.25, 0.88, 1],
  wakeLength: 0,
  wakeWidth: 0,
};

export const WHITE_AURA: AuraFamily = {
  id: "blanco",
  name: "Blanco",
  scale: 2.3,
  flicker: 1,
  coreColor: [1, 1, 1],
  edgeColor: [0.9, 0.94, 1],
  wakeLength: 0,
  wakeWidth: 0,
};

export const AURA_PRESETS: readonly AuraFamily[] = [SAIYAN_AURA, CYAN_AURA, WHITE_AURA];

export function cloneAura(source: AuraFamily, id = source.id, name = source.name): AuraFamily {
  return {
    ...source,
    id,
    name,
    coreColor: [source.coreColor[0], source.coreColor[1], source.coreColor[2]],
    edgeColor: [source.edgeColor[0], source.edgeColor[1], source.edgeColor[2]],
  };
}
