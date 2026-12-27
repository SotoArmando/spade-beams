/** Escuela: Orquestador. */
import { GAME_CONFIG } from "../estado/gameConfig";
import { createEngine } from "../rutinas/createEngine";
import { createGameScene } from "../rutinas/createScene";
import { bindRouteClicks, getRoute } from "../rutinas/router";
import { createProjectileAtlas } from "../rutinas/projectileAtlas";
import { createSpriteAtlas } from "../rutinas/spriteAtlas";
import { installDebug } from "./gcDebugger";
import { EditorApp } from "./EditorApp";
import { GameManager } from "./GameManager";
import { InputManager } from "../rutinas/InputManager";
import { LabApp } from "./LabApp";
import { MelodyApp } from "./MelodyApp";
import { ShotLabApp } from "./ShotLabApp";
import { SymbolLabApp } from "./SymbolLabApp";
import { TrailLabApp } from "./TrailLabApp";
import { SpriteStudioApp } from "./SpriteStudioApp";
import { mountHaloMenu } from "../ui/haloMenu";

const debug = installDebug();

const canvas = document.querySelector<HTMLCanvasElement>("#renderCanvas");
if (!canvas) {
  throw new Error("Falta #renderCanvas en index.html");
}

canvas.tabIndex = 0;

const gameUi = document.querySelector<HTMLElement>("#game-ui");
const editorUi = document.querySelector<HTMLElement>("#editor-ui");
const labUi = document.querySelector<HTMLElement>("#lab-ui");
const melodyUi = document.querySelector<HTMLElement>("#melody-ui");
const spritesUi = document.querySelector<HTMLElement>("#sprites-ui");
const shotsUi = document.querySelector<HTMLElement>("#shots-ui");
const trailsUi = document.querySelector<HTMLElement>("#trails-ui");
const symbolsUi = document.querySelector<HTMLElement>("#symbols-ui");
if (!gameUi || !editorUi || !labUi || !melodyUi || !spritesUi || !shotsUi || !trailsUi || !symbolsUi) {
  throw new Error("Faltan los paneles de ruta");
}

const engine = createEngine(canvas, GAME_CONFIG.performance.maxDevicePixelRatio);
let session: { dispose(): void } | null = null;
let bootId = 0;

async function boot(): Promise<void> {
  if (
    !canvas ||
    !gameUi ||
    !editorUi ||
    !labUi ||
    !melodyUi ||
    !spritesUi ||
    !shotsUi ||
    !trailsUi ||
    !symbolsUi
  ) {
    return;
  }

  const id = ++bootId;
  session?.dispose();
  session = null;

  const route = getRoute();
  gameUi.hidden = route !== "game";
  editorUi.hidden = route !== "editor";
  labUi.hidden = route !== "lab";
  melodyUi.hidden = route !== "melody";
  spritesUi.hidden = route !== "sprites";
  shotsUi.hidden = route !== "shots";
  trailsUi.hidden = route !== "trails";
  symbolsUi.hidden = route !== "symbols";
  document.body.classList.toggle("is-editor", route === "editor");
  document.body.classList.toggle("is-lab", route === "lab");
  document.body.classList.toggle("is-melody", route === "melody");
  document.body.classList.toggle("is-sprites", route === "sprites");
  document.body.classList.toggle("is-shots", route === "shots");
  document.body.classList.toggle("is-trails", route === "trails");
  document.body.classList.toggle("is-symbols", route === "symbols");
  const overlay = document.querySelector<HTMLElement>("#overlay");
  if (overlay) {
    overlay.hidden = true;
  }

  const { scene, camera, bounds } = createGameScene(engine, GAME_CONFIG.worldHeight);
  if (route === "lab") {
    const lab = new LabApp(engine, scene, camera, bounds);
    lab.start();
    session = lab;
    return;
  }
  if (route === "trails") {
    const projectiles = await createProjectileAtlas(scene);
    if (id !== bootId) {
      scene.dispose();
      return;
    }
    const trails = new TrailLabApp(engine, scene, camera, bounds, projectiles);
    trails.start();
    session = trails;
    return;
  }
  if (route === "symbols") {
    const symbols = new SymbolLabApp(engine, scene, camera, bounds);
    symbols.start();
    session = symbols;
    return;
  }
  if (route === "shots") {
    const [atlas, projectiles] = await Promise.all([
      createSpriteAtlas(scene),
      createProjectileAtlas(scene),
    ]);
    if (id !== bootId) {
      scene.dispose();
      return;
    }
    canvas.focus();
    const input = new InputManager(canvas);
    const shots = new ShotLabApp(engine, scene, camera, bounds, atlas, input, projectiles);
    shots.start();
    session = shots;
    return;
  }

  const atlas = await createSpriteAtlas(scene);
  if (id !== bootId) {
    scene.dispose();
    return;
  }

  if (route === "editor") {
    const editor = new EditorApp(engine, scene, camera, bounds, canvas, atlas);
    editor.start();
    session = editor;
    return;
  }
  if (route === "melody") {
    canvas.focus();
    const input = new InputManager(canvas);
    const melody = new MelodyApp(engine, scene, camera, bounds, input, atlas);
    melody.start();
    session = melody;
    return;
  }
  if (route === "sprites") {
    const studio = new SpriteStudioApp(engine, scene, camera, bounds, atlas);
    studio.start();
    session = studio;
    return;
  }

  const projectiles = await createProjectileAtlas(scene);
  if (id !== bootId) {
    scene.dispose();
    return;
  }
  canvas.focus();
  const input = new InputManager(canvas);
  const game = new GameManager(engine, scene, camera, bounds, input, atlas, projectiles);
  game.start();
  session = game;
}

mountHaloMenu();

bindRouteClicks(document);
window.addEventListener("popstate", boot);
window.addEventListener("app:route", boot);
window.addEventListener("beforeunload", () => {
  session?.dispose();
  debug.dispose();
  engine.dispose();
}, { once: true });

void boot().catch((error: unknown) => {
  console.error("No se pudo arrancar", error);
});
