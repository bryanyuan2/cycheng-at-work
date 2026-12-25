import { describe, expect, it } from "vitest";
import { fitYearRow, lineCount, type FitInput } from "../src/gallery/year-fit.ts";

const chips = (keys: string[], width = 60) => keys.map((key) => ({ key, width }));
const YEARS = ["2026", "2025", "2024", "2023", "2022", "2021", "2020", "2019", "2018", "2017", "unknown"];

/** Row 300 wide, gap 10: "All years" 80, chips 60, "More" 70. */
function input(extra: Partial<FitInput> = {}): FitInput {
  return { width: 300, gap: 10, all: 80, chips: chips(YEARS), more: 70, ...extra };
}

describe("year row fit (unit)", () => {
  it("AC-8.67: lineCount packs greedily with gaps; an item wider than the row takes a line of its own", () => {
    expect(lineCount([], 100, 10)).toBe(0);
    expect(lineCount([45, 45], 100, 10)).toBe(1);
    expect(lineCount([45, 46], 100, 10)).toBe(2);
    expect(lineCount([150, 20], 100, 10)).toBe(2);
    expect(lineCount([30, 30, 30, 30], 100, 10)).toBe(2);
    expect(lineCount([30, 30, 30, 30, 30], 100, 10)).toBe(3);
  });

  it("AC-8.67: everything that fits on two lines is shown, with no More", () => {
    const r = fitYearRow(input({ chips: chips(["2026", "2025", "2024", "unknown"]) }));
    expect(r).toEqual({ shown: ["2026", "2025", "2024", "unknown"], more: [] });
    // With zero widths (no layout yet) everything is shown.
    expect(fitYearRow({ width: 0, gap: 0, all: 0, chips: chips(YEARS, 0), more: 0 })).toEqual({ shown: YEARS, more: [] });
  });

  it("AC-8.67: otherwise the longest prefix that fits with All years, the date chip and More; the rest in More, in order", () => {
    // Line 1: All 80 + 3 chips (80+3*70=290). Line 2: chips and More 70: 60+70+70+70=270 → 3 chips + More.
    expect(fitYearRow(input())).toEqual({ shown: ["2026", "2025", "2024", "2023", "2022", "2021"], more: ["2020", "2019", "2018", "2017", "unknown"] });
    // A date chip of 50 takes the room of one chip: line 2 holds 2 chips, the date and More.
    expect(fitYearRow(input({ date: 50 }))).toEqual({ shown: ["2026", "2025", "2024", "2023", "2022"], more: ["2021", "2020", "2019", "2018", "2017", "unknown"] });
  });

  it("AC-8.67: a chosen year in More replaces the last shown chip; a wider one replaces two", () => {
    expect(fitYearRow(input({ selected: "2018" }))).toEqual({
      shown: ["2026", "2025", "2024", "2023", "2022", "2018"],
      more: ["2021", "2020", "2019", "2017", "unknown"],
    });
    const wide = input({ selected: "unknown", chips: [...chips(YEARS.slice(0, -1)), { key: "unknown", width: 120 }] });
    expect(fitYearRow(wide)).toEqual({
      shown: ["2026", "2025", "2024", "2023", "unknown"],
      more: ["2022", "2021", "2020", "2019", "2018", "2017"],
    });
  });

  it("AC-8.67: with no chosen year, or one already shown, the result is the plain one", () => {
    const plain = fitYearRow(input());
    expect(fitYearRow(input({ selected: "2025" }))).toEqual(plain);
    expect(fitYearRow(input({ selected: "1999" }))).toEqual(plain);
  });
});
