/** Escuela: Matemática. */
import type { PathDef, PathPoint, Vec2 } from "../tipos/level";

const ZERO: Vec2 = { x: 0, y: 0 };

/** Escuela: Matemática. Un path y un progreso dan un punto. No guarda rutas. */
export function samplePath(path: PathDef, progress: number): Vec2 {
  const t = path.loop ? wrap01(progress) : clamp01(progress);
  const points = path.points;
  if (points.length === 0) {
    return { ...ZERO };
  }

  switch (path.type) {
    case "linear":
      return sampleLinear(points, t);
    case "sinusoidal":
      return sampleSinusoidal(path, points, t);
    case "cyclic":
      return sampleCyclic(path, points, t);
    case "waypoint":
      return sampleWaypoint(path, points, t);
  }
}

function sampleLinear(points: PathPoint[], t: number): Vec2 {
  const start = points[0];
  const end = points[points.length - 1] ?? start;
  return lerpVec(start, end, t);
}

function sampleSinusoidal(path: PathDef, points: PathPoint[], t: number): Vec2 {
  const start = points[0];
  const end = points[points.length - 1] ?? start;
  const base = lerpVec(start, end, t);
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy) || 1;
  const wave = Math.sin(t * path.frequency * Math.PI * 2) * path.amplitude;
  return {
    x: base.x + (-dy / len) * wave,
    y: base.y + (dx / len) * wave,
  };
}

function sampleCyclic(path: PathDef, points: PathPoint[], t: number): Vec2 {
  const center = points[0];
  const start = points[1];
  const radiusX = path.radiusX > 0 ? path.radiusX : start ? Math.abs(start.x - center.x) || 1.6 : 1.6;
  const radiusY = path.radiusY > 0 ? path.radiusY : start ? Math.abs(start.y - center.y) || 1.6 : 1.6;
  const origin = start ? Math.atan2(start.y - center.y, start.x - center.x) : -Math.PI / 2;
  const angle = origin + t * Math.PI * 2;
  return {
    x: center.x + Math.cos(angle) * radiusX,
    y: center.y + Math.sin(angle) * radiusY,
  };
}

function sampleWaypoint(path: PathDef, points: PathPoint[], t: number): Vec2 {
  if (points.length === 1) {
    return { x: points[0].x, y: points[0].y };
  }

  const duration = Math.max(path.duration, 1e-4);
  const times = pointTimes(points, duration);
  const time = t * duration;

  if (path.loop) {
    return sampleLoopedPolyline(points, times, time, duration);
  }
  return sampleOpenPolyline(points, times, time);
}

function pointTimes(points: PathPoint[], duration: number): number[] {
  const last = points.length - 1;
  return points.map((point, index) => {
    if (Number.isFinite(point.time) && point.time >= 0) {
      return point.time;
    }
    return last <= 0 ? 0 : (index / last) * duration;
  });
}

function sampleOpenPolyline(points: PathPoint[], times: number[], time: number): Vec2 {
  if (time <= times[0]) {
    return { x: points[0].x, y: points[0].y };
  }
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = times[i];
    const b = times[i + 1];
    if (time <= b) {
      const u = (time - a) / Math.max(b - a, 1e-4);
      return lerpVec(points[i], points[i + 1], u);
    }
  }
  const last = points[points.length - 1];
  return { x: last.x, y: last.y };
}

function sampleLoopedPolyline(
  points: PathPoint[],
  times: number[],
  time: number,
  duration: number,
): Vec2 {
  const wrapped = ((time % duration) + duration) % duration;
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = times[i];
    const b = times[i + 1];
    if (wrapped <= b) {
      const u = (wrapped - a) / Math.max(b - a, 1e-4);
      return lerpVec(points[i], points[i + 1], u);
    }
  }
  const last = points[points.length - 1];
  const first = points[0];
  const a = times[times.length - 1];
  const u = (wrapped - a) / Math.max(duration - a, 1e-4);
  return lerpVec(last, first, u);
}

function lerpVec(a: Vec2, b: Vec2, t: number): Vec2 {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  };
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function wrap01(value: number): number {
  return ((value % 1) + 1) % 1;
}
