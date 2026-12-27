/** Escuela: Rutinas. */
import { Constants } from "@babylonjs/core/Engines/constants";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { Scene } from "@babylonjs/core/scene";
import {
  type SpriteAtlas,
  type SpriteClip,
  type UvRect,
} from "./spriteAtlas";

export const PIXEL_CLIP_PREFIX = "pixel-";

const CELL = 64;
const COLS = 8;

/** Solo strips horizontales `*_right_*` de las carpetas 01–12. */
const PNG_URLS = import.meta.glob("../assets/PixelProjectiles/[0-9][0-9]_*/**/*.png", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

type Strip = {
  id: string;
  label: string;
  fps: number;
  frameW: number;
  frameH: number;
  frames: number;
  url: string;
};

/**
 * Atlas de PixelProjectiles para cabezas de estela.
 * Cada PNG `nombre_…_WxH_Nf.png` se parte en N frames.
 */
export async function createProjectileAtlas(scene: Scene): Promise<SpriteAtlas> {
  const strips = discoverStrips();
  if (strips.length === 0) {
    throw new Error("No hay PixelProjectiles right-facing en src/assets/PixelProjectiles");
  }

  const loaded = await Promise.all(
    strips.map(async (strip) => ({
      strip,
      image: await loadImage(strip.url),
    })),
  );

  const totalFrames = loaded.reduce((sum, item) => sum + item.strip.frames, 0);
  const rows = Math.ceil(totalFrames / COLS);
  const width = COLS * CELL;
  const height = rows * CELL;

  const texture = new DynamicTexture(
    "projectileAtlas",
    { width, height },
    scene,
    false,
    Constants.TEXTURE_NEAREST_SAMPLINGMODE,
    Constants.TEXTUREFORMAT_RGBA,
    true,
  );
  texture.hasAlpha = true;
  texture.wrapU = Texture.CLAMP_ADDRESSMODE;
  texture.wrapV = Texture.CLAMP_ADDRESSMODE;
  texture.anisotropicFilteringLevel = 1;

  const ctx = texture.getContext();
  ctx.clearRect(0, 0, width, height);
  (ctx as CanvasRenderingContext2D).imageSmoothingEnabled = false;

  const clips = new Map<string, SpriteClip>();
  let i = 0;
  for (const { strip, image } of loaded) {
    const frames: UvRect[] = [];
    for (let f = 0; f < strip.frames; f += 1) {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const dx = col * CELL;
      const dy = row * CELL;
      const sx = f * strip.frameW;
      ctx.clearRect(dx, dy, CELL, CELL);
      // Escala el frame al celda cuadrada, centrado.
      const scale = Math.min(CELL / strip.frameW, CELL / strip.frameH);
      const dw = Math.max(1, Math.floor(strip.frameW * scale));
      const dh = Math.max(1, Math.floor(strip.frameH * scale));
      const ox = dx + Math.floor((CELL - dw) / 2);
      const oy = dy + Math.floor((CELL - dh) / 2);
      ctx.drawImage(image, sx, 0, strip.frameW, strip.frameH, ox, oy, dw, dh);
      frames.push(uvRect(dx, dy, CELL, CELL, width, height));
      i += 1;
    }
    clips.set(strip.id, {
      id: strip.id,
      label: strip.label,
      fps: strip.fps,
      frames,
      aspect: strip.frameW / Math.max(strip.frameH, 1),
    });
  }
  texture.update(true);

  return {
    texture,
    clip(id: string): SpriteClip {
      const found = clips.get(id);
      if (!found) {
        throw new Error(`No hay proyectil "${id}"`);
      }
      return found;
    },
    clipOrFirst(id: string): SpriteClip {
      return clips.get(id) ?? [...clips.values()][0]!;
    },
    clips(): SpriteClip[] {
      return [...clips.values()].sort((a, b) => a.label.localeCompare(b.label, "es"));
    },
  };
}

function discoverStrips(): Strip[] {
  const strips: Strip[] = [];
  for (const [path, url] of Object.entries(PNG_URLS)) {
    const normalized = path.replaceAll("\\", "/");
    if (!shouldIncludeStrip(normalized)) {
      continue;
    }
    const parsed = parseStripName(normalized);
    if (!parsed) {
      continue;
    }
    const file = normalized.split("/").pop() ?? normalized;
    const folder = normalized.split("/").slice(-2, -1)[0] ?? "";
    const base = file
      .replace(/_right_.*$/i, "")
      .replace(/_\d+x\d+_\d+f\.png$/i, "")
      .replace(/_/g, " ");
    strips.push({
      id: `${PIXEL_CLIP_PREFIX}${slug(folder)}-${slug(file.replace(/\.png$/i, ""))}`,
      label: `${shortFolder(folder)} · ${base}`,
      fps: 12,
      frameW: parsed.w,
      frameH: parsed.h,
      frames: parsed.n,
      url,
    });
  }
  return strips.sort((a, b) => a.label.localeCompare(b.label, "es"));
}

/** Proyectiles `_right_`, más muzzle/hits y fireball_hit (sin right). */
function shouldIncludeStrip(path: string): boolean {
  if (path.includes("up_right")) {
    return false;
  }
  const folder = path.split("/").slice(-2, -1)[0] ?? "";
  if (folder.startsWith("09_") || folder.startsWith("10_")) {
    return true;
  }
  const file = path.split("/").pop() ?? "";
  if (folder.startsWith("03_") && /fireball_hit/i.test(file)) {
    return true;
  }
  return path.includes("_right_");
}

/** `…_64x32_8f.png` → ancho, alto, frames. */
function parseStripName(path: string): { w: number; h: number; n: number } | null {
  const match = path.match(/_(\d+)x(\d+)_(\d+)f\.png$/i);
  if (!match) {
    return null;
  }
  const w = Number(match[1]);
  const h = Number(match[2]);
  const n = Number(match[3]);
  if (!(w > 0 && h > 0 && n > 0)) {
    return null;
  }
  return { w, h, n };
}

function shortFolder(folder: string): string {
  return folder.replace(/^\d+_/, "").replaceAll("_", " ");
}

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/\.png$/i, "")
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "");
}

function uvRect(
  x: number,
  y: number,
  w: number,
  h: number,
  atlasW: number,
  atlasH: number,
): UvRect {
  const inset = 0.5;
  return {
    u0: (x + inset) / atlasW,
    u1: (x + w - inset) / atlasW,
    v0: 1 - (y + h - inset) / atlasH,
    v1: 1 - (y + inset) / atlasH,
  };
}

async function loadImage(url: string): Promise<CanvasImageSource> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`No se pudo leer ${url} (${response.status})`);
  }
  return createImageBitmap(await response.blob(), {
    premultiplyAlpha: "none",
    colorSpaceConversion: "none",
  });
}
