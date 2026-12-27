/** Escuela: Rutinas. */
import type { SymbolImport } from "../matematica/fitSymbolImport";
import type { SymbolPoint } from "../tipos/symbol";

const PATH_STEP = 4;
const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * Lee un SVG en texto y saca trazos, círculos y líneas en coordenadas del SVG.
 * No escala al mundo: eso lo hace Matemática.
 */
export function parseSvgSymbol(markup: string): SymbolImport {
  const document = new DOMParser().parseFromString(markup, "image/svg+xml");
  if (document.querySelector("parsererror")) {
    return { strokes: [], circles: [], lines: [] };
  }
  const root = document.documentElement;
  if (!root || root.localName.toLowerCase() !== "svg") {
    return { strokes: [], circles: [], lines: [] };
  }
  const strokes: SymbolPoint[][] = [];
  const circles: { x: number; y: number; radius: number }[] = [];
  const lines: { ax: number; ay: number; bx: number; by: number }[] = [];

  for (const node of root.querySelectorAll("path")) {
    const d = node.getAttribute("d");
    if (!d) {
      continue;
    }
    for (const stroke of samplePath(d)) {
      if (stroke.length >= 2) {
        strokes.push(stroke);
      }
    }
  }
  for (const node of root.querySelectorAll("polyline, polygon")) {
    const points = parsePoints(node.getAttribute("points") ?? "");
    if (points.length < 2) {
      continue;
    }
    if (node.localName.toLowerCase() === "polygon") {
      const first = points[0];
      if (first) {
        points.push({ ...first });
      }
    }
    strokes.push(points);
  }
  for (const node of root.querySelectorAll("line")) {
    const ax = num(node.getAttribute("x1"));
    const ay = num(node.getAttribute("y1"));
    const bx = num(node.getAttribute("x2"));
    const by = num(node.getAttribute("y2"));
    lines.push({ ax, ay, bx, by });
  }
  for (const node of root.querySelectorAll("circle")) {
    const x = num(node.getAttribute("cx"));
    const y = num(node.getAttribute("cy"));
    const radius = Math.max(num(node.getAttribute("r")), 0);
    if (radius > 0) {
      circles.push({ x, y, radius });
    }
  }
  for (const node of root.querySelectorAll("ellipse")) {
    const x = num(node.getAttribute("cx"));
    const y = num(node.getAttribute("cy"));
    const rx = Math.max(num(node.getAttribute("rx")), 0);
    const ry = Math.max(num(node.getAttribute("ry")), 0);
    if (rx > 0 && ry > 0) {
      strokes.push(sampleEllipse(x, y, rx, ry));
    }
  }
  for (const node of root.querySelectorAll("rect")) {
    const x = num(node.getAttribute("x"));
    const y = num(node.getAttribute("y"));
    const width = Math.max(num(node.getAttribute("width")), 0);
    const height = Math.max(num(node.getAttribute("height")), 0);
    if (width > 0 && height > 0) {
      strokes.push([
        { x, y },
        { x: x + width, y },
        { x: x + width, y: y + height },
        { x, y: y + height },
        { x, y },
      ]);
    }
  }

  return { strokes, circles, lines };
}

function samplePath(d: string): SymbolPoint[][] {
  const chunks = d
    .trim()
    .split(/(?=[Mm])/)
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 0);
  const strokes: SymbolPoint[][] = [];
  for (const chunk of chunks) {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", chunk);
    const length = path.getTotalLength();
    if (!Number.isFinite(length) || length <= 0) {
      continue;
    }
    const steps = Math.max(2, Math.ceil(length / PATH_STEP));
    const points: SymbolPoint[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const at = path.getPointAtLength((length * i) / steps);
      const last = points[points.length - 1];
      if (last && Math.hypot(at.x - last.x, at.y - last.y) < 0.25) {
        continue;
      }
      points.push({ x: at.x, y: at.y });
    }
    if (points.length >= 2) {
      strokes.push(points);
    }
  }
  return strokes;
}

function sampleEllipse(cx: number, cy: number, rx: number, ry: number): SymbolPoint[] {
  const steps = 32;
  const points: SymbolPoint[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const angle = (i / steps) * Math.PI * 2;
    points.push({ x: cx + Math.cos(angle) * rx, y: cy + Math.sin(angle) * ry });
  }
  return points;
}

function parsePoints(raw: string): SymbolPoint[] {
  const numbers = raw
    .trim()
    .split(/[\s,]+/)
    .map(Number)
    .filter((value) => Number.isFinite(value));
  const points: SymbolPoint[] = [];
  for (let i = 0; i + 1 < numbers.length; i += 2) {
    const x = numbers[i];
    const y = numbers[i + 1];
    if (x === undefined || y === undefined) {
      continue;
    }
    points.push({ x, y });
  }
  return points;
}

function num(value: string | null): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}
