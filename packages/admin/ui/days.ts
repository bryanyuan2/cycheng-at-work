// The wall's order and grouping (W4.93): photos by the local day in `takenAt`, newest first, undated
// photos last, and the packing of those groups into virtual rows. Pure functions.

import type { Language } from "@gallery/ui";
import type { Photo } from "@gallery/shared";

/** Key of the group of photos without an EXIF date. */
export const UNDATED = "undated";

export interface DayGroup {
  /** The written date (YYYY-MM-DD), or UNDATED. */
  day: string;
  photos: Photo[];
}

/** Groups photos given in canonical order (oldest first): newest day first, newest first inside a day, undated last. */
export function groupByDay(photos: readonly Photo[]): DayGroup[] {
  const groups = new Map<string, Photo[]>();
  const undated: Photo[] = [];
  for (const p of [...photos].reverse()) {
    if (p.dateSource === "file") {
      undated.push(p);
      continue;
    }
    const day = p.takenAt.slice(0, 10);
    const list = groups.get(day);
    if (list) list.push(p);
    else groups.set(day, [p]);
  }
  const out = [...groups].map(([day, list]) => ({ day, photos: list }));
  if (undated.length > 0) out.push({ day: UNDATED, photos: undated });
  return out;
}

/** The part of a group that sits in one row. */
export interface RowSegment {
  group: DayGroup;
  photos: Photo[];
  /** First column (0-based) of the segment. */
  column: number;
}

export interface WallRow {
  segments: RowSegment[];
  /** True when the groups of this row start here, so the row has headings. */
  heading: boolean;
}

/**
 * Packs groups into rows of `columns` cells, in order. A group starts in the current row only when all
 * its photos fit in the columns left; otherwise it starts a new row and continues over as many as it needs.
 */
export function wallRows(groups: readonly DayGroup[], columns: number): WallRow[] {
  const rows: WallRow[] = [];
  let used = columns;
  for (const group of groups) {
    const last = rows[rows.length - 1];
    if (last?.heading === true && group.photos.length <= columns - used) {
      last.segments.push({ group, photos: group.photos, column: used });
      used += group.photos.length;
      continue;
    }
    for (let i = 0; i < group.photos.length; i += columns) {
      const photos = group.photos.slice(i, i + columns);
      rows.push({ segments: [{ group, photos, column: 0 }], heading: i === 0 });
      used = photos.length;
    }
  }
  return rows;
}

const LOCALE_TAG: Record<Language, string> = { "zh-TW": "zh-TW", en: "en-US" };

/** Short weekday of a written date, formatted in UTC so the browser's time zone never shifts the day. */
export function weekdayOf(day: string, lang: Language): string {
  return new Intl.DateTimeFormat(LOCALE_TAG[lang], { timeZone: "UTC", weekday: "short" }).format(new Date(`${day}T00:00:00Z`));
}
