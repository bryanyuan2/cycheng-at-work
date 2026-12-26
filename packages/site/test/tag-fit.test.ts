import { describe, expect, it } from "vitest";
import { fitTagBar, lineCount, type FitInput } from "../src/gallery/tag-fit.ts";

const chips = (keys: string[], width = 60) => keys.map((key) => ({ key, width }));
const TAGS = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k"];

/** Line 540 wide, gap 10: "All tags" 80, chips 60, the menu 70: "All tags" and 6 chips fit, or 5 with the menu. */
function input(extra: Partial<FitInput> = {}): FitInput {
  return { width: 540, gap: 10, all: 80, chips: chips(TAGS), more: 70, ...extra };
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

  it("AC-8.69: every tag that fits on one line with All tags is shown, with no menu", () => {
    // 80 + 6 * 70 = 500.
    const six = ["a", "b", "c", "d", "e", "f"];
    expect(fitTagBar(input({ chips: chips(six) }))).toEqual({ shown: six, more: [] });
    // With zero widths (no layout yet) everything is shown.
    expect(fitTagBar({ width: 0, gap: 0, all: 0, chips: chips(TAGS, 0), more: 0 })).toEqual({ shown: TAGS, more: [] });
  });

  it("AC-8.69: with tags of other years the menu always takes its room", () => {
    const six = ["a", "b", "c", "d", "e", "f"];
    // 80 + 6 * 70 + 80 = 580 > 540: the last chip gives way to the menu.
    expect(fitTagBar(input({ chips: chips(six), hasOthers: true }))).toEqual({ shown: six.slice(0, 5), more: ["f"] });
    expect(fitTagBar(input({ width: 580, chips: chips(six), hasOthers: true }))).toEqual({ shown: six, more: [] });
  });

  it("AC-8.69: otherwise the longest prefix of the usage order that fits with All tags and the menu; the rest in the menu, in order", () => {
    // 80 + 5 * 70 + 80 = 510.
    expect(fitTagBar(input())).toEqual({ shown: ["a", "b", "c", "d", "e"], more: ["f", "g", "h", "i", "j", "k"] });
  });

  it("AC-8.69: a chosen tag in the menu replaces the last shown chip; a wider one replaces two", () => {
    expect(fitTagBar(input({ selected: "i" }))).toEqual({
      shown: ["a", "b", "c", "d", "i"],
      more: ["e", "f", "g", "h", "j", "k"],
    });
    const wide = input({ selected: "k", chips: [...chips(TAGS.slice(0, -1)), { key: "k", width: 120 }] });
    expect(fitTagBar(wide)).toEqual({
      shown: ["a", "b", "c", "k"],
      more: ["d", "e", "f", "g", "h", "i", "j"],
    });
  });

  it("AC-8.69: with no chosen tag, or one already shown, the result is the plain one", () => {
    const plain = fitTagBar(input());
    expect(fitTagBar(input({ selected: "b" }))).toEqual(plain);
    expect(fitTagBar(input({ selected: "zzz" }))).toEqual(plain);
  });
});
