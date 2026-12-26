import { expect, test } from "@playwright/test";
import { stubImages } from "./helpers.ts";
import { guardPlaceholderImages } from "./placeholder-guard.ts";

guardPlaceholderImages(test);

const COLUMNS = { 375: 2, 768: 3, 1280: 5 } as const;

for (const lang of ["zh-TW", "en"] as const) {
  for (const width of [375, 768, 1280] as const) {
    test(`AC-17.10: the statistics page fits its width (${lang}, ${width} px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await stubImages(page);
      await page.goto(`./stats?lang=${lang}`);
      const items = page.getByTestId("stats-photos").getByRole("listitem");
      await expect(items).toHaveCount(50);

      const lefts = await items.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().left)));
      expect(new Set(lefts).size).toBe(COLUMNS[width]);
      const widths = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
      expect(widths[0]).toBeLessThanOrEqual(widths[1] ?? 0);

      const chart = page.getByTestId("trend-chart");
      if (width === 375) {
        await expect(chart).toHaveCount(0);
        return;
      }
      const outside = await chart.locator("svg").evaluate((svg) => {
        const box = svg.getBoundingClientRect();
        const texts = [...svg.querySelectorAll("text")].map((el) => ({ text: el.textContent, box: el.getBoundingClientRect() }));
        const out = texts.filter(({ box: b }) => b.left < box.left - 0.5 || b.right > box.right + 0.5 || b.top < box.top || b.bottom > box.bottom);
        return { count: texts.length, out: out.map(({ text }) => text) };
      });
      expect(outside.count).toBeGreaterThan(6);
      expect(outside.out).toEqual([]);

      // The day's box stays inside the page at both ends.
      const area = await chart.boundingBox();
      for (const x of [60, (area?.width ?? 0) - 4]) {
        await chart.hover({ position: { x, y: 80 } });
        const tip = await page.getByTestId("trend-tip").boundingBox();
        expect(tip?.x).toBeGreaterThanOrEqual(0);
        expect((tip?.x ?? 0) + (tip?.width ?? Infinity)).toBeLessThanOrEqual(width);
      }
    });
  }
}

test("AC-17.6: coming back from a photo keeps the chosen period", async ({ page }) => {
  await stubImages(page);
  await page.goto("./stats?range=all&lang=en");
  await page.getByTestId("stats-photos").getByRole("link").first().click();
  await expect(page).toHaveURL(/\/photo\/[0-9a-f]{32}/);
  await page.goBack();
  await expect(page.getByRole("button", { name: "All time" })).toHaveAttribute("aria-pressed", "true");
});
