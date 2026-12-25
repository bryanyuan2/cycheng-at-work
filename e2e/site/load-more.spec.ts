// "Load more" (AC-8.72): the button's width at phone and desktop widths, with no page scrollbar.
import { expect, test } from "@playwright/test";
import { guardPlaceholderImages } from "./placeholder-guard.ts";

guardPlaceholderImages(test);

const WIDTHS = [
  { name: "phone", width: 375, height: 812 },
  { name: "desktop", width: 1280, height: 800 },
];

for (const w of WIDTHS) {
  for (const [lang, label] of [["zh-TW", "載入更多"], ["en", "Load more"]] as const) {
    test(`AC-8.72: ${w.name} width, ${lang}: the Load more button fits without a page scrollbar`, async ({ page }) => {
      await page.setViewportSize({ width: w.width, height: w.height });
      await page.goto(`./?year=all&lang=${lang}`);
      const button = page.getByRole("button", { name: label, exact: true });
      await button.waitFor();
      const area = page.locator("section").filter({ has: page.locator("[data-columns]") });
      const measure = () =>
        page.evaluate(() => {
          const btn = document.querySelector<HTMLElement>('[data-testid="load-more"] button');
          const section = btn?.closest("section");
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
            page: document.documentElement.scrollWidth,
            inner: window.innerWidth,
          };
        });
      const m = await measure();
      if (w.width < 640) expect(Math.abs(m.width - m.contentWidth)).toBeLessThanOrEqual(1);
      else {
        expect(m.width).toBeLessThan(m.contentWidth);
        expect(Math.abs(m.center - m.contentCenter)).toBeLessThanOrEqual(2);
      }
      expect(m.page).toBeLessThanOrEqual(m.inner);
      await expect(area).toBeVisible();
      await button.click();
      await expect(button).toBeVisible();
      expect((await measure()).page).toBeLessThanOrEqual(m.inner);
    });
  }
}
