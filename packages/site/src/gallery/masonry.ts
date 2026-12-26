// Shortest-column masonry (FR-8.1): photo i goes into the column with the smallest
// accumulated height, ties to the lowest column index, so reading order follows the sort.

export interface Size {
  width: number;
  height: number;
}

/** Column count from the photo area's width: 1 on phones (one photo per row), 3 on tablets, 4 on desktop. */
export function columnsForWidth(width: number): number {
  if (width < 600) return 1;
  if (width < 960) return 3;
  return 4;
}

/** Image size on the wall: one column spans a phone's width, where thumb (320 px) would be upscaled. */
export function wallImageSize(columns: number): "thumb" | "medium" {
  return columns === 1 ? "medium" : "thumb";
}

/** Column index per photo. Heights accumulate as height / width (every column has the same width). */
export function assignColumns(items: readonly Size[], columns: number): number[] {
  const heights = new Array<number>(columns).fill(0);
  return items.map((item) => {
    let col = 0;
    for (let c = 1; c < columns; c++) if ((heights[c] ?? 0) < (heights[col] ?? 0)) col = c;
    heights[col] = (heights[col] ?? 0) + item.height / item.width;
    return col;
  });
}

export interface Placement {
  column: number;
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Pixel positions for a container width; each photo keeps its own aspect ratio, with `caption` px left free under it. */
export function layoutMasonry(items: readonly Size[], containerWidth: number, columns: number, gap: number, caption = 0): { placements: Placement[]; height: number } {
  const colWidth = Math.max(0, (containerWidth - gap * (columns - 1)) / columns);
  const tops = new Array<number>(columns).fill(0);
  const cols = assignColumns(items, columns);
  const placements = items.map((item, i) => {
    const column = cols[i] ?? 0;
    const height = (colWidth * item.height) / item.width;
    const top = tops[column] ?? 0;
    tops[column] = top + height + caption + gap;
    return { column, left: column * (colWidth + gap), top, width: colWidth, height };
  });
  return { placements, height: Math.max(0, ...tops.map((t) => t - gap)) };
}
