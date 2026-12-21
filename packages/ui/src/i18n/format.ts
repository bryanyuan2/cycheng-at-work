import type { Language } from "./languages.ts";

const LOCALE_TAG: Record<Language, string> = { "zh-TW": "zh-TW", en: "en-US" };

const WALL_CLOCK = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/;

/**
 * Formats the wall-clock date in `takenAt` exactly as written (zh-TW 2025/11/12,
 * en Nov 12, 2025). Any trailing offset is ignored, so the browser's time zone
 * never shifts the day.
 */
export function formatDate(takenAt: string, lang: Language): string {
  const m = WALL_CLOCK.exec(takenAt);
  if (!m) return takenAt;
  const [, y, mo, d] = m;
  // Build the instant in UTC and format in UTC: no local time zone is involved.
  const date = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d)));
  return new Intl.DateTimeFormat(LOCALE_TAG[lang], {
    timeZone: "UTC",
    year: "numeric",
    month: lang === "en" ? "short" : "numeric",
    day: "numeric",
  }).format(date);
}

/** Formats the wall-clock time (HH:mm) in `takenAt`, ignoring any offset. */
export function formatTime(takenAt: string, lang: Language): string {
  const m = WALL_CLOCK.exec(takenAt);
  if (!m?.[4]) return "";
  const date = new Date(Date.UTC(2000, 0, 1, Number(m[4]), Number(m[5])));
  return new Intl.DateTimeFormat(LOCALE_TAG[lang], {
    timeZone: "UTC",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatNumber(n: number, lang: Language): string {
  return new Intl.NumberFormat(LOCALE_TAG[lang]).format(n);
}
