import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Photo } from "@gallery/shared";
import { buildWeeks, calendarYear, calendarYears, dayCounts, levelOf, levelVar, monthColumns, LEVELS } from "../src/gallery/calendar.ts";
import { indexOf, makePhoto, photoId } from "./fixtures.ts";

const p = (key: string, takenAt: string, extra: Partial<Photo> = {}) => makePhoto({ id: photoId(key), takenAt, ...extra });

describe("calendar grid (unit)", () => {
  it("AC-8.56: weeks hold exactly the days of the year, Sunday first, for a year whose 1 January is not a Sunday", () => {
    // 1 January 2025 is a Wednesday; 31 December 2025 is a Wednesday.
    const weeks = buildWeeks(2025, new Map([["2025-03-04", 3]]));
    expect(weeks).toHaveLength(53);
    for (const w of weeks) expect(w).toHaveLength(7);
    expect(weeks[0]?.slice(0, 3)).toEqual([null, null, null]);
    expect(weeks[0]?.[3]).toEqual({ date: "2025-01-01", count: 0 });
    expect(weeks.at(-1)?.[3]).toEqual({ date: "2025-12-31", count: 0 });
    expect(weeks.at(-1)?.slice(4)).toEqual([null, null, null]);
    const days = weeks.flat().filter((c) => c !== null);
    expect(days).toHaveLength(365);
    expect(new Set(days.map((c) => c.date)).size).toBe(365);
    expect(days.every((c) => c.date.startsWith("2025-"))).toBe(true);
    // Row index is the weekday (UTC), Sunday = 0 to Saturday = 6.
    weeks.forEach((w) => {
      w.forEach((c, row) => {
        if (c) expect(new Date(`${c.date}T00:00:00Z`).getUTCDay()).toBe(row);
      });
    });
    expect(days.find((c) => c.date === "2025-03-04")?.count).toBe(3);
    // A leap year starting on a Monday.
    expect(buildWeeks(2024, new Map()).flat().filter((c) => c !== null)).toHaveLength(366);
  });

  it("AC-8.56: each month's label column is the week holding its 1st", () => {
    const weeks = buildWeeks(2025, new Map());
    const cols = monthColumns(2025);
    expect(cols).toHaveLength(12);
    cols.forEach((col, m) => {
      const first = `2025-${String(m + 1).padStart(2, "0")}-01`;
      expect(weeks[col]?.some((c) => c?.date === first)).toBe(true);
    });
    expect(cols[0]).toBe(0);
  });

  it("AC-8.56: levels use the fixed thresholds 1, 2, 4, 10 and map to the ui tokens", () => {
    const counts = [0, 1, 2, 3, 4, 9, 10, 77];
    expect(counts.map(levelOf)).toEqual([0, 1, 2, 2, 3, 3, 4, 4]);
    expect(LEVELS.map(levelVar)).toEqual([0, 1, 2, 3, 4].map((l) => `var(--calendar-level-${String(l)})`));
  });

  it("AC-8.56: counts include only dated public photos of the year, by the date written in takenAt", () => {
    const photos = [
      p("a", "2025-03-04T08:00:00+08:00"),
      p("b", "2025-03-04T23:30:00-05:00"), // its own date, not shifted by the offset
      p("c", "2025-03-04T00:10:00Z", { dateSource: "manual" }),
      p("hidden", "2025-03-04T09:00:00+08:00", { hidden: true }),
      p("file", "2025-03-04T09:00:00", { dateSource: "file" }),
      p("other-year", "2024-03-04T09:00:00+08:00"),
      p("d", "2025-12-31T23:59:59+14:00"),
    ];
    expect(Object.fromEntries(dayCounts(photos, 2025))).toEqual({ "2025-03-04": 3, "2025-12-31": 1 });
    expect(Object.fromEntries(dayCounts(photos, 2024))).toEqual({ "2024-03-04": 1 });
  });

  it("AC-8.56: tokens.css defines the five calendar levels for the light and the dark theme", () => {
    const css = readFileSync(resolve(import.meta.dirname, "../../ui/src/styles/tokens.css"), "utf8");
    const block = (selector: string) => {
      const at = css.indexOf(`${selector} {`);
      expect(at).toBeGreaterThanOrEqual(0);
      return css.slice(at, css.indexOf("}", at));
    };
    const levels = (text: string) => [0, 1, 2, 3, 4].map((l) => new RegExp(`--calendar-level-${String(l)}:\\s*(#[0-9a-f]{6});`).exec(text)?.[1]);
    expect(levels(block(":root"))).toEqual(["#eff2f5", "#aceebb", "#4ac26b", "#2da44e", "#116329"]);
    expect(levels(block(".dark"))).toEqual(["#151b23", "#033a16", "#196c2e", "#2ea043", "#56d364"]);
  });

  it("AC-8.55: tokens.css defines the calendar view button colors for the light, dark and eva themes", () => {
    const css = readFileSync(resolve(import.meta.dirname, "../../ui/src/styles/tokens.css"), "utf8");
    const block = (selector: string) => {
      const at = css.indexOf(`${selector} {`);
      expect(at).toBeGreaterThanOrEqual(0);
      return css.slice(at, css.indexOf("}", at));
    };
    const colors = (text: string) =>
      ["calendar-toggle", "calendar-toggle-foreground"].map((k) => new RegExp(`--${k}:\\s*(#[0-9a-f]{6});`).exec(text)?.[1]);
    expect(colors(block(":root"))).toEqual(["#1a7f37", "#ffffff"]);
    expect(colors(block(".dark"))).toEqual(["#2ea043", "#0a0a0b"]);
    expect(colors(block(".eva"))).toEqual(["#8bf03c", "#120f1c"]);
    expect(css).toContain("--color-calendar-toggle: var(--calendar-toggle);");
    expect(css).toContain("--color-calendar-toggle-foreground: var(--calendar-toggle-foreground);");
  });

  it("regression: tokens.css defines the day tooltip colors for the light, dark and eva themes", () => {
    const css = readFileSync(resolve(import.meta.dirname, "../../ui/src/styles/tokens.css"), "utf8");
    const block = (selector: string) => {
      const at = css.indexOf(`${selector} {`);
      expect(at).toBeGreaterThanOrEqual(0);
      return css.slice(at, css.indexOf("}", at));
    };
    const tip = (text: string) =>
      ["background", "foreground", "border"].map((k) => new RegExp(`--tooltip-${k}:\\s*(#[0-9a-f]{6});`).exec(text)?.[1]);
    expect(tip(block(":root"))).toEqual(["#18181b", "#ffffff", "#18181b"]);
    expect(tip(block(".dark"))).toEqual(["#f4f4f5", "#18181b", "#f4f4f5"]);
    expect(tip(block(".eva"))).toEqual(["#0b0912", "#8bf03c", "#ff7a1a"]);
  });

  it("AC-8.56: the legend words are the literal Less and More in both locale files", () => {
    for (const file of ["zh-TW.json", "en.json"]) {
      const json = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../locales", file), "utf8")) as Record<string, unknown>;
      const gallery = json.gallery as Record<string, Record<string, string>>;
      expect(gallery.calendar?.less).toBe("Less");
      expect(gallery.calendar?.more).toBe("More");
    }
  });
});

describe("calendar year (unit)", () => {
  // 2026: dated and undated; 2024: dated; 2022: undated only.
  const index = indexOf([
    p("26", "2026-01-01T10:00:00+08:00"),
    p("26-file", "2026-02-01T10:00:00", { dateSource: "file" }),
    p("24-a", "2024-01-01T10:00:00+08:00"),
    p("24-b", "2024-01-02T10:00:00+08:00"),
    p("22-file", "2022-01-01T10:00:00", { dateSource: "file" }),
  ]);

  it("AC-8.57: the shown year is the date's year, else year=<YYYY>, else the newest year with a dated photo", () => {
    expect(calendarYear({ year: 2024, date: "2024-01-02" }, index)).toBe(2024);
    expect(calendarYear({ year: 2024 }, index)).toBe(2024);
    expect(calendarYear({ year: 2022 }, index)).toBe(2022);
    expect(calendarYear({}, index)).toBe(2026);
    expect(calendarYear({ year: "unknown" }, index)).toBe(2026);
    expect(calendarYear({}, indexOf([]))).toBeUndefined();
  });

  it("AC-8.57: the menu lists years with dated photos newest first, plus a shown year without any in its place", () => {
    expect(calendarYears(index, 2026)).toEqual([
      { year: 2026, count: 1 },
      { year: 2024, count: 2 },
    ]);
    expect(calendarYears(index, 2022).map((y) => [y.year, y.count])).toEqual([
      [2026, 1],
      [2024, 2],
      [2022, 0],
    ]);
  });
});
