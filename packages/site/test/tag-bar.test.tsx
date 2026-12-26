import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Photo } from "@gallery/shared";
import { tagChoices, tagsOfYear } from "../src/gallery/year-tags.ts";
import { indexOf, makePhoto, photoId } from "./fixtures.ts";
import { chooseYear, fakeSource, installIntersectionObserver, location, renderSite, wallIds, yearButton } from "./render.tsx";

const NAMES = ["tag-a", "tag-b", "tag-c", "tag-d", "tag-e", "tag-f", "tag-g", "tag-h", "tag-i", "tag-j", "tag-k", "tag-l"];

/** 12 photos in 2024; tag k is on 12 - k photos, so the usage order is tag-a (12) to tag-l (1). */
function photos(): Photo[] {
  return Array.from({ length: 12 }, (_, i) =>
    makePhoto({ id: photoId(`t-${String(i)}`), takenAt: "2024-06-01T10:00:00+08:00", tags: NAMES.slice(0, 12 - i) }),
  );
}

/**
 * Stubbed layout (jsdom has none): the line is 584 wide, "All tags" 80, the menu 70, every tag
 * chip 60 (tag-l 130 when `wide`); the gap falls back to 8, so 6 chips and the menu fit (566).
 */
function stubWidths(wide = false) {
  return vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const el = this as HTMLElement;
    const key = el.dataset.fitKey;
    const width =
      el.dataset.testid === "tag-bar"
        ? 584
        : key === "all"
          ? 80
          : key === "more"
            ? 70
            : key === "tag:tag-l" && wide
              ? 130
              : key !== undefined
                ? 60
                : 0;
    return { x: 0, y: 0, top: 0, left: 0, right: width, bottom: 0, width, height: 0, toJSON: () => ({}) };
  });
}

const others = (n: number, lang: "zh-TW" | "en" = "zh-TW") => (lang === "en" ? `${String(n)} other tags` : `其他 ${String(n)} 個標籤`);
const ALL = { "zh-TW": "全部標籤", en: "All tags" } as const;
const bar = () => screen.getByTestId("tag-bar");
/** The bar's items: chip names without their counts, and the menu by its text. */
const items = () =>
  within(bar())
    .getAllByRole("button")
    .map((b) => b.textContent.replace(/\d+$/, ""));

async function moreOptions(user: ReturnType<typeof userEvent.setup>, lang: "zh-TW" | "en") {
  await user.click(within(bar()).getByRole("button", { name: lang === "en" ? /other tags?$/ : /^其他/ }));
  const options = await screen.findAllByRole("menuitemradio");
  return options.map((o) => o.textContent);
}

describe("tag chips one-line fit", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-8.69: usage order fills the line regardless of featuredTags and featuredLimit; a tag from the menu replaces the last chip and is restored when cleared (${lang})`, async () => {
      stubWidths();
      installIntersectionObserver();
      const user = userEvent.setup();
      const list = photos();
      await renderSite(list, { lang, url: "/?year=all", source: fakeSource(list, { featuredTags: ["tag-k"], featuredLimit: 2 }) });
      await waitFor(() => {
        expect(wallIds()).toHaveLength(12);
      });
      await waitFor(() => {
        expect(items()).toEqual([ALL[lang], "tag-a", "tag-b", "tag-c", "tag-d", "tag-e", "tag-f", others(6, lang)]);
      });
      expect(await moreOptions(user, lang)).toEqual(["tag-g (6)", "tag-h (5)", "tag-i (4)", "tag-j (3)", "tag-k (2)", "tag-l (1)"]);

      await user.click(screen.getByRole("menuitemradio", { name: "tag-i (4)" }));
      await waitFor(() => {
        expect(location()).toBe("/?tag=tag-i&year=all");
      });
      await waitFor(() => {
        expect(items()).toEqual([ALL[lang], "tag-a", "tag-b", "tag-c", "tag-d", "tag-e", "tag-i", others(6, lang)]);
      });
      expect(within(bar()).getByRole("button", { name: /^tag-i/ })).toHaveAttribute("aria-pressed", "true");
      expect(await moreOptions(user, lang)).toEqual(["tag-f (7)", "tag-g (6)", "tag-h (5)", "tag-j (3)", "tag-k (2)", "tag-l (1)"]);
      await user.keyboard("{Escape}");

      // Choosing the chosen tag again restores the usage order.
      await user.click(within(bar()).getByRole("button", { name: /^tag-i/ }));
      await waitFor(() => {
        expect(items()).toEqual([ALL[lang], "tag-a", "tag-b", "tag-c", "tag-d", "tag-e", "tag-f", others(6, lang)]);
      });
    });
  }

  it("AC-8.69: a wider chosen tag replaces the last two chips; All tags restores the usage order", async () => {
    stubWidths(true);
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { url: "/?tag=tag-l&year=all" });
    await waitFor(() => {
      expect(items()).toEqual(["全部標籤", "tag-a", "tag-b", "tag-c", "tag-d", "tag-l", others(7)]);
    });
    expect(await moreOptions(user, "zh-TW")).toEqual(["tag-e (8)", "tag-f (7)", "tag-g (6)", "tag-h (5)", "tag-i (4)", "tag-j (3)", "tag-k (2)"]);
    await user.keyboard("{Escape}");
    await user.click(within(bar()).getByRole("button", { name: "全部標籤" }));
    await waitFor(() => {
      expect(items()).toEqual(["全部標籤", "tag-a", "tag-b", "tag-c", "tag-d", "tag-e", "tag-f", others(6)]);
    });
  });

  it("AC-8.69: a URL tag with no public photo shows as the last chip, pressed, with count 0; choosing it clears it", async () => {
    stubWidths();
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { url: "/?tag=nowhere&year=all" });
    await waitFor(() => {
      expect(items()).toEqual(["全部標籤", "tag-a", "tag-b", "tag-c", "tag-d", "tag-e", "nowhere", others(7)]);
    });
    const chip = within(bar()).getByRole("button", { name: /^nowhere/ });
    expect(chip).toHaveAttribute("aria-pressed", "true");
    expect(chip).toHaveTextContent(/0$/);
    expect(await moreOptions(user, "zh-TW")).not.toContain("nowhere (0)");
    await user.keyboard("{Escape}");
    await user.click(chip);
    await waitFor(() => {
      expect(location()).toBe("/?year=all");
    });
    await waitFor(() => {
      expect(items()).toEqual(["全部標籤", "tag-a", "tag-b", "tag-c", "tag-d", "tag-e", "tag-f", others(6)]);
    });
  });
});

/** A phone-width viewport for the media query of the tag bar (jsdom has no layout). */
function stubPhone(matches: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: matches && query.includes("max-width"),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

describe("phone tag menu", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const CURRENT = { "zh-TW": (tag: string) => `依標籤篩選：${tag}`, en: (tag: string) => `Filter by tag: ${tag}` } as const;

  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-8.74: below 640 px the tag bar is one menu showing the current tag; choosing sets and clears it (${lang})`, async () => {
      stubPhone(true);
      installIntersectionObserver();
      const user = userEvent.setup();
      await renderSite(photos(), { lang, url: "/?year=all&sort=oldest" });
      await waitFor(() => {
        expect(wallIds()).toHaveLength(12);
      });
      // One button, no chip; its text is "All" and its name says it filters by tag.
      expect(within(bar()).getAllByRole("button")).toHaveLength(1);
      const menuButton = within(bar()).getByRole("button");
      // "All" with the number of public photos after it.
      expect(menuButton).toHaveTextContent(new RegExp(`^${ALL[lang]}12$`));
      expect(menuButton).toHaveAccessibleName(CURRENT[lang](ALL[lang]));
      expect(within(bar()).queryAllByRole("button", { pressed: true })).toHaveLength(0);

      await user.click(menuButton);
      const options = await screen.findAllByRole("menuitemradio");
      expect(options.map((o) => o.textContent)).toEqual([
        `\u2713${ALL[lang]} (12)`,
        ...NAMES.map((n, i) => `${n} (${String(12 - i)})`),
      ]);
      expect(options[0]).toHaveAttribute("aria-checked", "true");

      await user.click(screen.getByRole("menuitemradio", { name: "tag-i (4)" }));
      await waitFor(() => {
        expect(location()).toBe("/?tag=tag-i&sort=oldest&year=all");
      });
      const trigger = within(bar()).getByRole("button");
      expect(trigger).toHaveTextContent(/^tag-i4$/);
      expect(trigger).toHaveAccessibleName(CURRENT[lang]("tag-i"));
      await user.click(trigger);
      expect(await screen.findByRole("menuitemradio", { name: /tag-i \(4\)/ })).toHaveAttribute("aria-checked", "true");

      await user.click(screen.getByRole("menuitemradio", { name: new RegExp(ALL[lang]) }));
      await waitFor(() => {
        expect(location()).toBe("/?sort=oldest&year=all");
      });
      expect(within(bar()).getByRole("button")).toHaveTextContent(new RegExp(`^${ALL[lang]}12$`));
    });
  }

  it("AC-8.74: a URL tag with no public photo is shown on the button and listed last with count 0", async () => {
    stubPhone(true);
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { url: "/?tag=nowhere&year=all" });
    await waitFor(() => {
      expect(within(bar()).getByRole("button")).toHaveTextContent(/^nowhere0$/);
    });
    await user.click(within(bar()).getByRole("button"));
    const options = await screen.findAllByRole("menuitemradio");
    expect(options.at(-1)).toHaveTextContent("nowhere (0)");
    expect(options.at(-1)).toHaveAttribute("aria-checked", "true");
  });

  it("AC-8.74: from 640 px up the chips show and there is no tag menu", async () => {
    stubPhone(false);
    stubWidths();
    installIntersectionObserver();
    await renderSite(photos(), { url: "/?year=all" });
    await waitFor(() => {
      expect(items()).toEqual(["全部標籤", "tag-a", "tag-b", "tag-c", "tag-d", "tag-e", "tag-f", others(6)]);
    });
    expect(screen.queryByRole("button", { name: /^依標籤篩選：/ })).toBeNull();
  });
});

/**
 * 2025: five photos, "trip" on 3, "food" and "cafe" on 1 each, and a hidden "secret" one.
 * 2023: "team" on 2 photos, "trip" on 1. Undated: one "scan" photo, also "trip".
 */
function yearPhotos(): Photo[] {
  const p = (key: string, year: number, tags: string[], extra: Partial<Photo> = {}) =>
    makePhoto({ id: photoId(key), takenAt: `${String(year)}-06-01T10:00:00+08:00`, tags, ...extra });
  return [
    p("25-a", 2025, ["trip", "food"]),
    p("25-b", 2025, ["trip"]),
    p("25-c", 2025, ["trip", "cafe"]),
    p("25-d", 2025, []),
    p("25-hidden", 2025, ["secret"], { hidden: true }),
    p("23-a", 2023, ["team", "trip"]),
    p("23-b", 2023, ["team"]),
    p("file", 2024, ["scan", "trip"], { dateSource: "file" }),
  ];
}
const chipTexts = () =>
  within(bar())
    .getAllByRole("button")
    .map((b) => b.textContent);
const calls = (source: unknown) => (source as { calls: string[] }).calls;

describe("tags of the shown year", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("AC-8.78: tagsOfYear counts public photos of the year, most used first, ties by name; unknown counts undated ones", () => {
    const list = yearPhotos();
    expect(tagsOfYear(list, 2025)).toEqual([
      { name: "trip", count: 3 },
      { name: "cafe", count: 1 },
      { name: "food", count: 1 },
    ]);
    expect(tagsOfYear(list, "unknown")).toEqual([
      { name: "scan", count: 1 },
      { name: "trip", count: 1 },
    ]);
  });

  it("AC-8.78 AC-8.79: tagChoices: all tags for every year, loading while the file is pending, every tag as another one when it failed or the year is empty", () => {
    const list = yearPhotos();
    const index = indexOf(list);
    expect(tagChoices(index, undefined, undefined, false)).toEqual({ own: index.tags, others: [], known: true });
    expect(tagChoices(index, 2025, undefined, false)).toEqual({ own: [], others: [], known: false });
    expect(tagChoices(index, 2025, undefined, true)).toEqual({ own: [], others: index.tags, known: false });
    expect(tagChoices(index, 1999, undefined, false)).toEqual({ own: [], others: index.tags, known: true });
    expect(tagChoices(index, 2025, list, false).others).toEqual([
      { name: "team", count: 2 },
      { name: "scan", count: 1 },
    ]);
  });

  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-8.78: the chips are the shown year's tags with that year's counts, for a year, a day, unknown and every year, with no extra request (${lang})`, async () => {
      installIntersectionObserver();
      const user = userEvent.setup();
      const { source } = await renderSite(yearPhotos(), { lang, url: "/?year=2025" });
      const other = (n: number) => (lang === "en" ? `${String(n)} other tag${n === 1 ? "" : "s"}` : `其他 ${String(n)} 個標籤`);
      const all = ALL[lang];
      await waitFor(() => {
        expect(chipTexts()).toEqual([all, "trip3", "cafe1", "food1", other(2)]);
      });
      expect(calls(source)).toEqual(["index.json", "photos-2025.json"]);
      await chooseYear(user, "2023");
      await waitFor(() => {
        expect(chipTexts()).toEqual([all, "team2", "trip1", other(3)]);
      });
      expect(calls(source)).toEqual(["index.json", "photos-2025.json", "photos-2023.json"]);
      await chooseYear(user, lang === "en" ? "Unknown year" : "未知年份");
      await waitFor(() => {
        expect(chipTexts()).toEqual([all, "scan1", "trip1", other(3)]);
      });
      await chooseYear(user, lang === "en" ? "All years" : "所有年份");
      await waitFor(() => {
        expect(chipTexts()).toEqual([all, "trip5", "team2", "cafe1", "food1", "scan1"]);
      });
    });
  }

  it("AC-8.78: with a day chosen the chips stay those of its year", async () => {
    installIntersectionObserver();
    await renderSite([...yearPhotos(), makePhoto({ id: photoId("late"), takenAt: "2025-12-01T10:00:00+08:00", tags: ["trip"] })], { url: "/?date=2025-12-01" });
    await waitFor(() => {
      expect(chipTexts()).toEqual(["全部標籤", "trip4", "cafe1", "food1", "其他 2 個標籤"]);
    });
  });

  it("AC-8.78: while the year loads only All tags and the chosen tag show, with no menu; a failed year offers every tag in the menu", async () => {
    installIntersectionObserver();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const list = yearPhotos();
    const pending = { ...fakeSource(list), loadYear: () => new Promise<Photo[]>(() => undefined) };
    const first = await renderSite(list, { url: "/?tag=trip&year=2025", source: pending });
    await waitFor(() => {
      expect(chipTexts()).toEqual(["全部標籤", "trip"]);
    });
    first.unmount();
    const second = await renderSite(list, { url: "/?year=2025", source: fakeSource(list, {}, { failYears: [2025] }) });
    await waitFor(() => {
      expect(chipTexts()).toEqual(["全部標籤", "其他 5 個標籤"]);
    });
    second.unmount();
    // A failed year's count is unknown, not 0.
    await renderSite(list, { url: "/?tag=trip&year=2025", source: fakeSource(list, {}, { failYears: [2025] }) });
    await waitFor(() => {
      expect(chipTexts()).toEqual(["全部標籤", "trip", "其他 4 個標籤"]);
    });
  });

  it("AC-8.69: regression: another year with the same tags but wider counts is fitted again", async () => {
    // A chip is 40 wide plus 10 per digit of its count: 80 + 8 + 50 + 8 + 50 = 196 of 200, but two digits need 216.
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const el = this as HTMLElement;
      const key = el.dataset.fitKey;
      const digits = /\d*$/.exec(el.textContent)?.[0].length ?? 0;
      const width = el.dataset.testid === "tag-bar" ? 200 : key === "all" ? 80 : key === "more" ? 40 : key === undefined ? 0 : 40 + 10 * digits;
      return { x: 0, y: 0, top: 0, left: 0, right: width, bottom: 0, width, height: 0, toJSON: () => ({}) };
    });
    installIntersectionObserver();
    const user = userEvent.setup();
    const make = (year: number, n: number) =>
      Array.from({ length: n }, (_, i) => makePhoto({ id: photoId(`${String(year)}-${String(i)}`), takenAt: `${String(year)}-06-01T10:00:00+08:00`, tags: ["one", "two"] }));
    await renderSite([...make(2024, 1), ...make(2025, 10)], { url: "/?year=2024" });
    await waitFor(() => {
      expect(chipTexts()).toEqual(["全部標籤", "one1", "two1"]);
    });
    await chooseYear(user, "2025");
    await waitFor(() => {
      expect(chipTexts()).toEqual(["全部標籤", "one10", "其他 1 個標籤"]);
    });
    await chooseYear(user, "2024");
    await waitFor(() => {
      expect(chipTexts()).toEqual(["全部標籤", "one1", "two1"]);
    });
  });

  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-8.79: the menu lists the year's own remaining tags, then the others with all-years counts; one of those switches to all years (${lang})`, async () => {
      // Room for "All tags", one chip and the menu: 80 + 8 + 60 + 8 + 70 = 226.
      vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
        const key = (this as HTMLElement).dataset.fitKey;
        const width = (this as HTMLElement).dataset.testid === "tag-bar" ? 230 : key === "all" ? 80 : key === "more" ? 70 : key === undefined ? 0 : 60;
        return { x: 0, y: 0, top: 0, left: 0, right: width, bottom: 0, width, height: 0, toJSON: () => ({}) };
      });
      installIntersectionObserver();
      const user = userEvent.setup();
      await renderSite(yearPhotos(), { lang, url: "/?sort=oldest&date=2025-06-01" });
      const allYears = (tag: string, n: number) => (lang === "en" ? `${tag} (${String(n)} in all years)` : `${tag}（所有年份 ${String(n)}）`);
      await waitFor(() => {
        expect(chipTexts()).toEqual([ALL[lang], "trip3", others(4, lang)]);
      });
      expect(await moreOptions(user, lang)).toEqual(["cafe (1)", "food (1)", allYears("team", 2), allYears("scan", 1)]);
      // One of the year's own tags keeps the year and the day.
      await user.click(screen.getByRole("menuitemradio", { name: "food (1)" }));
      await waitFor(() => {
        expect(location()).toBe("/?tag=food&sort=oldest&year=2025&date=2025-06-01");
      });
      // Another year's tag shows every year and drops the day.
      await moreOptions(user, lang);
      await user.click(screen.getByRole("menuitemradio", { name: allYears("team", 2) }));
      await waitFor(() => {
        expect(location()).toBe("/?tag=team&sort=oldest&year=all");
      });
      await waitFor(() => {
        expect(wallIds()).toHaveLength(2);
      });
      expect(within(bar()).getByRole("button", { name: /^team/ })).toHaveAttribute("aria-pressed", "true");
      expect(yearButton()).toHaveTextContent(lang === "en" ? /^All years/ : /^所有年份/);
    });
  }

  it("AC-8.79 AC-8.74: the phone tag menu switches to all years for a tag the shown year does not have, and keeps the year otherwise", async () => {
    stubPhone(true);
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(yearPhotos(), { url: "/?year=2023" });
    await waitFor(() => {
      expect(wallIds()).toHaveLength(2);
    });
    const choose = async (name: string) => {
      await user.click(within(bar()).getByRole("button"));
      await user.click(await screen.findByRole("menuitemradio", { name }));
    };
    await choose("trip (5)");
    await waitFor(() => {
      expect(location()).toBe("/?tag=trip&year=2023");
    });
    await choose("food (1)");
    await waitFor(() => {
      expect(location()).toBe("/?tag=food&year=all");
    });
  });
});
