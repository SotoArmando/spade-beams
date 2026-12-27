/** Escuela: Rutinas. */
import type { MarkerStats } from "../tipos/debug";

type SampleRing = {
  values: Float32Array;
  index: number;
  filled: number;
};

const RING = 90;

export class PerformanceMarkers {
  private readonly open = new Map<string, number>();
  private readonly rings = new Map<string, SampleRing>();

  start(name: string): void {
    this.open.set(name, performance.now());
  }

  end(name: string): number {
    const started = this.open.get(name);
    if (started === undefined) {
      return 0;
    }
    this.open.delete(name);
    const duration = performance.now() - started;
    this.push(name, duration);
    return duration;
  }

  measure<T>(name: string, fn: () => T): T {
    this.start(name);
    try {
      return fn();
    } finally {
      this.end(name);
    }
  }

  stats(name: string): MarkerStats | null {
    const ring = this.rings.get(name);
    if (!ring || ring.filled === 0) {
      return null;
    }
    const slice = Array.from(ring.values.subarray(0, ring.filled));
    slice.sort((a, b) => a - b);
    const sum = slice.reduce((acc, value) => acc + value, 0);
    const p95 = slice[Math.min(slice.length - 1, Math.floor(slice.length * 0.95))];
    const lastIndex = (ring.index - 1 + RING) % RING;
    return {
      name,
      count: slice.length,
      avg: sum / slice.length,
      max: slice[slice.length - 1],
      p95,
      last: ring.values[lastIndex],
    };
  }

  allStats(): MarkerStats[] {
    return [...this.rings.keys()]
      .map((name) => this.stats(name))
      .filter((item): item is MarkerStats => item !== null);
  }

  private push(name: string, duration: number): void {
    let ring = this.rings.get(name);
    if (!ring) {
      ring = { values: new Float32Array(RING), index: 0, filled: 0 };
      this.rings.set(name, ring);
    }
    ring.values[ring.index] = duration;
    ring.index = (ring.index + 1) % RING;
    if (ring.filled < RING) {
      ring.filled += 1;
    }
  }
}
