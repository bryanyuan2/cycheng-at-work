import type { TFunction } from "i18next";
import { formatDate, type Language } from "@gallery/ui";
import type { SortKey } from "./filters.ts";

const SORT_KEYS: Record<SortKey, string> = {
  newest: "gallery.sort.newest",
  oldest: "gallery.sort.oldest",
  added: "gallery.sort.recentlyAdded",
};

export function sortLabel(t: TFunction, sort: SortKey): string {
  return t(SORT_KEYS[sort]);
}

const SHORT_SORT_KEYS: Record<SortKey, string> = {
  newest: "gallery.sort.short.newest",
  oldest: "gallery.sort.short.oldest",
  added: "gallery.sort.short.recentlyAdded",
};

/** The sort's name for the menu button, where room is short. */
export function shortSortLabel(t: TFunction, sort: SortKey): string {
  return t(SHORT_SORT_KEYS[sort]);
}

/**
 * Month, day and weekday of `takenAt` as written, for captions where the year is known (AC-8.85);
 * like `formatDate`, no time zone shifts the day.
 */
export function formatDay(takenAt: string, lang: Language): string {
  const ms = Date.parse(`${takenAt.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(ms)) return formatDate(takenAt, lang);
  return new Intl.DateTimeFormat(lang === "en" ? "en-US" : lang, {
    timeZone: "UTC",
    month: lang === "en" ? "short" : "numeric",
    day: "numeric",
    weekday: "short",
  }).format(ms);
}
