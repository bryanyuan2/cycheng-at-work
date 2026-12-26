// AC-8.54: from 640 px the year is one menu that opens inside the viewport and never widens the page. AC-8.75: at 375 px the year menu stands at the left of the scrolling tag chips.
// The e2e data set (make-data.ts) has ten dated years plus photos without an EXIF date.
import { expect, test } from "@playwright/test";
import { openWall } from "./helpers.ts";
import { guardPlaceholderImages } from "./placeholder-guard.ts";

guardPlaceholderImages(test);

const WIDTHS = [
  { name: "small tablet", width: 640, height: 900 },
  { name: "desktop", width: 1280, height: 900 },
] as const;

const TEXT = {
  "zh-TW": { years: "拍攝年份", tags: "依標籤篩選", sort: "排序方式", photos: "相片" },
  en: { years: "Year taken", tags: "Filter by tag", sort: "Sort by", photos: "Photos" },
} as const;

for (const w of WIDTHS) {
  for (const lang of ["zh-TW", "en"] as const) {
    test(`AC-8.54: ${w.name} width, ${lang}: the year is one menu that opens inside the page`, async ({ page }) => {
      const text = TEXT[lang];
      await page.setViewportSize({ width: w.width, height: w.height });
      await openWall(page, "", lang);
      const years = page.getByRole("toolbar", { name: text.years });
      await expect(years.getByRole("button")).toHaveCount(1);
      await years.getByRole("button").click();
      const menu = page.getByRole("menu");
      await expect(menu).toBeVisible();
      // Ten dated years plus "All years" and "Unknown year".
      await expect(page.getByRole("menuitemradio")).toHaveCount(12);
      const inside = await menu.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return r.left >= 0 && r.right <= window.innerWidth && r.top >= 0 && r.bottom <= window.innerHeight;
      });
      expect(inside).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      // No Filter button is rendered (AC-8.32).
      await page.keyboard.press("Escape");
      await expect(page.getByRole("button", { name: lang === "en" ? "Filter" : "篩選", exact: true })).toHaveCount(0);
    });
  }
}

for (const lang of ["zh-TW", "en"] as const) {
  test(`AC-8.75: ${lang}: at 375 px the year menu stands at the left of the tag chips and stays there`, async ({ page }) => {
    const text = TEXT[lang];
    await page.setViewportSize({ width: 375, height: 812 });
    await openWall(page, "?year=all", lang);
    const tags = page.getByRole("toolbar", { name: text.tags });
    const years = page.getByRole("toolbar", { name: text.years });
    await expect(years.getByRole("button")).toHaveCount(1);
    const yearButton = years.getByRole("button");
    // "All years" followed by its count.
    await expect(yearButton).toHaveText(new RegExp(`^${lang === "en" ? "All years" : "所有年份"}[\\d,]+$`));
    const t = await tags.boundingBox();
    const y = await yearButton.boundingBox();
    if (!t || !y) throw new Error("menus missing");
    expect(Math.abs(t.y + t.height / 2 - (y.y + y.height / 2))).toBeLessThanOrEqual(2);
    expect(y.x).toBeGreaterThanOrEqual(0);
    expect(y.height).toBeGreaterThanOrEqual(44);
    expect(y.x + y.width).toBeLessThanOrEqual(t.x);
    expect(t.x + t.width).toBeLessThanOrEqual(375);
    await tags.evaluate((el) => {
      el.scrollLeft = el.scrollWidth;
    });
    expect(await yearButton.boundingBox()).toEqual(y);

    await yearButton.click();
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    const inside = await menu.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.left >= 0 && r.right <= window.innerWidth && r.top >= 0 && r.bottom <= window.innerHeight;
    });
    expect(inside).toBe(true);
    // Every item shows its count after its text.
    for (const label of await page.getByRole("menuitemradio").allTextContents()) expect(label).toMatch(/ \([\d,]+\)$/);
    // The second year: the first is the default year, which writes no `year` (AC-8.68).
    const option = page.getByRole("menuitemradio").nth(2);
    const year = ((await option.textContent()) ?? "").replace(/ \(.*\)$/, "");
    await option.click();
    await expect(page).toHaveURL(new RegExp(`year=${year}`));
    await expect(yearButton).toHaveText(new RegExp(`^${year}[\\d,]+$`));
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(scroll).toBe(true);
  });
}
