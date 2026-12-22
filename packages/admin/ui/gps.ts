// GPS privacy checks before making originals downloadable (FR-8.2, AC-8.29, AC-8.33).

import type { Photo } from "@gallery/shared";
import { countWithGps } from "../core/index.ts";
import type { EditorData } from "../core/index.ts";

/**
 * A public download keeps the original's EXIF, so only EXIF `geo` matters; a corrected place
 * (`geoOverride`) lives in the JSON only and never reaches the downloaded file.
 */
export function hasExifGps(p: Photo | undefined): boolean {
  return p?.geo !== undefined;
}

/**
 * N for the "N of them have GPS" confirmation. `countWithGps()` also counts photos that only
 * have a corrected place, which the spec excludes, so it is given only the photos with EXIF geo.
 */
export function downloadGpsCount(data: EditorData, ids: readonly string[]): number {
  return countWithGps(data, ids.filter((id) => hasExifGps(data.photos[id])));
}
