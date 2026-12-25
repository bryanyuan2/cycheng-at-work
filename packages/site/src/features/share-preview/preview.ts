// Share previews (Open Graph title and image): one static page per public photo, made at build
// time from the built index.html with the meta tags added. Node only.
import { derivativeKey, type Photo } from "@gallery/shared";
import { normalizeBase } from "../../base-path.ts";
import { stripHomeMeta } from "../seo/home-meta.ts";

export interface PreviewOptions {
  /** Site origin, for example https://user.github.io, no trailing slash. */
  siteUrl: string;
  /** CloudFront origin, no trailing slash. */
  cdnUrl: string;
  /** Site base path. */
  base: string;
}

export function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * The share preview title: the photo's title, else its date taken; an untitled undated photo
 * (`dateSource` "file") uses its full id, since its takenAt is only a file time (AC-8.64).
 */
export function previewTitle(photo: Pick<Photo, "title" | "takenAt" | "id" | "dateSource">): string {
  if (photo.title.trim() !== "") return photo.title;
  return photo.dateSource === "file" ? photo.id : photo.takenAt.slice(0, 10);
}

/** Absolute URL of a photo's share page; the trailing slash matches dist/photo/<id>/index.html, so GitHub Pages serves it without a redirect. */
export function photoPageUrl(id: string, { siteUrl, base }: Pick<PreviewOptions, "siteUrl" | "base">): string {
  return `${siteUrl}${normalizeBase(base)}photo/${id}/`;
}

/** The meta tags of one photo's share page. All URLs are absolute and point at the CDN, never an original. */
export function previewMeta(photo: Photo, options: PreviewOptions): string {
  const large = photo.sizes.large;
  const tags: [string, string][] = [
    ["og:type", "website"],
    ["og:title", previewTitle(photo)],
    ["og:url", photoPageUrl(photo.id, options)],
    ["og:image", `${options.cdnUrl}/${derivativeKey("large", photo.id)}`],
    ["og:image:width", String(large.width)],
    ["og:image:height", String(large.height)],
    ["twitter:card", "summary_large_image"],
  ];
  return tags.map(([property, content]) => `    <meta property="${property}" content="${escapeAttr(content)}" />`).join("\n");
}

/** The built index.html, without the home page's own description, canonical and Open Graph tags (AC-8.71), with the photo's meta tags added to <head>. */
export function sharePageHtml(indexHtml: string, photo: Photo, options: PreviewOptions): string {
  const html = stripHomeMeta(indexHtml);
  const meta = `${previewMeta(photo, options)}\n`;
  const at = html.search(/<\/head>/i);
  if (at < 0) throw new Error("index.html has no </head>");
  return `${html.slice(0, at)}${meta}  ${html.slice(at)}`;
}
