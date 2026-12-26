/** Round axis values from 0 to at least `max`, at most five of them; whole steps of 1, 2 or 5 times a power of ten. */
export function axisValues(max: number): number[] {
  const wanted = Math.max(1, max) / 4;
  const power = 10 ** Math.max(0, Math.floor(Math.log10(wanted)));
  const step = [1, 2, 5, 10].map((n) => n * power).find((s) => s >= wanted) ?? 10 * power;
  return Array.from({ length: Math.max(1, Math.ceil(max / step)) + 1 }, (_, i) => i * step);
}

/** Indexes of the days that get a date label: the last one, then back in even steps, `minGap` px apart. */
export function labelledDays(count: number, width: number, minGap: number): Set<number> {
  const perDay = count > 1 ? width / (count - 1) : width;
  const step = Math.max(1, Math.ceil(minGap / perDay));
  const out = new Set<number>();
  for (let i = count - 1; i >= 0; i -= step) out.add(i);
  return out;
}
