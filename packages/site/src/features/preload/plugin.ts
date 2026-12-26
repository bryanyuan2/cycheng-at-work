// Vite plugin: adds the shared resource hints to the built index.html (AC-8.76); share pages, made
// from it, keep them. Build only: the dev server has no built chunk names. Node only.
import type { Plugin } from "vite";
import { withPreloads } from "./preload.ts";

const LOCALE_MODULE = /\/locales\/zh-TW\.json$/;

export interface PreloadPluginOptions {
  /** Defaults to process.env.VITE_CDN_BASE_URL. */
  cdnUrl?: string | undefined;
}

export function preloadPlugin(options: PreloadPluginOptions = {}): Plugin {
  let base = "/";
  return {
    name: "gallery-preload",
    apply: "build",
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: "post",
      handler(html, { bundle }) {
        const cdnUrl = (options.cdnUrl ?? process.env.VITE_CDN_BASE_URL ?? "").replace(/\/+$/, "");
        const locale = Object.values(bundle ?? {}).find(
          (file) => file.type === "chunk" && file.isDynamicEntry && LOCALE_MODULE.test(file.facadeModuleId ?? ""),
        );
        return withPreloads(html, { base, cdnUrl, localeFile: locale?.fileName });
      },
    },
  };
}
