// Resource hints for the built pages (AC-8.76). Without them the browser finds each file only after
// the previous one has run: script, then locale and index.json, then the year file, then the image.
// Node and browser safe.
import { normalizeBase } from "../../base-path.ts";
import { escapeAttr } from "../escape-attr.ts";

/** Preload for a file read with a plain `fetch()`; `crossorigin` is needed for the browser to reuse it. */
export function fetchPreload(href: string): string {
  return `<link rel="preload" href="${escapeAttr(href)}" as="fetch" crossorigin="anonymous" />`;
}

/** Preload for the page's main image. No `crossorigin`: an `<img>` without it would load the file again. `media` limits it to the viewports that show it. */
export function imagePreload(href: string, media: string): string {
  return `<link rel="preload" href="${escapeAttr(href)}" as="image" media="${escapeAttr(media)}" fetchpriority="high" />`;
}

export interface PreloadOptions {
  /** Site base path. */
  base: string;
  /** CloudFront origin; empty when unknown (no preconnect). */
  cdnUrl: string;
  /** Built file name of the zh-TW locale chunk, which every visit loads; undefined when not found. */
  localeFile: string | undefined;
}

/** The hints every page shares: the CDN connection, the locale chunk and index.json. */
export function commonPreloads({ base, cdnUrl, localeFile }: PreloadOptions): string[] {
  const root = normalizeBase(base);
  const tags: string[] = [];
  if (cdnUrl) tags.push(`<link rel="preconnect" href="${escapeAttr(cdnUrl)}" />`);
  if (localeFile !== undefined) tags.push(`<link rel="modulepreload" crossorigin href="${escapeAttr(root + localeFile)}" />`);
  tags.push(fetchPreload(`${root}data/index.json`));
  return tags;
}

/** The html with the shared hints at the end of <head>. */
export function withPreloads(html: string, options: PreloadOptions): string {
  const at = html.search(/<\/head>/i);
  if (at < 0) throw new Error("index.html has no </head>");
  return `${html.slice(0, at)}  ${commonPreloads(options).join("\n    ")}\n  ${html.slice(at)}`;
}
