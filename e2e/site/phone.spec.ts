// The phone layout of W4.96: header and menu (AC-8.84), captions (AC-8.85), the photo page's toolbar as header (AC-8.86).
import { expect, test, type Page } from "@playwright/test";
import { photoId } from "../../packages/site/test/fixtures.ts";
import { openWall, stubImages } from "./helpers.ts";
import { guardPlaceholderImages } from "./placeholder-guard.ts";

guardPlaceholderImages(test);

const LANGS = ["zh-TW", "en"] as const;
const MENU = { "zh-TW": "選單", en: "Menu" } as const;

async function noPageScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

async function menuInside(page: Page, width: number, height: number) {
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  const b = await menu.boundingBox();
  if (!b) throw new Error("menu missing");
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.y).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(width);
  expect(b.y + b.height).toBeLessThanOrEqual(height);
}

for (const lang of LANGS) {
  test(`AC-8.84: ${lang}: a 56 px header with one menu that opens inside the viewport`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openWall(page, "", lang);
    const banner = page.getByRole("banner");
    expect((await banner.boundingBox())?.height).toBe(56);
    expect((await page.locator("[data-photo-id]").first().boundingBox())?.y).toBeLessThanOrEqual(130);
    const button = banner.getByRole("button", { name: MENU[lang] });
    const b = await button.boundingBox();
    expect(b?.width).toBeGreaterThanOrEqual(44);
    expect(b?.height).toBeGreaterThanOrEqual(44);
    await button.click();
    await menuInside(page, 375, 812);
    await noPageScroll(page);
    await page.keyboard.press("Escape");

    // A phone on its side in a short window: the menu scrolls inside itself down to its last link.
    await page.setViewportSize({ width: 600, height: 340 });
    await button.click();
    await menuInside(page, 600, 340);
    const last = page.getByRole("menuitem").last();
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ ratio: 1 });
  });

  test(`AC-8.85: ${lang}: every photo has its caption under it, clear of the next photo`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openWall(page, "", lang);
    const items = await page.locator("[data-photo-id]").evaluateAll((els) =>
      els.map((el) => {
        const caption = el.querySelector('[data-testid="photo-caption"]')!.getBoundingClientRect();
        return { top: el.getBoundingClientRect().top, image: el.querySelector("a")!.getBoundingClientRect().bottom, from: caption.top, to: caption.bottom };
      }),
    );
    expect(items.length).toBeGreaterThan(1);
    items.forEach((item, i) => {
      expect(item.from).toBeGreaterThanOrEqual(item.image - 0.5);
      const next = items[i + 1];
      if (next) expect(item.to).toBeLessThan(next.top);
    });
    await page.setViewportSize({ width: 768, height: 1024 });
    await expect(page.getByTestId("photo-caption")).toHaveCount(0);
  });

  for (const width of [375, 320]) {
    test(`AC-8.86: ${lang}, ${String(width)} px: the photo page's toolbar is the header`, async ({ page }) => {
      await page.setViewportSize({ width, height: 812 });
      await stubImages(page);
      await page.goto(`./photo/${photoId("busy-day-5")}?lang=${lang}`);
      await expect(page.getByTestId("photo-details")).toBeVisible();
      await expect(page.getByRole("banner")).toBeHidden();
      const menu = page.getByRole("button", { name: MENU[lang] });
      const back = page.getByRole("button", { name: lang === "en" ? "Back to gallery" : "回主頁" });
      const [m, b, photo] = [await menu.boundingBox(), await back.boundingBox(), await page.getByTestId("photo-box").boundingBox()];
      if (!m || !b || !photo) throw new Error("layout element missing");
      expect(photo.y).toBe(56);
      for (const x of [m, b]) expect(x.y + x.height / 2).toBe(28);
      expect(m.x + m.width).toBeLessThanOrEqual(width);
      await noPageScroll(page);
      await menu.click();
      await menuInside(page, width, 812);
      await page.keyboard.press("Escape");

      // The app header is there on the page without a photo, and above the toolbar from 640 px up.
      await page.setViewportSize({ width: 640, height: 900 });
      await expect(page.getByRole("banner")).toBeVisible();
      await expect(menu).toHaveCount(0);
      await page.setViewportSize({ width, height: 812 });
      await page.goto(`./photo/nope?lang=${lang}`);
      await expect(page.getByTestId("pixel-camera")).toBeVisible();
      await expect(page.getByRole("banner")).toBeVisible();
      await noPageScroll(page);
    });
  }
}

test("AC-8.74: a finger that starts a swipe on the other-tags menu does not open it, a tap does", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await openWall(page, "?year=2022", "en");
  const others = page.getByTestId("tag-bar").getByRole("button", { name: /^\d+ other tags$/ });
  await others.scrollIntoViewIfNeeded();
  const b = await others.boundingBox();
  if (!b) throw new Error("menu button missing");
  const scrolled = () => page.getByTestId("tag-bar").evaluate((el) => el.scrollLeft);
  const before = await scrolled();
  const [x, y] = [b.x + 20, b.y + b.height / 2];
  const touch = await context.newCDPSession(page);
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  for (let i = 1; i <= 8; i++) await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + i * 12, y }] });
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(scrolled).toBeLessThan(before);
  await expect(page.getByRole("menu")).toHaveCount(0);

  await others.scrollIntoViewIfNeeded();
  await others.tap();
  await expect(page.getByRole("menu")).toBeVisible();
  await context.close();
});
