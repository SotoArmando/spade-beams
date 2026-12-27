/** Escuela: Orquestador. */
import { GAME_CONFIG } from "../estado/gameConfig";
import { flushWaves } from "./flushWaves";
import type { EnemyManager } from "../ejecucion/EnemyManager";
import type { PathSystem } from "../estado/PathSystem";
import type { WaveManager } from "../dominio/WaveManager";
import type { LevelData } from "../tipos/level";
import { parseLevelData } from "../rutinas/validateLevel";

export function loadLevel(
  levelData: LevelData,
  ctx: {
    paths: PathSystem;
    enemies: EnemyManager;
    waves: WaveManager;
  },
): LevelData {
  const level = parseLevelData(levelData, GAME_CONFIG.enemy.maxLinksPerTrain);
  ctx.enemies.clearAll();
  ctx.paths.replaceAll(level.paths);
  ctx.waves.load(level.waves);
  ctx.waves.start();
  flushWaves(ctx.waves, ctx.enemies);
  return level;
}
