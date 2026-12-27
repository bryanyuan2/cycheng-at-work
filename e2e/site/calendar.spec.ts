// AC-8.59: the photo calendar's toggle sits at the right end of the filter row, the grid scrolls
// inside its box at tablet width (phones get no calendar since 2026-12-25, AC-8.73) (starting at the latest weeks) and fits at desktop width, the
// colors are the theme's level tokens, and the chosen day has an outline.
// The e2e data set (make-data.ts) has a day with 12 photos in its newest year (2024).
import { expect, test } from "@playwright/test";
import { openWall } from "./helpers.ts";
import { guardPlaceholderImages } from "./placeholder-guard.ts";

guardPlaceholderImages(test);

const WIDTHS = [
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1280, height: 900 },
] as const;

const TEXT = {
  "zh-TW": { toggle: "年曆檢視", years: "拍攝年份", photos: "相片" },
  en: { toggle: "Calendar view", years: "Year taken", photos: "Photos" },
} as const;

/** The level colors of AC-8.56, as computed `rgb()` strings. */
const COLORS = {
  light: ["#eff2f5", "#aceebb", "#4ac26b", "#2da44e", "#116329"],
  dark: ["#151b23", "#033a16", "#196c2e", "#2ea043", "#56d364"],
} as const;

function rgb(hex: string): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgb(${String((n >> 16) & 255)}, ${String((n >> 8) & 255)}, ${String(n & 255)})`;
}

for (const w of WIDTHS) {
  for (const lang of ["zh-TW", "en"] as const) {
    for (const theme of ["light", "dark"] as const) {
      test(`AC-8.59: ${w.name} width, ${lang}, ${theme}: calendar toggle, grid scrolling, colors and the chosen day`, async ({ page }) => {
        const text = TEXT[lang];
        await page.setViewportSize({ width: w.width, height: w.height });
        await page.addInitScript((value) => {
          window.localStorage.setItem("gallery.theme", value);
        }, theme);
        await openWall(page, "", lang);
        expect(await page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(theme === "dark");

        // The toggle: at the right end of the filter row, on one line with the year menu.
        const toggle = page.getByRole("button", { name: text.toggle });
        const row = await page.getByTestId("filter-row").boundingBox();
        const button = await toggle.boundingBox();
        const year = await page.getByRole("toolbar", { name: text.years }).getByRole("button").first().boundingBox();
        if (!row || !button || !year) throw new Error("layout element missing");
        expect(row.x + row.width - (button.x + button.width)).toBeLessThanOrEqual(16);
        expect(button.x + button.width).toBeLessThanOrEqual(w.width);
        expect(Math.abs(year.y + year.height / 2 - (button.y + button.height / 2))).toBeLessThanOrEqual(2);

        await toggle.click();
        await expect(toggle).toHaveAttribute("aria-expanded", "true");
        const grid = page.getByTestId("calendar-grid");
        await expect(page.locator('button[data-date="2024-12-20"]')).toHaveAttribute("data-level", "4");

        const m = await grid.evaluate((el) => ({
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
          scrollLeft: el.scrollLeft,
          pageScroll: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));
        if (w.width === 768) {
          expect(m.scrollWidth).toBeGreaterThan(m.clientWidth);
          expect(m.scrollLeft).toBeGreaterThanOrEqual(m.scrollWidth - m.clientWidth - 1);
        } else {
          expect(m.scrollWidth).toBeLessThanOrEqual(m.clientWidth);
        }
        expect(m.pageScroll).toBeLessThanOrEqual(m.innerWidth);

        const calendarBox = await page.getByTestId("photo-calendar").boundingBox();
        const area = await page.getByRole("region", { name: text.photos }).boundingBox();
        if (!calendarBox || !area) throw new Error("layout element missing");
        expect(area.y).toBeGreaterThanOrEqual(calendarBox.y + calendarBox.height - 1);

        // Legend swatches and day cells of every level carry the theme's five colors.
        const expected = COLORS[theme].map(rgb);
        const legend = await page
          .getByTestId("calendar-legend")
          .evaluate((el) => [...el.querySelectorAll<HTMLElement>("[data-level]")].map((s) => getComputedStyle(s).backgroundColor));
        expect(legend).toEqual(expected);
        const cells = await page.evaluate(() =>
          [0, 1, 2, 3, 4].map((level) => {
            const el = document.querySelector(`button[data-date][data-level="${String(level)}"]`);
            return el ? getComputedStyle(el).backgroundColor : "missing";
          }),
        );
        expect(cells).toEqual(expected);

        // The chosen day has an outline.
        const day = page.locator('button[data-date="2024-12-20"]');
        await day.click();
        await expect(page).toHaveURL(/date=2024-12-20/);
        await expect(day).toHaveAttribute("aria-pressed", "true");
        expect(await day.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe("none");
      });
    }
  }
}

for (const w of WIDTHS) {
  for (const lang of ["zh-TW", "en"] as const) {
    test(`AC-8.55: ${w.name} width, ${lang}: pressing the calendar button on a scrolled wall goes to the top`, async ({ page }) => {
      await page.setViewportSize({ width: w.width, height: w.height });
      await openWall(page, "", lang);
      const toggle = page.getByRole("button", { name: TEXT[lang].toggle });
      for (const expanded of ["true", "false"]) {
        await page.evaluate(() => {
          window.scrollTo(0, 600);
        });
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThanOrEqual(400);
        await toggle.click();
        await expect(toggle).toHaveAttribute("aria-expanded", expanded);
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
        if (expanded === "true") {
          // The whole box is in view, below the pinned row, once its grid has loaded.
          await expect(page.getByTestId("calendar-legend")).toBeInViewport({ ratio: 1 });
          const pinned = await page.getByTestId("sticky-filters").boundingBox();
          const box = await page.getByTestId("photo-calendar").boundingBox();
          if (!pinned || !box) throw new Error("layout element missing");
          expect(box.y).toBeGreaterThanOrEqual(pinned.y + pinned.height - 1);
          expect(await page.evaluate(() => window.scrollY)).toBe(0);
        }
      }
    });
  }
}

// The ui Button turns pointer events off when disabled; a day without photos still needs its tooltip.
test("regression: hovering a day without photos shows its tooltip, inside the calendar box", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await openWall(page, "", "en");
  await page.getByRole("button", { name: "Calendar view" }).click();
  const empty = page.locator("button[data-date][disabled]").last();
  await empty.scrollIntoViewIfNeeded();
  await empty.hover();
  const date = await empty.getAttribute("data-date");
  const tip = page.getByTestId("calendar-tip");
  await expect(tip).toHaveText(`${(date ?? "").replaceAll("-", "/")}, 0 photos`);
  const box = await page.getByTestId("photo-calendar").boundingBox();
  const t = await tip.boundingBox();
  if (!box || !t) throw new Error("layout element missing");
  expect(t.x).toBeGreaterThanOrEqual(box.x);
  expect(t.x + t.width).toBeLessThanOrEqual(box.x + box.width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(768);
});

for (const lang of ["zh-TW", "en"] as const) {
  test(`AC-8.73: ${lang}: phones get no calendar, even with a day filter; it is back at 640 px`, async ({ page }) => {
    const text = TEXT[lang];
    await page.setViewportSize({ width: 375, height: 812 });
    await openWall(page, "", lang);
    const toggle = page.getByRole("button", { name: text.toggle });
    await expect(page.getByTestId("photo-count")).toBeVisible();
    await expect(toggle).toBeHidden();
    await expect(page.getByTestId("photo-calendar")).toBeHidden();
    // A valid day filter still filters the wall, without the calendar box.
    await openWall(page, "?year=2024&date=2024-12-20", lang);
    await expect(page.locator("[data-photo-id]").first()).toBeVisible();
    await expect(page.getByTestId("photo-calendar")).toBeHidden();
    await page.setViewportSize({ width: 640, height: 812 });
    await expect(toggle).toBeVisible();
  });
}
