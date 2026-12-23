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
