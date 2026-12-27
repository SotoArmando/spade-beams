/** Escuela: Orquestador. */
import type { EnemyManager } from "../ejecucion/EnemyManager";
import type { WaveManager } from "../dominio/WaveManager";

/** Escuela: Orquestador. Cumple en Ejecución las órdenes que Dominio ya dejó. */
export function flushWaves(waves: WaveManager, enemies: EnemyManager): void {
  for (const order of waves.drain()) {
    if (order.kind === "clear") {
      enemies.removeAllSpawners();
    } else {
      for (const train of order.trains) {
        enemies.addSpawner(train);
      }
    }
  }
}
