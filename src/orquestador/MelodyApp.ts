/** Escuela: Orquestador. */
import type { Engine } from "@babylonjs/core/Engines/engine";
import type { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import type { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { GAME_CONFIG } from "../estado/gameConfig";
import { FramePacing } from "../rutinas/framePacing";
import type { SpriteAtlas } from "../rutinas/spriteAtlas";
import { applyOrthoBounds, pointerToWorld } from "../rutinas/createScene";
import type { WorldBounds } from "../tipos/world";
import { getDebug } from "./gcDebugger";
import { Player } from "../ejecucion/Player";
import { PlayerSprite } from "../ui/playerSprite";
import { laneTint, writeLaneRgb } from "../matematica/color";
import { lerp } from "../matematica/lerp";
import { samplePath } from "../matematica/pathSample";
import { wrapLane } from "../matematica/wrap";
import { EnemyRenderer } from "../ui/EnemyRenderer";
import { ShotRenderer } from "../ui/ShotRenderer";
import { InputManager } from "../rutinas/InputManager";
import { CollisionSystem } from "../dominio/CollisionSystem";
import { EnemyManager } from "../ejecucion/EnemyManager";
import { PathSystem } from "../estado/PathSystem";
import { ShotTrain } from "../ejecucion/ShotTrain";
import { Starfield } from "../ui/Starfield";
import { Conductor, defaultScoreId } from "../dominio/conductor";
import { createMelodyPaths, LANE_COUNT } from "../estado/lanes";
import { NoteBeacon } from "../ui/noteFlash";
import { buildRoll, markPlayhead } from "../ui/roll";
import { SCORES } from "../estado/scores";
import { Tone } from "../ejecucion/tone";
import type { Pulse } from "../tipos/melody";

const HIT_IFRAMES = 0.55;
const MAX_TRAINS = 14;

/**
 * Laboratorio aparte: el spawn lo marca una partitura (o un Hz plano).
 * El juego y el lab de desfase no se tocan.
 */
export class MelodyApp {
  private bounds: WorldBounds;
  private hitCooldown = 0;
  private statusAcc = 0;
  private lastNote = -1;
  private filling = false;
  private readonly pacing: FramePacing;
  private readonly paths = new PathSystem();
  private readonly conductor = new Conductor();
  private readonly tone = new Tone();
  private readonly beacons: NoteBeacon;
  private readonly player: Player;
  private readonly playerSprite: PlayerSprite;
  private readonly shots: ShotTrain;
  private readonly shotView: ShotRenderer;
  private readonly enemyManager: EnemyManager;
  private readonly enemyView: EnemyRenderer;
  private readonly collisions = new CollisionSystem();
  private readonly starfield: Starfield;
  private readonly pointerWorld = new Vector3();
  private readonly ui: HTMLElement;
  private readonly onResize: () => void;
  private readonly onUi: (event: Event) => void;

  constructor(
    private readonly engine: Engine,
    private readonly scene: Scene,
    private readonly camera: FreeCamera,
    initialBounds: WorldBounds,
    private readonly input: InputManager,
    atlas: SpriteAtlas,
  ) {
    this.bounds = initialBounds;
    this.pacing = new FramePacing(
      1 / GAME_CONFIG.performance.logicHz,
      GAME_CONFIG.performance.maxLogicSteps,
    );
    this.ui = mustEl("#melody-ui");
    this.paths.replaceAll(createMelodyPaths());
    this.player = new Player();
    this.playerSprite = new PlayerSprite(scene, atlas);
    this.shots = new ShotTrain();
    this.shotView = new ShotRenderer(scene, this.shots.slotCount, null);
    this.enemyManager = new EnemyManager(this.paths, () => this.bounds);
    this.enemyView = new EnemyRenderer(scene, atlas, samplePath);
    this.beacons = new NoteBeacon(scene, (lane, dest, offset) => {
      writeLaneRgb(lane, LANE_COUNT, dest, offset);
    });
    this.starfield = new Starfield(scene, this.bounds, 36);
    this.player.reset(this.bounds);
    this.playerSprite.place(this.player.x, this.player.y);

    this.conductor.setScore(defaultScoreId());
    this.fillScoreSelect();
    this.syncPanel();
    this.rebuildRoll();

    this.onResize = (): void => {
      this.engine.resize();
      this.bounds = applyOrthoBounds(this.camera, this.engine, GAME_CONFIG.worldHeight);
      this.starfield.scatter(this.bounds);
    };
    this.onUi = (event) => this.handleUi(event);

    window.addEventListener("resize", this.onResize);
    this.ui.addEventListener("click", this.onUi);
    this.ui.addEventListener("input", this.onUi);
    this.ui.addEventListener("change", this.onUi);

    scene.onBeforeRenderObservable.add(() => this.tick());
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
    this.ui.removeEventListener("click", this.onUi);
    this.ui.removeEventListener("input", this.onUi);
    this.ui.removeEventListener("change", this.onUi);
    this.input.dispose();
    this.tone.dispose();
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
      debug?.markers.start("logic");
      for (let i = 0; i < steps; i += 1) {
        this.update(this.pacing.step);
      }
      debug?.markers.end("logic");
      this.render(this.pacing.alpha);
      this.syncPlayhead();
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

  private update(dt: number): void {
    this.hitCooldown = Math.max(0, this.hitCooldown - dt);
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
    if (this.input.isFiring) {
      this.tone.resume();
    }
    const muzzle = this.player.muzzle;
    this.shots.update(dt, this.input.isFiring, muzzle.x, muzzle.y, this.bounds);
    this.enemyManager.update(dt);
    this.enemyView.advance(dt);
    this.beacons.update(dt, this.enemyManager.trains);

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
      this.hitCooldown <= 0,
    );
    if (outcome.playerHit) {
      this.hitCooldown = HIT_IFRAMES;
    }

    const pulses = this.conductor.update(dt, {
      kills: outcome.hits,
      hits: outcome.playerHit ? 1 : 0,
    });
    for (const pulse of pulses) {
      this.tone.play(pulse.lane);
      this.beacons.pulseLane(pulse.lane);
      this.spawnPulse(pulse);
    }

    this.statusAcc += dt;
    if (this.statusAcc >= 0.2) {
      this.statusAcc = 0;
      this.syncStatus();
    }
  }

  private render(alpha: number): void {
    this.playerSprite.sync(
      lerp(this.player.prevX, this.player.x, alpha),
      lerp(this.player.prevY, this.player.y, alpha),
      this.player.animTime,
    );
    this.shotView.sync(this.shots, alpha);
    this.enemyView.sync(this.enemyManager.trains, this.paths, alpha);
    this.beacons.render(this.enemyManager.trains, this.paths, alpha);
  }

  private spawnPulse(pulse: Pulse): void {
    if (this.enemyManager.countActiveTrains() >= MAX_TRAINS) {
      return;
    }
    const train = this.enemyManager.trains.acquire();
    if (!train) {
      return;
    }
    const pathId = lanePathId(pulse.lane);
    let stack = 0;
    for (const other of this.enemyManager.trains.items) {
      if (other.isActive && other.pathId === pathId) {
        stack += 1;
      }
    }
    train.spawn(
      {
        id: `mel-lane-${pulse.lane}`,
        pathId,
        enemyCount: 1 + Math.round(pulse.accent * 2),
        spacing: 0.07,
        speed: 0.8 + pulse.accent * 0.35,
        health: 1,
        spawnInterval: 99,
        maxActive: 32,
        startDelay: 0,
        duration: null,
      },
      this.paths,
    );
    const [r, g, b] = laneTint(pulse.lane, stack, LANE_COUNT);
    train.tintR = r;
    train.tintG = g;
    train.tintB = b;
    this.beacons.followTrain(train, this.enemyManager.trains);
  }

  private handleUi(event: Event): void {
    if (this.filling) {
      return;
    }
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }
    if (target.id === "mel-kind" && target instanceof HTMLSelectElement) {
      this.conductor.setKind(target.value === "rate" ? "rate" : "melody");
      this.syncPanel();
      return;
    }
    if (target.id === "mel-score" && target instanceof HTMLSelectElement) {
      this.conductor.setScore(target.value);
      this.syncPanel();
      this.rebuildRoll();
      return;
    }
    if (target.id === "mel-bpm" && target instanceof HTMLInputElement) {
      this.conductor.setBpm(Number(target.value));
      this.syncLabels();
      return;
    }
    if (target.id === "mel-rate" && target instanceof HTMLInputElement) {
      this.conductor.setRate(Number(target.value));
      this.syncLabels();
      return;
    }
    if (target.id === "mel-stability" && target instanceof HTMLInputElement) {
      this.conductor.setStability(Number(target.value));
      this.syncLabels();
      return;
    }
    if (target.id === "mel-decay" && target instanceof HTMLInputElement) {
      this.conductor.setDecay(Number(target.value));
      this.syncLabels();
      return;
    }
    if (target.id === "mel-mute" && target instanceof HTMLInputElement) {
      this.tone.muted = target.checked;
    }
  }

  private fillScoreSelect(): void {
    const select = mustEl("#mel-score") as HTMLSelectElement;
    select.innerHTML = SCORES.map(
      (score) => `<option value="${score.id}">${escapeHtml(score.label)}</option>`,
    ).join("");
  }

  private rebuildRoll(): void {
    buildRoll(mustEl("#mel-roll"), this.conductor.getScore(), LANE_COUNT, wrapLane);
    this.lastNote = -1;
    this.syncPlayhead();
  }

  private syncPlayhead(): void {
    if (this.conductor.config.kind !== "melody") {
      return;
    }
    const index = this.conductor.noteIndex;
    if (index === this.lastNote) {
      return;
    }
    this.lastNote = index;
    markPlayhead(mustEl("#mel-roll"), index);
  }

  private syncPanel(): void {
    this.filling = true;
    const cfg = this.conductor.config;
    const score = this.conductor.getScore();
    (mustEl("#mel-kind") as HTMLSelectElement).value = cfg.kind;
    (mustEl("#mel-score") as HTMLSelectElement).value = score.id;
    const bpm = mustEl("#mel-bpm") as HTMLInputElement;
    const rate = mustEl("#mel-rate") as HTMLInputElement;
    bpm.value = String(Math.round(cfg.bpm));
    rate.value = String(cfg.rate);
    bpm.disabled = cfg.kind !== "melody";
    rate.disabled = cfg.kind !== "rate";
    (mustEl("#mel-score") as HTMLSelectElement).disabled = cfg.kind !== "melody";
    (mustEl("#mel-stability") as HTMLInputElement).value = String(cfg.impulseStability);
    (mustEl("#mel-decay") as HTMLInputElement).value = String(cfg.decayRate);
    this.filling = false;
    this.syncLabels();
    this.syncStatus();
  }

  private syncLabels(): void {
    const cfg = this.conductor.config;
    mustEl("#mel-bpm-val").textContent = `${Math.round(cfg.bpm)} BPM`;
    mustEl("#mel-rate-val").textContent = cfg.rate.toFixed(1);
    mustEl("#mel-stab-val").textContent = cfg.impulseStability.toFixed(2);
    mustEl("#mel-decay-val").textContent = `${cfg.decayRate.toFixed(1)} s`;
  }

  private syncStatus(): void {
    const info = this.conductor.info();
    const trains = this.enemyManager.countActiveTrains();
    const clock =
      info.kind === "melody"
        ? `${info.bpm.toFixed(0)} BPM · nota ${info.noteIndex + 1}/${info.noteCount}`
        : `${info.rate.toFixed(2)} Hz`;
    mustEl("#melody-status").textContent =
      `${clock} · trenes ${trains} · impulso ${info.impulse.toFixed(2)}`;
    this.syncImpulseBar(info.impulse);
  }

  private syncImpulseBar(impulse: number): void {
    const fill = mustEl("#mel-impulse-fill");
    const pct = Math.abs(impulse) * 50;
    fill.style.width = `${pct}%`;
    if (impulse >= 0) {
      fill.style.left = "50%";
      fill.classList.remove("is-neg");
    } else {
      fill.style.left = `${50 - pct}%`;
      fill.classList.add("is-neg");
    }
  }
}

function lanePathId(lane: number): string {
  return `mel-${wrapLane(lane, LANE_COUNT)}`;
}

function mustEl(selector: string): HTMLElement {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) {
    throw new Error(`No se encontró ${selector}`);
  }
  return el;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
