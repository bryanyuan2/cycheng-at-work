import { derivativeKey, type DerivativeSize, type Photo } from "@gallery/shared";
import { placeholderLabel, resizedImageUrl } from "@gallery/ui";
import { normalizeBase } from "./base-path.ts";

// Image and path configuration comes only from build-time env variables (see README.md).

/** CloudFront origin, without a trailing slash. */
export function cdnBaseUrl(): string {
  return (import.meta.env.VITE_CDN_BASE_URL ?? "").replace(/\/+$/, "");
}

/** The site's base path, always with leading and trailing slashes. Vite sets BASE_URL from VITE_BASE_PATH. */
export function basePath(): string {
  return normalizeBase(import.meta.env.BASE_URL);
}

/**
 * The local preview's placeholder setting (`VITE_PLACEHOLDER_IMAGES=1`, set only by `npm run demo`).
 * Honoured only in development: `resizedImageUrl` ignores it unless `import.meta.env.DEV` is true.
 */
export function placeholderImages(): boolean {
  return import.meta.env.VITE_PLACEHOLDER_IMAGES === "1";
}

/**
 * Public URL of a resized image: CDN base + "/" + derivativeKey(size, id). Never an original.
 * With the placeholder setting on in development, a placeholder of the same size instead.
 */
export function imageUrl(size: DerivativeSize, photo: Pick<Photo, "id" | "title" | "sizes">): string {
  const cdn = `${cdnBaseUrl()}/${derivativeKey(size, photo.id)}`;
  return resizedImageUrl(cdn, { ...photo.sizes[size], label: placeholderLabel(photo) }, placeholderImages());
}
