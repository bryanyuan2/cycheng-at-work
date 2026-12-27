// Home page search and share metadata (AC-8.71): a static <title>, description, Open Graph and
// canonical tags for the built index.html, plus a robots tag asking AI crawlers not to use the
// pages. The home-only tags sit between markers so share pages can drop them. Node and browser safe.
import { normalizeBase } from "../../base-path.ts";
import { escapeAttr } from "../escape-attr.ts";

export const ROBOTS_META = '<meta name="robots" content="noai, noimageai" />';
/** The home page's share image, in packages/site/public/ (copied to the root of dist/). Facebook caches it by URL: give a new picture a new name. */
export const SHARE_IMAGE = { file: "share-home.jpg", type: "image/jpeg", width: 1200, height: 630 };
const START = "<!-- home-meta -->";
const END = "<!-- /home-meta -->";

export interface HomeMeta {
  /** Page title and Open Graph title and site name (zh-TW `app.name`). */
  title: string;
  /** Meta and Open Graph description (zh-TW `app.tagline`). */
  description: string;
}

export interface HomeMetaOptions extends HomeMeta {
  /** Site origin, no trailing slash; empty when unknown (no canonical, no og:url, no og:image). */
  siteUrl: string;
  /** Site base path. */
  base: string;
}

/** The home metadata text from a locale file's `app.name` and `app.tagline`. */
export function homeMetaFromLocale(locale: { app: { name: string; tagline: string } }): HomeMeta {
  return { title: locale.app.name, description: locale.app.tagline };
}

function homeTags({ title, description, siteUrl, base }: HomeMetaOptions): string[] {
  const url = siteUrl ? `${siteUrl}${normalizeBase(base)}` : "";
  const tags = [`<meta name="description" content="${escapeAttr(description)}" />`];
  if (url) tags.push(`<link rel="canonical" href="${escapeAttr(url)}" />`);
  const og: [string, string][] = [
    ["og:type", "website"],
    ["og:site_name", title],
    ["og:title", title],
    ["og:description", description],
    ["og:locale", "zh_TW"],
  ];
  if (url) {
    og.push(
      ["og:url", url],
      ["og:image", `${url}${SHARE_IMAGE.file}`],
      ["og:image:type", SHARE_IMAGE.type],
      ["og:image:width", String(SHARE_IMAGE.width)],
      ["og:image:height", String(SHARE_IMAGE.height)],
      ["og:image:alt", `${title}: ${description}`],
    );
  }
  for (const [property, content] of og) tags.push(`<meta property="${property}" content="${escapeAttr(content)}" />`);
  tags.push(`<meta name="twitter:card" content="${url ? "summary_large_image" : "summary"}" />`);
  return tags;
}

/** The html with the home-only block (between the markers) removed. */
export function stripHomeMeta(html: string): string {
  const from = html.indexOf(START);
  if (from < 0) return html;
  const to = html.indexOf(END, from);
  if (to < 0) throw new Error("home-meta block has no end marker");
  const lineStart = html.lastIndexOf("\n", from) + 1;
  const cut = html.slice(lineStart, from).trim() === "" ? lineStart : from;
  const after = to + END.length;
  return html.slice(0, cut) + html.slice(html[after] === "\n" ? after + 1 : after);
}

/** index.html with the static title, the robots tag and the home-only block in <head>. Running it twice changes nothing. */
export function homeHtml(indexHtml: string, options: HomeMetaOptions): string {
  const html = stripHomeMeta(indexHtml).replace(/<title>[^<]*<\/title>/i, `<title>${escapeAttr(options.title)}</title>`);
  const block = [START, ...homeTags(options), END];
  if (!html.includes(ROBOTS_META)) block.unshift(ROBOTS_META);
  const at = html.search(/<\/head>/i);
  if (at < 0) throw new Error("index.html has no </head>");
  return `${html.slice(0, at)}  ${block.join("\n    ")}\n  ${html.slice(at)}`;
}
