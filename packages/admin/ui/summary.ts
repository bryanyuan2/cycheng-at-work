// The save dialog's summary (W4.93, AC-7.29): the preview's changes merged into sentences. Photos share
// a sentence when the same tag was added or removed, or the same field got the same new value; old values
// do not matter. `year` and `dateSource` follow from the date taken and have no sentence. Pure functions.

import type { SavePreview } from "../core/index.ts";

export type SummaryKind =
  | "tagAdded"
  | "tagRemoved"
  | "shown"
  | "hidden"
  | "downloadOn"
  | "downloadOff"
  | "license"
  | "title"
  | "titleCleared"
  | "description"
  | "descriptionCleared"
  | "takenAt"
  | "takenAtCleared"
  | "place"
  | "placeCleared"
  | "other"
  | "deleted";

export interface PhotoSummary {
  kind: SummaryKind;
  /** The tag or the new value; empty when the kind says it all. */
  value: string;
  ids: string[];
}

const DERIVED = new Set(["year", "dateSource"]);

const textOf = (v: unknown): string => (typeof v === "string" ? v : v === undefined ? "" : JSON.stringify(v));
const listOf = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

function placeText(v: unknown): string {
  if (typeof v !== "object" || v === null || !("lat" in v) || !("lng" in v)) return textOf(v);
  return `${textOf(v.lat)}, ${textOf(v.lng)}`;
}

/** The sentences of one photo's changed fields. */
function sentencesOf(change: SavePreview["photos"][number]): { kind: SummaryKind; value: string }[] {
  if (change.kind === "deleted") return [{ kind: "deleted", value: "" }];
  const out: { kind: SummaryKind; value: string }[] = [];
  const clearable = (kind: "title" | "description", value: string) => {
    out.push(value === "" ? { kind: `${kind}Cleared`, value: "" } : { kind, value });
  };
  const dateSource = change.fields.find((f) => f.field === "dateSource");
  const dateCleared = dateSource?.after === "file";
  if (dateCleared) out.push({ kind: "takenAtCleared", value: "" });
  for (const { field, before, after } of change.fields) {
    switch (field) {
      case "tags": {
        const had = listOf(before);
        const has = listOf(after);
        for (const tag of has) if (!had.includes(tag)) out.push({ kind: "tagAdded", value: tag });
        for (const tag of had) if (!has.includes(tag)) out.push({ kind: "tagRemoved", value: tag });
        break;
      }
      case "hidden":
        out.push({ kind: after === true ? "hidden" : "shown", value: "" });
        break;
      case "downloadable":
        out.push({ kind: after === true ? "downloadOn" : "downloadOff", value: "" });
        break;
      case "license":
        out.push({ kind: "license", value: textOf(after) });
        break;
      case "title":
      case "description":
        clearable(field, textOf(after));
        break;
      case "takenAt":
        if (!dateCleared) out.push({ kind: "takenAt", value: textOf(after) });
        break;
      case "geoOverride":
        out.push(after === undefined ? { kind: "placeCleared", value: "" } : { kind: "place", value: placeText(after) });
        break;
      default:
        if (!DERIVED.has(field)) out.push({ kind: "other", value: field });
    }
  }
  // A date confirmed as it was changes only its source; it still needs a sentence.
  if (dateSource !== undefined && !dateCleared && !change.fields.some((f) => f.field === "takenAt")) {
    out.push({ kind: "other", value: "dateSource" });
  }
  return out;
}

/** One entry per distinct change, the ones on the most photos first (ties in the preview's order). */
export function summarizePhotos(photos: SavePreview["photos"]): PhotoSummary[] {
  const byKey = new Map<string, PhotoSummary>();
  for (const change of photos) {
    for (const { kind, value } of sentencesOf(change)) {
      const key = `${kind}\n${value}`;
      const entry = byKey.get(key);
      if (entry) entry.ids.push(change.id);
      else byKey.set(key, { kind, value, ids: [change.id] });
    }
  }
  return [...byKey.values()].sort((a, b) => b.ids.length - a.ids.length);
}
