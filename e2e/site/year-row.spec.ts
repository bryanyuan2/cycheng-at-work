// AC-8.54: the year row fills at most two lines at every width, with a "More" menu at the end of the
// second line when the chips do not fit (owner decision of 2026-12-25), and never widens the page.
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
  "zh-TW": { years: "拍攝年份", tags: "依標籤篩選", sort: "排序方式", photos: "相片", more: "更多" },
  en: { years: "Year taken", tags: "Filter by tag", sort: "Sort by", photos: "Photos", more: "More" },
} as const;

for (const w of WIDTHS) {
  for (const lang of ["zh-TW", "en"] as const) {
    test(`AC-8.54: ${w.name} width, ${lang}: the year row fills at most two lines inside the page, with More when needed`, async ({ page }) => {
      const text = TEXT[lang];
      await page.setViewportSize({ width: w.width, height: w.height });
      await openWall(page, "", lang);
      const row = page.getByRole("toolbar", { name: text.years });
      const more = row.getByRole("button", { name: text.more });
      const measure = () =>
        row.evaluate((el) => {
          const tops = [...el.querySelectorAll("button")].map((b) => Math.round(b.getBoundingClientRect().top));
          const box = el.getBoundingClientRect();
          return {
            scrollWidth: el.scrollWidth,
            clientWidth: el.clientWidth,
            lines: [...new Set(tops)].length,
            right: box.right,
            pageScroll: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
          };
        });
      if (w.width === 375) await expect(more).toBeVisible();
      const m = await measure();
      expect(m.scrollWidth).toBeLessThanOrEqual(m.clientWidth);
      expect(m.lines).toBeLessThanOrEqual(2);
      expect(m.pageScroll).toBeLessThanOrEqual(m.innerWidth);
      if (w.width === 375) {
        expect(m.lines).toBe(2);
        const moreBox = await more.boundingBox();
        const first = await row.getByRole("button").first().boundingBox();
        if (!moreBox || !first) throw new Error("layout element missing");
        expect(moreBox.y).toBeGreaterThan(first.y + 1);
        expect(m.right - (moreBox.x + moreBox.width)).toBeLessThanOrEqual(16);

        // A year chosen from More shows pressed in the row, still on two lines, and a shown chip moves to More.
        const before = await row.getByRole("button").allTextContents();
        await more.click();
        const options = page.getByRole("menuitemradio");
        const label = (await options.first().textContent()) ?? "";
        const year = /\d{4}/.exec(label)?.[0] ?? "";
        await options.first().click();
        await expect(page).toHaveURL(new RegExp(`year=${year}`));
        await expect(row.getByRole("button", { name: new RegExp(`^${year}`) })).toHaveAttribute("aria-pressed", "true");
        expect((await measure()).lines).toBeLessThanOrEqual(2);
        await more.click();
        const yearsOf = (texts: string[]) => texts.map((t) => /\d{4}/.exec(t)?.[0]).filter((y) => y !== undefined && y !== year);
        const shownBefore = yearsOf(before);
        const inMore = yearsOf(await page.getByRole("menuitemradio").allTextContents());
        expect(inMore.some((y) => shownBefore.includes(y))).toBe(true);
        await page.keyboard.press("Escape");
      }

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
