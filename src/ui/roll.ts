/** Escuela: UI. */
import type { Score } from "../tipos/melody";

export function buildRoll(
  el: HTMLElement,
  score: Score,
  lanes: number,
  laneOf: (pitch: number, lanes: number) => number,
): void {
  const parts: string[] = [];
  for (let lane = lanes - 1; lane >= 0; lane -= 1) {
    parts.push('<div class="mel-roll-row">');
    for (let i = 0; i < score.notes.length; i += 1) {
      const note = score.notes[i];
      if (!note) {
        continue;
      }
      const on = !note.rest && laneOf(note.pitch, lanes) === lane;
      parts.push(
        `<span class="mel-cell${on ? " is-on" : ""} mel-lane-${lane}" data-note="${i}" style="flex:${note.beats}"></span>`,
      );
    }
    parts.push("</div>");
  }
  el.innerHTML = parts.join("");
}

export function markPlayhead(el: HTMLElement, index: number): void {
  for (const cell of el.querySelectorAll(".mel-cell.is-now")) {
    cell.classList.remove("is-now");
  }
  for (const cell of el.querySelectorAll(`.mel-cell[data-note="${index}"]`)) {
    cell.classList.add("is-now");
  }
}
