import { galleryIndexSchema, parseWith, photosFileName, photosFileSchemaFor, type GalleryIndex, type Photo } from "@gallery/shared";

/** The parts of data/config.json the site shows (merged into the bundle at build time). */
export interface SiteConfig {
  creatorName?: string;
  creatorUrl?: string;
  /** The owner's common tags (data/common-tags.json), shown in the "Filter" panel; absent means none. */
  commonTags?: string[];
}

/** Where the site reads its data from. Production fetches the copied JSON; tests inject fakes. */
export interface DataSource {
  loadIndex(): Promise<GalleryIndex>;
  loadYear(year: number): Promise<Photo[]>;
}

type FetchLike = (url: string) => Promise<Pick<Response, "ok" | "status" | "json">>;

/** Fetches `<dataUrl>index.json` and `<dataUrl>photos-YYYY.json`, validating both with the shared schemas. */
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
