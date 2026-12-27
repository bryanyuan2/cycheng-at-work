import { describe, expect, it } from "vitest";
import { assignColumns, columnsForWidth, wallImageSize, layoutMasonry } from "../src/gallery/masonry.ts";

describe("masonry", () => {
  it("AC-8.17: each of 8 photos goes into the shortest column so far, ties to the lowest index", () => {
    // Aspect ratios (height / width): 1.5, 0.5, 1, 0.75, 0.5, 1.5, 1, 0.5
    const items = [
      { width: 2, height: 3 },
      { width: 2, height: 1 },
      { width: 1, height: 1 },
      { width: 4, height: 3 },
      { width: 2, height: 1 },
      { width: 2, height: 3 },
      { width: 1, height: 1 },
      { width: 2, height: 1 },
    ];
    // 3 columns. Heights: [0,0,0] -> 0:c0 [1.5,0,0] -> 1:c1 [1.5,.5,0] -> 2:c2 [1.5,.5,1]
    // -> 3:c1 [1.5,1.25,1] -> 4:c2 [1.5,1.25,1.5] -> 5:c1 [1.5,2.75,1.5] -> 6:c0 (tie 0 and 2) [2.5,2.75,1.5] -> 7:c2
    expect(assignColumns(items, 3)).toEqual([0, 1, 2, 1, 2, 1, 0, 2]);
    // 2 columns: [0,0] -> c0 [1.5,0] -> c1 [1.5,.5] -> c1 [1.5,1.5] -> c0 (tie) [2.25,1.5] -> c1 [2.25,2] -> c1 [2.25,3.5] -> c0 [3.25,3.5] -> c0
    expect(assignColumns(items, 2)).toEqual([0, 1, 1, 0, 1, 1, 0, 0]);
  });

  it("AC-8.18: every placement keeps the photo's own aspect ratio", () => {
    const items = [
      { width: 480, height: 320 },
      { width: 320, height: 480 },
      { width: 480, height: 480 },
      { width: 480, height: 120 },
    ];
    const { placements } = layoutMasonry(items, 1000, 3, 12);
    placements.forEach((p, i) => {
      const item = items[i];
      expect(item).toBeDefined();
      if (item) expect(p.height / p.width).toBeCloseTo(item.height / item.width, 6);
    });
  });

  it("AC-8.19: about 375 px shows 1 column, tablet 3, desktop 4", () => {
    // The photo area is the viewport minus 2 x 16 px padding.
    expect(columnsForWidth(320 - 32)).toBe(1);
    expect(columnsForWidth(375 - 32)).toBe(1);
    expect(columnsForWidth(430 - 32)).toBe(1);
    expect(columnsForWidth(768 - 32)).toBe(3);
    expect(columnsForWidth(1024 - 32)).toBe(4);
    expect(columnsForWidth(1440 - 32)).toBe(4);
  });

  it("AC-8.19: one column loads the medium size, 3 and 4 columns the thumb size", () => {
    expect(wallImageSize(1)).toBe("medium");
    expect(wallImageSize(3)).toBe("thumb");
    expect(wallImageSize(4)).toBe("thumb");
  });

  it("AC-8.19: with 3 or 4 columns a thumb narrower than its box loads medium; one as wide or wider stays thumb", () => {
    expect(wallImageSize(4, 240, 296)).toBe("medium");
    expect(wallImageSize(3, 180, 230)).toBe("medium");
    expect(wallImageSize(4, 320, 296)).toBe("thumb");
    expect(wallImageSize(4, 296, 296)).toBe("thumb");
    expect(wallImageSize(1, 320, 300)).toBe("medium");
  });
});
