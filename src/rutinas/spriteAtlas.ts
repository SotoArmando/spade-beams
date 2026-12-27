/** Escuela: Rutinas. */
import { Constants } from "@babylonjs/core/Engines/constants";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { Scene } from "@babylonjs/core/scene";

export type UvRect = {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
};

export type SpriteClip = {
  id: string;
  label: string;
  fps: number;
  frames: UvRect[];
  /** Ancho / alto del PNG. La celda del atlas es cuadrada; el plano lo recupera. */
  aspect: number;
};

export type SpriteAtlas = {
  texture: Texture;
  clip(id: string): SpriteClip;
  clipOrFirst(id: string): SpriteClip;
  clips(): SpriteClip[];
};

type PackedLayout = {
  width: number;
  height: number;
  clips: Map<string, SpriteClip>;
  cells: { image: CanvasImageSource; x: number; y: number }[];
};

const CELL = 64;
const COLS = 8;

/** Cada PNG de `src/assets/shooting` es un disparo, no un frame de animación. */
export const SHOT_CLIP_PREFIX = "shooting-";

const PNG_URLS = import.meta.glob("../assets/**/*.png", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

const MANIFESTS = import.meta.glob("../assets/**/manifest.json", {
  eager: true,
  import: "default",
}) as Record<string, unknown>;

let layout: PackedLayout | null = null;
let packing: Promise<PackedLayout> | null = null;

/**
 * PNG sueltos (SpriteBrew) → atlas por escena.
 * DynamicTexture sube el canvas con invertY, igual que una textura de imagen.
 */
export async function createSpriteAtlas(scene: Scene): Promise<SpriteAtlas> {
  const packed = await packLayout();
  const texture = new DynamicTexture(
    "spriteAtlas",
    { width: packed.width, height: packed.height },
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
  ctx.clearRect(0, 0, packed.width, packed.height);
  for (const cell of packed.cells) {
    ctx.drawImage(cell.image, cell.x, cell.y, CELL, CELL);
  }
  texture.update(true);

  const clips = packed.clips;
  return {
    texture,
    clip(id: string): SpriteClip {
      const found = clips.get(id);
      if (!found) {
        throw new Error(`No hay clip "${id}" en el atlas`);
      }
      return found;
    },
    clipOrFirst(id: string): SpriteClip {
      return clips.get(id) ?? [...clips.values()][0] ?? missingClip();
    },
    clips(): SpriteClip[] {
      return [...clips.values()].sort((a, b) => a.label.localeCompare(b.label, "es"));
    },
  };
}

export function clipFrame(clip: SpriteClip, timeSec: number): UvRect {
  const n = clip.frames.length;
  const frame = clip.frames[Math.floor(timeSec * clip.fps) % n];
  if (!frame) {
    throw new Error(`Clip "${clip.id}" sin frames`);
  }
  return frame;
}

/** One-shot: avanza y se queda en el último frame (sin loop). */
export function clipFrameOnce(clip: SpriteClip, timeSec: number): UvRect {
  const n = clip.frames.length;
  const index = Math.min(n - 1, Math.max(0, Math.floor(timeSec * clip.fps)));
  const frame = clip.frames[index];
  if (!frame) {
    throw new Error(`Clip "${clip.id}" sin frames`);
  }
  return frame;
}

/** Duración one-shot en segundos. */
export function clipDuration(clip: SpriteClip): number {
  return clip.frames.length / Math.max(clip.fps, 1);
}

export function clipIdFromFolder(folder: string): string {
  return folder.trim().toLowerCase().replaceAll(/\s+/g, "-");
}

async function packLayout(): Promise<PackedLayout> {
  if (layout) {
    return layout;
  }
  packing ??= buildLayout();
  layout = await packing;
  return layout;
}

async function buildLayout(): Promise<PackedLayout> {
  const folders = discoverFolders();
  if (folders.length === 0) {
    throw new Error("No hay PNG en src/assets");
  }

  const groups: { id: string; label: string; fps: number; aspect: number; images: CanvasImageSource[] }[] = [];
  for (const folder of folders) {
    const images = await Promise.all(folder.files.map(([, url]) => loadImage(url)));
    if (folder.name === "shooting") {
      folder.files.forEach(([path], index) => {
        const image = images[index];
        if (!image) {
          return;
        }
        groups.push({
          id: shotClipId(path),
          label: shotClipLabel(path),
          fps: 1,
          aspect: sourceAspect(image),
          images: [image],
        });
      });
      continue;
    }
    groups.push({
      id: clipIdFromFolder(folder.name),
      label: folder.name,
      fps: fpsForFolder(folder.name),
      aspect: sourceAspect(images[0]),
      images,
    });
  }

  const total = groups.reduce((sum, group) => sum + group.images.length, 0);
  const rows = Math.ceil(total / COLS);
  const width = COLS * CELL;
  const height = rows * CELL;

  const clips = new Map<string, SpriteClip>();
  const cells: PackedLayout["cells"] = [];
  let i = 0;
  for (const group of groups) {
    const frames: UvRect[] = [];
    for (const image of group.images) {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const x = col * CELL;
      const y = row * CELL;
      cells.push({ image, x, y });
      frames.push(uvRect(x, y, CELL, CELL, width, height));
      i += 1;
    }
    clips.set(group.id, {
      id: group.id,
      label: group.label,
      fps: group.fps,
      frames,
      aspect: group.aspect,
    });
  }

  return { width, height, clips, cells };
}

function discoverFolders(): { name: string; files: [string, string][] }[] {
  const map = new Map<string, [string, string][]>();
  for (const [path, url] of Object.entries(PNG_URLS)) {
    const name = folderFromPngPath(path);
    if (!name) {
      continue;
    }
    const list = map.get(name) ?? [];
    list.push([path, url]);
    map.set(name, list);
  }
  return [...map.entries()]
    .map(([name, files]) => ({
      name,
      files: files.sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}

function folderFromPngPath(path: string): string | null {
  const normalized = path.replaceAll("\\", "/");
  // PixelProjectiles tiene atlas propio (`projectileAtlas.ts`).
  if (normalized.includes("/PixelProjectiles/")) {
    return null;
  }
  const parts = normalized.split("/");
  const file = parts[parts.length - 1];
  const folder = parts[parts.length - 2];
  if (!file?.toLowerCase().endsWith(".png") || !folder || folder === "assets") {
    return null;
  }
  return folder;
}

function sourceAspect(image: CanvasImageSource | undefined): number {
  if (image && "width" in image && "height" in image) {
    const w = Number(image.width);
    const h = Number(image.height);
    if (w > 0 && h > 0) {
      return w / h;
    }
  }
  return 1;
}

function shotClipId(path: string): string {
  const file = path.split("/").pop() ?? path;
  const digits = file.match(/(\d+)/)?.[1] ?? "0";
  return `${SHOT_CLIP_PREFIX}${digits.padStart(2, "0")}`;
}

function shotClipLabel(path: string): string {
  return shotClipId(path).slice(SHOT_CLIP_PREFIX.length);
}

function fpsForFolder(folder: string): number {
  for (const [path, raw] of Object.entries(MANIFESTS)) {
    if (!pathInFolder(path, folder)) {
      continue;
    }
    const fps = readManifestFps(raw);
    if (fps) {
      return fps;
    }
  }
  return 6;
}

function readManifestFps(raw: unknown): number | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const animations = (raw as { animations?: unknown }).animations;
  if (!Array.isArray(animations) || animations.length === 0) {
    return null;
  }
  const first = animations[0];
  if (!first || typeof first !== "object") {
    return null;
  }
  const fps = (first as { fps?: unknown }).fps;
  return typeof fps === "number" && fps > 0 ? fps : null;
}

/**
 * invertY=true: v=0 abajo del atlas (GL). El plano de Babylon tiene uv.y=0 abajo.
 */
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

function pathInFolder(path: string, folder: string): boolean {
  const normalized = path.replaceAll("\\", "/");
  return normalized.includes(`/${folder}/`) || normalized.includes(`${folder}/`);
}

async function loadImage(url: string): Promise<CanvasImageSource> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`No se pudo leer ${url} (${response.status})`);
  }
  return createImageBitmap(await response.blob());
}

function missingClip(): SpriteClip {
  throw new Error("El atlas no tiene clips");
}
