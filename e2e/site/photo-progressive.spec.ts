// AC-8.51: the photo box keeps its size when the main image (medium on phones, AC-8.77) replaces the blurred thumb.
import { expect, test, type Page } from "@playwright/test";
import { photoId } from "../../packages/site/test/fixtures.ts";
import { guardPlaceholderImages } from "./placeholder-guard.ts";

guardPlaceholderImages(test);

const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
const VIEWPORTS = [
  { name: "phone", width: 375, height: 812, main: "medium", other: "large" },
  { name: "desktop", width: 1280, height: 900, main: "large", other: "medium" },
] as const;

async function holdMain(page: Page) {
  const requested: string[] = [];
  let release: () => void = () => undefined;
  const gate = new Promise<void>((r) => (release = r));
  await page.route("**/cdn/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    requested.push(path);
    if (!path.includes("/thumb/")) await gate;
    await route.fulfill({ status: 200, contentType: "image/png", body: PIXEL });
  });
  return { requested, release: () => release() };
}

const rect = (page: Page) =>
  page.evaluate(() => {
    const r = document.querySelector('[data-testid="photo-box"]')?.getBoundingClientRect();
    return r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null;
  });

for (const v of VIEWPORTS) {
  test(`AC-8.51 AC-8.77: the box keeps its rect across the swap, ${v.main} image and no ${v.other} request (${v.name})`, async ({ page }) => {
    await page.setViewportSize({ width: v.width, height: v.height });
    const held = await holdMain(page);
    await page.goto(`./photo/${photoId("exif-table")}?lang=en`);
    const box = page.getByTestId("photo-box");
    await expect(box).toHaveAttribute("data-state", "loading");
    const before = await rect(page);
    expect(await box.evaluate((el) => getComputedStyle(el).overflow)).toBe("hidden");
    held.release();
    await expect(box).toHaveAttribute("data-state", "loaded");
    const after = await rect(page);
    expect(before).not.toBeNull();
    expect(after).not.toBeNull();
    if (!before || !after) return;
    for (const k of ["x", "y", "w", "h"] as const) expect(Math.abs(before[k] - after[k])).toBeLessThanOrEqual(1);
    const root = await page.evaluate(() => ({
      s: document.documentElement.scrollWidth,
      c: document.documentElement.clientWidth,
    }));
    expect(root.s).toBeLessThanOrEqual(root.c);
    expect(held.requested.some((p) => p.includes("/thumb/"))).toBe(true);
    expect(held.requested.some((p) => p.includes(`/${v.main}/`))).toBe(true);
    expect(held.requested.some((p) => p.includes(`/${v.other}/`))).toBe(false);
  });
}

test("AC-8.51: the opacity transition is short, and off with reduced motion", async ({ page }) => {
  const read = () =>
    page.getByAltText(/.+/).first().evaluate((el) => {
      const s = getComputedStyle(el);
      return { prop: s.transitionProperty, dur: parseFloat(s.transitionDuration) };
    });
  const held = await holdMain(page);
  held.release();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(`./photo/${photoId("exif-table")}?lang=en`);
  await expect(page.getByTestId("photo-box")).toHaveAttribute("data-state", "loaded");
  const normal = await read();
  expect(normal.dur).toBeGreaterThan(0);
  expect(normal.dur).toBeLessThanOrEqual(0.3);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const reduced = await read();
  expect(reduced.prop === "none" || reduced.dur === 0).toBe(true);
});
