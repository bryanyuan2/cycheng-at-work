// Thumbnail URLs: the local cache served by the start script first, the CDN on image error.

import { derivativeKey } from "@gallery/shared";

/** Thumbnail from `.cache/thumbs/`, served same-origin by the start script (works offline). */
export function localThumbUrl(id: string): string {
  return `/thumbs/${id}.webp`;
}

/** Thumbnail on the CDN; `base` is VITE_CDN_BASE_URL (no trailing slash). Undefined without a base. */
export function cdnThumbUrl(id: string, base: string | undefined): string | undefined {
  if (!base) return undefined;
  return `${base.replace(/\/+$/, "")}/${derivativeKey("thumb", id)}`;
}
