import { describe, expect, it } from "vitest";
import {
  boxSelect,
  cellsInBox,
  clickSelect,
  EMPTY_SELECTION,
  gridLayout,
  orderedSelection,
  rangeBetween,
  rowCount,
  selectAll,
  stepFrom,
} from "../selection.ts";
import { applyFilters, NO_FILTERS, yearsOf } from "../filters.ts";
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
    expect(rowCount(13, l)).toBe(3);
  });

  it("a drag box selects exactly the cells it touches", () => {
    const l = { columns: 4, cell: 100, gap: 10, padding: 10 };
    // Cells: column c spans [10 + 110c, 110 + 110c]; row r likewise.
    expect(cellsInBox({ x1: 15, y1: 15, x2: 125, y2: 20 }, 10, l)).toEqual([0, 1]);
    expect(cellsInBox({ x1: 230, y1: 230, x2: 120, y2: 120 }, 10, l)).toEqual([5, 6, 9]);
    // A box inside the gap between cells touches nothing.
    expect(cellsInBox({ x1: 112, y1: 15, x2: 118, y2: 90 }, 10, l)).toEqual([]);
    // Past the last photo.
    expect(cellsInBox({ x1: 0, y1: 0, x2: 2000, y2: 2000 }, 6, l)).toEqual([0, 1, 2, 3, 4, 5]);
    const s = boxSelect(clickSelect(EMPTY_SELECTION, "f", none, order), ["a", "b"], true);
    expect(orderedSelection(s, order)).toEqual(["a", "b", "f"]);
    expect(orderedSelection(boxSelect(s, ["c"], false), order)).toEqual(["c"]);
  });

  it("Left and Right step through the display order and stop at the ends", () => {
    expect(stepFrom(order, "c", 1)).toBe("d");
    expect(stepFrom(order, "c", -1)).toBe("b");
    expect(stepFrom(order, "a", -1)).toBe("a");
    expect(stepFrom(order, "f", 1)).toBe("f");
    expect(stepFrom(order, null, 1)).toBe("a");
    expect(stepFrom([], null, 1)).toBeUndefined();
  });
});

describe("filters", () => {
  const photos = [
    makePhoto({ id: "0".repeat(32), takenAt: "2023-01-01T00:00:00", tags: ["cat"] }),
    makePhoto({ id: "1".repeat(32), takenAt: "2024-01-01T00:00:00", tags: [] }),
    makePhoto({ id: "2".repeat(32), takenAt: "2024-02-01T00:00:00", tags: ["cat", "dog"], hidden: true }),
  ];
  const ids = (f: Parameters<typeof applyFilters>[1]) => applyFilters(photos, f).map((p) => p.id[0]);

  it("filters by year, tag, no tags and hidden, and combines them", () => {
    expect(ids(NO_FILTERS)).toEqual(["0", "1", "2"]);
    expect(ids({ ...NO_FILTERS, year: 2024 })).toEqual(["1", "2"]);
    expect(ids({ ...NO_FILTERS, tags: ["cat"] })).toEqual(["0", "2"]);
    expect(ids({ ...NO_FILTERS, untagged: true })).toEqual(["1"]);
    expect(ids({ ...NO_FILTERS, hidden: true })).toEqual(["2"]);
    expect(ids({ ...NO_FILTERS, year: 2024, tags: ["cat"] })).toEqual(["2"]);
    expect(ids({ ...NO_FILTERS, tags: ["cat", "dog"] })).toEqual(["2"]);
    expect(yearsOf(photos)).toEqual([2024, 2023]);
  });
});
