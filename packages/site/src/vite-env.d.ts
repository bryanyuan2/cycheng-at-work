/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** CloudFront origin without a trailing slash, for example https://dxxxx.cloudfront.net. */
  readonly VITE_CDN_BASE_URL?: string;
  /** Site base path, for example /gallery/; default /. */
  readonly VITE_BASE_PATH?: string;
}

declare module "virtual:site-config" {
  // Same shape as SiteConfig in src/data/source.ts (ambient modules cannot import relative paths).
  const config: { creatorName?: string; creatorUrl?: string };
  export default config;
}
