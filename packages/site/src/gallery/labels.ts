import type { TFunction } from "i18next";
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
