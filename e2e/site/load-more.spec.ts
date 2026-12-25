// "Load more" (AC-8.72): the button sits centered in the wall footer at phone and desktop widths, with no page scrollbar.
import { expect, test } from "@playwright/test";
import { guardPlaceholderImages } from "./placeholder-guard.ts";

guardPlaceholderImages(test);

const WIDTHS = [
  { name: "phone", width: 375, height: 812 },
  { name: "desktop", width: 1280, height: 800 },
];

for (const w of WIDTHS) {
  for (const [lang, label] of [["zh-TW", "載入更多"], ["en", "Load more"]] as const) {
    test(`AC-8.72: ${w.name} width, ${lang}: the Load more button is centered in the footer and gone after one press`, async ({ page }) => {
      await page.setViewportSize({ width: w.width, height: w.height });
      await page.goto(`./?year=all&lang=${lang}`);
      const button = page.getByRole("button", { name: label, exact: true });
      await button.waitFor();
      const measure = () =>
        page.evaluate(() => {
          const btn = document.querySelector<HTMLElement>('footer[data-testid="load-more"] button');
          const section = btn?.closest("footer");
          const photos = document.querySelector("[data-columns]")?.closest("section")?.getBoundingClientRect();
          const r = btn?.getBoundingClientRect();
          const s = section?.getBoundingClientRect();
          const cs = section ? getComputedStyle(section) : null;
          const left = (s?.left ?? 0) + parseFloat(cs?.paddingLeft ?? "0");
          const right = (s?.right ?? 0) - parseFloat(cs?.paddingRight ?? "0");
          return {
            width: r?.width ?? 0,
            center: r ? r.left + r.width / 2 : 0,
            contentWidth: right - left,
            contentCenter: (left + right) / 2,
            top: r?.top ?? 0,
            areaBottom: photos?.bottom ?? 0,
            page: document.documentElement.scrollWidth,
            inner: window.innerWidth,
          };
        });
      const m = await measure();
      expect(m.width).toBeLessThan(m.contentWidth);
      expect(Math.abs(m.center - m.contentCenter)).toBeLessThanOrEqual(2);
      expect(m.top).toBeGreaterThanOrEqual(m.areaBottom - 1);
      expect(m.page).toBeLessThanOrEqual(m.inner);
      // One press only: the button is gone afterwards and the wall grows as it scrolls.
      await button.click();
      await expect(button).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(m.inner);
    });
  }
}
