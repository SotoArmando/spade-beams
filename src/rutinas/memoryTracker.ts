/** Escuela: Rutinas. */
import type { MemoryMetrics } from "../tipos/debug";

type ChromeMemory = {
  usedJSHeapSize: number;
  totalJSHeapSize: number;
  jsHeapSizeLimit: number;
};

const HISTORY = 12;

export class MemoryTracker {
  private readonly samples: number[] = [];
  private lastAt = 0;
  private lastUsed = 0;
  private growthMbPerSec = 0;
  private accMs = 0;

  /** Llamar cada frame con dt en ms; muestreo interno ~1 s. */
  tick(dtMs: number): boolean {
    this.accMs += dtMs;
    if (this.accMs < 1000) {
      return false;
    }
    this.accMs = 0;
    this.sample();
    return true;
  }

  snapshot(): MemoryMetrics {
    const mem = chromeMemory();
    if (!mem) {
      return {
        available: false,
        usedMb: 0,
        totalMb: 0,
        limitMb: 0,
        usedPercent: 0,
        trend: "unknown",
        growthMbPerSec: 0,
      };
    }
    const usedMb = mem.usedJSHeapSize / 1_048_576;
    const totalMb = mem.totalJSHeapSize / 1_048_576;
    const limitMb = mem.jsHeapSizeLimit / 1_048_576;
    return {
      available: true,
      usedMb,
      totalMb,
      limitMb,
      usedPercent: limitMb > 0 ? mem.usedJSHeapSize / mem.jsHeapSizeLimit : 0,
      trend: this.trend(),
      growthMbPerSec: this.growthMbPerSec,
    };
  }

  private sample(): void {
    const mem = chromeMemory();
    if (!mem) {
      return;
    }
    const now = performance.now();
    this.samples.push(mem.usedJSHeapSize);
    if (this.samples.length > HISTORY) {
      this.samples.shift();
    }
    if (this.lastAt > 0) {
      const elapsed = (now - this.lastAt) / 1000;
      if (elapsed > 0) {
        this.growthMbPerSec = (mem.usedJSHeapSize - this.lastUsed) / elapsed / 1_048_576;
      }
    }
    this.lastAt = now;
    this.lastUsed = mem.usedJSHeapSize;
  }

  private trend(): MemoryMetrics["trend"] {
    if (this.samples.length < 4) {
      return "unknown";
    }
    const first = this.samples[0];
    const last = this.samples[this.samples.length - 1];
    const diff = last - first;
    if (Math.abs(diff) < 200_000) {
      return "stable";
    }
    return diff > 0 ? "growing" : "shrinking";
  }
}

function chromeMemory(): ChromeMemory | null {
  const mem = (performance as Performance & { memory?: ChromeMemory }).memory;
  if (!mem) {
    return null;
  }
  return mem;
}
