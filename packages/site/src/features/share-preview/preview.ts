// Share previews (Open Graph title and image): one static page per public photo, made at build
// time from the built index.html with the meta tags added. Node only.
import { derivativeKey, photosFileName, photoYearKey, type Photo } from "@gallery/shared";
import { normalizeBase } from "../../base-path.ts";
import { PHONE_QUERY } from "../../gallery/phone-query.ts";
import { escapeAttr } from "../escape-attr.ts";
import { fetchPreload, imagePreload } from "../preload/preload.ts";
import { stripHomeMeta } from "../seo/home-meta.ts";

export interface PreviewOptions {
  /** Site origin, for example https://user.github.io, no trailing slash. */
  siteUrl: string;
  /** CloudFront origin, no trailing slash. */
  cdnUrl: string;
  /** Site base path. */
  base: string;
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

/** Preloads of what this photo page shows first: its year's JSON and its image (AC-8.76). */
export function photoPreloads(photo: Photo, { cdnUrl, base }: Pick<PreviewOptions, "cdnUrl" | "base">): string {
  return [
    fetchPreload(`${normalizeBase(base)}data/${photosFileName(photoYearKey(photo))}`),
    // The same choice as PhotoPage: medium on phones, large elsewhere (AC-8.77).
    imagePreload(`${cdnUrl}/${derivativeKey("medium", photo.id)}`, PHONE_QUERY),
    imagePreload(`${cdnUrl}/${derivativeKey("large", photo.id)}`, `not all and ${PHONE_QUERY}`),
  ]
    .map((tag) => `    ${tag}`)
    .join("\n");
}

/** The built index.html, without the home page's own description, canonical and Open Graph tags (AC-8.71), with the photo's meta tags and preloads added to <head>. */
export function sharePageHtml(indexHtml: string, photo: Photo, options: PreviewOptions): string {
  const html = stripHomeMeta(indexHtml);
  const meta = `${photoPreloads(photo, options)}\n${previewMeta(photo, options)}\n`;
  const at = html.search(/<\/head>/i);
  if (at < 0) throw new Error("index.html has no </head>");
  return `${html.slice(0, at).replace(/[ \t]+$/, "")}${meta}  ${html.slice(at)}`;
}
