// Vite plugin: adds the home page metadata and the robots tag to index.html (AC-8.71). Node only.
import type { Plugin } from "vite";
import zhTW from "../../../../../locales/zh-TW.json";
import { homeHtml, homeMetaFromLocale } from "./home-meta.ts";

export interface HomeMetaPluginOptions {
  /** Defaults to process.env.VITE_SITE_URL. */
  siteUrl?: string | undefined;
}

export function homeMetaPlugin(options: HomeMetaPluginOptions = {}): Plugin {
  let base = "/";
  return {
    name: "gallery-home-meta",
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml(html) {
      const siteUrl = (options.siteUrl ?? process.env.VITE_SITE_URL ?? "").replace(/\/+$/, "");
      return homeHtml(html, { ...homeMetaFromLocale(zhTW), siteUrl, base });
    },
  };
}
