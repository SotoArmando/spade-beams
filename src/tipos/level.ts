export type PathType = "linear" | "sinusoidal" | "cyclic" | "waypoint";

export type PathPoint = {
  x: number;
  y: number;
  /** Segundos desde el inicio del path. Si se omite, se reparte de forma uniforme. */
  time: number;
};

export type PathDef = {
  id: string;
  type: PathType;
  points: PathPoint[];
  duration: number;
  loop: boolean;
  amplitude: number;
  frequency: number;
  radiusX: number;
  radiusY: number;
};

/** Un tren en un path. `enemyCount: 1` es una nave suelta. */
export type TrainConfig = {
  id: string;
  pathId: string;
  enemyCount: number;
  spacing: number;
  speed: number;
  health: number;
  spawnInterval: number;
  /** Máximo de trenes activos, no de naves. */
  maxActive: number;
  startDelay: number;
  /** `null` = el spawner no caduca. */
  duration: number | null;
};

export type WaveConfig = {
  id: string;
  trains: TrainConfig[];
  startTime: number;
  nextWaveDelay: number;
};

export type LevelData = {
  id: string;
  name: string;
  paths: PathDef[];
  waves: WaveConfig[];
};

export type Vec2 = {
  x: number;
  y: number;
};
