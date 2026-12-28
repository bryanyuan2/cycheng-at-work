import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { buildIndex, type Photo, photoYearKey, type YearKey } from "@gallery/shared";
import { formatDate } from "@gallery/ui";
import { buildWeeks } from "../src/gallery/calendar.ts";
import { makePhoto, photoId } from "./fixtures.ts";
import { installIntersectionObserver, location, renderSite, wallIds, type FakeSource, chooseYear, yearButton } from "./render.tsx";

type Lang = "zh-TW" | "en";

/** Days of 2025 (1 January is a Wednesday) with their number of dated public photos. */
const DAYS: Record<string, number> = {
  "2025-01-01": 1,
  "2025-02-03": 2,
  "2025-03-04": 3,
  "2025-04-05": 4,
  "2025-05-06": 9,
  "2025-06-07": 10,
  "2025-07-08": 77,
};
const LEVEL_OF: Record<string, number> = {
  "2025-01-01": 1,
  "2025-02-03": 2,
  "2025-03-04": 2,
  "2025-04-05": 3,
  "2025-05-06": 3,
  "2025-06-07": 4,
  "2025-07-08": 4,
  "2025-08-09": 0,
};

/**
 * 2025: the DAYS counts (one 2025-03-04 photo with a -05:00 offset late in the day, one with
 * "cat"), plus a hidden photo and a photo without an EXIF date on 2025-08-09 (not counted).
 * 2023: two dated "cat" photos on 2023-06-01. 2026: only photos without an EXIF date.
 */
function photos(): Photo[] {
  const out: Photo[] = [];
  for (const [day, n] of Object.entries(DAYS)) {
    for (let i = 0; i < n; i++) {
      const offset = day === "2025-03-04" && i === 0 ? "T23:30:00-05:00" : `T${String(10 + (i % 10)).padStart(2, "0")}:00:00+08:00`;
      out.push(makePhoto({ id: photoId(`${day}-${String(i)}`), takenAt: `${day}${offset}`, tags: day === "2025-03-04" && i === 1 ? ["cat"] : [] }));
    }
  }
  out.push(makePhoto({ id: photoId("hidden"), takenAt: "2025-08-09T10:00:00+08:00", hidden: true }));
  out.push(makePhoto({ id: photoId("file-25"), takenAt: "2025-08-09T11:00:00", dateSource: "file" }));
  out.push(makePhoto({ id: photoId("23-a"), takenAt: "2023-06-01T10:00:00+08:00", tags: ["cat"] }));
  out.push(makePhoto({ id: photoId("23-b"), takenAt: "2023-06-01T11:00:00+08:00", tags: ["cat"] }));
  out.push(makePhoto({ id: photoId("26-file"), takenAt: "2026-02-01T10:00:00", dateSource: "file" }));
  return out;
}

/** Like fakeSource, but the year files also hold the hidden photo, so the calendar must skip it itself. */
function sourceWithHidden(list: readonly Photo[]): FakeSource {
  const calls: string[] = [];
  return {
    calls,
    loadIndex() {
      calls.push("index.json");
      return Promise.resolve(buildIndex(list.filter((p) => !p.hidden)));
    },
    loadYear(year) {
      calls.push(`photos-${String(year)}.json`);
      return Promise.resolve(list.filter((p) => photoYearKey(p) === year));
    },
  };
}

const TEXT = {
  "zh-TW": { toggle: "年曆檢視", menu: "選擇年份", years: "拍攝年份", photos: "相片", all: "所有年份" },
  en: { toggle: "Calendar view", menu: "Choose a year", years: "Year taken", photos: "Photos", all: "All years" },
} as const;

const toggle = (lang: Lang = "zh-TW") => screen.getByRole("button", { name: TEXT[lang].toggle });
const yearRow = (lang: Lang = "zh-TW") => screen.getByRole("toolbar", { name: TEXT[lang].years });
const box = (lang: Lang = "zh-TW") => {
  const el = document.getElementById(toggle(lang).getAttribute("aria-controls") ?? "");
  if (!el) throw new Error("calendar box missing");
  return el;
};
const cell = (date: string) => {
  const el = document.querySelector<HTMLButtonElement>(`button[data-date="${date}"]`);
  if (!el) throw new Error(`no cell for ${date}`);
  return el;
};
const dayCells = () => [...document.querySelectorAll<HTMLButtonElement>("button[data-date]")];
const title = (lang: Lang = "zh-TW") => within(box(lang)).getByRole("heading");

function dayLabel(date: string, count: number, lang: Lang): string {
  const d = formatDate(date, lang);
  if (lang === "en") return count === 0 ? `No photos on ${d}` : `${String(count)} ${count === 1 ? "photo" : "photos"} on ${d}`;
  return count === 0 ? `${d}：沒有相片` : `${d}：${String(count)} 張相片`;
}

async function openCalendar(user: ReturnType<typeof userEvent.setup>, lang: Lang = "zh-TW") {
  await user.click(toggle(lang));
  await waitFor(() => {
    expect(within(box(lang)).getByRole("heading")).toBeInTheDocument();
  });
}

async function wallCount(n: number) {
  await waitFor(() => {
    expect(wallIds()).toHaveLength(n);
  });
}

const calls = (source: unknown) => (source as FakeSource).calls;
const dayIds = (day: string) => Array.from({ length: DAYS[day] ?? 0 }, (_, i) => photoId(`${day}-${String(i)}`)).sort();

describe("calendar toggle", () => {
  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-8.55: a collapsed, calendar-green toggle button ends the filter row; nothing of the box shows (${lang})`, async () => {
      installIntersectionObserver();
      const { source } = await renderSite(photos(), { url: "/?year=2023", lang });
      await wallCount(2);
      const button = toggle(lang);
      const row = screen.getByTestId("filter-row");
      expect(row.lastElementChild).toBe(button);
      expect(yearRow(lang).contains(button)).toBe(false);
      expect(row.contains(yearRow(lang))).toBe(true);
      expect(button.previousElementSibling).toBe(within(row).getByRole("button", { name: lang === "en" ? "Sort by" : "排序方式" }));
      expect(button).toHaveAttribute("aria-expanded", "false");
      // Filled with a calendar green so it stands out (owner decision of 2026-12-25).
      expect(button).toHaveClass("bg-calendar-toggle", "text-calendar-toggle-foreground");
      expect(button).not.toHaveClass("bg-primary-fill");
      expect(button).not.toHaveClass("bg-background");
      expect(box(lang)).not.toBeVisible();
      expect(within(box(lang)).queryByRole("heading")).toBeNull();
      expect(within(box(lang)).queryByRole("button", { name: TEXT[lang].menu })).toBeNull();
      expect(dayCells()).toHaveLength(0);
      expect(calls(source)).toEqual(["index.json", "photos-2023.json"]);
      expect(document.body.textContent).not.toMatch(/gallery\.calendar\./);
    });
  }

  it("AC-8.55: mouse, Enter and Space open and close the box between the filter row and the photo area; the URL is untouched", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    const url = "/?tag=cat&sort=oldest";
    const first = await renderSite(photos(), { url });
    await wallCount(3);
    await user.click(toggle());
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    expect(box()).toBeVisible();
    expect(await within(box()).findByRole("heading")).toBeInTheDocument();
    const row = screen.getByTestId("filter-row");
    const area = screen.getByRole("region", { name: TEXT["zh-TW"].photos });
    expect(row.compareDocumentPosition(box()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(box().compareDocumentPosition(area) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(location()).toBe(url);
    await user.click(toggle());
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
    expect(box()).not.toBeVisible();
    expect(dayCells()).toHaveLength(0);

    toggle().focus();
    await user.keyboard("{Enter}");
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    await user.keyboard(" ");
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
    await user.keyboard(" ");
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    expect(location()).toBe(url);

    // A reload of the same URL starts collapsed again.
    first.unmount();
    await renderSite(photos(), { url });
    await wallCount(3);
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
    expect(box()).not.toBeVisible();
  });

  it("AC-8.55: every press of the button scrolls the page to the top", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { url: "/?tag=cat" });
    await wallCount(3);
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
    try {
      await user.click(toggle());
      expect(toggle()).toHaveAttribute("aria-expanded", "true");
      expect(scrollTo.mock.calls).toEqual([[0, 0]]);
      await user.keyboard("{Enter}");
      expect(toggle()).toHaveAttribute("aria-expanded", "false");
      expect(scrollTo.mock.calls).toEqual([[0, 0], [0, 0]]);
    } finally {
      scrollTo.mockRestore();
    }
  });

  it("AC-8.55: a URL with a valid date starts open; an invalid one starts collapsed", async () => {
    installIntersectionObserver();
    const first = await renderSite(photos(), { url: "/?date=2025-03-04" });
    await wallCount(3);
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    expect(box()).toBeVisible();
    first.unmount();
    await renderSite(photos(), { url: "/?date=2025-02-30" });
    await waitFor(() => {
      expect(wallIds().length).toBeGreaterThan(3);
    });
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
  });
});

describe("calendar grid", () => {
  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-8.56: one column per week with exactly the year's days, Sunday first; names, levels and colors per count (${lang})`, async () => {
      installIntersectionObserver();
      const user = userEvent.setup();
      await renderSite(photos(), { lang, source: sourceWithHidden(photos()) });
      await openCalendar(user, lang);
      await waitFor(() => {
        expect(cell("2025-07-08")).toHaveAttribute("data-level", "4");
      });
      const cells = dayCells();
      expect(cells).toHaveLength(365);
      expect(cells.every((c) => c.dataset.date?.startsWith("2025-"))).toBe(true);
      const weeks = buildWeeks(2025, new Map());
      expect(new Set(cells.map((c) => c.dataset.col)).size).toBe(weeks.length);
      // 1 January 2025 is a Wednesday: first column, fourth row; Sundays in row 0, Saturdays in row 6.
      expect(cell("2025-01-01").dataset).toMatchObject({ col: "0", row: "3" });
      expect(cell("2025-01-05").dataset).toMatchObject({ col: "1", row: "0" });
      expect(cell("2025-01-04").dataset).toMatchObject({ col: "0", row: "6" });
      for (const c of cells) expect(new Date(`${c.dataset.date ?? ""}T00:00:00Z`).getUTCDay()).toBe(Number(c.dataset.row));

      for (const [date, level] of Object.entries(LEVEL_OF)) {
        const count = DAYS[date] ?? 0;
        const el = cell(date);
        expect(el).toHaveAccessibleName(dayLabel(date, count, lang));
        expect(el).toHaveAttribute("data-level", String(level));
        expect(el.getAttribute("style")).toContain(`var(--calendar-level-${String(level)})`);
        expect(el).toHaveAttribute("aria-pressed", "false");
        if (count === 0) expect(el).toBeDisabled();
        else expect(el).toBeEnabled();
      }
      // Hidden and undated photos on 2025-08-09 are not counted; neither is 2023 or 2026.
      expect(cell("2025-08-09")).toHaveAccessibleName(dayLabel("2025-08-09", 0, lang));

      expect(title(lang)).toHaveTextContent(lang === "en" ? "106 photos in 2025" : "2025 年共 106 張相片");

      // Legend: Less, the five level colors in order, More.
      const legend = screen.getByTestId("calendar-legend");
      expect(legend.textContent).toBe("LessMore");
      const swatches = [...legend.querySelectorAll<HTMLElement>("[data-level]")];
      expect(swatches.map((s) => s.getAttribute("style") ?? "")).toEqual(
        [0, 1, 2, 3, 4].map((l) => expect.stringContaining(`var(--calendar-level-${String(l)})`) as unknown as string),
      );
      expect(legend.firstElementChild).toHaveTextContent("Less");
      expect(legend.lastElementChild).toHaveTextContent("More");

      // Month labels: the twelve short month names, each in the column of the week holding its 1st.
      const fmt = new Intl.DateTimeFormat(lang === "en" ? "en-US" : "zh-TW", { month: "short", timeZone: "UTC" });
      const months = screen.getAllByTestId("calendar-month");
      expect(months.map((m) => m.textContent)).toEqual(Array.from({ length: 12 }, (_, m) => fmt.format(new Date(Date.UTC(2025, m, 1)))));
      months.forEach((m, i) => {
        const first = `2025-${String(i + 1).padStart(2, "0")}-01`;
        expect(m.dataset.col).toBe(cell(first).dataset.col);
      });
      expect(document.body.textContent).not.toMatch(/gallery\.calendar\./);
    });
  }

  it("AC-8.56: selecting a tag changes no count", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos());
    await openCalendar(user);
    await waitFor(() => {
      expect(cell("2025-07-08")).toHaveAttribute("data-level", "4");
    });
    const before = dayCells().map((c) => c.getAttribute("aria-label"));
    const titleBefore = title().textContent;
    await user.click(screen.getByRole("button", { name: /^cat/ }));
    await waitFor(() => {
      expect(location()).toBe("/?tag=cat");
    });
    expect(dayCells().map((c) => c.getAttribute("aria-label"))).toEqual(before);
    expect(title().textContent).toBe(titleBefore);
  });
});

describe("calendar year", () => {
  it("AC-8.57: the shown year follows date, then year=<YYYY>, then the newest dated year (also for unknown)", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    const cases = [
      { url: "/?year=2023", year: 2023 },
      { url: "/", year: 2025 },
      { url: "/?year=unknown", year: 2025 },
      { url: "/?year=unknown&date=2023-06-01", year: 2023 },
    ];
    for (const c of cases) {
      const r = await renderSite(photos(), { url: c.url });
      if (!c.url.includes("date=")) await openCalendar(user);
      await waitFor(() => {
        expect(title()).toHaveTextContent(`${String(c.year)} 年`);
      });
      expect(within(box()).getByRole("button", { name: "選擇年份" })).toHaveTextContent(String(c.year));
      r.unmount();
    }
  });

  it("AC-8.57: the menu lists dated years newest first with the shown one checked; another year changes only the calendar", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    const { source } = await renderSite(photos(), { url: "/?year=2025" });
    await screen.findByText("共 106 張相片");
    const wall = wallIds();
    await openCalendar(user);
    expect(calls(source)).toEqual(["index.json", "photos-2025.json"]);
    await user.click(within(box()).getByRole("button", { name: "選擇年份" }));
    const items = await screen.findAllByRole("menuitemradio");
    expect(items.map((i) => i.textContent.replace("✓", ""))).toEqual(["2025", "2023"]);
    expect(items[0]).toHaveAttribute("aria-checked", "true");
    expect(items[1]).toHaveAttribute("aria-checked", "false");
    await user.click(screen.getByRole("menuitemradio", { name: /2023/ }));
    await waitFor(() => {
      expect(title()).toHaveTextContent("2023 年共 2 張相片");
    });
    await waitFor(() => {
      expect(cell("2023-06-01")).toHaveAttribute("data-level", "2");
    });
    expect(calls(source)).toEqual(["index.json", "photos-2025.json", "photos-2023.json"]);
    expect(location()).toBe("/?year=2025");
    expect(wallIds()).toEqual(wall);

    // Back and forth requests each year file at most once.
    await user.click(within(box()).getByRole("button", { name: "選擇年份" }));
    await user.click(await screen.findByRole("menuitemradio", { name: /2025/ }));
    await user.click(within(box()).getByRole("button", { name: "選擇年份" }));
    await user.click(await screen.findByRole("menuitemradio", { name: /2023/ }));
    await waitFor(() => {
      expect(title()).toHaveTextContent("2023 年");
    });
    expect(calls(source)).toEqual(["index.json", "photos-2025.json", "photos-2023.json"]);

    // Choosing a year in the filter row makes the calendar follow the filters again.
    await chooseYear(user, "所有年份");
    await waitFor(() => {
      expect(location()).toBe("/");
    });
    await waitFor(() => {
      expect(title()).toHaveTextContent("2025 年");
    });
  });

  it("AC-8.57: a chosen year without dated photos is listed in its place, checked, with count 0", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    const { source } = await renderSite(photos(), { url: "/?year=2024" });
    await screen.findByText("沒有符合的相片");
    await openCalendar(user);
    expect(title()).toHaveTextContent("2024 年共 0 張相片");
    await user.click(within(box()).getByRole("button", { name: "選擇年份" }));
    const items = await screen.findAllByRole("menuitemradio");
    expect(items.map((i) => i.textContent.replace("✓", ""))).toEqual(["2025", "2024", "2023"]);
    expect(items[1]).toHaveAttribute("aria-checked", "true");
    expect(calls(source)).toEqual(["index.json"]);
    expect(dayCells().every((c) => c.disabled)).toBe(true);
  });

  it("AC-8.57: opening the calendar on a page without the shown year requests exactly that one year file", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    const { source } = await renderSite(photos(), { url: "/?sort=oldest" });
    await wallCount(4);
    expect(calls(source)).toEqual(["index.json", "photos-unknown.json", "photos-2023.json"]);
    await openCalendar(user);
    await waitFor(() => {
      expect(cell("2025-07-08")).toHaveAttribute("data-level", "4");
    });
    expect(calls(source)).toEqual(["index.json", "photos-unknown.json", "photos-2023.json", "photos-2025.json"]);
  });
});

describe("day filter", () => {
  it("AC-8.58: choosing a day writes date and year, keeps tags and sort, shows that day's photos and a pressed date chip", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { url: "/?sort=oldest", lang: "en" });
    await wallCount(4);
    await openCalendar(user, "en");
    await waitFor(() => {
      expect(cell("2025-03-04")).toBeEnabled();
    });
    await user.click(cell("2025-03-04"));
    await waitFor(() => {
      expect(location()).toBe("/?sort=oldest&year=2025&date=2025-03-04");
    });
    await wallCount(3);
    expect([...wallIds()].sort()).toEqual(dayIds("2025-03-04"));
    expect(cell("2025-03-04")).toHaveAttribute("aria-pressed", "true");
    expect(dayCells().filter((c) => c.getAttribute("aria-pressed") === "true")).toEqual([cell("2025-03-04")]);
    // The date chip follows the year menu, pressed, with the check icon and the count; the menu keeps the year.
    const chips = within(yearRow("en")).getAllByRole("button");
    const dateChip = chips.at(-1);
    expect(chips).toHaveLength(2);
    expect(dateChip).toHaveTextContent(`${formatDate("2025-03-04", "en")}3`);
    expect(dateChip).toHaveAttribute("aria-pressed", "true");
    expect(dateChip?.querySelector("svg")).not.toBeNull();
    expect(yearButton()).toHaveTextContent(/^2025106$/);

    // The chosen day again removes date and keeps year.
    await user.click(cell("2025-03-04"));
    await waitFor(() => {
      expect(location()).toBe("/?sort=oldest&year=2025");
    });
    expect(yearButton()).toHaveTextContent(/^2025106$/);
    expect(within(yearRow("en")).getAllByRole("button")).toHaveLength(1);

    // The date chip removes date and keeps year.
    await user.click(cell("2025-02-03"));
    await waitFor(() => {
      expect(location()).toBe("/?sort=oldest&year=2025&date=2025-02-03");
    });
    await user.click(within(yearRow("en")).getByRole("button", { pressed: true }));
    await waitFor(() => {
      expect(location()).toBe("/?sort=oldest&year=2025");
    });
    expect(yearButton()).toHaveTextContent(/^2025106$/);

    // Another year or "All years" removes date too.
    await user.click(cell("2025-02-03"));
    await waitFor(() => {
      expect(location()).toBe("/?sort=oldest&year=2025&date=2025-02-03");
    });
    await chooseYear(user, "2023");
    await waitFor(() => {
      expect(location()).toBe("/?sort=oldest&year=2023");
    });
    await waitFor(() => {
      expect(cell("2023-06-01")).toBeEnabled();
    });
    await user.click(cell("2023-06-01"));
    await waitFor(() => {
      expect(location()).toBe("/?sort=oldest&year=2023&date=2023-06-01");
    });
    await chooseYear(user, "All years");
    await waitFor(() => {
      expect(location()).toBe("/?sort=oldest");
    });

    // A day with count 0 is disabled and changes nothing.
    await waitFor(() => {
      expect(cell("2025-08-09")).toBeDisabled();
    });
    await user.click(cell("2025-08-09"));
    expect(location()).toBe("/?sort=oldest");
  });

  it("AC-8.58: from a URL, only that year's file loads; tags combine; the state is restored after a reload", async () => {
    installIntersectionObserver();
    const url = "/?tag=cat&year=unknown&date=2025-03-04";
    const first = await renderSite(photos(), { url });
    await wallCount(1);
    expect(wallIds()).toEqual([photoId("2025-03-04-1")]);
    expect(calls(first.source)).toEqual(["index.json", "photos-2025.json"]);
    // year=unknown is replaced by the date's year.
    expect(yearButton()).toHaveTextContent(/^2025106$/);
    first.unmount();
    const second = await renderSite(photos(), { url: "/?date=2025-03-04" });
    await wallCount(3);
    expect(calls(second.source)).toEqual(["index.json", "photos-2025.json"]);
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    await waitFor(() => {
      expect(cell("2025-03-04")).toHaveAttribute("aria-pressed", "true");
    });
  });

  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-8.58: the empty state lists the chosen date (${lang})`, async () => {
      installIntersectionObserver();
      await renderSite([...photos(), makePhoto({ id: photoId("dog"), takenAt: "2023-06-01T10:00:00+08:00", tags: ["dog"] })], {
        url: "/?tag=dog&date=2025-03-04",
        lang,
      });
      expect(await screen.findByText(lang === "en" ? "No matching photos" : "沒有符合的相片")).toBeInTheDocument();
      expect(within(screen.getByTestId("not-found-filters")).getByRole("button", { name: formatDate("2025-03-04", lang) })).toBeInTheDocument();
    });
  }

  it("AC-8.58: previous and next on a photo opened from the wall move only among that day's photos", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { url: "/?date=2025-03-04&sort=newest" });
    await wallCount(3);
    const order = wallIds();
    const link = document.querySelector<HTMLAnchorElement>(`[data-photo-id="${order[0] ?? ""}"] a`);
    if (!link) throw new Error("no photo link");
    await user.click(link);
    await screen.findByTestId("photo-details");
    expect(screen.getByRole("button", { name: "上一張" })).toBeDisabled();
    const visited = [location().replace("/photo/", "")];
    for (let i = 1; i < order.length; i++) {
      await user.click(screen.getByRole("button", { name: "下一張" }));
      await waitFor(() => {
        expect(location()).toBe(`/photo/${order[i] ?? ""}`);
      });
      visited.push(location().replace("/photo/", ""));
    }
    expect(screen.getByRole("button", { name: "下一張" })).toBeDisabled();
    expect(visited).toEqual(order);
    expect([...visited].sort()).toEqual(dayIds("2025-03-04"));
  });
});

/** A source whose year files wait for `release(year)`, or fail the first `failFirst` times. */
function controlledSource(list: readonly Photo[], options: { hold?: YearKey[]; failFirst?: Record<number, number> } = {}) {
  const calls: string[] = [];
  const waiting = new Map<YearKey, () => void>();
  const failures = new Map<YearKey, number>(Object.entries(options.failFirst ?? {}).map(([y, n]) => [Number(y), n]));
  const source: FakeSource = {
    calls,
    loadIndex() {
      calls.push("index.json");
      return Promise.resolve(buildIndex(list.filter((p) => !p.hidden)));
    },
    loadYear(year) {
      calls.push(`photos-${String(year)}.json`);
      const photos = list.filter((p) => photoYearKey(p) === year && !p.hidden);
      const left = failures.get(year) ?? 0;
      if (left > 0) {
        failures.set(year, left - 1);
        return Promise.reject(new Error("boom"));
      }
      if (!options.hold?.includes(year)) return Promise.resolve(photos);
      return new Promise((resolve) => {
        waiting.set(year, () => {
          resolve(photos);
        });
      });
    },
  };
  return {
    source,
    release: (year: number) => {
      waiting.get(year)?.();
    },
  };
}

describe("calendar year loading", () => {
  it("AC-8.57: shows a loading state while the shown year loads", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    const { source, release } = controlledSource(photos(), { hold: [2025] });
    await renderSite(photos(), { url: "/?sort=oldest", source });
    await wallCount(4);
    await openCalendar(user);
    // Title and menu are there, but no grid of empty days: a loading status instead.
    expect(title()).toHaveTextContent("2025 年共 106 張相片");
    expect(within(box()).getByRole("status")).toHaveTextContent("載入中");
    expect(dayCells()).toHaveLength(0);
    expect(screen.queryByTestId("calendar-legend")).toBeNull();
    release(2025);
    await waitFor(() => {
      expect(cell("2025-07-08")).toHaveAttribute("data-level", "4");
    });
    expect(within(box()).queryByRole("status")).toBeNull();
    expect(dayCells()).toHaveLength(365);
  });

  it("AC-8.57: a failed year shows an error with retry, and retry loads it", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    const { source } = controlledSource(photos(), { failFirst: { 2025: 1 } });
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await renderSite(photos(), { url: "/?sort=oldest", source });
    await wallCount(4);
    await user.click(toggle());
    const alert = await within(box()).findByRole("alert");
    expect(dayCells()).toHaveLength(0);
    expect(calls(source)).toEqual(["index.json", "photos-unknown.json", "photos-2023.json", "photos-2025.json"]);
    await user.click(within(alert).getByRole("button", { name: "重試" }));
    await waitFor(() => {
      expect(cell("2025-07-08")).toHaveAttribute("data-level", "4");
    });
    expect(within(box()).queryByRole("alert")).toBeNull();
    expect(calls(source)).toEqual(["index.json", "photos-unknown.json", "photos-2023.json", "photos-2025.json", "photos-2025.json"]);
    quiet.mockRestore();
  });
});

describe("day tooltip", () => {
  const tip = () => document.querySelector<HTMLElement>('[data-testid="calendar-tip"]');

  for (const lang of ["zh-TW", "en"] as const) {
    it(`regression: hovering or focusing a day shows a tooltip "yyyy/mm/dd, n photos" (${lang})`, async () => {
      installIntersectionObserver();
      const user = userEvent.setup();
      await renderSite(photos(), { url: "/?year=2025", lang });
      await openCalendar(user, lang);
      await waitFor(() => {
        expect(cell("2025-07-08")).toHaveAttribute("data-level", "4");
      });
      expect(tip()).toBeNull();

      await user.hover(cell("2025-07-08"));
      expect(tip()).toHaveTextContent(lang === "en" ? "2025/07/08, 77 photos" : "2025/07/08, 77 張照片");
      await user.hover(cell("2025-01-01"));
      expect(tip()).toHaveTextContent(lang === "en" ? "2025/01/01, 1 photo" : "2025/01/01, 1 張照片");
      // A day without photos (disabled) gets its tooltip too.
      await user.hover(cell("2025-08-09"));
      expect(tip()).toHaveTextContent(lang === "en" ? "2025/08/09, 0 photos" : "2025/08/09, 0 張照片");
      await user.unhover(cell("2025-08-09"));
      expect(tip()).toBeNull();

      // Keyboard focus shows it as well; the native title tooltip is gone (no double tooltip).
      cell("2025-02-03").focus();
      await waitFor(() => {
        expect(tip()).toHaveTextContent(lang === "en" ? "2025/02/03, 2 photos" : "2025/02/03, 2 張照片");
      });
      expect(cell("2025-02-03")).not.toHaveAttribute("title");
      expect(tip()).toHaveAttribute("aria-hidden", "true");
      expect(tip()?.style.background).toBe("var(--tooltip-background)");
      expect(tip()?.style.color).toBe("var(--tooltip-foreground)");
    });
  }
});

/** Answers index.json at once and keeps every year file pending, so only index.json has answered. */
function pendingYears(list: readonly Photo[]): FakeSource {
  const calls: string[] = [];
  return {
    calls,
    loadIndex() {
      calls.push("index.json");
      return Promise.resolve(buildIndex(list));
    },
    loadYear(year) {
      calls.push(`photos-${String(year)}.json`);
      return new Promise(() => undefined);
    },
  };
}

describe("photo count", () => {
  const count = () => screen.queryByTestId("photo-count");

  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-8.65: with no filter the count is the index.json total before any year file answers, also for sort=added (${lang})`, async () => {
      installIntersectionObserver();
      const total = lang === "en" ? "110 photos" : "共 110 張相片";
      // A plain / is every year and every tag (AC-8.68): no filter.
      for (const url of ["/", "/?sort=added", "/?sort=oldest"]) {
        const r = await renderSite(photos(), { url, lang, source: pendingYears(photos()) });
        await waitFor(() => {
          expect(count()).toHaveTextContent(total);
        });
        expect(wallIds()).toHaveLength(0);
        // A status text before the photo area, for screen readers only from 640 px up.
        expect(count()).toHaveAttribute("role", "status");
        expect(count()).toHaveClass("sm:sr-only");
        const area = screen.getByRole("region", { name: TEXT[lang].photos });
        expect(count()?.compareDocumentPosition(area) ?? 0).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
        r.unmount();
      }
    });

    it(`AC-8.65: with a filter the count is the result length once complete, nothing while loading, and the photo area has no count (${lang})`, async () => {
      installIntersectionObserver();
      const pending = await renderSite(photos(), { url: "/?year=2023", lang, source: pendingYears(photos()) });
      expect(count()).toBeNull();
      pending.unmount();

      await renderSite(photos(), { url: "/?tag=cat", lang });
      await wallCount(3);
      await waitFor(() => {
        expect(count()).toHaveTextContent(lang === "en" ? "3 photos" : "共 3 張相片");
      });
      const area = screen.getByRole("region", { name: TEXT[lang].photos });
      expect(within(area).queryByText(lang === "en" ? /\d+ photos?$/ : /共 \d+ 張相片/)).toBeNull();
    });
  }
});
