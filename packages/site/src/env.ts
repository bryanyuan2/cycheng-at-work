import { derivativeKey, type DerivativeSize } from "@gallery/shared";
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

/** Public URL of a resized image: CDN base + "/" + derivativeKey(size, id). Never an original. */
export function imageUrl(size: DerivativeSize, id: string): string {
  return `${cdnBaseUrl()}/${derivativeKey(size, id)}`;
}
