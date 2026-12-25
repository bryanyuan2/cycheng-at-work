// AC-8.63: the not-found page keeps the wall's filter rows in shape, shows the pixel camera in
// every theme and holds the carried filters in a box whose chips wrap inside it.
import { expect, test } from "@playwright/test";
import { stubImages } from "./helpers.ts";
import { guardPlaceholderImages } from "./placeholder-guard.ts";

guardPlaceholderImages(test);

const WIDTHS = [
  { name: "phone", width: 375, height: 812 },
  { name: "desktop", width: 1280, height: 900 },
] as const;

const TEXT = {
  "zh-TW": { tags: "依標籤篩選", years: "拍攝年份", sort: "排序方式" },
  en: { tags: "Filter by tag", years: "Year taken", sort: "Sort by" },
} as const;

const THEMES = ["light", "dark", "eva"] as const;

for (const w of WIDTHS) {
  for (const lang of ["zh-TW", "en"] as const) {
    for (const theme of THEMES) {
      test(`AC-8.63: ${w.name} width, ${lang}, ${theme}: rows, camera and filter box lay out`, async ({
        page,
      }) => {
        const text = TEXT[lang];
        await page.setViewportSize({ width: w.width, height: w.height });
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.addInitScript((value) => {
          window.localStorage.setItem("gallery.theme", value);
        }, theme);
        await stubImages(page);
        await page.goto(`nope?tag=cat&year=2022&sort=oldest&lang=${lang}`);
        await page.getByTestId("pixel-camera").waitFor();
        const classes = await page.evaluate(() => [
          ...document.documentElement.classList,
        ]);
        expect(classes.includes("dark")).toBe(theme !== "light");
        expect(classes.includes("eva")).toBe(theme === "eva");

        const noScroll = await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        );
        expect(noScroll).toBe(true);

        // Tag bar row: no sort menu on this page (AC-8.14), and the tag toolbar inside the viewport.
        const tagBar = page.getByRole("toolbar", { name: text.tags });
        await tagBar.waitFor();
        await expect(
          page.getByRole("button", { name: text.sort }),
        ).toHaveCount(0);
        const tagBox = await tagBar.boundingBox();
        if (!tagBox) throw new Error("layout element missing");
        expect(tagBox.x).toBeGreaterThanOrEqual(0);
        expect(tagBox.x + tagBox.width).toBeLessThanOrEqual(w.width);

        // Year row: every chip on one line (AC-8.52).
        const yearBoxes = await page
          .getByRole("toolbar", { name: text.years })
          .getByRole("button")
          .evaluateAll((els) =>
            els.map((el) => {
              const r = el.getBoundingClientRect();
              return r.y + r.height / 2;
            }),
          );
        // Phones show the year menu (AC-8.75): one button.
        if (w.width < 640) expect(yearBoxes.length).toBe(1);
        else expect(yearBoxes.length).toBeGreaterThan(1);
        for (const y of yearBoxes)
          expect(Math.abs(y - (yearBoxes[0] ?? 0))).toBeLessThanOrEqual(2);

        // The camera: wide enough, inside the viewport, drawn in real colors.
        const camera = await page.getByTestId("pixel-camera").boundingBox();
        if (!camera) throw new Error("camera missing");
        expect(camera.width).toBeGreaterThanOrEqual(80);
        expect(camera.x).toBeGreaterThanOrEqual(0);
        expect(camera.y).toBeGreaterThanOrEqual(0);
        expect(camera.x + camera.width).toBeLessThanOrEqual(w.width);
        expect(camera.y + camera.height).toBeLessThanOrEqual(w.height);
        const fills = await page
          .getByTestId("pixel-camera")
          .locator("rect")
          .evaluateAll((els) => els.map((el) => getComputedStyle(el).fill));
        expect(fills.length).toBe(170);
        for (const f of fills) {
          expect(f).not.toBe("none");
          expect(f).not.toBe("rgba(0, 0, 0, 0)");
          expect(f).not.toBe("transparent");
        }

        // The filter box: every chip lies inside it.
        const box = page.getByTestId("not-found-filters");
        const boxRect = await box.boundingBox();
        if (!boxRect) throw new Error("box missing");
        const inside = await box.getByRole("button").evaluateAll(
          (els, b) =>
            els.every((el) => {
              const r = el.getBoundingClientRect();
              return (
                r.left >= b.x - 0.5 &&
                r.right <= b.x + b.width + 0.5 &&
                r.top >= b.y - 0.5 &&
                r.bottom <= b.y + b.height + 0.5
              );
            }),
          boxRect,
        );
        expect(inside).toBe(true);
      });
    }
  }
}

test("AC-8.63: choosing the year chip of the filter box lands on / with the tag and sort kept and year=all", async ({
  page,
}) => {
  await stubImages(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("nope?tag=cat&year=2022&sort=oldest&lang=en");
  await page
    .getByTestId("not-found-filters")
    .getByRole("button", { name: "2022" })
    .click();
  await expect(page).toHaveURL(/\/gallery\/?\?lang=en&tag=cat&sort=oldest&year=all$/);
  await page.locator("[data-photo-id]").first().waitFor();
});
