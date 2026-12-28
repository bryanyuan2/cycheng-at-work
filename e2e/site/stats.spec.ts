// The photo statistics page and the side menu (W4.98): layout at every width, places that do not
// move while year files arrive, and the real scroll positions of going to a day and back.
// The e2e data set (make-data.ts) has ten years (2015 to 2024); 2024-12-20 is a day with 12 photos.
import { expect, test, type Page, type Route } from "@playwright/test";
import { openWall, stubImages } from "./helpers.ts";
import { guardPlaceholderImages } from "./placeholder-guard.ts";

guardPlaceholderImages(test);

const LANGS = ["zh-TW", "en"] as const;
type Lang = (typeof LANGS)[number];
const TEXT = {
  "zh-TW": { menu: "主選單", gallery: "相簿", stats: "相片統計", back: /^回主頁/ },
  en: { menu: "Main menu", gallery: "Gallery", stats: "Statistics", back: /^Back to/ },
} as const;
const YEARS = 10;

async function openStats(page: Page, lang: Lang = "zh-TW"): Promise<void> {
  await stubImages(page);
  await page.goto(`./stats?lang=${lang}`);
  await expect(page.getByTestId("calendar-grid")).toHaveCount(YEARS);
}

const scrollY = (page: Page) => page.evaluate(() => window.scrollY);

async function scrollTo(page: Page, y: number): Promise<void> {
  await page.evaluate((top) => {
    window.scrollTo(0, top);
  }, y);
  await expect.poll(() => scrollY(page)).toBe(y);
}

async function noHorizontalScroll(page: Page): Promise<void> {
  const { scroll, inner } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
  expect(scroll).toBeLessThanOrEqual(inner);
}

/** Boxes of the header, the site name, the menu and its links; null when an element does not show. */
function measure(page: Page) {
  return page.evaluate(() => {
    const box = (el: Element | null | undefined) => {
      const r = el?.getBoundingClientRect();
      return r && r.width > 0 ? { left: r.left, right: r.right, top: r.top, bottom: r.bottom, height: r.height } : null;
    };
    const nav = document.querySelector("nav");
    const main = document.querySelector("main");
    return {
      banner: box(document.querySelector("header")),
      name: box(document.querySelector("header a")),
      nav: box(nav),
      position: nav ? getComputedStyle(nav).position : null,
      links: [...(nav?.querySelectorAll("a") ?? [])].map((a) => ({
        box: box(a),
        cut: a.scrollWidth > a.clientWidth,
        // One text line: the text's own box is no taller than one line height.
        lines: (() => {
          const range = document.createRange();
          range.selectNodeContents(a);
          return new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round((r.top + r.bottom) / 2 / 8))).size;
        })(),
      })),
      content: [
        main?.querySelector('[data-testid="filter-row"] button'),
        main?.querySelector("h1"),
        ...(main?.querySelectorAll('[data-photo-id], [data-testid="calendar-grid"]') ?? []),
      ].flatMap((el) => {
        const b = box(el);
        return b ? [b] : [];
      }),
    };
  });
}

for (const lang of LANGS) {
  for (const width of [1024, 1280, 1920]) {
    test(`AC-8.88: ${lang}, ${String(width)} px: the side menu is fixed under the pinned header, left of the content`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      // The wall, the wall with its calendar open on a day, and the statistics page.
      const views = [
        { open: () => openWall(page, "", lang), scrolls: true },
        { open: () => openWall(page, "?year=2024&date=2024-12-20", lang), scrolls: false },
        { open: () => openStats(page, lang), scrolls: true },
      ];
      for (const { open, scrolls } of views) {
        await open();
        if (!scrolls) await expect(page.getByTestId("calendar-grid")).toBeVisible();
        const nav = page.getByRole("navigation", { name: TEXT[lang].menu });
        await expect(nav).toBeVisible();
        const before = await measure(page);
        if (!before.nav || !before.banner || !before.name) throw new Error("layout element missing");
        expect(before.position).toBe("fixed");
        expect(before.nav.top).toBeGreaterThanOrEqual(before.banner.bottom - 0.01);
        expect(before.links).toHaveLength(2);
        expect(before.content.length).toBeGreaterThan(0);
        for (const link of before.links) {
          if (!link.box) throw new Error("menu link missing");
          expect(Math.abs(link.box.left - before.name.left)).toBeLessThanOrEqual(2);
          for (const c of before.content) expect(link.box.right).toBeLessThan(c.left);
          expect(link.cut).toBe(false);
          expect(link.lines).toBe(1);
        }
        await noHorizontalScroll(page);
        if (!scrolls) continue;
        await scrollTo(page, 600);
        const after = await measure(page);
        expect(Math.abs((after.nav?.top ?? -99) - before.nav.top)).toBeLessThanOrEqual(1);
        expect(Math.abs((after.banner?.top ?? -99) - before.banner.top)).toBeLessThanOrEqual(1);
      }
    });
  }

  for (const width of [375, 1023]) {
    test(`AC-8.88: ${lang}, ${String(width)} px: no side menu, and the content starts under the site name`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      for (const open of [() => openWall(page, "", lang), () => openStats(page, lang)]) {
        await open();
        await expect(page.locator("nav")).toBeHidden();
        const m = await measure(page);
        expect(Math.abs((m.content[0]?.left ?? -99) - (m.name?.left ?? 99))).toBeLessThanOrEqual(2);
        await noHorizontalScroll(page);
      }
    });
  }

  test(`AC-8.88: ${lang}: a photo page keeps its full width at 1280 px`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openWall(page, "", lang);
    await page.locator("[data-photo-id] a").first().click();
    const back = page.getByRole("button", { name: TEXT[lang].back });
    await expect(back).toBeVisible();
    await expect(page.locator("nav")).toHaveCount(0);
    // The button's text and icon, not its hover padding, line up with the name.
    const left = await back.evaluate((el) => (el.firstElementChild ?? el).getBoundingClientRect().left);
    const name = await page.getByRole("banner").getByRole("link").first().boundingBox();
    expect(Math.abs(left - (name?.x ?? -99))).toBeLessThanOrEqual(2);
    await noHorizontalScroll(page);
  });
}

test("AC-8.88: every calendar fits its box at 1280 px and scrolls inside it at 375 px", async ({ page }) => {
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 800 });
    await openStats(page);
    const grids = await page.getByTestId("calendar-grid").evaluateAll((els) => els.map((el) => el.scrollWidth - el.clientWidth));
    expect(grids).toHaveLength(YEARS);
    for (const over of grids) {
      if (width === 1280) expect(over).toBeLessThanOrEqual(0);
      else expect(over).toBeGreaterThan(0);
    }
  }
});

for (const theme of ["light", "dark", "eva"] as const) {
  test(`AC-8.88: ${theme} theme: the shown page's link stands out and both are readable`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.addInitScript((value) => {
      window.localStorage.setItem("gallery.theme", value);
    }, theme);
    for (const open of [() => openWall(page), () => openStats(page)]) {
      await open();
      expect(await page.evaluate(() => document.documentElement.classList.contains("eva"))).toBe(theme === "eva");
      const links = await page.locator("nav a").evaluateAll((els) => {
        const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
        if (!canvas) throw new Error("no canvas");
        /** Luminance of a color drawn over the ones before it. */
        const luminance = (...layers: string[]) => {
          for (const c of layers) {
            canvas.fillStyle = c;
            canvas.fillRect(0, 0, 1, 1);
          }
          const [r = 0, g = 0, b = 0] = [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => {
            const s = v / 255;
            return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const root = document.querySelector("header")?.parentElement?.parentElement;
        const base = root ? getComputedStyle(root).backgroundColor : "#fff";
        return els.map((el) => {
          const cs = getComputedStyle(el);
          const back = luminance(base, cs.backgroundColor);
          const text = luminance(base, cs.backgroundColor, cs.color);
          return {
            current: el.getAttribute("aria-current"),
            background: cs.backgroundColor,
            weight: cs.fontWeight,
            contrast: (Math.max(back, text) + 0.05) / (Math.min(back, text) + 0.05),
          };
        });
      });
      expect(links.filter((l) => l.current === "page")).toHaveLength(1);
      expect(links[0]?.background).not.toBe(links[1]?.background);
      expect(links[0]?.weight).not.toBe(links[1]?.weight);
      for (const l of links) expect(l.contrast).toBeGreaterThanOrEqual(4.5);
    }
  });
}

test("AC-8.88: a day that gets keyboard focus after scrolling is not under the pinned header", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openStats(page);
  const day = page.locator("button[data-date^='2022']:enabled").first();
  await day.focus();
  // Focus moves on, the day scrolls out of view above, and Shift+Tab goes back up to it.
  await page.keyboard.press("Tab");
  await day.evaluate((el) => {
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY + 40);
  });
  await page.keyboard.press("Shift+Tab");
  await expect(day).toBeFocused();
  const gap = () =>
    day.evaluate((el) => el.getBoundingClientRect().top - (document.querySelector("header")?.getBoundingClientRect().bottom ?? 0));
  await expect.poll(gap).toBeGreaterThanOrEqual(0);
});

for (const width of [375, 1280]) {
  test(`AC-8.85: ${String(width)} px: year titles keep their place while files arrive late or fail; no border`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await stubImages(page);
    const held = new Map<string, Route>();
    await page.route("**/data/photos-*.json*", (route) => {
      held.set(/photos-(\w+)\.json/.exec(route.request().url())?.[1] ?? "", route);
    });
    const tops = () =>
      page.getByRole("heading", { level: 2 }).evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top + window.scrollY));
    await page.goto("./stats?lang=en");
    await expect(page.getByRole("heading", { level: 2 })).toHaveCount(YEARS);
    await expect.poll(() => held.size).toBe(YEARS);
    const before = await tops();
    const same = async () => {
      const now = await tops();
      expect(now).toHaveLength(before.length);
      now.forEach((y, i) => {
        expect(Math.abs(y - (before[i] ?? -99))).toBeLessThanOrEqual(1);
      });
    };
    // 2024 fails, 2023 arrives, then the rest.
    await held.get("2024")?.abort();
    await expect(page.getByRole("alert")).toHaveCount(1);
    await same();
    await held.get("2023")?.continue();
    await expect(page.getByTestId("calendar-grid")).toHaveCount(1);
    await same();
    for (const [year, route] of held) if (year !== "2024" && year !== "2023") await route.continue();
    await expect(page.getByTestId("calendar-grid")).toHaveCount(YEARS - 1);
    await same();
    // The retry loads the failed year in its place.
    held.clear();
    await page.getByRole("button", { name: "Try again" }).click();
    await expect.poll(() => held.size).toBe(1);
    await held.get("2024")?.continue();
    await expect(page.getByTestId("calendar-grid")).toHaveCount(YEARS);
    await same();

    const borders = await page.getByTestId("calendar-box").evaluateAll((els) => els.map((el) => getComputedStyle(el).borderWidth));
    expect(borders).toEqual(Array.from({ length: YEARS }, () => "0px"));
  });
}

test("AC-8.85: the wall's calendar keeps its border", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openWall(page, "?year=2024&date=2024-12-20");
  expect(await page.getByTestId("calendar-box").evaluate((el) => getComputedStyle(el).borderWidth)).toBe("1px");
});

for (const width of [375, 1280]) {
  test(`AC-8.86: ${String(width)} px: a day opens its wall at the top, and back returns to the same place`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await openStats(page);
    await scrollTo(page, 900);
    // A day with photos that is in view below the pinned header, clicked without scrolling the page.
    const date = await page.evaluate(() => {
      const top = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
      const day = [...document.querySelectorAll<HTMLElement>("button[data-date]:enabled")].find((el) => {
        const r = el.getBoundingClientRect();
        return r.top > top + 50 && r.bottom < window.innerHeight - 50 && r.left > 60 && r.right < window.innerWidth - 20;
      });
      return day?.dataset.date ?? "";
    });
    await page.locator(`button[data-date="${date}"]`).click();
    await expect(page).toHaveURL(new RegExp(`/gallery/?\\?year=${date.slice(0, 4)}&date=${date}$`));
    await page.locator("[data-photo-id]").first().waitFor();
    expect(await scrollY(page)).toBe(0);
    await page.goBack();
    await expect(page).toHaveURL(/\/gallery\/stats/);
    await expect(page.getByTestId("calendar-grid")).toHaveCount(YEARS);
    await expect.poll(async () => Math.abs((await scrollY(page)) - 900)).toBeLessThanOrEqual(2);
    await page.waitForTimeout(300);
    expect(Math.abs((await scrollY(page)) - 900)).toBeLessThanOrEqual(2);
  });
}

test("AC-8.86: the side menu's links open their page at the top; back from the wall returns to the same place", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openWall(page);
  const link = (name: string) => page.getByRole("navigation").getByRole("link", { name });
  await scrollTo(page, 700);
  await link(TEXT["zh-TW"].stats).click();
  await expect(page.getByTestId("calendar-grid")).toHaveCount(YEARS);
  expect(await scrollY(page)).toBe(0);
  await scrollTo(page, 1100);
  await link(TEXT["zh-TW"].gallery).click();
  await page.locator("[data-photo-id]").first().waitFor();
  expect(await scrollY(page)).toBe(0);
  await scrollTo(page, 500);
  await link(TEXT["zh-TW"].gallery).click();
  await expect.poll(() => scrollY(page)).toBe(0);
  await page.goBack();
  await expect(page.getByTestId("calendar-grid")).toHaveCount(YEARS);
  await expect.poll(async () => Math.abs((await scrollY(page)) - 1100)).toBeLessThanOrEqual(2);
});

test("AC-8.86 AC-8.72: back to the wall left through the side menu shows as many photos as before, at the same place", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openWall(page);
  await page.getByRole("button", { name: "載入更多" }).click();
  await expect(page.getByTestId("load-more")).toHaveCount(0);
  // Below the first page of 60 photos, which is where one page alone would end.
  const height = () => page.evaluate(() => document.documentElement.scrollHeight);
  await expect.poll(height).toBeGreaterThan(6000);
  await scrollTo(page, 5000);
  const before = await height();
  await page.getByRole("navigation").getByRole("link", { name: TEXT["zh-TW"].stats }).click();
  await expect(page.getByTestId("calendar-grid")).toHaveCount(YEARS);
  expect(await scrollY(page)).toBe(0);
  await page.goBack();
  await page.locator("[data-photo-id]").first().waitFor();
  await expect.poll(async () => Math.abs((await scrollY(page)) - 5000)).toBeLessThanOrEqual(2);
  await expect(page.getByTestId("load-more")).toHaveCount(0);
  expect(await height()).toBeGreaterThanOrEqual(before - 2);
});
