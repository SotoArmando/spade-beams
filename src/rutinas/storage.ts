/** Escuela: Rutinas. */
import { parseLevelData } from "./validateLevel";
import type { LevelData } from "../tipos/level";

const STORAGE_KEY = "spade-beams.custom-level";

export function readStoredLevel(maxLinks: number): LevelData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }
    return parseLevelData(JSON.parse(raw) as unknown, maxLinks);
  } catch {
    return null;
  }
}

export function writeStoredLevel(level: LevelData): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(level));
}

export function clearStoredLevel(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export function cloneLevel(level: LevelData, maxLinks: number): LevelData {
  return parseLevelData(JSON.parse(JSON.stringify(level)) as unknown, maxLinks);
}
