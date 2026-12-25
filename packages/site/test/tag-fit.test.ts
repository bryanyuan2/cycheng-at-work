import { describe, expect, it } from "vitest";
import { fitTagBar, lineCount, type FitInput } from "../src/gallery/tag-fit.ts";

const chips = (keys: string[], width = 60) => keys.map((key) => ({ key, width }));
const TAGS = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k"];

/** Bar 300 wide, gap 10: "All" 80, chips 60, "More" 70. */
function input(extra: Partial<FitInput> = {}): FitInput {
  return { width: 300, gap: 10, all: 80, chips: chips(TAGS), more: 70, ...extra };
}

describe("tag bar fit (unit)", () => {
  it("AC-8.69: lineCount packs greedily with gaps; an item wider than the row takes a line of its own", () => {
    expect(lineCount([], 100, 10)).toBe(0);
    expect(lineCount([45, 45], 100, 10)).toBe(1);
    expect(lineCount([45, 46], 100, 10)).toBe(2);
    expect(lineCount([150, 20], 100, 10)).toBe(2);
    expect(lineCount([30, 30, 30, 30], 100, 10)).toBe(2);
    expect(lineCount([30, 30, 30, 30, 30], 100, 10)).toBe(3);
  });

  it("AC-8.69: every tag that fits on two lines with All is shown, with no More", () => {
    // Line 1: All + 3 chips (290); line 2: 4 chips (270).
    const seven = ["a", "b", "c", "d", "e", "f", "g"];
    expect(fitTagBar(input({ chips: chips(seven) }))).toEqual({ shown: seven, more: [] });
    // With zero widths (no layout yet) everything is shown.
    expect(fitTagBar({ width: 0, gap: 0, all: 0, chips: chips(TAGS, 0), more: 0 })).toEqual({ shown: TAGS, more: [] });
  });

  it("AC-8.69: otherwise the longest prefix of the usage order that fits with All and More; the rest in More, in order", () => {
    // Line 1: All 80 + 3 chips (290). Line 2: 60+70+70+70 = 270 → 3 chips + More.
    expect(fitTagBar(input())).toEqual({ shown: ["a", "b", "c", "d", "e", "f"], more: ["g", "h", "i", "j", "k"] });
  });

  it("AC-8.69: a chosen tag in More replaces the last shown chip; a wider one replaces two", () => {
    expect(fitTagBar(input({ selected: "i" }))).toEqual({
      shown: ["a", "b", "c", "d", "e", "i"],
      more: ["f", "g", "h", "j", "k"],
    });
    const wide = input({ selected: "k", chips: [...chips(TAGS.slice(0, -1)), { key: "k", width: 120 }] });
    expect(fitTagBar(wide)).toEqual({
      shown: ["a", "b", "c", "d", "k"],
      more: ["e", "f", "g", "h", "i", "j"],
    });
  });

  it("AC-8.69: with no chosen tag, or one already shown, the result is the plain one", () => {
    const plain = fitTagBar(input());
    expect(fitTagBar(input({ selected: "b" }))).toEqual(plain);
    expect(fitTagBar(input({ selected: "zzz" }))).toEqual(plain);
  });
});
