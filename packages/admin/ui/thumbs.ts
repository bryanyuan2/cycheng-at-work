// Thumbnail URLs: the local cache served by the start script first, then a fallback on image error:
// the CDN, or in the local preview (`npm run demo:admin`) a placeholder of the thumbnail's size.

import { derivativeKey } from "@gallery/shared";
import type { Photo } from "@gallery/shared";
import { placeholderLabel, resizedImageUrl } from "@gallery/ui";

/** Thumbnail from `.cache/thumbs/`, served same-origin by the start script (works offline). */
export function localThumbUrl(id: string): string {
  return `/thumbs/${id}.webp`;
}

/** Thumbnail on the CDN; `base` is VITE_CDN_BASE_URL (no trailing slash). Undefined without a base. */
export function cdnThumbUrl(id: string, base: string | undefined): string | undefined {
  if (!base) return undefined;
  return `${base.replace(/\/+$/, "")}/${derivativeKey("thumb", id)}`;
}

export interface FallbackOptions {
  /** VITE_CDN_BASE_URL. */
  cdnBase?: string | undefined;
  /** The local preview's placeholder setting; honoured only in a development build. */
  placeholder?: boolean | undefined;
}

/**
 * Where a thumbnail comes from after the local cache failed: the placeholder when the setting is on
 * in a development build (without S3 the local request returns 404), otherwise the CDN; undefined
 * when neither applies.
 */
export function fallbackThumbUrl(photo: Pick<Photo, "id" | "title" | "sizes">, options: FallbackOptions): string | undefined {
  const cdn = cdnThumbUrl(photo.id, options.cdnBase);
  const image = { ...photo.sizes.thumb, label: placeholderLabel(photo) };
  const url = resizedImageUrl(cdn ?? "", image, options.placeholder === true);
  return url === "" ? undefined : url;
}
