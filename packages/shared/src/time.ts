// Date and time helpers for `takenAt` (local wall-clock time, optional UTC offset)
// and ISO instants (`uploadedAt`, ledger `at`, which always carry an offset).

const DATE_TIME_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}:\d{2})?$/;

export interface DateTimeParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** Fractional seconds as written, without the dot; empty string when absent. */
  fraction: string;
  /** "Z", "+HH:MM", "-HH:MM", or undefined when the value is local time without an offset. */
  offset: string | undefined;
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/**
 * Parses an ISO 8601 date-time of the form `YYYY-MM-DDTHH:MM:SS[.fff][Z|±HH:MM]`.
 * Returns undefined when the format or any calendar field is invalid.
 */
export function parseDateTime(value: string): DateTimeParts | undefined {
  const m = DATE_TIME_RE.exec(value);
  if (!m) return undefined;
  const [, y, mo, d, h, mi, s, frac, off] = m;
  const parts: DateTimeParts = {
    year: Number(y),
    month: Number(mo),
    day: Number(d),
    hour: Number(h),
    minute: Number(mi),
    second: Number(s),
    fraction: frac ?? "",
    offset: off,
  };
  if (parts.month < 1 || parts.month > 12) return undefined;
  if (parts.day < 1 || parts.day > daysInMonth(parts.year, parts.month)) return undefined;
  if (parts.hour > 23 || parts.minute > 59 || parts.second > 59) return undefined;
  if (off && off !== "Z") {
    const oh = Number(off.slice(1, 3));
    const om = Number(off.slice(4, 6));
    if (oh > 14 || om > 59) return undefined;
  }
  return parts;
}

/** True for a valid `takenAt`: local date-time with or without a UTC offset. */
export function isTakenAt(value: string): boolean {
  return parseDateTime(value) !== undefined;
}

/** True for a valid ISO instant: a date-time that carries an offset (`Z` or `±HH:MM`). */
export function isIsoInstant(value: string): boolean {
  return parseDateTime(value)?.offset !== undefined;
}

function requireParts(takenAt: string): DateTimeParts {
  const parts = parseDateTime(takenAt);
  if (!parts) throw new Error(`Invalid takenAt: ${JSON.stringify(takenAt)}`);
  return parts;
}

/**
 * Year in the photo's local time: the year written in the string, never converted to UTC.
 * `2024-12-31T23:30:00-05:00` -> 2024.
 */
export function deriveYear(takenAt: string): number {
  return requireParts(takenAt).year;
}

/** Month (1-12) in the photo's local time. */
export function deriveMonth(takenAt: string): number {
  return requireParts(takenAt).month;
}

/**
 * Sort key equal to the local wall-clock time with the offset removed and the fraction
 * padded to nanoseconds, so plain string comparison orders by local time.
 */
export function localTimeKey(takenAt: string): string {
  const p = requireParts(takenAt);
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  return (
    `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}` +
    `.${p.fraction.padEnd(9, "0")}`
  );
}

/** Compares two `takenAt` values by local wall-clock time (offsets are ignored). */
export function compareTakenAt(a: string, b: string): number {
  const ka = localTimeKey(a);
  const kb = localTimeKey(b);
  return ka < kb ? -1 : ka > kb ? 1 : 0;
}
