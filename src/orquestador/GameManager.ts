/** Escuela: Orquestador. */
import type { Engine } from "@babylonjs/core/Engines/engine";
import type { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import type { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { GAME_CONFIG } from "../estado/gameConfig";
import { readDefaultLoadout } from "../estado/shotLibrary";
import { FramePacing } from "../rutinas/framePacing";
import type { SpriteAtlas } from "../rutinas/spriteAtlas";
import { applyOrthoBounds, pointerToWorld } from "../rutinas/createScene";
import type { GameState, WorldBounds } from "../tipos/world";
import { Player } from "../ejecucion/Player";
import { PlayerSprite } from "../ui/playerSprite";
import { lerp } from "../matematica/lerp";
import { samplePath } from "../matematica/pathSample";
import { EnemyRenderer } from "../ui/EnemyRenderer";
import { ShotAuraView } from "../ui/ShotAuraView";
import { ShotBirthView } from "../ui/ShotBirthView";
import { ShotRenderer } from "../ui/ShotRenderer";
import { flushWaves } from "./flushWaves";
import { getDebug } from "./gcDebugger";
import { InputManager } from "../rutinas/InputManager";
import { CollisionSystem } from "../dominio/CollisionSystem";
import { EnemyManager } from "../ejecucion/EnemyManager";
import { PathSystem } from "../estado/PathSystem";
import { ShotTrain } from "../ejecucion/ShotTrain";
import { WaveManager } from "../dominio/WaveManager";
import { Starfield } from "../ui/Starfield";
import { DEFAULT_LEVEL } from "../estado/defaultLevel";
import { loadLevel } from "./loadLevel";
import { readStoredLevel } from "../rutinas/storage";

type Hud = {
  score: HTMLElement;
  wave: HTMLElement;
  overlay: HTMLElement;
  overlayTitle: HTMLElement;
  overlayHint: HTMLElement;
  finalScore: HTMLElement;
};

/**
 * update() = lógica a 60 Hz fijos.
 * render(alpha) = dibujo al vsync, poses interpoladas.
 */
export class GameManager {
  private state: GameState = "playing";
  private score = 0;
  private bounds: WorldBounds;
  private readonly pointerWorld = new Vector3();
  private readonly player: Player;
  private readonly playerSprite: PlayerSprite;
  private readonly shots: ShotTrain;
  private readonly shotView: ShotRenderer;
  private readonly auraView: ShotAuraView;
  private readonly birthView: ShotBirthView;
  private readonly paths = new PathSystem();
  private readonly enemyManager: EnemyManager;
  private readonly enemyView: EnemyRenderer;
  private readonly waves: WaveManager;
  private readonly collisions = new CollisionSystem();
  private readonly starfield: Starfield;
  private readonly hud: Hud;
  private readonly onResize: () => void;
  private readonly pacing: FramePacing;
  private lastWaveShown = -1;
  private time = 0;

  constructor(
    private readonly engine: Engine,
    private readonly scene: Scene,
    private readonly camera: FreeCamera,
    initialBounds: WorldBounds,
    private readonly input: InputManager,
    atlas: SpriteAtlas,
    projectiles: SpriteAtlas | null = null,
  ) {
    this.bounds = initialBounds;
    this.pacing = new FramePacing(
      1 / GAME_CONFIG.performance.logicHz,
      GAME_CONFIG.performance.maxLogicSteps,
    );
    this.hud = {
      score: mustEl("#score"),
      wave: mustEl("#wave"),
      overlay: mustEl("#overlay"),
      overlayTitle: mustEl("#overlay-title"),
      overlayHint: mustEl("#overlay-hint"),
      finalScore: mustEl("#final-score"),
    };

    this.player = new Player();
    this.playerSprite = new PlayerSprite(scene, atlas);
    const loadout = readDefaultLoadout();
    this.shots = new ShotTrain(loadout);
    this.shotView = new ShotRenderer(scene, this.shots.slotCount, atlas, projectiles);
    this.auraView = new ShotAuraView(scene, this.shots.slotCount);
    this.birthView = new ShotBirthView(scene, this.shots.slotCount, projectiles);

    this.enemyManager = new EnemyManager(this.paths, () => this.bounds);
    this.enemyView = new EnemyRenderer(scene, atlas, samplePath);
    this.waves = new WaveManager();
    this.starfield = new Starfield(scene, this.bounds);
    this.resetRun();

    this.onResize = (): void => {
      this.engine.resize();
      this.bounds = applyOrthoBounds(this.camera, this.engine, GAME_CONFIG.worldHeight);
      this.starfield.scatter(this.bounds);
    };
    window.addEventListener("resize", this.onResize);

    scene.onBeforeRenderObservable.add(() => {
      this.tick();
    });
    scene.onAfterRenderObservable.add(() => {
      getDebug()?.markers.end("render");
    });
  }

  start(): void {
    this.engine.runRenderLoop(() => {
      this.scene.render();
    });
  }

  dispose(): void {
    window.removeEventListener("resize", this.onResize);
    this.input.dispose();
    this.engine.stopRenderLoop();
    this.scene.dispose();
  }

  private tick(): void {
    const rawMs = this.engine.getDeltaTime();
    const debug = getDebug();
    debug?.beginFrame(rawMs);
    const dt = rawMs / 1000;
    const steps = this.pacing.consume(dt);

    try {
      if (this.state === "gameover") {
        if (this.input.consumeRestart()) {
          this.resetRun();
        }
        this.render(1);
        return;
      }

      this.input.consumeRestart();

      debug?.markers.start("logic");
      for (let i = 0; i < steps; i += 1) {
        if (!this.update(this.pacing.step)) {
          break;
        }
      }
      debug?.markers.end("logic");

      this.render(this.pacing.alpha);
    } finally {
      debug?.endFrame(
        this.enemyManager.countActiveTrains(),
        this.enemyManager.countAliveSlots(),
        this.pacing.steps,
        this.pacing.alpha,
      );
      debug?.markers.start("render");
    }
  }

  private update(dt: number): boolean {
    const aim = this.input.pointerActive
      ? pointerToWorld(
          this.scene,
          this.camera,
          this.input.pointerX,
          this.input.pointerY,
          this.pointerWorld,
        )
      : null;

    this.player.update(dt, this.input, this.bounds, aim);
    const muzzle = this.player.muzzle;
    this.shots.update(dt, this.input.isFiring, muzzle.x, muzzle.y, this.bounds);
    this.waves.see(
      this.enemyManager.allSpawnersFinished(),
      this.enemyManager.hasActiveEnemies(),
    );
    this.waves.update(dt);
    flushWaves(this.waves, this.enemyManager);
    debugMark("trains", () => {
      this.enemyManager.update(dt);
      this.enemyView.advance(dt);
    });

    this.syncWaveHud();

    const debug = getDebug();
    debug?.markers.start("collisions");
    const outcome = this.collisions.resolve(
      this.player,
      this.shots,
      this.enemyManager.trains,
      this.paths,
      (strike) => {
        if (strike.shotSlot !== null) {
          this.shots.kill(strike.shotSlot);
        }
        const train = this.enemyManager.trains.items[strike.trainIndex];
        return train ? train.hit(strike.linkIndex, strike.damage) : false;
      },
    );
    debug?.markers.end("collisions");
    if (outcome.hits > 0) {
      this.score += outcome.hits * 100;
      this.hud.score.textContent = `SCORE ${this.score}`;
    }
    if (outcome.playerHit) {
      this.endRun("lose");
      return false;
    }
    if (this.waves.isLevelComplete()) {
      this.endRun("win");
      return false;
    }
    return true;
  }

  private render(alpha: number): void {
    this.time += this.engine.getDeltaTime() / 1000;
    this.playerSprite.sync(
      lerp(this.player.prevX, this.player.x, alpha),
      lerp(this.player.prevY, this.player.y, alpha),
      this.player.animTime,
    );
    this.shotView.sync(this.shots, alpha, this.time);
    this.auraView.sync(this.shots, null, this.time, alpha);
    this.birthView.sync(this.shots);
    this.enemyView.sync(this.enemyManager.trains, this.paths, alpha);
  }

  private resetRun(): void {
    this.state = "playing";
    this.score = 0;
    this.lastWaveShown = -1;
    this.hud.score.textContent = "SCORE 0";
    this.hud.wave.textContent = "OLEADA —";
    this.hud.overlay.hidden = true;
    this.player.reset(this.bounds);
    this.playerSprite.setEnabled(true);
    this.playerSprite.place(this.player.x, this.player.y);
    this.shots.clear();
    this.auraView.clear();
    this.birthView.clear();
    const level = readStoredLevel(GAME_CONFIG.enemy.maxLinksPerTrain) ?? DEFAULT_LEVEL;
    loadLevel(level, {
      paths: this.paths,
      enemies: this.enemyManager,
      waves: this.waves,
    });
    this.syncWaveHud();
    this.render(1);
  }

  private endRun(result: "win" | "lose"): void {
    this.state = "gameover";
    this.playerSprite.setEnabled(false);
    this.hud.overlayTitle.textContent = result === "win" ? "VICTORIA" : "GAME OVER";
    this.hud.overlayHint.textContent =
      result === "win"
        ? "Nivel completado. Toca o pulsa espacio para repetir"
        : "Toca o pulsa espacio para reiniciar";
    this.hud.finalScore.textContent = `Puntuación ${this.score}`;
    this.hud.overlay.hidden = false;
  }

  private syncWaveHud(): void {
    const index = this.waves.displayIndex;
    if (index === this.lastWaveShown) {
      return;
    }
    this.lastWaveShown = index;
    const total = Math.max(1, this.waves.waves.length);
    this.hud.wave.textContent = `OLEADA ${index + 1} / ${total}`;
  }
}

function debugMark(name: string, work: () => void): void {
  const debug = getDebug();
  debug?.markers.start(name);
  work();
  debug?.markers.end(name);
}

function mustEl(selector: string): HTMLElement {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) {
    throw new Error(`No se encontró ${selector}`);
  }
  return el;
}
