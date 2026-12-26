import { expect, test, type Locator, type Page } from "@playwright/test";
import { photoId } from "../../packages/site/test/fixtures.ts";
import { stubImages } from "./helpers.ts";
import { guardPlaceholderImages } from "./placeholder-guard.ts";

guardPlaceholderImages(test);

const VIEWPORTS = [
  { name: "phone", width: 375, height: 812 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1280, height: 900 },
] as const;
const TEXT = {
  "zh-TW": { back: "回主頁", share: "分享", download: /下載原始檔/, prev: "上一張", next: "下一張", more: "完整拍攝資訊" },
  en: { back: "Back to gallery", share: "Share", download: /Download original/, prev: "Previous photo", next: "Next photo", more: "Full photo details" },
} as const;
/** One of 12 photos of the same day; it can be downloaded. */
const BUSY = photoId("busy-day-5");

async function box(locator: Locator) {
  const b = await locator.boundingBox();
  if (!b) throw new Error("no box");
  return { ...b, right: b.x + b.width, bottom: b.y + b.height, middle: b.y + b.height / 2 };
}

async function noPageScroll(page: Page) {
  const r = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }));
  expect(r.s).toBeLessThanOrEqual(r.c);
}

for (const lang of ["zh-TW", "en"] as const) {
  for (const v of VIEWPORTS) {
    test(`AC-8.82: toolbar, side buttons and details column (${lang}, ${v.name})`, async ({ page }) => {
      const t = TEXT[lang];
      await page.setViewportSize({ width: v.width, height: v.height });
      await stubImages(page);
      await page.goto(`./photo/${BUSY}?lang=${lang}`);
      await expect(page.getByTestId("photo-box")).toHaveAttribute("data-state", "loaded");

      const back = await box(page.getByRole("button", { name: t.back }));
      const position = await box(page.getByTestId("photo-position"));
      const share = await box(page.getByRole("button", { name: t.share }));
      const download = await box(page.getByRole("link", { name: t.download }));
      const photo = await box(page.getByTestId("photo-box"));
      for (const b of [position, share, download]) expect(Math.abs(b.middle - back.middle)).toBeLessThanOrEqual(1);
      expect(back.right).toBeLessThanOrEqual(position.x);
      expect(position.right).toBeLessThanOrEqual(share.x);
      expect(share.right).toBeLessThanOrEqual(download.x);
      expect(download.right).toBeLessThanOrEqual(v.width);
      expect(back.bottom).toBeLessThanOrEqual(photo.y);
      if (v.width < 640) for (const b of [back, share, download]) expect([b.width, b.height]).toEqual([44, 44]);

      const prev = await box(page.getByRole("button", { name: t.prev }));
      const next = await box(page.getByRole("button", { name: t.next }));
      for (const b of [prev, next]) {
        expect(Math.abs(b.middle - photo.middle)).toBeLessThanOrEqual(2);
        expect(b.width).toBeGreaterThanOrEqual(44);
        expect(b.height).toBe(b.width);
      }
      expect(prev.x - photo.x).toBeGreaterThanOrEqual(0);
      expect(prev.x - photo.x).toBeLessThanOrEqual(24);
      expect(photo.right - next.right).toBeGreaterThanOrEqual(0);
      expect(photo.right - next.right).toBeLessThanOrEqual(24);

      const details = await box(page.getByTestId("photo-details"));
      if (v.width >= 1024) {
        expect(details.x).toBeGreaterThanOrEqual(photo.right);
        expect(details.width).toBeLessThanOrEqual(360);
      } else expect(details.y).toBeGreaterThanOrEqual(photo.bottom);
      const more = await box(page.getByRole("button", { name: t.more }));
      expect(more.height).toBeGreaterThanOrEqual(44);
      expect(Math.abs(more.width - details.width)).toBeLessThanOrEqual(1);
      await noPageScroll(page);
    });

    test(`AC-8.83: the same-day strip scrolls by itself around the shown photo (${lang}, ${v.name})`, async ({ page }) => {
      await page.setViewportSize({ width: v.width, height: v.height });
      const thumbs = new Set<string>();
      page.on("request", (r) => {
        if (r.url().includes("/thumb/")) thumbs.add(r.url());
      });
      await stubImages(page);
      await page.goto(`./photo/${BUSY}?lang=${lang}`);
      const strip = page.getByTestId("same-day");
      const links = strip.getByRole("link");
      await expect(links).toHaveCount(12);
      const current = strip.locator('[aria-current="true"]');
      const [stripBox, shown, photo] = [await box(page.getByTestId("same-day-scroller")), await box(current), await box(page.getByTestId("photo-box"))];
      expect(stripBox.y).toBeGreaterThanOrEqual(photo.bottom);
      expect(shown.x).toBeGreaterThanOrEqual(stripBox.x);
      expect(shown.right).toBeLessThanOrEqual(stripBox.right);
      expect([shown.width, shown.height]).toEqual(v.width < 640 ? [64, 48] : [96, 72]);
      expect(await current.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe("solid");
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      await noPageScroll(page);
      await expect(current.locator("img")).toBeVisible();
      if (v.width < 640) {
        // 12 thumbnails of 74 px in about 270 px plus 200 px on each side: not all of them are requested.
        expect(thumbs.size).toBeLessThan(12);
        await page.getByTestId("same-day-scroller").evaluate((el) => {
          el.scrollLeft = el.scrollWidth;
        });
        await expect(links.last().locator("img")).toBeVisible();
      }
      await links.last().click();
      await expect(page).toHaveURL(new RegExp(`/photo/${photoId("busy-day-0")}`));
      await expect(links.last()).toHaveAttribute("aria-current", "true");
    });
  }
}

test("AC-8.82: the side buttons stay put when the photo is swapped in, and Tab goes through the page in order", async ({ page }) => {
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await stubImages(page);
  await page.route("**/large/**", async (route) => {
    await held;
    await route.fallback();
  });
  await page.goto(`./photo/${BUSY}?lang=en`);
  const next = page.getByRole("button", { name: TEXT.en.next });
  await expect(page.getByTestId("photo-box")).toHaveAttribute("data-state", "loading");
  const before = await box(next);
  release();
  await expect(page.getByTestId("photo-box")).toHaveAttribute("data-state", "loaded");
  expect(await box(next)).toEqual(before);

  await page.getByRole("button", { name: TEXT.en.back }).focus();
  const names: string[] = [];
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("Tab");
    names.push(await page.evaluate(() => document.activeElement?.closest('[data-testid="same-day"]') ? "strip" : (document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent ?? "")));
  }
  expect(names[0]).toBe("Share");
  expect(names[1]).toMatch(/^Download original/);
  expect(names.slice(2)).toEqual(["Previous photo", "Next photo", "strip"]);
});
