import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { buildIndex, photoYearKey, type Photo, type YearKey } from "@gallery/shared";
import { formatDate } from "@gallery/ui";
import en from "../../../locales/en.json";
import zh from "../../../locales/zh-TW.json";
import { makePhoto, photoId } from "./fixtures.ts";
import { StrictMode } from "react";
import { MemoryRouter, useNavigate } from "react-router";
import { SiteApp } from "../src/App.tsx";
import { fakeSource, installIntersectionObserver, location, LocationProbe, renderSite, wallIds, type FakeSource } from "./render.tsx";

const LANGS = ["zh-TW", "en"] as const;
const bundle = (lang: (typeof LANGS)[number]) => (lang === "en" ? en : zh);

/** 2026: 1 photo. 2025: 10, 2 and 1. 2023: 2. Plus one undated photo and a year with only a hidden one (2024). */
function photos(): Photo[] {
  const day = (date: string, n: number) =>
    Array.from({ length: n }, (_, i) => makePhoto({ id: photoId(`${date}-${String(i)}`), takenAt: `${date}T10:0${String(i)}:00+08:00` }));
  return [
    ...day("2026-02-03", 1),
    ...day("2025-01-01", 1),
    ...day("2025-03-04", 2),
    ...day("2025-06-07", 10),
    ...day("2023-06-01", 2),
    makePhoto({ id: photoId("hidden"), takenAt: "2024-08-09T10:00:00+08:00", hidden: true }),
    makePhoto({ id: photoId("undated"), takenAt: "2022-08-09T11:00:00", dateSource: "file" }),
  ];
}

/** Answers on demand: `hold` keeps those years waiting, `fail` makes them fail once. */
function controlled(options: { hold?: YearKey[]; fail?: YearKey[]; failIndex?: boolean; holdIndex?: boolean; zeroYear?: number } = {}) {
  const list = photos().filter((p) => !p.hidden);
  const calls: string[] = [];
  const release = new Map<YearKey | "index", () => void>();
  const failing = new Set<YearKey>(options.fail);
  let failIndex = options.failIndex ?? false;
  const index = buildIndex(list);
  if (options.zeroYear !== undefined) index.years.push({ year: options.zeroYear, count: 0 });
  const source: FakeSource = {
    calls,
    loadIndex() {
      calls.push("index.json");
      if (failIndex) {
        failIndex = false;
        return Promise.reject(new Error("boom"));
      }
      if (!options.holdIndex) return Promise.resolve(index);
      return new Promise((resolve) => {
        release.set("index", () => {
          resolve(index);
        });
      });
    },
    loadYear(year) {
      calls.push(`photos-${String(year)}.json`);
      if (failing.delete(year)) return Promise.reject(new Error("boom"));
      const found = list.filter((p) => photoYearKey(p) === year);
      if (!options.hold?.includes(year)) return Promise.resolve(found);
      return new Promise((resolve) => {
        release.set(year, () => {
          resolve(found);
        });
      });
    },
  };
  return {
    source,
    release: async (what: YearKey | "index") => {
      await act(async () => {
        release.get(what)?.();
        await Promise.resolve();
      });
    },
  };
}

const boxes = () => screen.queryAllByTestId("calendar-box");
const headings = () => screen.queryAllByRole("heading", { level: 2 }).map((h) => h.textContent);
const cell = (date: string) => {
  const el = document.querySelector<HTMLButtonElement>(`button[data-date="${date}"]`);
  if (!el) throw new Error(`no cell for ${date}`);
  return el;
};
const TITLES = {
  "zh-TW": ["2026 年共 1 張相片", "2025 年共 13 張相片", "2023 年共 2 張相片"],
  en: ["1 photo in 2026", "13 photos in 2025", "2 photos in 2023"],
};

async function allYears(lang: (typeof LANGS)[number] = "zh-TW") {
  await waitFor(() => {
    expect(headings()).toEqual(TITLES[lang]);
    expect(screen.getAllByTestId("calendar-grid")).toHaveLength(3);
  });
}

describe("statistics page", () => {
  for (const lang of LANGS) {
    it(`AC-8.85: one calendar per year with dated photos, newest first, without year menu and pressed state (${lang})`, async () => {
      const user = userEvent.setup();
      const text = bundle(lang);
      const { source } = controlled({ zeroYear: 2021 });
      await renderSite([], { url: "/stats", lang, source });
      await allYears(lang);
      expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual([lang === "en" ? "Statistics" : "相片統計"]);
      expect(screen.getByRole("heading", { level: 1 })).toHaveClass("sr-only");
      expect(document.title).toBe(text.app.name);
      expect(boxes()).toHaveLength(3);
      expect(screen.queryByRole("button", { name: text.gallery.calendar.year })).toBeNull();

      const [, box2025] = boxes();
      if (!box2025) throw new Error("no 2025 calendar");
      const cells = [...box2025.querySelectorAll<HTMLElement>("[data-date]")];
      expect(cells).toHaveLength(365);
      expect(document.querySelectorAll("[data-date][aria-pressed]")).toHaveLength(0);
      expect(cell("2025-01-01")).toHaveAttribute("data-level", "1");
      expect(cell("2025-03-04")).toHaveAttribute("data-level", "2");
      expect(cell("2025-06-07")).toHaveAttribute("data-level", "4");
      expect(cell("2025-06-07")).toHaveAccessibleName(
        lang === "en" ? `10 photos on ${formatDate("2025-06-07", lang)}` : `${formatDate("2025-06-07", lang)}：10 張相片`,
      );
      for (const box of boxes()) {
        const months = within(box).getAllByTestId("calendar-month");
        expect(months).toHaveLength(12);
        expect(months[0]).toHaveTextContent(lang === "en" ? "Jan" : "1月");
        expect(within(box).getByText(lang === "en" ? "Mon" : "週一")).toBeInTheDocument();
        expect(within(box).getByTestId("calendar-legend")).toHaveTextContent("LessMore");
      }
      await user.hover(cell("2025-03-04"));
      expect(within(box2025).getByTestId("calendar-tip")).toHaveTextContent(lang === "en" ? "2025/03/04, 2 photos" : "2025/03/04, 2 張照片");
      expect(document.body.textContent).not.toMatch(/site\.stats|gallery\.calendar/);

      // index.json and each listed year file once; nothing undated, no image.
      expect([...source.calls].sort()).toEqual(["index.json", "photos-2023.json", "photos-2025.json", "photos-2026.json"]);
      expect(document.querySelectorAll("img")).toHaveLength(0);
    });
  }

  it("AC-8.85: the calendar opened on the wall keeps its border, year menu and pressed state", async () => {
    installIntersectionObserver();
    await renderSite(photos(), { url: "/?year=2025&date=2025-03-04" });
    await waitFor(() => {
      expect(cell("2025-03-04")).toHaveAttribute("aria-pressed", "true");
    });
    expect(cell("2025-01-01")).toHaveAttribute("aria-pressed", "false");
    const box = screen.getByTestId("calendar-box");
    expect(box).toHaveClass("border");
    expect(within(box).getByRole("button", { name: zh.gallery.calendar.year })).toBeInTheDocument();
  });

  for (const lang of LANGS) {
    it(`AC-8.85: loading state and error with a retry while index.json is missing, as on the wall (${lang})`, async () => {
      const user = userEvent.setup();
      const text = bundle(lang);
      const held = controlled({ holdIndex: true });
      const first = await renderSite([], { url: "/stats", lang, source: held.source });
      expect(within(screen.getByRole("main")).getByRole("status")).toHaveTextContent(text.common.loading);
      expect(boxes()).toHaveLength(0);
      await held.release("index");
      await allYears(lang);
      first.unmount();

      const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const { source } = controlled({ failIndex: true });
      await renderSite([], { url: "/stats", lang, source });
      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent(text.site.loadFailed);
      await user.click(within(alert).getByRole("button", { name: text.common.retry }));
      await allYears(lang);
      expect(screen.queryByRole("alert")).toBeNull();
      quiet.mockRestore();
    });
  }

  it("AC-8.85: a year still loading and a failed one say so in their own place while the others show", async () => {
    const user = userEvent.setup();
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { source, release } = controlled({ hold: [2026], fail: [2025] });
    await renderSite([], { url: "/stats", source });
    await waitFor(() => {
      expect(cell("2023-06-01")).toBeEnabled();
    });
    expect(headings()).toEqual(TITLES["zh-TW"]);
    const [first, second, third] = boxes();
    if (!first || !second || !third) throw new Error("missing calendars");
    expect(within(first).getByRole("status")).toHaveTextContent(zh.common.loading);
    expect(first.querySelector("[data-date]")).toBeNull();
    const alert = within(second).getByRole("alert");
    expect(second.querySelector("[data-date]")).toBeNull();
    expect(within(third).queryByRole("status")).toBeNull();

    await release(2026);
    expect(cell("2026-02-03")).toBeEnabled();
    expect(within(first).queryByRole("status")).toBeNull();
    await user.click(within(alert).getByRole("button", { name: zh.common.retry }));
    await waitFor(() => {
      expect(cell("2025-06-07")).toBeEnabled();
    });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(source.calls.filter((c) => c === "photos-2025.json")).toHaveLength(2);
    expect(source.calls.filter((c) => c === "photos-2026.json")).toHaveLength(1);
    quiet.mockRestore();
  });

  it("AC-8.86: a day with photos opens the wall on exactly that day, at the top; a day without is disabled", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { url: "/stats" });
    await allYears();
    expect(cell("2025-08-09")).toBeDisabled();
    await user.click(cell("2025-08-09"));
    expect(location()).toBe("/stats");
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
    try {
      await user.click(cell("2025-03-04"));
      await waitFor(() => {
        expect(wallIds().sort()).toEqual([photoId("2025-03-04-0"), photoId("2025-03-04-1")].sort());
      });
      expect(location()).toBe("/?year=2025&date=2025-03-04");
      expect(scrollTo.mock.calls).toEqual([[0, 0]]);
    } finally {
      scrollTo.mockRestore();
    }
  });

  it("AC-8.86: each link of the side menu opens its page at the top, also the page it is already on", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { url: "/?year=2025" });
    const link = (name: string) => within(screen.getByRole("navigation")).getByRole("link", { name });
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
    try {
      for (const [name, url] of [
        [zh.site.nav.stats, "/stats"],
        [zh.site.nav.stats, "/stats"],
        [zh.site.nav.gallery, "/"],
        [zh.site.nav.gallery, "/"],
      ] as const) {
        scrollTo.mockClear();
        await user.click(link(name));
        await waitFor(() => {
          expect(scrollTo.mock.calls).toEqual([[0, 0]]);
        });
        expect(location()).toBe(url);
      }
    } finally {
      scrollTo.mockRestore();
    }
  });
});

describe("the wall next to the statistics page", () => {
  const link = (name: string) => within(screen.getByRole("navigation")).getByRole("link", { name });

  /** The browser's back button. */
  function Back() {
    const navigate = useNavigate();
    return (
      <button type="button" data-testid="browser-back" onClick={() => void navigate(-1)} />
    );
  }

  it("AC-8.72: leaving through the side menu and going back shows as many photos as before, at the same place", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    const list = Array.from({ length: 150 }, (_, i) =>
      makePhoto({ id: photoId(`many-${String(i)}`), takenAt: `2025-03-04T10:${String(i % 60).padStart(2, "0")}:00+08:00` }),
    );
    window.localStorage.setItem("gallery.lang", "zh-TW");
    const viewport = window.innerHeight;
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
    Object.defineProperty(window, "innerHeight", { value: 100_000, configurable: true });
    try {
      render(
        <MemoryRouter initialEntries={["/?year=2025"]}>
          <SiteApp source={fakeSource(list)} config={{}} />
          <LocationProbe />
          <Back />
        </MemoryRouter>,
      );
      await waitFor(() => {
        expect(wallIds()).toHaveLength(60);
      });
      Object.defineProperty(window, "scrollY", { value: 2400, configurable: true });
      fireEvent.scroll(window);
      // The last growth of the wall comes without another scroll.
      await user.click(screen.getByRole("button", { name: zh.gallery.loadMore }));
      await waitFor(() => {
        expect(wallIds()).toHaveLength(120);
      });
      // Twice: what was saved is still there after it was restored once. The second time the wall is
      // left for another wall, so the page stays mounted.
      for (const [name, url] of [[zh.site.nav.stats, "/stats"], [zh.site.nav.gallery, "/"]] as const) {
        await user.click(link(name));
        await waitFor(() => {
          expect(location()).toBe(url);
        });
        scrollTo.mockClear();
        await user.click(screen.getByTestId("browser-back"));
        await waitFor(() => {
          expect(wallIds()).toHaveLength(120);
        });
        expect(location()).toBe("/?year=2025");
        expect(scrollTo.mock.calls).toEqual([[0, 2400]]);
      }
    } finally {
      scrollTo.mockRestore();
      Object.defineProperty(window, "innerHeight", { value: viewport, configurable: true });
      Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
    }
  });

  it("AC-8.86: a new sort order without a scroll keeps the place for the way back", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    window.localStorage.setItem("gallery.lang", "zh-TW");
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
    try {
      render(
        <MemoryRouter initialEntries={["/?year=2025"]}>
          <SiteApp source={fakeSource(photos())} config={{}} />
          <LocationProbe />
          <Back />
        </MemoryRouter>,
      );
      await waitFor(() => {
        expect(wallIds()).toHaveLength(13);
      });
      Object.defineProperty(window, "scrollY", { value: 700, configurable: true });
      fireEvent.scroll(window);
      // The new order replaces the history entry and nothing scrolls.
      await user.click(screen.getByRole("button", { name: /排序/ }));
      await user.click(screen.getByRole("menuitemradio", { name: zh.gallery.sort.oldest }));
      await waitFor(() => {
        expect(location()).toContain("sort=oldest");
      });
      const sorted = location();
      await user.click(link(zh.site.nav.stats));
      await waitFor(() => {
        expect(location()).toBe("/stats");
      });
      scrollTo.mockClear();
      await user.click(screen.getByTestId("browser-back"));
      await waitFor(() => {
        expect(scrollTo.mock.calls).toEqual([[0, 700]]);
      });
      expect(location()).toBe(sorted);
    } finally {
      scrollTo.mockRestore();
      Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
    }
  });

  it("AC-8.86: going back to a wall that was never scrolled shows its top, not the statistics page's place", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    window.localStorage.setItem("gallery.lang", "zh-TW");
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
    try {
      render(
        <MemoryRouter initialEntries={["/?year=2025"]}>
          <SiteApp source={fakeSource(photos())} config={{}} />
          <LocationProbe />
          <Back />
        </MemoryRouter>,
      );
      await waitFor(() => {
        expect(wallIds()).toHaveLength(13);
      });
      await user.click(link(zh.site.nav.stats));
      await allYears();
      Object.defineProperty(window, "scrollY", { value: 900, configurable: true });
      fireEvent.scroll(window);
      scrollTo.mockClear();
      await user.click(screen.getByTestId("browser-back"));
      await waitFor(() => {
        expect(wallIds()).toHaveLength(13);
      });
      expect(location()).toBe("/?year=2025");
      expect(scrollTo.mock.calls).toEqual([[0, 0]]);
    } finally {
      scrollTo.mockRestore();
      Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
    }
  });

  /**
   * The app as main.tsx renders it, under StrictMode, in a window that really scrolls: `scrollTo`
   * moves `scrollY` at once and the scroll event comes later, as in a browser.
   */
  async function inStrictMode(run: (tools: { scroll: (y: number) => void; back: () => Promise<void> }) => Promise<void>) {
    installIntersectionObserver();
    const user = userEvent.setup();
    window.localStorage.setItem("gallery.lang", "zh-TW");
    const moveTo = (y: number) => {
      Object.defineProperty(window, "scrollY", { value: y, configurable: true });
    };
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation((...args: unknown[]) => {
      moveTo(args[1] as number);
      setTimeout(() => fireEvent.scroll(window));
    });
    try {
      render(
        <StrictMode>
          <MemoryRouter initialEntries={["/?year=2025"]}>
            <SiteApp source={fakeSource(photos())} config={{}} />
            <LocationProbe />
            <Back />
          </MemoryRouter>
        </StrictMode>,
      );
      await waitFor(() => {
        expect(wallIds()).toHaveLength(13);
      });
      await run({
        scroll: (y) => {
          moveTo(y);
          fireEvent.scroll(window);
        },
        back: () => user.click(screen.getByTestId("browser-back")),
      });
    } finally {
      scrollTo.mockRestore();
      moveTo(0);
    }
  }

  /** Lets the pending scroll events arrive. */
  const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve)));

  it("AC-8.86: under StrictMode the Statistics link opens its page at the top", async () => {
    const user = userEvent.setup();
    await inStrictMode(async ({ scroll }) => {
      scroll(700);
      await user.click(link(zh.site.nav.stats));
      await allYears();
      await settle();
      expect(window.scrollY).toBe(0);
    });
  });

  for (const via of ["the Gallery link", "the site name"] as const) {
    it(`AC-8.86: under StrictMode ${via} opens the wall at its top from a scrolled statistics page`, async () => {
      const user = userEvent.setup();
      await inStrictMode(async ({ scroll }) => {
        await user.click(link(zh.site.nav.stats));
        await allYears();
        await settle();
        scroll(900);
        await user.click(via === "the site name" ? within(screen.getByRole("banner")).getByRole("link", { name: zh.app.name }) : link(zh.site.nav.gallery));
        await waitFor(() => {
          expect(location()).toBe("/");
          expect(wallIds().length).toBeGreaterThan(0);
        });
        await settle();
        expect(window.scrollY).toBe(0);
      });
    });
  }

  it("AC-8.86: under StrictMode going back still restores the place on the wall and on the statistics page", async () => {
    const user = userEvent.setup();
    await inStrictMode(async ({ scroll, back }) => {
      scroll(700);
      await user.click(link(zh.site.nav.stats));
      await allYears();
      await settle();
      scroll(900);
      await user.click(link(zh.site.nav.gallery));
      await waitFor(() => {
        expect(location()).toBe("/");
      });
      await settle();
      await back();
      await allYears();
      await settle();
      expect(window.scrollY).toBe(900);
      await back();
      await waitFor(() => {
        expect(wallIds()).toHaveLength(13);
      });
      await settle();
      expect(location()).toBe("/?year=2025");
      expect(window.scrollY).toBe(700);
    });
  });

  it("AC-8.72: a year that failed on the statistics page is no error on the wall, which asks for it again when it needs it", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const list = photos().filter((p) => !p.hidden);
    const base = fakeSource(list);
    let failures = 0;
    const source: FakeSource = {
      ...base,
      loadYear: (year) => {
        if (year !== 2023 || failures >= 2) return base.loadYear(year);
        failures += 1;
        return Promise.reject(new Error("boom"));
      },
    };
    await renderSite([], { url: "/stats", source });
    await screen.findByRole("alert");
    await user.click(link(zh.site.nav.gallery));
    const more = await screen.findByRole("button", { name: zh.gallery.loadMore });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(failures).toBe(1);

    // The press needs 2023: it is asked for again, and this failure is the wall's own.
    await user.click(more);
    const alert = await screen.findByRole("alert");
    expect(failures).toBe(2);
    await user.click(within(alert).getByRole("button", { name: zh.common.retry }));
    await waitFor(() => {
      expect(wallIds()).toHaveLength(list.length);
    });
    expect(screen.queryByRole("alert")).toBeNull();
    quiet.mockRestore();
  });
});

describe("side menu", () => {
  for (const lang of LANGS) {
    it(`AC-8.87: the wall and the statistics page have one main menu outside the header; the shown page is marked (${lang})`, async () => {
      installIntersectionObserver();
      const text = bundle(lang);
      expect(text.site.nav).toEqual(
        lang === "en" ? { label: "Main menu", gallery: "Gallery", stats: "Statistics" } : { label: "主選單", gallery: "相簿", stats: "相片統計" },
      );
      for (const basename of ["/", "/gallery"]) {
        for (const [url, current] of [["/", 0], ["/?year=2025&tag=cat&sort=oldest", 0], ["/stats", 1], ["/stats/", 1]] as const) {
          const r = await renderSite(photos(), { url, lang, basename });
          const nav = screen.getByRole("navigation");
          expect(nav).toHaveAccessibleName(text.site.nav.label);
          expect(screen.getByRole("banner").contains(nav)).toBe(false);
          const links = within(nav).getAllByRole("link");
          expect(links.map((a) => a.textContent)).toEqual([text.site.nav.gallery, text.site.nav.stats]);
          expect(links.map((a) => a.getAttribute("href"))).toEqual(basename === "/" ? ["/", "/stats"] : ["/gallery", "/gallery/stats"]);
          expect(links.map((a) => a.getAttribute("aria-current"))).toEqual(current === 0 ? ["page", null] : [null, "page"]);
          for (const a of links) expect(a.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
          r.unmount();
        }
      }
    });

    it(`AC-8.87: a photo page and the not-found page have no main menu (${lang})`, async () => {
      const [photo] = photos();
      if (!photo) throw new Error("no photo");
      const page = await renderSite(photos(), { url: `/photo/${photo.id}`, lang });
      await screen.findByTestId("photo-details");
      expect(screen.queryByRole("navigation")).toBeNull();
      page.unmount();
      await renderSite(photos(), { url: "/no/such/page", lang });
      await screen.findByRole("heading", { name: bundle(lang).site.notFound.title });
      expect(screen.queryByRole("navigation")).toBeNull();
    });
  }
});
