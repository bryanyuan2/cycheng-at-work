/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** CloudFront origin without a trailing slash, for example https://dxxxx.cloudfront.net. */
  readonly VITE_CDN_BASE_URL?: string;
  /** Site base path, for example /gallery/; default /. */
  readonly VITE_BASE_PATH?: string;
  /** "1" turns on placeholder images for the local preview (`npm run demo`); development only. */
  readonly VITE_PLACEHOLDER_IMAGES?: string;
  /** Site origin for share previews, for example https://user.github.io (no trailing slash). */
  readonly VITE_SITE_URL?: string;
  /** Giscus repo settings (owner/name and the ids from https://giscus.app). */
  readonly VITE_GISCUS_REPO?: string;
  readonly VITE_GISCUS_REPO_ID?: string;
  readonly VITE_GISCUS_CATEGORY?: string;
  readonly VITE_GISCUS_CATEGORY_ID?: string;
  /** Address of the counter service (packages/counter), no trailing slash; unset: no view count. */
  readonly VITE_COUNTER_URL?: string;
}

declare module "virtual:site-config" {
  // Same shape as SiteConfig in src/data/source.ts (ambient modules cannot import relative paths).
  const config: { creatorName?: string; creatorUrl?: string };
  export default config;
}
