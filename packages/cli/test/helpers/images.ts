// Small synthetic test images generated with sharp (no real photos).
import { mkdirSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import sharp from "sharp";

export type OutFormat = "jpeg" | "png" | "webp" | "tiff";

/** A distinct solid colour per seed. */
export function colourFor(seed: number): { r: number; g: number; b: number } {
  return { r: (seed * 53) % 256, g: (seed * 97 + 40) % 256, b: (seed * 151 + 90) % 256 };
}

export async function solidImage(seed: number, format: OutFormat = "jpeg", width = 40, height = 30): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: colourFor(seed) } })
    .toFormat(format)
    .toBuffer();
}

/**
 * A landscape image whose left half is red and right half blue, stored with an EXIF
 * orientation, so a correctly oriented output shows where "left" went.
 */
export async function orientedImage(format: OutFormat, orientation: number, width = 300, height = 150): Promise<Buffer> {
  const half = Math.floor(width / 2);
  const left = await sharp({ create: { width: half, height, channels: 3, background: { r: 255, g: 0, b: 0 } } })
    .png()
    .toBuffer();
  return sharp({ create: { width, height, channels: 3, background: { r: 0, g: 0, b: 255 } } })
    .composite([{ input: left, left: 0, top: 0 }])
    .withMetadata({ orientation })
    .toFormat(format)
    .toBuffer();
}

export function writeFile(root: string, rel: string, data: Buffer, mtime?: Date): string {
  const path = join(root, rel);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, data);
  if (mtime) utimesSync(path, mtime, mtime);
  return path;
}

/** Writes `count` distinct JPEGs named photo-000.jpg ... into `root`. */
export async function writePhotos(root: string, count: number, offset = 0): Promise<string[]> {
  const names: string[] = [];
  for (let i = 0; i < count; i++) {
    const name = `photo-${String(i + offset).padStart(3, "0")}.jpg`;
    writeFile(root, name, await solidImage(i + offset));
    names.push(name);
  }
  return names;
}

/** Average RGB of a small square around (x, y) of an image. */
export async function sampleRgb(image: Buffer, x: number, y: number, radius = 2): Promise<[number, number, number]> {
  const { data, info } = await sharp(image).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const sum = [0, 0, 0];
  let n = 0;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const px = Math.min(info.width - 1, Math.max(0, x + dx));
      const py = Math.min(info.height - 1, Math.max(0, y + dy));
      const o = (py * info.width + px) * info.channels;
      for (let c = 0; c < 3; c++) sum[c] = (sum[c] ?? 0) + (data[o + c] ?? 0);
      n++;
    }
  }
  return [(sum[0] ?? 0) / n, (sum[1] ?? 0) / n, (sum[2] ?? 0) / n];
}
