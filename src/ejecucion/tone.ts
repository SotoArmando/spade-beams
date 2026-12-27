/** Escuela: Ejecución. */
import { wrapLane } from "../matematica/wrap";
import { LANE_COUNT } from "../estado/lanes";

/** Pitido corto por nota. Sin assets; se puede silenciar. */
export class Tone {
  muted = false;
  private ctx: AudioContext | null = null;

  resume(): void {
    this.ctx ??= new AudioContext();
    void this.ctx.resume();
  }

  play(lane: number): void {
    if (this.muted) {
      return;
    }
    this.resume();
    const ctx = this.ctx;
    if (!ctx) {
      return;
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.value = 196 * 2 ** (wrapLane(lane, LANE_COUNT) / LANE_COUNT);
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  dispose(): void {
    void this.ctx?.close();
    this.ctx = null;
  }
}
