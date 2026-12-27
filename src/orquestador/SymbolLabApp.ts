/** Escuela: Orquestador. */
import type { Engine } from "@babylonjs/core/Engines/engine";
import type { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { GAME_CONFIG } from "../estado/gameConfig";
import { emptyDrawing, type SymbolDrawing } from "../estado/symbolDrawing";
import { fitImportToWorld } from "../matematica/fitSymbolImport";
import { movedPiece, pieceHits } from "../matematica/symbolShape";
import { applyOrthoBounds, pointerToWorld } from "../rutinas/createScene";
import { parseSvgSymbol } from "../rutinas/parseSvgSymbol";
import { SymbolView } from "../simbolos/symbolView";
import type { SymbolPiece, SymbolPoint } from "../tipos/symbol";
import type { WorldBounds } from "../tipos/world";
import { getDebug } from "./gcDebugger";
import { Starfield } from "../ui/Starfield";

const TOOLS = ["circle", "line", "star", "stroke", "move", "erase"] as const;

type SymbolTool = (typeof TOOLS)[number];

const MIN_SIZE = 0.08;
const SVG_SIZE = 4;

/**
 * Editor de símbolos. El puntero añade, mueve o borra piezas.
 * Símbolos solo las dibuja. La partida no las usa.
 */
export class SymbolLabApp {
  private bounds: WorldBounds;
  private filling = false;
  private serial = 1;
  private pieceSerial = 0;
  private selected = 0;
  private tool: SymbolTool = "circle";
  private draft: SymbolPiece | null = null;
  private drag: Drag | null = null;
  private readonly drawings: SymbolDrawing[];
  private readonly pointer = new Vector3();
  private readonly view: SymbolView;
  private readonly starfield: Starfield;
  private readonly canvas: HTMLCanvasElement;
  private readonly ui: HTMLElement;
  private readonly onResize: () => void;
  private readonly onUi: (event: Event) => void;
  private readonly onPointerDown: (event: PointerEvent) => void;
  private readonly onPointerMove: (event: PointerEvent) => void;
  private readonly onPointerUp: (event: PointerEvent) => void;

  constructor(
    private readonly engine: Engine,
    private readonly scene: Scene,
    private readonly camera: FreeCamera,
    initialBounds: WorldBounds,
  ) {
    const canvas = engine.getRenderingCanvas();
    if (!canvas) {
      throw new Error("Falta el canvas");
    }
    this.canvas = canvas;
    this.bounds = initialBounds;
    this.ui = mustEl("#symbols-ui");
    this.drawings = [emptyDrawing("simbolo-1", "Símbolo")];
    this.view = new SymbolView(scene);
    this.starfield = new Starfield(scene, this.bounds, 36);

    this.onResize = (): void => {
      this.engine.resize();
      this.bounds = applyOrthoBounds(this.camera, this.engine, GAME_CONFIG.worldHeight);
      this.starfield.scatter(this.bounds);
    };
    this.onUi = (event) => {
      if (this.filling) {
        return;
      }
      if (event.type === "click") {
        this.handleClick(event);
        return;
      }
      const target = event.target;
      if (target instanceof HTMLInputElement && target.id === "symbol-svg") {
        void this.importSvg(target);
        return;
      }
      this.readName();
    };
    this.onPointerDown = (event) => {
      this.pointerDown(event);
    };
    this.onPointerMove = (event) => {
      this.pointerMove(event);
    };
    this.onPointerUp = (event) => {
      this.pointerUp(event);
    };

    window.addEventListener("resize", this.onResize);
    this.ui.addEventListener("click", this.onUi);
    this.ui.addEventListener("input", this.onUi);
    this.ui.addEventListener("change", this.onUi);
    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    this.canvas.addEventListener("pointermove", this.onPointerMove);
    this.canvas.addEventListener("pointerup", this.onPointerUp);
    this.canvas.addEventListener("pointercancel", this.onPointerUp);
    scene.onBeforeRenderObservable.add(() => this.tick());
    scene.onAfterRenderObservable.add(() => {
      getDebug()?.markers.end("render");
    });
    this.renderList();
    this.fillControls();
    this.syncView();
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
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("pointercancel", this.onPointerUp);
    this.engine.stopRenderLoop();
    this.view.dispose();
    this.scene.dispose();
  }

  private get current(): SymbolDrawing {
    return this.drawings[this.selected] ?? this.drawings[0]!;
  }

  private tick(): void {
    const rawMs = this.engine.getDeltaTime();
    const debug = getDebug();
    debug?.beginFrame(rawMs);
    debug?.endFrame(1, this.current.pieces.length);
    debug?.markers.start("render");
  }

  private handleClick(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement)) {
      return;
    }
    const tool = target.dataset.tool;
    if (isTool(tool)) {
      this.tool = tool;
      this.drag = null;
      this.draft = null;
      this.paintTools();
      this.syncView();
      return;
    }
    const action = target.dataset.action;
    if (action === "svg") {
      mustEl<HTMLInputElement>("#symbol-svg").click();
      return;
    }
    if (action === "add") {
      this.serial += 1;
      this.drawings.push(emptyDrawing(`simbolo-${this.serial}`, `Símbolo ${this.serial}`));
      this.selected = this.drawings.length - 1;
      this.draft = null;
      this.drag = null;
      this.renderList();
      this.fillControls();
      this.syncView();
      return;
    }
    if (action === "remove" && this.drawings.length > 1) {
      this.drawings.splice(this.selected, 1);
      this.selected = Math.min(this.selected, this.drawings.length - 1);
      this.draft = null;
      this.drag = null;
      this.renderList();
      this.fillControls();
      this.syncView();
      return;
    }
    const id = target.dataset.id;
    if (!id) {
      return;
    }
    const index = this.drawings.findIndex((drawing) => drawing.id === id);
    if (index < 0 || index === this.selected) {
      return;
    }
    this.selected = index;
    this.draft = null;
    this.drag = null;
    this.renderList();
    this.fillControls();
    this.syncView();
  }

  private pointerDown(event: PointerEvent): void {
    if (event.button !== 0) {
      return;
    }
    const point = this.readPointer(event);
    if (this.tool === "erase") {
      this.eraseAt(point);
      return;
    }
    if (this.tool === "move") {
      const hit = topPiece(this.current.pieces, point.x, point.y);
      if (!hit) {
        return;
      }
      this.drag = { kind: "move", id: hit.id, x: point.x, y: point.y };
      this.canvas.setPointerCapture(event.pointerId);
      return;
    }
    this.drag = {
      kind: "draw",
      x: point.x,
      y: point.y,
      points: [{ x: point.x, y: point.y }],
    };
    this.draft = null;
    this.canvas.setPointerCapture(event.pointerId);
  }

  private pointerMove(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag) {
      return;
    }
    const point = this.readPointer(event);
    if (drag.kind === "move") {
      const dx = point.x - drag.x;
      const dy = point.y - drag.y;
      drag.x = point.x;
      drag.y = point.y;
      const pieces = this.current.pieces;
      const index = pieces.findIndex((piece) => piece.id === drag.id);
      const piece = pieces[index];
      if (piece) {
        pieces[index] = movedPiece(piece, dx, dy);
      }
      this.syncView();
      return;
    }
    if (this.tool === "stroke") {
      const last = drag.points[drag.points.length - 1];
      if (last && Math.hypot(point.x - last.x, point.y - last.y) >= MIN_SIZE) {
        drag.points.push({ x: point.x, y: point.y });
      }
      this.draft = drag.points.length >= 2 ? { id: "draft", kind: "stroke", points: drag.points } : null;
      this.syncView();
      return;
    }
    const radius = Math.hypot(point.x - drag.x, point.y - drag.y);
    if (this.tool === "circle") {
      this.draft = { id: "draft", kind: "circle", x: drag.x, y: drag.y, radius };
    } else if (this.tool === "star") {
      this.draft = { id: "draft", kind: "star", x: drag.x, y: drag.y, radius };
    } else if (this.tool === "line") {
      this.draft = { id: "draft", kind: "line", ax: drag.x, ay: drag.y, bx: point.x, by: point.y };
    }
    this.syncView();
  }

  private pointerUp(event: PointerEvent): void {
    if (this.canvas.hasPointerCapture(event.pointerId)) {
      this.canvas.releasePointerCapture(event.pointerId);
    }
    const drag = this.drag;
    this.drag = null;
    if (!drag || drag.kind === "move") {
      this.draft = null;
      this.syncView();
      this.paintStatus();
      return;
    }
    const end = this.readPointer(event);
    const piece = this.finishedPiece(drag, end);
    this.draft = null;
    if (piece) {
      this.current.pieces.push(piece);
    }
    this.syncView();
    this.paintStatus();
  }

  private finishedPiece(drag: DrawDrag, end: SymbolPoint): SymbolPiece | null {
    if (this.tool === "stroke") {
      if (drag.points.length < 2) {
        return null;
      }
      return {
        id: this.nextPieceId(),
        kind: "stroke",
        points: drag.points.map((point) => ({ ...point })),
      };
    }
    const radius = Math.hypot(end.x - drag.x, end.y - drag.y);
    if (this.tool === "line") {
      const length = Math.hypot(end.x - drag.x, end.y - drag.y);
      return length >= MIN_SIZE
        ? { id: this.nextPieceId(), kind: "line", ax: drag.x, ay: drag.y, bx: end.x, by: end.y }
        : null;
    }
    if (this.tool === "circle" && radius >= MIN_SIZE) {
      return { id: this.nextPieceId(), kind: "circle", x: drag.x, y: drag.y, radius };
    }
    if (this.tool === "star" && radius >= MIN_SIZE) {
      return { id: this.nextPieceId(), kind: "star", x: drag.x, y: drag.y, radius };
    }
    return null;
  }

  private eraseAt(point: SymbolPoint): void {
    const hit = topPiece(this.current.pieces, point.x, point.y);
    if (!hit) {
      return;
    }
    const pieces = this.current.pieces;
    const index = pieces.findIndex((piece) => piece.id === hit.id);
    if (index >= 0) {
      pieces.splice(index, 1);
    }
    this.syncView();
    this.paintStatus();
  }

  private readPointer(event: PointerEvent): SymbolPoint {
    const coords = canvasCoords(this.canvas, event);
    pointerToWorld(this.scene, this.camera, coords.x, coords.y, this.pointer);
    return { x: this.pointer.x, y: this.pointer.y };
  }

  private async importSvg(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = "";
    if (!file) {
      return;
    }
    let markup = "";
    try {
      markup = await file.text();
    } catch {
      setText("symbols-status", "No se pudo leer el SVG.");
      return;
    }
    const pieces = fitImportToWorld(parseSvgSymbol(markup), SVG_SIZE, () => this.nextPieceId());
    if (pieces.length === 0) {
      setText("symbols-status", "El SVG no trajo piezas.");
      return;
    }
    this.current.pieces.push(...pieces);
    const base = file.name.replace(/\.svg$/i, "").trim();
    if (base && this.current.pieces.length === pieces.length) {
      this.current.name = base.slice(0, 32);
      this.filling = true;
      setValue("symbol-name", this.current.name);
      this.filling = false;
      const button = this.ui.querySelector<HTMLButtonElement>(
        `button[data-id="${this.current.id}"]`,
      );
      if (button) {
        button.textContent = this.current.name;
      }
    }
    this.syncView();
    this.paintStatus();
  }

  private readName(): void {
    const drawing = this.current;
    drawing.name = textValue("symbol-name") || drawing.name;
    this.paintStatus();
    const button = this.ui.querySelector<HTMLButtonElement>(`button[data-id="${drawing.id}"]`);
    if (button) {
      button.textContent = drawing.name;
    }
  }

  private fillControls(): void {
    this.filling = true;
    setValue("symbol-name", this.current.name);
    this.filling = false;
    this.paintTools();
    this.paintStatus();
  }

  private paintTools(): void {
    const buttons = this.ui.querySelectorAll<HTMLButtonElement>("[data-tool]");
    for (const button of buttons) {
      button.classList.toggle("is-selected", button.dataset.tool === this.tool);
    }
  }

  private paintStatus(): void {
    const drawing = this.current;
    const count = drawing.pieces.length;
    const noun = count === 1 ? "pieza" : "piezas";
    setText("symbols-status", `${drawing.name} · ${count} ${noun}`);
  }

  private renderList(): void {
    const list = mustEl("#symbol-list");
    list.replaceChildren();
    for (const drawing of this.drawings) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "list-item";
      button.dataset.id = drawing.id;
      button.textContent = drawing.name;
      button.classList.toggle("is-selected", drawing === this.current);
      list.appendChild(button);
    }
  }

  private syncView(): void {
    const pieces = this.draft ? [...this.current.pieces, this.draft] : this.current.pieces;
    this.view.sync(pieces);
  }

  private nextPieceId(): string {
    this.pieceSerial += 1;
    return `pieza-${this.pieceSerial}`;
  }
}

type DrawDrag = { kind: "draw"; x: number; y: number; points: SymbolPoint[] };
type MoveDrag = { kind: "move"; id: string; x: number; y: number };
type Drag = DrawDrag | MoveDrag;

function topPiece(pieces: readonly SymbolPiece[], x: number, y: number): SymbolPiece | null {
  for (let i = pieces.length - 1; i >= 0; i -= 1) {
    const piece = pieces[i];
    if (piece && pieceHits(piece, x, y)) {
      return piece;
    }
  }
  return null;
}

function isTool(value: string | undefined): value is SymbolTool {
  return TOOLS.some((tool) => tool === value);
}

function canvasCoords(canvas: HTMLCanvasElement, event: PointerEvent): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (canvas.width / rect.width),
    y: (event.clientY - rect.top) * (canvas.height / rect.height),
  };
}

function mustEl<T extends HTMLElement>(selector: string): T {
  const node = document.querySelector<T>(selector);
  if (!node) {
    throw new Error(`Falta ${selector}`);
  }
  return node;
}

function textValue(id: string): string {
  const node = document.querySelector<HTMLInputElement>(`#${id}`);
  return node?.value ?? "";
}

function setValue(id: string, value: string): void {
  const node = document.querySelector<HTMLInputElement>(`#${id}`);
  if (node) {
    node.value = value;
  }
}

function setText(id: string, value: string): void {
  const node = document.querySelector<HTMLElement>(`#${id}`);
  if (node) {
    node.textContent = value;
  }
}
