import { galleryIndexSchema, parseWith, photosFileName, photosFileSchemaFor, type GalleryIndex, type Photo, type YearKey } from "@gallery/shared";

/** The parts of data/config.json the site shows (merged into the bundle at build time). */
export interface SiteConfig {
  creatorName?: string;
  creatorUrl?: string;
}

/** Where the site reads its data from. Production fetches the copied JSON; tests inject fakes. */
export interface DataSource {
  loadIndex(): Promise<GalleryIndex>;
  /** photos-<year>.json, or photos-unknown.json for "unknown" (W4.91). */
  loadYear(year: YearKey): Promise<Photo[]>;
}

type FetchLike = (url: string) => Promise<Pick<Response, "ok" | "status" | "json">>;

/** Fetches `<dataUrl>index.json`, `<dataUrl>photos-YYYY.json` and `photos-unknown.json`, validating them with the shared schemas. */
export function fetchSource(dataUrl: string, fetchImpl: FetchLike = (url) => fetch(url)): DataSource {
  async function get(name: string): Promise<unknown> {
    const res = await fetchImpl(`${dataUrl}${name}`);
    if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
    return res.json();
  }
  return {
    async loadIndex() {
      return parseWith(galleryIndexSchema, await get("index.json"), "index.json");
    },
    async loadYear(year) {
      const name = photosFileName(year);
      // Hidden records never reach the build output; filtering again is only a safety net.
      return parseWith(photosFileSchemaFor(year), await get(name), name).filter((p) => !p.hidden);
    },
  };
}
