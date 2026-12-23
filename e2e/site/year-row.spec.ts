// AC-8.54: the year row scrolls horizontally on one line at phone width and never widens the page.
// The e2e data set (make-data.ts) has ten dated years plus photos without an EXIF date.
import { expect, test } from "@playwright/test";
import { openWall } from "./helpers.ts";
import { guardPlaceholderImages } from "./placeholder-guard.ts";

guardPlaceholderImages(test);

const WIDTHS = [
  { name: "phone", width: 375, height: 812 },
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
      if (w.width === 375) expect(m.scrollWidth).toBeGreaterThan(m.clientWidth);
      expect(new Set(m.chipTops).size).toBe(1);
      expect(m.pageScroll).toBeLessThanOrEqual(m.innerWidth);

      // The sort menu keeps the tag bar's row and stay in the viewport (AC-8.14).
      const tags = await page.getByRole("toolbar", { name: text.tags }).boundingBox();
      const sort = await page.getByRole("button", { name: text.sort }).boundingBox();
      const years = await row.boundingBox();
      const area = await page.getByRole("region", { name: text.photos }).boundingBox();
      if (!tags || !sort || !years || !area) throw new Error("layout element missing");
      for (const box of [sort]) {
        expect(box.y + box.height / 2).toBeGreaterThan(tags.y);
        expect(box.y + box.height / 2).toBeLessThan(tags.y + tags.height);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(w.width);
      }
      // No Filter button is rendered (AC-8.32), and the sort menu sits at the far right of the row.
      await expect(page.getByRole("button", { name: lang === "en" ? "Filter" : "篩選", exact: true })).toHaveCount(0);
      // The year row sits below the tag bar row, and the photo area below the year row.
      expect(years.y).toBeGreaterThanOrEqual(tags.y + tags.height - 1);
      expect(area.y).toBeGreaterThanOrEqual(years.y + years.height - 1);
    });
  }
}
