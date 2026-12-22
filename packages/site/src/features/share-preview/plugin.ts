// Vite plugin: writes <outDir>/photo/<id>/index.html for every public photo. Node only.
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { photosDocumentFor, yearFromPhotosFileName, type Photo } from "@gallery/shared";
import { parseDocument, writeFileAtomic } from "@gallery/shared/node";
import type { Plugin, ResolvedConfig } from "vite";
import { prepareSiteData } from "../../build/data-step.ts";
import { sharePageHtml } from "./preview.ts";

export interface SharePreviewOptions {
  dataDir: string;
  /** Defaults to process.env.VITE_SITE_URL. */
  siteUrl?: string | undefined;
  /** Defaults to process.env.VITE_CDN_BASE_URL. */
  cdnUrl?: string | undefined;
}

const strip = (url: string | undefined) => (url ?? "").replace(/\/+$/, "");

/** Writes the share pages. Does nothing when VITE_SITE_URL or VITE_CDN_BASE_URL is unset (no absolute URLs possible). */
export async function writeSharePages(outDir: string, dataDir: string, options: { siteUrl: string; cdnUrl: string; base: string }): Promise<number> {
  const indexHtml = await readFile(join(outDir, "index.html"), "utf8");
  const data = await prepareSiteData(dataDir);
  let count = 0;
  for (const [name, text] of data.files) {
    const year = yearFromPhotosFileName(name);
    if (year === undefined) continue;
    const photos: Photo[] = parseDocument(text, photosDocumentFor(year), name);
    for (const photo of photos) {
      if (photo.hidden) continue;
      const dir = join(outDir, "photo", photo.id);
      await mkdir(dir, { recursive: true });
      await writeFileAtomic(join(dir, "index.html"), sharePageHtml(indexHtml, photo, options));
      count++;
    }
  }
  return count;
}

export function sharePreviewPlugin(options: SharePreviewOptions): Plugin {
  let resolved: ResolvedConfig | undefined;
  return {
    name: "gallery-share-preview",
    configResolved(config) {
      resolved = config;
    },
    async writeBundle(bundle) {
      if (!resolved) return;
      const siteUrl = strip(options.siteUrl ?? process.env.VITE_SITE_URL);
      const cdnUrl = strip(options.cdnUrl ?? process.env.VITE_CDN_BASE_URL);
      if (!siteUrl || !cdnUrl) return;
      await writeSharePages(bundle.dir ?? resolved.build.outDir, options.dataDir, { siteUrl, cdnUrl, base: resolved.base });
    },
  };
}
