import { expect, test } from "@playwright/test";
import { photoId } from "../../packages/site/test/fixtures.ts";
import { stubImages } from "./helpers.ts";
import { guardPlaceholderImages } from "./placeholder-guard.ts";

guardPlaceholderImages(test);

const TEXT = { "zh-TW": "1,284,567 人看過", en: "Seen by 1,284,567 people" } as const;
const PHOTO = photoId("busy-day-5");

for (const lang of ["zh-TW", "en"] as const) {
  for (const width of [375, 768, 1280]) {
    test(`AC-16.8: the count stands on one line under the title and moves nothing when it arrives (${lang}, ${width} px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await stubImages(page);
      let answer: () => void = () => undefined;
      const held = new Promise<void>((resolve) => {
        answer = resolve;
      });
      const methods: string[] = [];
      await page.route(`**/counter/${PHOTO}`, async (route) => {
        methods.push(route.request().method());
        await held;
        await route.fulfill({ status: 200, json: { people: 1284567 } });
      });
      await page.goto(`./photo/${PHOTO}?lang=${lang}`);
      const line = page.getByTestId("view-count");
      await expect.poll(() => methods).toEqual(["POST"]);
      await expect(line).toHaveText("");

      // The top of the title, the line and everything after it in the details column.
      const tops = () =>
        page.getByTestId("photo-details").evaluate((el) =>
          [...el.querySelectorAll("h1, [data-testid=view-count]"), ...[...el.children].slice(1)].map((child) => child.getBoundingClientRect().top),
        );
      const before = await tops();
      expect(before.length).toBeGreaterThan(3);
      answer();
      await expect(line).toHaveText(TEXT[lang]);
      expect(await tops()).toEqual(before);

      const place = await line.evaluate((el) => {
        const text = document.createRange();
        text.selectNodeContents(el);
        const title = el.previousElementSibling?.getBoundingClientRect().bottom ?? Infinity;
        const after = el.parentElement?.nextElementSibling?.getBoundingClientRect().top ?? -Infinity;
        const box = text.getBoundingClientRect();
        return { underTitle: box.top >= title, aboveRest: box.bottom <= after, height: box.height, right: box.right };
      });
      expect(place).toMatchObject({ underTitle: true, aboveRest: true });
      expect(place.height).toBeLessThanOrEqual(20);
      expect(place.right).toBeLessThanOrEqual(width);
      const widths = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
      expect(widths[0]).toBeLessThanOrEqual(widths[1] ?? 0);
    });
  }
}
