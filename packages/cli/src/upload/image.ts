import convertHeic from "heic-convert";
import sharp from "sharp";
import { DERIVATIVE_SIZES } from "@gallery/shared";
import type { DerivativeSize, PhotoSource } from "@gallery/shared";
import { readExif } from "./exif-reader.ts";
import type { RawExif } from "./exif-reader.ts";
import { readHeif } from "./heif.ts";
import { attachIccToPng } from "./png-icc.ts";

/** Long-edge target of each resized size (FR-2). */
export const SIZE_PX: Readonly<Record<DerivativeSize, number>> = { thumb: 320, medium: 1024, large: 2048 };

const WEBP_QUALITY = 82;

export type ImageKind = "image" | "heic";

export interface Derivative {
  size: DerivativeSize;
  data: Buffer;
  width: number;
  height: number;
}

export interface ProcessedImage {
  source: PhotoSource;
  /** Pixel size after applying the orientation (AC-4.5). */
  width: number;
  height: number;
  derivatives: Derivative[];
}

function isTiff(ext: string): boolean {
  return ext === "tif" || ext === "tiff";
}

/** Reads the raw EXIF tags of an original. Never throws: unreadable EXIF is empty (AC-4.7). */
export async function readImageExif(data: Uint8Array, kind: ImageKind, ext: string): Promise<RawExif> {
  if (kind === "heic") return readExif(readHeif(data).exif);
  if (isTiff(ext)) return readExif(data);
  try {
    const { exif } = await sharp(data, { failOn: "none" }).metadata();
    return readExif(exif);
  } catch {
    return {};
  }
}

/**
 * The input handed to sharp. HEIC is decoded with heic-convert (pure JS); its pixels come back
 * without the colour profile, so the container's `colr` profile is attached again before the
 * sRGB conversion (AC-2.2).
 */
async function decodeInput(data: Uint8Array, kind: ImageKind): Promise<{ input: Buffer; source: PhotoSource }> {
  if (kind !== "heic") return { input: Buffer.from(data), source: "direct" };
  const png = Buffer.from(new Uint8Array(await convertHeic({ buffer: data, format: "PNG" })));
  const { icc } = readHeif(data);
  return { input: icc ? attachIccToPng(png, icc) : png, source: "heic-convert" };
}

/**
 * Produces the three WebP sizes: orientation applied, never upscaled, converted to sRGB and
 * without any metadata (FR-2, AC-2.1, AC-2.5).
 */
export async function renderDerivatives(data: Uint8Array, kind: ImageKind): Promise<ProcessedImage> {
  const { input, source } = await decodeInput(data, kind);
  const base = sharp(input, { failOn: "error" }).autoOrient();
  const meta = await sharp(input, { failOn: "error" }).metadata();
  const oriented = meta.autoOrient;
  const derivatives: Derivative[] = [];
  for (const size of DERIVATIVE_SIZES) {
    const px = SIZE_PX[size];
    const { data: out, info } = await base
      .clone()
      .resize({ width: px, height: px, fit: "inside", withoutEnlargement: true })
      .toColourspace("srgb")
      .webp({ quality: WEBP_QUALITY })
      .toBuffer({ resolveWithObject: true });
    derivatives.push({ size, data: out, width: info.width, height: info.height });
  }
  return { source, width: oriented.width, height: oriented.height, derivatives };
}
