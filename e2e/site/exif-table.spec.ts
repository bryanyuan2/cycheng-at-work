import { expect, test, type Page } from "@playwright/test";
import { photoId } from "../../packages/site/test/fixtures.ts";
import { stubImages } from "./helpers.ts";
import { guardPlaceholderImages } from "./placeholder-guard.ts";

guardPlaceholderImages(test);

/** The table is folded when the page opens (AC-8.80). */
async function openTable(page: Page, lang: "zh-TW" | "en") {
  await page.getByRole("button", { name: lang === "en" ? "Full photo details" : "完整拍攝資訊" }).click();
}

const VIEWPORTS = [
  { name: "phone", width: 375, height: 812 },
  { name: "desktop", width: 1280, height: 900 },
] as const;

for (const lang of ["zh-TW", "en"] as const) {
  for (const v of VIEWPORTS) {
    test(`AC-8.48: the opened EXIF table fits its container and the long lens name wraps (${lang}, ${v.name})`, async ({ page }) => {
      await page.setViewportSize({ width: v.width, height: v.height });
      await stubImages(page);
      await page.goto(`./photo/${photoId("exif-table")}?lang=${lang}`);
      await openTable(page, lang);
      const table = page.getByTestId("exif-table");
      await table.waitFor();
      const m = await page.evaluate(() => {
        const t = document.querySelector<HTMLElement>('[data-testid="exif-table"]');
        const parent = document.querySelector<HTMLElement>('[data-testid="photo-details"]');
        const lens = t?.querySelector<HTMLElement>('tr[data-row="lens"] td');
        if (!t || !parent || !lens) return null;
        const root = document.documentElement;
        return {
          pageScroll: root.scrollWidth,
          pageClient: root.clientWidth,
          tableRight: t.getBoundingClientRect().right,
          parentRight: parent.getBoundingClientRect().right,
          tableScroll: t.scrollWidth,
          tableClient: t.clientWidth,
          lensHeight: lens.getBoundingClientRect().height,
          lineHeight: parseFloat(getComputedStyle(lens).lineHeight),
        };
      });
      expect(m).not.toBeNull();
      if (!m) return;
      expect(m.pageScroll).toBeLessThanOrEqual(m.pageClient);
      expect(m.tableRight).toBeLessThanOrEqual(m.parentRight);
      expect(m.tableScroll).toBeLessThanOrEqual(m.tableClient);
      expect(m.lensHeight).toBeGreaterThan(m.lineHeight * 1.5);
    });
  }
}

const UNDATED_VIEWPORTS = [
  { name: "phone", width: 375, height: 812 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1280, height: 900 },
] as const;

for (const lang of ["zh-TW", "en"] as const) {
  for (const v of UNDATED_VIEWPORTS) {
    test(`AC-8.64: an undated photo page reads Unknown as its date taken without breaking the layout (${lang}, ${v.name})`, async ({ page }) => {
      await page.setViewportSize({ width: v.width, height: v.height });
      await stubImages(page);
      await page.goto(`./photo/${photoId("undated-1")}?lang=${lang}`);
      await openTable(page, lang);
      const row = page.locator('[data-testid="exif-table"] tr[data-row="taken"] td');
      await expect(row).toHaveText(lang === "en" ? "Unknown" : "未知");
      const m = await page.evaluate(() => {
        const t = document.querySelector<HTMLElement>('[data-testid="exif-table"]');
        const parent = document.querySelector<HTMLElement>('[data-testid="photo-details"]');
        if (!t || !parent) return null;
        return {
          pageScroll: document.documentElement.scrollWidth,
          pageClient: document.documentElement.clientWidth,
          tableRight: t.getBoundingClientRect().right,
          parentRight: parent.getBoundingClientRect().right,
        };
      });
      expect(m).not.toBeNull();
      if (!m) return;
      expect(m.pageScroll).toBeLessThanOrEqual(m.pageClient);
      expect(m.tableRight).toBeLessThanOrEqual(m.parentRight);
    });
  }
}
