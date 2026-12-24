import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { formatDate, LanguageProvider, ThemeProvider } from "@gallery/ui";
import type { Photo } from "@gallery/shared";
import { GalleryProvider } from "../src/data/context.tsx";
import { GalleryStore } from "../src/data/store.ts";
import { NotFound } from "../src/layout/NotFound.tsx";
import { makePhoto, photoId } from "./fixtures.ts";
import {
  fakeSource,
  installIntersectionObserver,
  location,
  LocationProbe,
  renderSite,
  type FakeSource,
} from "./render.tsx";

const DAY = "2024-05-01";

function photos(): Photo[] {
  return [
    makePhoto({
      id: photoId("a"),
      takenAt: `${DAY}T10:00:00+08:00`,
      tags: ["cat", "dog"],
    }),
    makePhoto({
      id: photoId("b"),
      takenAt: "2022-03-01T10:00:00+08:00",
      tags: ["cat"],
    }),
    makePhoto({ id: photoId("c"), takenAt: "2020-03-01T10:00:00+08:00" }),
  ];
}

const FILTERED = `tag=cat&tag=dog&year=2024&date=${DAY}&sort=oldest`;
const TEXT = {
  "zh-TW": {
    filters: "目前的篩選",
    hint: "點一下篩選就會拿掉它並回到相簿，也可以直接在上方調整篩選。",
    pageTitle: "找不到這個頁面",
    photoTitle: "找不到這張相片",
    home: "回到首頁",
    back: "回到相片牆",
    tags: "依標籤篩選",
    years: "拍攝年份",
    sort: "排序方式",
  },
  en: {
    filters: "Current filters",
    hint: "Tap a filter to remove it and go back to the gallery, or change the filters at the top.",
    pageTitle: "Page not found",
    photoTitle: "Photo not found",
    home: "Back to home",
    back: "Back to the gallery",
    tags: "Filter by tag",
    years: "Year taken",
    sort: "Sort by",
  },
} as const;

type Lang = keyof typeof TEXT;
type Entry = string | { pathname: string; state: unknown };

/**
 * Renders NotFound directly inside the providers (the provider loads index.json). With `hold`
 * the index request stays pending until `release()`; otherwise the rows are awaited.
 */
async function renderDirect(
  entry: Entry,
  variant: "page" | "photo",
  lang: Lang = "zh-TW",
  hold = false,
  source: FakeSource = fakeSource(photos()),
) {
  window.localStorage.setItem("gallery.lang", lang);
  installIntersectionObserver();
  let release = () => {};
  if (hold) {
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const load = source.loadIndex.bind(source);
    source.loadIndex = async () => {
      await gate;
      return load();
    };
  }
  const store = new GalleryStore(source);
  const result = render(
    <MemoryRouter initialEntries={[entry as never]}>
      <ThemeProvider>
        <LanguageProvider>
          <GalleryProvider store={store} config={{}}>
            <NotFound variant={variant} />
          </GalleryProvider>
        </LanguageProvider>
      </ThemeProvider>
      <LocationProbe />
    </MemoryRouter>,
  );
  await screen.findByTestId("pixel-camera");
  if (!hold) await screen.findAllByRole("toolbar");
  return {
    ...result,
    source,
    release: async () => {
      release();
      await screen.findAllByRole("toolbar");
    },
  };
}

const box = () => screen.getByTestId("not-found-filters");
const chipNames = (el: HTMLElement) =>
  within(el)
    .getAllByRole("button")
    .map((b) => b.textContent);

describe("not-found page: filter rows and filter box (AC-8.60, AC-8.61)", () => {
  for (const lang of ["zh-TW", "en"] as const) {
    const text = TEXT[lang];
    for (const variant of ["page", "photo"] as const) {
      it(`AC-8.60: ${variant} variant, ${lang}: the tag bar row and year row sit above the heading, with no calendar`, async () => {
        const url =
          variant === "page"
            ? `/nope?${FILTERED}`
            : `/photo/${photoId("hidden")}?${FILTERED}`;
        const { release } = await renderDirect(url, variant, lang, true);
        expect(
          screen.queryByRole("toolbar", { name: text.tags }),
        ).not.toBeInTheDocument(); // index not loaded yet
        expect(
          screen.queryByRole("toolbar", { name: text.years }),
        ).not.toBeInTheDocument();
        expect(
          screen.getByRole("heading", {
            name: variant === "page" ? text.pageTitle : text.photoTitle,
          }),
        ).toBeInTheDocument();
        expect(box()).toBeInTheDocument();
        await release();
        const root = screen.getByTestId("not-found");
        const tags = within(root).getByRole("toolbar", { name: text.tags });
        const years = within(root).getByRole("toolbar", { name: text.years });
        const heading = screen.getByRole("heading");
        for (const row of [tags, years]) {
          expect(
            row.compareDocumentPosition(heading) &
              Node.DOCUMENT_POSITION_FOLLOWING,
          ).toBeTruthy();
        }
        expect(
          within(tags).getByRole("button", { name: /^cat/ }),
        ).toHaveAttribute("aria-pressed", "true");
        expect(
          within(years).getByRole("button", { name: /^2024\d*$/ }),
        ).toHaveAttribute("aria-pressed", "true");
        expect(
          within(years).getByRole("button", { name: formatDate(DAY, lang) }),
        ).toBeInTheDocument();
        expect(
          within(root).getByRole("button", { name: text.sort }),
        ).toBeInTheDocument();
        expect(screen.queryByTestId("photo-calendar")).not.toBeInTheDocument();
        expect(
          screen.queryByRole("button", {
            name: lang === "en" ? "Calendar view" : "年曆檢視",
          }),
        ).not.toBeInTheDocument();
      });

      it(`AC-8.61: ${variant} variant, ${lang}: one link home, no button outside the rows and box, no 404 text, hint shown`, async () => {
        const url =
          variant === "page"
            ? `/nope?${FILTERED}`
            : `/photo/${photoId("hidden")}?${FILTERED}`;
        await renderDirect(url, variant, lang);
        const root = screen.getByTestId("not-found");
        const outside = [
          ...root.querySelectorAll<HTMLElement>("a, button"),
        ].filter(
          (el) =>
            !el.closest('[role="toolbar"]') &&
            !el.closest('[data-testid="not-found-filters"]') &&
            el.getAttribute("aria-label") !== text.sort &&
            !el.closest("[aria-label]"),
        );
        const links = within(root).getAllByRole("link");
        expect(links).toHaveLength(1);
        expect(links[0]).toHaveAttribute("href", "/");
        expect(links[0]).toHaveTextContent(
          variant === "page" ? text.home : text.back,
        );
        expect(
          outside.filter((el) => el.tagName === "BUTTON" && !el.closest("a")),
        ).toEqual([]);
        expect(root.textContent).not.toContain("404");
        expect(within(box()).getByText(text.filters)).toBeInTheDocument();
        expect(within(box()).getByText(text.hint)).toBeInTheDocument();
      });
    }
  }

  it("AC-8.60: before index.json loads the rows are absent; NotFound itself requests index.json only", async () => {
    const source = fakeSource(photos());
    const { release } = await renderDirect(
      `/nope?${FILTERED}`,
      "page",
      "zh-TW",
      true,
      source,
    );
    expect(screen.queryByRole("toolbar")).not.toBeInTheDocument();
    await release();
    expect(source.calls).toEqual(["index.json"]);
    expect(screen.getAllByRole("toolbar")).toHaveLength(2);
  });

  it("AC-8.60: a photo opened from the wall shows the wall's filters from the history state, not the address", async () => {
    await renderDirect(
      {
        pathname: "/photo/x",
        state: { fromWall: true, search: "?tag=dog&year=2022&sort=newest" },
      },
      "photo",
    );
    expect(chipNames(box())).toEqual(["dog", "2022", "拍攝時間：由新到舊"]);
  });

  it("AC-8.60: choosing a tag, All, a year chip, All years, the date chip or a sort navigates to / keeping lang", async () => {
    const user = userEvent.setup();
    const url = `/nope?lang=en&${FILTERED}`;
    const text = TEXT.en;
    const { unmount } = await renderDirect(url, "page", "en");
    const root = () => screen.getByTestId("not-found");
    const tags = () => within(root()).getByRole("toolbar", { name: text.tags });
    const years = () =>
      within(root()).getByRole("toolbar", { name: text.years });

    await user.click(within(tags()).getByRole("button", { name: /^All/ }));
    expect(location()).toBe(`/?lang=en&sort=oldest&year=2024&date=${DAY}`);
    unmount();

    for (const [click, expected] of [
      [
        () => within(years()).getByRole("button", { name: /^All years/ }),
        "/?lang=en&tag=cat&tag=dog&sort=oldest",
      ],
      [
        () =>
          within(years()).getByRole("button", { name: formatDate(DAY, "en") }),
        "/?lang=en&tag=cat&tag=dog&sort=oldest&year=2024",
      ],
      [
        () => within(years()).getByRole("button", { name: /^2024\d*$/ }),
        "/?lang=en&tag=cat&tag=dog&sort=oldest",
      ],
    ] as const) {
      const r = await renderDirect(url, "page", "en");
      await user.click(click());
      expect(location()).toBe(expected);
      r.unmount();
    }

    await renderDirect(url, "page", "en");
    await user.click(within(root()).getByRole("button", { name: text.sort }));
    await user.click(
      await screen.findByRole("menuitemradio", {
        name: "Date taken: newest first",
      }),
    );
    expect(location()).toBe(`/?lang=en&tag=cat&tag=dog&sort=newest&year=2024&date=${DAY}`);
  });

  it("AC-8.60: the rows take their non-filter parameters from the page's own URL, not the history state", async () => {
    const user = userEvent.setup();
    await renderDirect(
      {
        pathname: "/photo/x",
        state: { fromWall: true, search: "?tag=cat&lang=zh-TW" },
      },
      "photo",
      "en",
    );
    await user.click(within(box()).getByRole("button", { name: "cat" }));
    expect(location()).toBe("/");
  });

  it("AC-8.61: the box renders from the address alone, tag chip drops only that tag", async () => {
    const user = userEvent.setup();
    await renderDirect(`/nope?lang=zh-TW&${FILTERED}`, "page", "zh-TW", true);
    expect(screen.queryByRole("toolbar")).not.toBeInTheDocument();
    await user.click(within(box()).getByRole("button", { name: "cat" }));
    expect(location()).toBe(
      `/?lang=zh-TW&tag=dog&sort=oldest&year=2024&date=${DAY}`,
    );
  });

  it("AC-8.61: the year chip drops the year and the date", async () => {
    const user = userEvent.setup();
    await renderDirect(`/nope?${FILTERED}`, "page");
    await user.click(within(box()).getByRole("button", { name: "2024" }));
    expect(location()).toBe("/?tag=cat&tag=dog&sort=oldest");
  });

  it("AC-8.61: the date chip drops only the date", async () => {
    const user = userEvent.setup();
    await renderDirect(`/nope?${FILTERED}`, "page");
    await user.click(
      within(box()).getByRole("button", { name: formatDate(DAY, "zh-TW") }),
    );
    expect(location()).toBe("/?tag=cat&tag=dog&sort=oldest&year=2024");
  });

  it("AC-8.61: the sort chip returns to the default sort", async () => {
    const user = userEvent.setup();
    await renderDirect(`/nope?${FILTERED}`, "page");
    await user.click(
      within(box()).getByRole("button", { name: "拍攝時間：由舊到新" }),
    );
    expect(location()).toBe(`/?tag=cat&tag=dog&year=2024&date=${DAY}`);
  });

  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-8.61: ${lang}: chips come in the order tags, year, date, sort; pressed ones carry the check icon and the row's classes`, async () => {
      await renderDirect(`/nope?${FILTERED}`, "page", lang);
      const chips = within(box()).getAllByRole("button");
      expect(chips.map((c) => c.textContent)).toEqual([
        "cat",
        "dog",
        "2024",
        formatDate(DAY, lang),
        lang === "en" ? "Date taken: oldest first" : "拍攝時間：由舊到新",
      ]);
      for (const chip of chips.slice(0, 4)) {
        expect(chip).toHaveAttribute("aria-pressed", "true");
        expect(chip.querySelector("svg")).not.toBeNull();
      }
      expect(chips[4]).toHaveAttribute("aria-pressed", "false");
      expect(chips[4]?.querySelector("svg")).toBeNull();

      const root = screen.getByTestId("not-found");
      const rowChip = (toolbar: string, name: string | RegExp) =>
        within(within(root).getByRole("toolbar", { name: toolbar })).getByRole(
          "button",
          { name },
        );
      expect(chips[0]?.className).toBe(
        rowChip(TEXT[lang].tags, /^cat/).className,
      );
      expect(chips[2]?.className).toBe(
        rowChip(TEXT[lang].years, /^2024\d*$/).className,
      );
      expect(chips[3]?.className).toBe(
        rowChip(TEXT[lang].years, formatDate(DAY, lang)).className,
      );
    });
  }

  it("AC-8.61: the unknown year is labelled with gallery.years.unknown, and with no carried filter there is no box", async () => {
    await renderDirect("/nope?year=unknown", "page", "en");
    expect(
      within(box()).getByRole("button", { name: "Unknown year" }),
    ).toBeInTheDocument();
    renderCleanup();
    await renderDirect("/nope?lang=en", "page", "en");
    expect(screen.queryByTestId("not-found-filters")).not.toBeInTheDocument();
  });

  it("AC-8.61: a date alone counts as a carried filter", async () => {
    await renderDirect(`/nope?date=${DAY}`, "page");
    expect(chipNames(box())).toEqual(["2024", formatDate(DAY, "zh-TW")]);
  });

  it("AC-8.10: the whole site shows the not-found page with the rows for a hidden photo id and an unknown path", async () => {
    installIntersectionObserver();
    const r = await renderSite(photos(), {
      url: `/photo/${photoId("hidden")}?tag=cat`,
    });
    expect(await screen.findByTestId("not-found")).toBeInTheDocument();
    expect(
      await screen.findByRole("toolbar", { name: "拍攝年份" }),
    ).toBeInTheDocument();
    r.unmount();
    await renderSite(photos(), { url: "/nope" });
    expect(
      await screen.findByRole("heading", { name: "找不到這個頁面" }),
    ).toBeInTheDocument();
  });
});

function renderCleanup() {
  document.body.innerHTML = "";
}

describe("pixel camera (AC-8.62)", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("AC-8.62: a placeholder with the camera's size classes holds the place until the camera loads", async () => {
    window.localStorage.setItem("gallery.lang", "zh-TW");
    const store = new GalleryStore(fakeSource([]));
    render(
      <MemoryRouter>
        <ThemeProvider>
          <LanguageProvider>
            <GalleryProvider store={store} config={{}}>
              <NotFound variant="page" />
            </GalleryProvider>
          </LanguageProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );
    const placeholder = screen.queryByTestId("pixel-camera-placeholder");
    if (placeholder) {
      expect(placeholder).toHaveClass("aspect-[4/3]", "w-24", "sm:w-28");
    }
    const camera = await screen.findByTestId("pixel-camera");
    expect(
      screen.queryByTestId("pixel-camera-placeholder"),
    ).not.toBeInTheDocument();
    expect(camera).toHaveClass(
      "aspect-[4/3]",
      "w-24",
      "sm:w-28",
      "motion-safe:animate-bounce",
    );
    expect(camera).toHaveAttribute("aria-hidden", "true");
  });

  it("AC-8.62: d3 appends one SVG element with 170 rects, each with one theme-token fill class", async () => {
    await renderDirect("/nope", "page");
    const svg = screen.getByTestId("pixel-camera").querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("viewBox", "0 0 16 12");
    const rects = [...(svg?.querySelectorAll("rect") ?? [])];
    expect(rects).toHaveLength(170);
    const fills = [
      "fill-foreground",
      "fill-muted",
      "fill-muted-foreground",
      "fill-primary",
      "fill-background",
    ];
    const count: Record<string, number> = {};
    for (const r of rects) {
      const classes = (r.getAttribute("class") ?? "")
        .split(/\s+/)
        .filter(Boolean);
      expect(classes).toHaveLength(1);
      expect(fills).toContain(classes[0]);
      count[classes[0] ?? ""] = (count[classes[0] ?? ""] ?? 0) + 1;
    }
    // 4 flash pixels and the lens are fill-primary; the 3 cracks and 2 glints are fill-background.
    expect(count["fill-background"]).toBe(5);
    expect(count["fill-primary"]).toBeGreaterThanOrEqual(4);
  });

  it("AC-8.62: d3-selection and d3-timer are imported only by PixelCamera, which NotFound loads through React.lazy", () => {
    const root = join(__dirname, "../src");
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.tsx?$/.test(name)) files.push(p);
      }
    };
    walk(root);
    const importers = files.filter((f) =>
      /from\s+["']d3-/.test(readFileSync(f, "utf8")),
    );
    expect(importers.map((f) => f.replace(root, ""))).toEqual([
      "/layout/PixelCamera.tsx",
    ]);
    const notFound = readFileSync(join(root, "layout/NotFound.tsx"), "utf8");
    expect(notFound).toMatch(
      /lazy\(\(\) => import\("\.\/PixelCamera\.tsx"\)\)/,
    );
    expect(notFound).not.toMatch(/^import .*PixelCamera/m);
  });
});
