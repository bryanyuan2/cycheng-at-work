// AC-8.54: the year row scrolls horizontally on one line from 640 px (phones get a menu since 2026-12-25,
// AC-8.75) and never widens the page. AC-8.75: at 375 px the tag and year menus share one row.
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
    test(`AC-8.54: ${w.name} width, ${lang}: the year row stays on one scrolling line inside the page`, async ({ page }) => {
      const text = TEXT[lang];
      await page.setViewportSize({ width: w.width, height: w.height });
      await openWall(page, "", lang);
      const row = page.getByRole("toolbar", { name: text.years });
      const m = await row.evaluate((el) => {
        const style = getComputedStyle(el);
        const chips = [...el.querySelectorAll("button")].map((b) => Math.round(b.getBoundingClientRect().top));
        return {
          wrap: style.flexWrap,
          overflowX: style.overflowX,
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
          chipTops: chips,
          pageScroll: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        };
      });
      // At least 10 dated years plus "All years" and "Unknown year".
      expect(m.chipTops.length).toBeGreaterThanOrEqual(12);
      expect(m.wrap).toBe("nowrap");
      expect(["auto", "scroll"]).toContain(m.overflowX);
      if (w.width === 640) expect(m.scrollWidth).toBeGreaterThan(m.clientWidth);
      expect(new Set(m.chipTops).size).toBe(1);
      expect(m.pageScroll).toBeLessThanOrEqual(m.innerWidth);

      // The header's sort menu stays in the viewport (AC-8.14).
      const tags = await page.getByRole("toolbar", { name: text.tags }).boundingBox();
      const sort = await page.getByRole("banner").getByRole("button", { name: text.sort }).boundingBox();
      const years = await row.boundingBox();
      const area = await page.getByRole("region", { name: text.photos }).boundingBox();
      if (!tags || !sort || !years || !area) throw new Error("layout element missing");
      expect(sort.x).toBeGreaterThanOrEqual(0);
      expect(sort.x + sort.width).toBeLessThanOrEqual(w.width);
      // No Filter button is rendered (AC-8.32).
      await expect(page.getByRole("button", { name: lang === "en" ? "Filter" : "篩選", exact: true })).toHaveCount(0);
      // The year row sits below the tag bar row, and the photo area below the year row.
      expect(years.y).toBeGreaterThanOrEqual(tags.y + tags.height - 1);
      expect(area.y).toBeGreaterThanOrEqual(years.y + years.height - 1);
    });
  }
}

for (const lang of ["zh-TW", "en"] as const) {
  test(`AC-8.75: ${lang}: at 375 px the tag menu and the year menu share one row, tags at the left`, async ({ page }) => {
    const text = TEXT[lang];
    await page.setViewportSize({ width: 375, height: 812 });
    await openWall(page, "?year=all", lang);
    const tags = page.getByRole("toolbar", { name: text.tags });
    const years = page.getByRole("toolbar", { name: text.years });
    await expect(years.getByRole("button")).toHaveCount(1);
    const yearButton = years.getByRole("button");
    // "All years" followed by its count.
    await expect(yearButton).toHaveText(new RegExp(`^${lang === "en" ? "All years" : "所有年份"}[\\d,]+$`));
    const t = await tags.getByRole("button").boundingBox();
    const y = await yearButton.boundingBox();
    const row = await tags.evaluate((el) => el.parentElement?.getBoundingClientRect().toJSON() as DOMRect);
    if (!t || !y) throw new Error("menus missing");
    expect(Math.abs(t.y + t.height / 2 - (y.y + y.height / 2))).toBeLessThanOrEqual(2);
    expect(t.x + t.width).toBeLessThanOrEqual(y.x);
    expect(row.right - (y.x + y.width)).toBeLessThanOrEqual(16);
    expect(t.x).toBeGreaterThanOrEqual(0);
    expect(y.x + y.width).toBeLessThanOrEqual(375);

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
