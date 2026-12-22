import type { License } from "@gallery/shared";
import type { TFunction } from "i18next";
import { licenseShortName } from "../photo/license.ts";
import type { SortKey } from "./filters.ts";

const SORT_KEYS: Record<SortKey, string> = {
  newest: "gallery.sort.newest",
  oldest: "gallery.sort.oldest",
  added: "gallery.sort.recentlyAdded",
};

export function sortLabel(t: TFunction, sort: SortKey): string {
  return t(SORT_KEYS[sort]);
}

/** Short name for CC licenses (never translated); "All rights reserved" in the site language for arr. */
export function licenseLabel(t: TFunction, license: License): string {
  return licenseShortName(license) ?? t("photo.license.allRightsReserved");
}
