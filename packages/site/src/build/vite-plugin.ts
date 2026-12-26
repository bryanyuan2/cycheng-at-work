// Vite plugin for the site build. Node only.
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Plugin, ResolvedConfig } from "vite";
import { normalizeBase } from "../base-path.ts";
import { prepareSiteData, siteConfigOf, writeSiteData, type SiteData } from "./data-step.ts";
import { notFoundHtml } from "./redirect.ts";

const VIRTUAL_CONFIG = "virtual:site-config";
const RESOLVED_CONFIG = `\0${VIRTUAL_CONFIG}`;

export interface SiteDataPluginOptions {
  /** The repo's data/ directory. */
  dataDir: string;
  /** Checkout of the branch `stats`; without it, or when it does not exist, there is no stats.json. */
  statsDir?: string | undefined;
}

/**
 * - validates data/ before bundling (a stale index.json fails the build),
 * - provides `virtual:site-config` (creator name and link from config.json),
 * - writes the allowlisted data files to `<outDir>/data/` and the 404.html redirect,
 * - serves the same data files in `vite dev`.
 */
export function siteDataPlugin({ dataDir, statsDir }: SiteDataPluginOptions): Plugin {
  let data: SiteData | undefined;
  let resolved: ResolvedConfig | undefined;
  return {
    name: "gallery-site-data",
    configResolved(config) {
      resolved = config;
    },
    async buildStart() {
      data = await prepareSiteData(dataDir, statsDir);
    },
    resolveId(id) {
      return id === VIRTUAL_CONFIG ? RESOLVED_CONFIG : undefined;
    },
    load(id) {
      if (id !== RESOLVED_CONFIG) return undefined;
      if (!data) throw new Error("site data not prepared");
      return `export default ${JSON.stringify(siteConfigOf(data.config))};`;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const base = normalizeBase(server.config.base);
        const url = (req.url ?? "").split("?")[0] ?? "";
        if (!url.startsWith(`${base}data/`)) {
          next();
          return;
        }
        const name = url.slice(base.length + "data/".length);
        prepareSiteData(dataDir, statsDir).then(
          (fresh) => {
            const text = fresh.files.get(name);
            if (text === undefined) {
              res.statusCode = 404;
              res.end();
              return;
            }
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.end(text);
          },
          (error: unknown) => {
            next(error);
          },
        );
      });
    },
    async writeBundle(options) {
      if (!data || !resolved) return;
      const outDir = options.dir ?? resolved.build.outDir;
      await writeSiteData(data, join(outDir, "data"));
      await writeFile(join(outDir, "404.html"), notFoundHtml(resolved.base));
    },
  };
}
