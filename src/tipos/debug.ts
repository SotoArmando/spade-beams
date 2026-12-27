export type FramePauseKind = "stutter" | "suspect-gc";

export type FrameMetrics = {
  fps: number;
  frameMs: number;
  maxFrameMs: number;
  stutterCount: number;
  suspectGcCount: number;
  lastPauseMs: number;
  lastPauseKind: FramePauseKind | null;
};

export type MemoryMetrics = {
  available: boolean;
  usedMb: number;
  totalMb: number;
  limitMb: number;
  usedPercent: number;
  trend: "stable" | "growing" | "shrinking" | "unknown";
  growthMbPerSec: number;
};

export type MarkerStats = {
  name: string;
  count: number;
  avg: number;
  max: number;
  p95: number;
  last: number;
};

export type GameDebugStats = {
  trains: number;
  enemies: number;
  logicSteps: number;
  alpha: number;
};

export type TestMode = "normal" | "stress" | "no-gc";

export type WatchTrigger = "stutter" | "suspect-gc" | "memory-growing";

export type WatchMode = "off" | WatchTrigger | "all";

export type DebugHit = {
  trigger: WatchTrigger;
  detail: string;
  at: number;
  frame: FrameMetrics;
  memory: MemoryMetrics;
  trains: number;
  enemies: number;
  mode: TestMode;
  markers: MarkerStats[];
};
