// S3 object key formats (pure string helpers; no S3 access here).

import { deriveMonth, deriveYear } from "./time.ts";

export const MD5_RE = /^[0-9a-f]{32}$/;

/** originals/YYYY/MM/<md5>.<ext> with a lower-case extension. */
export const ORIGINAL_KEY_RE = /^originals\/(\d{4})\/(0[1-9]|1[0-2])\/([0-9a-f]{32})\.([a-z0-9]+)$/;

export const DERIVATIVE_SIZES = ["thumb", "medium", "large"] as const;
export type DerivativeSize = (typeof DERIVATIVE_SIZES)[number];

export function isMd5(value: string): boolean {
  return MD5_RE.test(value);
}

/** Lower-case extension without the leading dot, e.g. "IMG_1.JPG" -> "jpg". */
export function extensionOf(fileName: string): string {
  const i = fileName.lastIndexOf(".");
  return i > 0 && i < fileName.length - 1 ? fileName.slice(i + 1).toLowerCase() : "";
}

/**
 * Key of a private original, using the local year and month of `takenAt` at first upload.
 * The stored `original.key` is authoritative afterwards and never recomputed.
 */
export function originalKey(id: string, ext: string, takenAt: string): string {
  const yyyy = String(deriveYear(takenAt)).padStart(4, "0");
  const mm = String(deriveMonth(takenAt)).padStart(2, "0");
  return `originals/${yyyy}/${mm}/${id}.${ext.toLowerCase()}`;
}

/** Public download copy key, derived from the authoritative original key. */
export function downloadKey(originalKeyValue: string): string {
  if (!ORIGINAL_KEY_RE.test(originalKeyValue)) throw new Error(`Invalid original key: ${originalKeyValue}`);
  return `downloads/${originalKeyValue.slice("originals/".length)}`;
}

/** Public resized image key: thumb/<md5>.webp, medium/<md5>.webp, large/<md5>.webp. */
export function derivativeKey(size: DerivativeSize, id: string): string {
  return `${size}/${id}.webp`;
}
