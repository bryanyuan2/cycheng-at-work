import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Photo } from "@gallery/shared";
import { applyFilters, parseFilters, serializeFilters, type Filters } from "../src/gallery/filters.ts";
import { loadPlan, yearChoices, yearChoicesWith } from "../src/gallery/loading.ts";
import { indexOf, makePhoto, photoId } from "./fixtures.ts";
import { installIntersectionObserver, location, renderSite, wallIds, type FakeSource } from "./render.tsx";

/**
 * 2026: 1 dated (exif) and 3 without an EXIF date; 2024: 2 exif and 1 manual (and a hidden
 * file-dated photo); 2022: 2 without an EXIF date only; 2020: 1 exif. "cat" on some of each.
 */
function photos(): Photo[] {
  const p = (key: string, takenAt: string, extra: Partial<Photo> = {}) => makePhoto({ id: photoId(key), takenAt, ...extra });
  return [
    p("26-exif", "2026-03-01T10:00:00+08:00", { tags: ["cat"] }),
    p("26-file-a", "2026-04-01T10:00:00+08:00", { dateSource: "file", tags: ["cat"] }),
    p("26-file-b", "2026-05-01T10:00:00+08:00", { dateSource: "file" }),
    p("26-file-c", "2026-06-01T10:00:00+08:00", { dateSource: "file" }),
    p("24-exif-a", "2024-03-01T10:00:00+08:00", { tags: ["cat"] }),
    p("24-exif-b", "2024-04-01T10:00:00+08:00"),
    p("24-manual", "2024-05-01T10:00:00+08:00", { dateSource: "manual" }),
    p("24-hidden", "2024-06-01T10:00:00+08:00", { dateSource: "file", hidden: true }),
    p("22-file-a", "2022-03-01T10:00:00+08:00", { dateSource: "file", tags: ["cat"] }),
    p("22-file-b", "2022-04-01T10:00:00+08:00", { dateSource: "file" }),
    p("20-exif", "2020-03-01T10:00:00+08:00"),
  ];
}

const visible = () => photos().filter((p) => !p.hidden);
const ids = (list: readonly Photo[]) => list.map((p) => p.id).sort();
const calls = (source: unknown) => (source as FakeSource).calls;

function yearRow(lang: "zh-TW" | "en" = "zh-TW") {
  return screen.getByRole("toolbar", { name: lang === "en" ? "Year taken" : "拍攝年份" });
}

function chipLabels(row: HTMLElement): string[] {
  return within(row)
    .getAllByRole("button")
    .map((b) => b.textContent);
}

async function wallCount(n: number) {
  await waitFor(() => {
    expect(wallIds()).toHaveLength(n);
  });
}

describe("year filter (unit)", () => {
  it("AC-8.53: parseFilters accepts four digits or unknown and ignores any other year value", () => {
    expect(parseFilters("year=2024").year).toBe(2024);
    expect(parseFilters("year=unknown").year).toBe("unknown");
    for (const bad of ["24", "20245", "abc", "Unknown", "", "2024a"]) expect(parseFilters(`year=${bad}`).year).toBeUndefined();
    const f: Filters = { tags: ["cat"], sort: "oldest", year: "unknown" };
    expect(serializeFilters(f).toString()).toBe("tag=cat&sort=oldest&year=unknown");
    expect(parseFilters(serializeFilters(f))).toEqual(f);
  });

  it("AC-8.53: a year matches only dated photos of that year; unknown only photos without an EXIF date; tags combine", () => {
    const list = visible();
    expect(ids(applyFilters(list, { tags: [], sort: "added", year: 2026 }))).toEqual([photoId("26-exif")]);
    expect(ids(applyFilters(list, { tags: [], sort: "added", year: 2024 }))).toEqual(ids(list.filter((p) => p.year === 2024)));
    expect(ids(applyFilters(list, { tags: [], sort: "added", year: 2022 }))).toEqual([]);
    expect(ids(applyFilters(list, { tags: [], sort: "added", year: "unknown" }))).toEqual(ids(list.filter((p) => p.dateSource === "file")));
    expect(ids(applyFilters(list, { tags: ["cat"], sort: "added", year: "unknown" }))).toEqual(ids([photos()[1], photos()[8]] as Photo[]));
    expect(ids(applyFilters(list, { tags: ["cat"], sort: "added", year: 2026 }))).toEqual([photoId("26-exif")]);
  });

  it("AC-8.53: loadPlan needs only that year, only photos-unknown.json for unknown, and nothing for a year without dated photos", () => {
    const index = indexOf(photos());
    expect(loadPlan(index, { tags: [], sort: "added", year: 2024 })).toEqual({ mode: "all", years: [2024] });
    expect(loadPlan(index, { tags: ["cat"], sort: "oldest", year: 2026 })).toEqual({ mode: "all", years: [2026] });
    expect(loadPlan(index, { tags: [], sort: "added", year: "unknown" })).toEqual({ mode: "all", years: ["unknown"] });
    expect(loadPlan(index, { tags: [], sort: "oldest", year: "unknown" })).toEqual({ mode: "all", years: ["unknown"] });
    expect(loadPlan(indexOf(photos().filter((p) => p.dateSource !== "file")), { tags: [], sort: "added", year: "unknown" })).toEqual({ mode: "all", years: [] });
    expect(loadPlan(index, { tags: [], sort: "added", year: 2022 })).toEqual({ mode: "all", years: [] });
    expect(loadPlan(index, { tags: [], sort: "added", year: 1999 })).toEqual({ mode: "all", years: [] });
  });

  it("AC-8.52: year choices are dated counts per year, newest first, plus the undated total", () => {
    expect(yearChoices(indexOf(photos()))).toEqual({
      years: [
        { year: 2026, count: 1 },
        { year: 2024, count: 3 },
        { year: 2020, count: 1 },
      ],
      unknown: 5,
    });
    expect(yearChoices({ years: [{ year: 2024, count: 2 }] })).toEqual({ years: [{ year: 2024, count: 2 }], unknown: 0 });
    // A chosen year without dated photos joins the choices with count 0, in order; others are unchanged.
    expect(yearChoicesWith(indexOf(photos()), 2022).years.map((y) => [y.year, y.count])).toEqual([[2026, 1], [2024, 3], [2022, 0], [2020, 1]]);
    expect(yearChoicesWith(indexOf(photos()), 2024)).toEqual(yearChoices(indexOf(photos())));
    expect(yearChoicesWith(indexOf(photos()), "unknown")).toEqual(yearChoices(indexOf(photos())));
  });
});

describe("year row", () => {
  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-8.52: below the tag bar, All years, dated years newest first with counts, then Unknown year (${lang})`, async () => {
      installIntersectionObserver();
      await renderSite(photos(), { lang, url: "/?sort=added&year=all" });
      await wallCount(visible().length);
      const row = yearRow(lang);
      const tagBar = screen.getByRole("toolbar", { name: lang === "en" ? "Filter by tag" : "依標籤篩選" });
      const area = screen.getByRole("region", { name: lang === "en" ? "Photos" : "相片" });
      expect(tagBar.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(row.compareDocumentPosition(area) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      const all = lang === "en" ? "All years" : "所有年份";
      const unknown = lang === "en" ? "Unknown year" : "未知年份";
      expect(chipLabels(row)).toEqual([all, "20261", "20243", "20201", `${unknown}5`]);
      // No year chip in the tag bar or its More menu.
      expect(within(tagBar).queryByText(/^20\d\d$/)).toBeNull();
      expect(within(tagBar).queryByText(unknown)).toBeNull();
      // Exactly one chip pressed: All years (year=all), with the check icon.
      const buttons = within(row).getAllByRole("button");
      expect(buttons.filter((b) => b.getAttribute("aria-pressed") === "true")).toEqual([buttons[0]]);
      expect(buttons[0]?.querySelector("svg")).not.toBeNull();
      for (const b of buttons.slice(1)) {
        expect(b).toHaveAttribute("aria-pressed", "false");
        expect(b.querySelector("svg")).toBeNull();
      }
      expect(document.body.textContent).not.toMatch(/gallery\.years\./);
    });
  }

  it("AC-8.52: choosing a year sets year=, keeps tags and sort; choosing it again or All years writes year=all; counts ignore tags", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { url: "/?tag=cat&sort=oldest&year=all" });
    await waitFor(() => {
      expect(yearRow()).toBeInTheDocument();
    });
    // Counts come from index.json, unchanged by the tag filter.
    expect(chipLabels(yearRow())).toEqual(["所有年份", "20261", "20243", "20201", "未知年份5"]);
    await user.click(within(yearRow()).getByRole("button", { name: /^2024/ }));
    await waitFor(() => {
      expect(location()).toBe("/?tag=cat&sort=oldest&year=2024");
    });
    const chosen = within(yearRow()).getByRole("button", { name: /^2024/ });
    expect(chosen).toHaveAttribute("aria-pressed", "true");
    expect(chosen.querySelector("svg")).not.toBeNull();
    const all = within(yearRow()).getByRole("button", { name: "所有年份" });
    expect(all).toHaveAttribute("aria-pressed", "false");
    expect(all.querySelector("svg")).toBeNull();
    expect(within(yearRow()).getAllByRole("button").filter((b) => b.getAttribute("aria-pressed") === "true")).toHaveLength(1);

    await user.click(within(yearRow()).getByRole("button", { name: /^2024/ }));
    await waitFor(() => {
      expect(location()).toBe("/?tag=cat&sort=oldest&year=all");
    });
    await user.click(within(yearRow()).getByRole("button", { name: /^未知年份/ }));
    await waitFor(() => {
      expect(location()).toBe("/?tag=cat&sort=oldest&year=unknown");
    });
    expect(within(yearRow()).getByRole("button", { name: /^未知年份/ })).toHaveAttribute("aria-pressed", "true");
    await user.click(within(yearRow()).getByRole("button", { name: "所有年份" }));
    await waitFor(() => {
      expect(location()).toBe("/?tag=cat&sort=oldest&year=all");
    });
  });

  it("AC-8.52: year chips have their own grey colors, overriding the chip defaults; the tag bar keeps its own", async () => {
    installIntersectionObserver();
    await renderSite(photos(), { url: "/?tag=cat&year=2024" });
    await waitFor(() => {
      expect(within(yearRow()).getByRole("button", { name: /^2024/ })).toHaveAttribute("aria-pressed", "true");
    });
    const classes = (el: HTMLElement) => el.className.split(/\s+/);
    const chosen = classes(within(yearRow()).getByRole("button", { name: /^2024/ }));
    expect(chosen).toEqual(expect.arrayContaining(["bg-foreground", "text-background", "border-foreground"]));
    expect(chosen).not.toEqual(expect.arrayContaining(["bg-primary"]));
    expect(chosen).not.toContain("text-primary-foreground");
    expect(chosen).not.toContain("border-primary");
    const idle = classes(within(yearRow()).getByRole("button", { name: "所有年份" }));
    expect(idle).toEqual(expect.arrayContaining(["bg-muted", "text-foreground", "border-transparent"]));
    expect(idle).not.toContain("bg-background");
    expect(idle).not.toContain("border-border");
    // The tag bar is unchanged: its selected chip keeps the primary colors.
    const tag = classes(screen.getByRole("button", { name: /^cat/ }));
    expect(tag).toEqual(expect.arrayContaining(["bg-primary", "text-primary-foreground"]));
    expect(tag).not.toContain("bg-foreground");
  });

  for (const { year, labels, clear } of [
    { year: 2022, labels: ["所有年份", "20261", "20243", "20220", "20201", "未知年份5"], clear: /^2022/ },
    { year: 1999, labels: ["所有年份", "20261", "20243", "20201", "19990", "未知年份5"], clear: "所有年份" },
  ] as const) {
    it(`AC-8.52: year=${String(year)} without dated photos adds a pressed chip with count 0 in its place until cleared`, async () => {
      installIntersectionObserver();
      const user = userEvent.setup();
      await renderSite(photos(), { url: `/?tag=cat&year=${String(year)}` });
      await screen.findByText("沒有符合的相片");
      expect(chipLabels(yearRow())).toEqual(labels);
      const pressed = within(yearRow())
        .getAllByRole("button")
        .filter((b) => b.getAttribute("aria-pressed") === "true");
      expect(pressed).toHaveLength(1);
      expect(pressed[0]).toHaveTextContent(`${String(year)}0`);
      expect(pressed[0]?.querySelector("svg")).not.toBeNull();
      await user.click(within(yearRow()).getByRole("button", { name: clear }));
      await waitFor(() => {
        expect(location()).toBe("/?tag=cat&year=all");
      });
      expect(within(yearRow()).queryByRole("button", { name: new RegExp(`^${String(year)}`) })).toBeNull();
      expect(within(yearRow()).getByRole("button", { name: "所有年份" })).toHaveAttribute("aria-pressed", "true");
    });
  }

  it("AC-8.52: Left and Right move focus along the row", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { lang: "en", url: "/?sort=added&year=all" });
    await wallCount(visible().length);
    const buttons = within(yearRow("en")).getAllByRole("button");
    buttons[0]?.focus();
    await user.keyboard("{ArrowRight}");
    expect(buttons[1]).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(buttons[2]).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(buttons[1]).toHaveFocus();
    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(buttons[buttons.length - 1]).toHaveFocus();
    await user.keyboard("{Enter}");
    await waitFor(() => {
      expect(location()).toBe("/?sort=added&year=unknown");
    });
  });
});

describe("year filter on the wall", () => {
  it("AC-8.53: year=<YYYY> shows exactly that year's dated photos, matching the chip count, loading only that year", async () => {
    installIntersectionObserver();
    const { source } = await renderSite(photos(), { url: "/?year=2026" });
    await wallCount(1);
    expect(wallIds()).toEqual([photoId("26-exif")]);
    expect(within(yearRow()).getByRole("button", { name: /^2026/ })).toHaveTextContent("20261");
    expect(calls(source)).toEqual(["index.json", "photos-2026.json"]);
  });

  it("AC-8.53: year=unknown shows exactly the photos without an EXIF date, loading only photos-unknown.json", async () => {
    installIntersectionObserver();
    const { source } = await renderSite(photos(), { url: "/?year=unknown" });
    await wallCount(5);
    expect([...wallIds()].sort()).toEqual(ids(visible().filter((p) => p.dateSource === "file")));
    expect(calls(source)[0]).toBe("index.json");
    expect(calls(source).slice(1)).toEqual(["photos-unknown.json"]);
  });

  it("AC-8.53: year and tags combine; the state is restored from the URL after a reload", async () => {
    installIntersectionObserver();
    const url = "/?tag=cat&year=unknown";
    const first = await renderSite(photos(), { url });
    await wallCount(2);
    expect([...wallIds()].sort()).toEqual(ids([photos()[1], photos()[8]] as Photo[]));
    first.unmount();
    await renderSite(photos(), { url });
    await wallCount(2);
    expect(within(yearRow()).getByRole("button", { name: /^未知年份/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /^cat/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("AC-8.53: an invalid year value is ignored, leaving the default year (AC-8.68)", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-25T12:00:00") });
    installIntersectionObserver();
    await renderSite(photos(), { url: "/?year=20x6&sort=added" });
    await wallCount(1);
    expect(within(yearRow()).getByRole("button", { name: /^2026/ })).toHaveAttribute("aria-pressed", "true");
    vi.useRealTimers();
  });

  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-8.53: a year with no dated public photo requests no year file and the empty state names it (${lang})`, async () => {
      installIntersectionObserver();
      const { source } = await renderSite(photos(), { url: "/?year=2022", lang });
      expect(await screen.findByText(lang === "en" ? "No matching photos" : "沒有符合的相片")).toBeInTheDocument();
      expect(within(screen.getByTestId("not-found-filters")).getByRole("button", { name: "2022" })).toBeInTheDocument();
      expect(calls(source)).toEqual(["index.json"]);
      expect(wallIds()).toEqual([]);
    });

    it(`AC-8.53: the empty state names Unknown year for year=unknown (${lang})`, async () => {
      installIntersectionObserver();
      await renderSite([...photos(), makePhoto({ id: photoId("dog"), takenAt: "2024-07-01T10:00:00+08:00", tags: ["dog"] })], {
        url: "/?tag=dog&year=unknown",
        lang,
      });
      expect(await screen.findByText(lang === "en" ? "No matching photos" : "沒有符合的相片")).toBeInTheDocument();
      expect(within(screen.getByTestId("not-found-filters")).getByRole("button", { name: lang === "en" ? "Unknown year" : "未知年份" })).toBeInTheDocument();
    });
  }

  /**
   * Opens the first wall photo, steps with "next" to the end and with "previous" back to the
   * start, and returns every photo id visited; checks both buttons are disabled at their end.
   */
  async function stepThrough(user: ReturnType<typeof userEvent.setup>, order: readonly string[]): Promise<string[]> {
    const link = document.querySelector<HTMLAnchorElement>(`[data-photo-id="${order[0] ?? ""}"] a`);
    expect(link).not.toBeNull();
    await user.click(link as HTMLAnchorElement);
    await screen.findByTestId("photo-details");
    const visited = [location().replace("/photo/", "")];
    expect(screen.getByRole("button", { name: "上一張" })).toBeDisabled();
    for (let i = 1; i < order.length; i++) {
      await user.click(screen.getByRole("button", { name: "下一張" }));
      await waitFor(() => {
        expect(location()).toBe(`/photo/${order[i] ?? ""}`);
      });
      visited.push(location().replace("/photo/", ""));
    }
    expect(screen.getByRole("button", { name: "下一張" })).toBeDisabled();
    for (let i = order.length - 2; i >= 0; i--) {
      await user.click(screen.getByRole("button", { name: "上一張" }));
      await waitFor(() => {
        expect(location()).toBe(`/photo/${order[i] ?? ""}`);
      });
      visited.push(location().replace("/photo/", ""));
    }
    expect(screen.getByRole("button", { name: "上一張" })).toBeDisabled();
    return visited;
  }

  const backAndForth = (order: readonly string[]) => [...order, ...[...order].reverse().slice(1)];

  it("AC-8.53: previous and next on a photo opened from the wall with year=unknown stay among photos without an EXIF date", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { url: "/?year=unknown&sort=newest" });
    await wallCount(5);
    const order = wallIds();
    expect([...order].sort()).toEqual(ids(visible().filter((p) => p.dateSource === "file")));
    expect(await stepThrough(user, order)).toEqual(backAndForth(order));
  });

  it("AC-8.53: previous and next on a photo opened from the wall with year=<YYYY> stay among that year's dated photos", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    // 2026 now has three dated photos (exif and manual) besides its three without an EXIF date.
    const list = [
      ...photos(),
      makePhoto({ id: photoId("26-exif-2"), takenAt: "2026-07-01T10:00:00+08:00" }),
      makePhoto({ id: photoId("26-manual"), takenAt: "2026-02-01T10:00:00+08:00", dateSource: "manual" }),
    ];
    await renderSite(list, { url: "/?year=2026&sort=newest" });
    await wallCount(3);
    const order = wallIds();
    expect(order).toEqual([photoId("26-exif-2"), photoId("26-exif"), photoId("26-manual")]);
    const visited = await stepThrough(user, order);
    expect(visited).toEqual(backAndForth(order));
    const undated = new Set(list.filter((p) => p.year === 2026 && p.dateSource === "file").map((p) => p.id));
    expect(visited.some((id) => undated.has(id))).toBe(false);
  });
});

describe("chip rows keep their height", () => {
  it("AC-12.9: regression: the year row always reserves its scrollbar and the tag bar never scrolls, so selecting a chip never grows them", async () => {
    await renderSite(photos(), { lang: "en", url: "/?sort=added&year=all" });
    await wallCount(visible().length);
    const years = yearRow("en").className.split(/\s+/);
    expect(years).toContain("overflow-x-scroll");
    expect(years).not.toContain("overflow-x-auto");
    // The tag bar wraps onto two lines with "More" and has no scrollbar at all (AC-8.69, 2026-12-25).
    const tags = screen.getByTestId("tag-bar").className.split(/\s+/);
    expect(tags).toContain("flex-wrap");
    expect(tags.some((c) => c.startsWith("overflow-x-"))).toBe(false);
  });
});

describe("default year", () => {
  afterEach(() => {
    vi.useRealTimers();
  });
  const today = (iso: string) => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(iso) });
  };
  const pressed = () =>
    within(yearRow())
      .getAllByRole("button")
      .filter((b) => b.getAttribute("aria-pressed") === "true")
      .map((b) => b.textContent);

  it("AC-8.68: / shows the current year when it has dated photos, loading only that year; else the newest such year", async () => {
    today("2026-12-25T12:00:00");
    installIntersectionObserver();
    const first = await renderSite(photos(), { url: "/" });
    await wallCount(1);
    expect(wallIds()).toEqual([photoId("26-exif")]);
    expect(pressed()).toEqual(["20261"]);
    expect(calls(first.source)).toEqual(["index.json", "photos-2026.json"]);
    expect(location()).toBe("/");
    first.unmount();

    // 2025 has no dated photo: the newest year with one (2026 is in the future here, so use a set without it).
    today("2025-06-01T12:00:00");
    const noCurrent = photos().filter((p) => p.year !== 2026);
    const second = await renderSite(noCurrent, { url: "/" });
    await wallCount(noCurrent.filter((p) => p.year === 2024 && p.dateSource !== "file" && !p.hidden).length);
    expect(pressed()).toEqual(["20243"]);
    expect(calls(second.source)).toEqual(["index.json", "photos-2024.json"]);
    second.unmount();

    // No dated public photo at all: All years and the plain all-years plan.
    const undatedOnly = photos().filter((p) => p.dateSource === "file" && !p.hidden);
    await renderSite(undatedOnly, { url: "/" });
    await wallCount(undatedOnly.length);
    expect(pressed()).toEqual(["所有年份"]);
  });

  it("AC-8.68: year=all shows every year; the default chip writes no year, All years and the pressed chip write year=all", async () => {
    today("2026-12-25T12:00:00");
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { url: "/?year=all&sort=added" });
    await wallCount(visible().length);
    expect(pressed()).toEqual(["所有年份"]);

    await user.click(within(yearRow()).getByRole("button", { name: /^2024/ }));
    await waitFor(() => {
      expect(location()).toBe("/?sort=added&year=2024");
    });
    await user.click(within(yearRow()).getByRole("button", { name: /^2026/ }));
    await waitFor(() => {
      expect(location()).toBe("/?sort=added");
    });
    expect(pressed()).toEqual(["20261"]);
    await user.click(within(yearRow()).getByRole("button", { name: /^2026/ }));
    await waitFor(() => {
      expect(location()).toBe("/?sort=added&year=all");
    });
    await user.click(within(yearRow()).getByRole("button", { name: /^2020/ }));
    await user.click(within(yearRow()).getByRole("button", { name: "所有年份" }));
    await waitFor(() => {
      expect(location()).toBe("/?sort=added&year=all");
    });
  });

  it("AC-8.68: a tag keeps the year (default, chosen or all), a year keeps the tag, and clearing the empty state leads to year=all", async () => {
    today("2026-12-25T12:00:00");
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { url: "/?sort=oldest" });
    await wallCount(1);
    await user.click(screen.getByRole("button", { name: /^cat/ }));
    await waitFor(() => {
      expect(location()).toBe("/?tag=cat&sort=oldest");
    });
    expect(pressed()).toEqual(["20261"]);
    await user.click(within(yearRow()).getByRole("button", { name: /^2024/ }));
    await waitFor(() => {
      expect(location()).toBe("/?tag=cat&sort=oldest&year=2024");
    });
    expect(screen.getByRole("button", { name: /^cat/ })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "全部" }));
    await waitFor(() => {
      expect(location()).toBe("/?sort=oldest&year=2024");
    });

    // An empty result: the clear button shows every year, keeping the sort.
    await user.click(within(yearRow()).getByRole("button", { name: /^2020/ }));
    await user.click(screen.getByRole("button", { name: /^cat/ }));
    await screen.findByText("沒有符合的相片");
    await user.click(screen.getByRole("button", { name: "清除篩選" }));
    await waitFor(() => {
      expect(location()).toBe("/?sort=oldest&year=all");
    });
  });

  it("AC-8.68: on a photo opened from the default-year wall, previous and next stay inside the default year", async () => {
    today("2026-12-25T12:00:00");
    installIntersectionObserver();
    const user = userEvent.setup();
    // 2024 is loaded first, then the default year (2026, one dated photo) is chosen: 2024 stays loaded.
    await renderSite(photos(), { url: "/?year=2024" });
    await wallCount(3);
    await user.click(within(yearRow()).getByRole("button", { name: /^2026/ }));
    await waitFor(() => {
      expect(location()).toBe("/");
    });
    await wallCount(1);
    const link = document.querySelector<HTMLAnchorElement>(`[data-photo-id="${photoId("26-exif")}"] a`);
    if (!link) throw new Error("no link");
    await user.click(link);
    await screen.findByTestId("photo-details");
    expect(screen.getByRole("button", { name: "上一張" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "下一張" })).toBeDisabled();
  });
});


/** A phone-width viewport for the media query of the tag and year rows (jsdom has no layout). */
function stubPhone() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("max-width"),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

describe("phone year menu", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const TEXT = {
    "zh-TW": { all: "所有年份", unknown: "未知年份", current: (y: string) => `拍攝年份：${y}` },
    en: { all: "All years", unknown: "Unknown year", current: (y: string) => `Year taken: ${y}` },
  } as const;

  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-8.75: below 640 px the year row is one menu with counts, in the tag bar's row; choosing sets the year (${lang})`, async () => {
      stubPhone();
      installIntersectionObserver();
      const user = userEvent.setup();
      const text = TEXT[lang];
      await renderSite(photos(), { lang, url: "/?tag=cat&sort=oldest" });
      // One button: the default year 2026 with its count, named after the row.
      const row = yearRow(lang);
      expect(within(row).getAllByRole("button")).toHaveLength(1);
      const button = within(row).getByRole("button");
      expect(button).toHaveTextContent(/^20261$/);
      expect(button).toHaveAccessibleName(text.current("2026"));
      // The tag menu and the year menu share one row, tags first.
      const tagBar = screen.getByTestId("tag-bar");
      expect(tagBar.parentElement).toBe(row.parentElement);
      expect(tagBar.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(screen.queryByTestId("year-row")).toBeNull();

      await user.click(button);
      const options = await screen.findAllByRole("menuitemradio");
      expect(options.map((o) => o.textContent.replace("\u2713", ""))).toEqual([
        `${text.all} (10)`,
        "2026 (1)",
        "2024 (3)",
        "2020 (1)",
        `${text.unknown} (5)`,
      ]);
      expect(options[1]).toHaveAttribute("aria-checked", "true");

      await user.click(screen.getByRole("menuitemradio", { name: `${text.unknown} (5)` }));
      await waitFor(() => {
        expect(location()).toBe("/?tag=cat&sort=oldest&year=unknown");
      });
      expect(within(yearRow(lang)).getByRole("button")).toHaveTextContent(`${text.unknown}5`);

      await user.click(within(yearRow(lang)).getByRole("button"));
      await user.click(await screen.findByRole("menuitemradio", { name: `${text.all} (10)` }));
      await waitFor(() => {
        expect(location()).toBe("/?tag=cat&sort=oldest&year=all");
      });
      expect(within(yearRow(lang)).getByRole("button")).toHaveTextContent(`${text.all}10`);
    });
  }

  it("AC-8.75: a chosen day shows on the button without a count; its year again removes only the day", async () => {
    stubPhone();
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { url: "/?year=2024&date=2024-03-01" });
    const button = within(yearRow()).getByRole("button");
    await waitFor(() => {
      expect(button).toHaveAccessibleName(/^拍攝年份：2024/);
    });
    // The day only: the accessible name's text, with no count after it.
    expect(`拍攝年份：${button.textContent}`).toBe(button.getAttribute("aria-label"));
    expect(button.textContent).not.toBe("2024");
    await user.click(button);
    await user.click(await screen.findByRole("menuitemradio", { name: /2024 \(3\)$/ }));
    await waitFor(() => {
      expect(location()).toBe("/?year=2024");
    });
    expect(within(yearRow()).getByRole("button")).toHaveTextContent(/^20243$/);
  });

  it("AC-8.75: choosing the checked year again changes nothing", async () => {
    stubPhone();
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { url: "/?year=2024" });
    await user.click(within(yearRow()).getByRole("button"));
    await user.click(await screen.findByRole("menuitemradio", { name: /2024 \(3\)$/ }));
    expect(location()).toBe("/?year=2024");
  });
});
