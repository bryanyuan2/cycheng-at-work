// The few parts of the Cloudflare runtime the Worker uses, declared here so the
// repo needs no dependency for them.

export interface D1Statement {
  bind(...values: (string | number)[]): D1Statement;
  first<T>(): Promise<T | null>;
}

export interface D1 {
  prepare(sql: string): D1Statement;
}

export interface RateLimit {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

/** Bindings and variables of `wrangler.jsonc`. */
export interface Env {
  DB: D1;
  LIMIT: RateLimit;
  /** Origin of the gallery, the only one the service answers. */
  SITE_ORIGIN: string;
  /** Address of the published `data/index.json`. */
  INDEX_URL: string;
}

/** `fetch` options with the Cloudflare cache setting. */
export type CachedRequestInit = RequestInit & { cf: { cacheTtl: number } };
