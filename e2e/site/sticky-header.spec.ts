// AC-8.70: on the wall the header, the tag bar row and the year row stay pinned to the top while
// the page scrolls; the count row and the photos scroll under them. A photo page does not pin.
import { expect, test, type Locator } from "@playwright/test";
import { openWall } from "./helpers.ts";
import { guardPlaceholderImages } from "./placeholder-guard.ts";

guardPlaceholderImages(test);

const WIDTHS = [
  { name: "phone", width: 375, height: 812 },
  { name: "desktop", width: 1280, height: 900 },
] as const;

const TEXT = {
  "zh-TW": { years: "拍攝年份", tags: "依標籤篩選" },
  en: { years: "Year taken", tags: "Filter by tag" },
} as const;

async function top(locator: Locator): Promise<number> {
  return locator.evaluate((el) => el.getBoundingClientRect().top);
}

/** True when the element drawn at the center of the locator's box is the element itself or inside it. */
async function drawnOnTop(locator: Locator): Promise<boolean> {
  return locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return hit !== null && el.contains(hit);
  });
}

for (const w of WIDTHS) {
  for (const lang of ["zh-TW", "en"] as const) {
    test(`AC-8.70: ${w.name} width, ${lang}: header, tag bar and year row stay pinned while the wall scrolls`, async ({ page }) => {
      const text = TEXT[lang];
      await page.setViewportSize({ width: w.width, height: w.height });
      await openWall(page, "?year=all", lang);
      const header = page.getByRole("banner");
      const tags = page.getByRole("toolbar", { name: text.tags });
      const years = page.getByRole("toolbar", { name: text.years });
      const countRow = page.getByTestId("count-row");
      const before = { header: await top(header), tags: await top(tags), years: await top(years), count: await top(countRow) };

      await page.evaluate(() => {
        window.scrollTo(0, 600);
      });
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThanOrEqual(400);
      const scrolled = await page.evaluate(() => window.scrollY);

      expect(Math.abs((await top(header)) - before.header)).toBeLessThanOrEqual(1);
      expect(Math.abs((await top(tags)) - before.tags)).toBeLessThanOrEqual(1);
      expect(Math.abs((await top(years)) - before.years)).toBeLessThanOrEqual(1);
      expect(Math.abs((await top(countRow)) - (before.count - scrolled))).toBeLessThanOrEqual(1);
      expect(await drawnOnTop(years.getByRole("button").first())).toBe(true);
      expect(await drawnOnTop(tags.getByRole("button").first())).toBe(true);
      const widths = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, inner: window.innerWidth }));
      expect(widths.page).toBeLessThanOrEqual(widths.inner);
      // A thumbnail brought into view by focus lands below the pinned block, not under it.
      const pinnedBottom = await page.getByTestId("sticky-filters").evaluate((el) => el.getBoundingClientRect().bottom);
      const photo = page.locator("[data-photo-id]").first();
      await photo.evaluate((el) => {
        el.scrollIntoView({ block: "start" });
      });
      expect(await top(photo)).toBeGreaterThanOrEqual(pinnedBottom - 1);
    });
  }
}

test("AC-8.70: the header of a photo page scrolls away with the page", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 600 });
  await openWall(page, "?year=all", "en");
  await page.locator("[data-photo-id]").first().click();
  await page.waitForURL(/\/photo\//);
  const header = page.getByRole("banner");
  const before = await top(header);
  await page.evaluate(() => {
    window.scrollTo(0, 300);
  });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  const scrolled = await page.evaluate(() => window.scrollY);
  expect(Math.abs((await top(header)) - (before - scrolled))).toBeLessThanOrEqual(1);
});
