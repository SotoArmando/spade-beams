/// <reference types="vite/client" />

interface Performance {
  readonly memory?: {
    readonly usedJSHeapSize: number;
    readonly totalJSHeapSize: number;
    readonly jsHeapSizeLimit: number;
  };
}

interface Window {
  gc?: () => void;
  gcDebug?: {
    forceGC(): number;
    generateReport(): string;
    setTestMode(mode: "normal" | "stress" | "no-gc"): void;
    setWatch(watch: "off" | "stutter" | "suspect-gc" | "memory-growing" | "all"): void;
  };
}
