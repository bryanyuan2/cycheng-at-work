import { describe, expect, it } from "vitest";
import {
  addIds,
  clickSelect,
  EMPTY_SELECTION,
  gridLayout,
  orderedSelection,
  rangeBetween,
  removeIds,
  selectAll,
  stepFrom,
} from "../selection.ts";
import { applyFilters, NO_FILTERS, yearCountsOf } from "../filters.ts";
import type { Filters, Label } from "../filters.ts";
import { makePhoto } from "../../test/fixtures.ts";

const order = ["a", "b", "c", "d", "e", "f"];
const none = { toggle: false, range: false };

describe("selection rules", () => {
  it("a plain click selects only that photo and sets the anchor", () => {
    const s = clickSelect(selectAll(order), "c", none, order);
    expect([...s.ids]).toEqual(["c"]);
    expect(s.anchor).toBe("c");
  });

  it("Ctrl or Cmd toggles one photo in and out", () => {
    let s = clickSelect(EMPTY_SELECTION, "b", none, order);
    s = clickSelect(s, "d", { toggle: true, range: false }, order);
    expect(orderedSelection(s, order)).toEqual(["b", "d"]);
    s = clickSelect(s, "b", { toggle: true, range: false }, order);
    expect(orderedSelection(s, order)).toEqual(["d"]);
  });

  it("Shift selects the range from the anchor in either direction", () => {
    let s = clickSelect(EMPTY_SELECTION, "e", none, order);
    s = clickSelect(s, "b", { toggle: false, range: true }, order);
    expect(orderedSelection(s, order)).toEqual(["b", "c", "d", "e"]);
    expect(s.anchor).toBe("e");
    // Shift with Ctrl adds the range to the existing selection.
    s = clickSelect(clickSelect(EMPTY_SELECTION, "a", none, order), "f", { toggle: true, range: false }, order);
    s = clickSelect(s, "d", { toggle: true, range: true }, order);
    expect(orderedSelection(s, order)).toEqual(["a", "d", "e", "f"]);
  });

  it("range falls back to a single id when the anchor is filtered out", () => {
    expect(rangeBetween(order, "zz", "c")).toEqual(["c"]);
    expect(rangeBetween(order, "a", "zz")).toEqual([]);
  });

  it("select all takes every current filter result", () => {
    expect(orderedSelection(selectAll(order), order)).toEqual(order);
  });

  it("rows follow the container width", () => {
    expect(gridLayout(375).columns).toBe(2);
    expect(gridLayout(1024).columns).toBe(6);
    expect(gridLayout(0).columns).toBe(1);
    const l = gridLayout(1024);
    expect(l.columns * l.cell + (l.columns - 1) * l.gap).toBeLessThanOrEqual(1024 - 2 * l.padding);
  });

  it("Left and Right step through the display order and stop at the ends", () => {
    expect(stepFrom(order, order, "c", 1)).toBe("d");
    expect(stepFrom(order, order, "c", -1)).toBe("b");
    expect(stepFrom(order, order, "a", -1)).toBeUndefined();
    expect(stepFrom(order, order, "f", 1)).toBeUndefined();
    expect(stepFrom(order, order, null, 1)).toBe("a");
    expect(stepFrom([], [], null, 1)).toBeUndefined();
  });

  it("AC-7.28: a photo that left the filter keeps its place, so next is the photo that followed it", () => {
    const shown = ["a", "b", "e", "f"];
    expect(stepFrom(shown, order, "c", 1)).toBe("e");
    expect(stepFrom(shown, order, "c", -1)).toBe("b");
    expect(stepFrom(["a"], order, "c", 1)).toBeUndefined();
    expect(stepFrom(["f"], order, "c", -1)).toBeUndefined();
  });

  it("AC-7.25: adding and removing a day leaves the rest of the selection alone", () => {
    let s = addIds(selectAll(["a"]), ["c", "d"]);
    expect(orderedSelection(s, order)).toEqual(["a", "c", "d"]);
    s = removeIds(s, ["c", "d"]);
    expect(orderedSelection(s, order)).toEqual(["a"]);
    expect(s.anchor).toBeNull();
  });
});

describe("filters", () => {
  const photos = [
    makePhoto({ id: "0".repeat(32), takenAt: "2023-01-01T00:00:00", tags: ["cat"] }),
    makePhoto({ id: "1".repeat(32), takenAt: "2024-01-01T00:00:00", tags: [] }),
    makePhoto({ id: "2".repeat(32), takenAt: "2024-02-01T00:00:00", tags: ["cat", "dog"], hidden: true }),
  ];
  const ids = (f: Parameters<typeof applyFilters>[1]) => applyFilters(photos, f).map((p) => p.id[0]);

  it("filters by one label, by the To do entries, and by both", () => {
    const label = (l: Label): Filters => ({ ...NO_FILTERS, label: l });
    expect(ids(NO_FILTERS)).toEqual(["0", "1", "2"]);
    expect(ids(label({ kind: "year", year: 2024 }))).toEqual(["1", "2"]);
    expect(ids(label({ kind: "tag", tag: "cat" }))).toEqual(["0", "2"]);
    expect(ids(label({ kind: "filed" }))).toEqual(["0", "2"]);
    expect(ids(label({ kind: "hidden" }))).toEqual(["2"]);
    expect(ids({ ...NO_FILTERS, todo: ["unfiled"] })).toEqual(["1"]);
    expect(ids({ ...NO_FILTERS, todo: ["unfiled", "unknownYear"] })).toEqual([]);
    expect(ids({ todo: ["unfiled"], label: { kind: "year", year: 2024 } })).toEqual(["1"]);
    expect(yearCountsOf(photos)).toEqual({ years: [{ year: 2024, count: 2 }, { year: 2023, count: 1 }], unknown: 0 });
  });
});
