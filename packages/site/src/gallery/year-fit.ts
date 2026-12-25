/**
 * The year row's two-line fit (AC-8.67, owner decision of 2026-12-25): which chips the row shows
 * and which go into its "More" menu, from measured widths. Display order: "All years", the shown
 * chips, the date chip, "More".
 */

export interface FitInput {
  /** The row's inner width; 0 or less means not measured yet, and everything is shown. */
  width: number;
  gap: number;
  /** "All years", always shown first. */
  all: number;
  /** The year chips ("Unknown year" included) in display order. */
  chips: readonly { key: string; width: number }[];
  /** The photo calendar's date chip, always shown, when there is one. */
  date?: number | undefined;
  more: number;
  /** The chosen chip's key, kept visible. */
  selected?: string | undefined;
}

export interface FitResult {
  shown: string[];
  more: string[];
}

/** Lines that `widths` take when packed greedily left to right with `gap` between items. */
export function lineCount(widths: readonly number[], width: number, gap: number): number {
  let lines = 0;
  let used = 0;
  for (const w of widths) {
    if (lines === 0 || used + gap + w > width) {
      lines++;
      used = w;
    } else {
      used += gap + w;
    }
  }
  return lines;
}

const LINES = 2;

export function fitYearRow({ width, gap, all, chips, date, more, selected }: FitInput): FitResult {
  const keys = chips.map((c) => c.key);
  const tail = date === undefined ? [] : [date];
  const fits = (middle: readonly number[], withMore: boolean) =>
    lineCount([all, ...middle, ...tail, ...(withMore ? [more] : [])], width, gap) <= LINES;
  const widths = chips.map((c) => c.width);
  if (width <= 0 || fits(widths, false)) return { shown: keys, more: [] };

  let k = 0;
  while (k < chips.length && fits(widths.slice(0, k + 1), true)) k++;
  const at = selected === undefined ? -1 : keys.indexOf(selected);
  if (at < 0 || at < k) return { shown: keys.slice(0, k), more: keys.slice(k) };

  // The chosen chip replaces as many of the prefix's last chips as it needs.
  const own = widths[at] ?? 0;
  let j = k;
  while (j > 0 && !fits([...widths.slice(0, j), own], true)) j--;
  const shown = [...keys.slice(0, j), keys[at] ?? ""];
  return { shown, more: keys.filter((key) => !shown.includes(key)) };
}
