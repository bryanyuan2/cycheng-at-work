// Lazy thumbnails (FR-8.1): only thumbnails near the viewport are requested (AC-8.36), and a box
// has its final size and position before its image loads (AC-8.37). 5000 synthetic photos.
import { expect, test, type Page } from "@playwright/test";
import { guardPlaceholderImages } from "./placeholder-guard.ts";

guardPlaceholderImages(test);

const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
const THUMB = /\/cdn\/thumb\/([0-9a-f]{32})\.webp$/;
const VIEWPORT = { width: 1280, height: 800 };
/** The viewport plus one viewport height. */
const RANGE = VIEWPORT.height * 2;
/** Sub-pixel slack for boxes that touch a range edge. */
const EPS = 1;

interface Box {
  id: string;
  top: number;
  bottom: number;
}

/** Records every thumbnail request; `hold` delays the responses until released. */
async function recordThumbs(page: Page, hold = false) {
  const requested: string[] = [];
  let release: () => void = () => undefined;
  const gate = hold ? new Promise<void>((r) => (release = r)) : Promise.resolve();
  await page.route("**/cdn/**", async (route) => {
    const id = THUMB.exec(new URL(route.request().url()).pathname)?.[1];
    if (id) requested.push(id);
    await gate;
    await route.fulfill({ status: 200, contentType: "image/png", body: PIXEL });
  });
  return { requested, release: () => release() };
}

/** Boxes of the mounted photos in photo-area coordinates (0 = top of the photo area). */
function boxes(page: Page): Promise<Box[]> {
  return page.evaluate(() => {
    const area = document.querySelector<HTMLElement>("[data-columns]");
    if (!area) return [];
    const origin = area.getBoundingClientRect().top;
    return [...document.querySelectorAll<HTMLElement>("[data-photo-id]")].map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.dataset.photoId ?? "", top: r.top - origin, bottom: r.bottom - origin };
    });
  });
}

async function settle(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(300);
  await page.waitForLoadState("networkidle");
}

async function scrollAreaTo(page: Page, y: number): Promise<void> {
  await page.evaluate((target) => {
    const area = document.querySelector<HTMLElement>("[data-columns]");
    if (!area) throw new Error("no photo area");
    const areaTop = area.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: areaTop + target, behavior: "instant" });
  }, y);
}

/** Presses "Load more" without scrolling until the photo area is at least `height` px tall. */
async function pressLoadMoreUntil(page: Page, height: number): Promise<void> {
  for (let i = 0; i < 100; i++) {
    const tall = await page.evaluate((h) => (document.querySelector<HTMLElement>("[data-columns]")?.offsetHeight ?? 0) >= h, height);
    if (tall) return;
    await page.evaluate(() => {
      const button = document.querySelector<HTMLButtonElement>('footer[data-testid="load-more"] button');
      if (!button) throw new Error("no Load more button");
      button.click();
    });
  }
  throw new Error(`the photo area never reached ${String(height)} px`);
}

const intersects = (b: Box, from: number, to: number) => b.bottom >= from && b.top <= to;

test("AC-8.36: thumbnails are requested only for photos within the viewport plus one viewport height", async ({ page }) => {
  await page.setViewportSize(VIEWPORT);
  const { requested } = await recordThumbs(page);
  await page.goto("./?lang=en");
  await page.locator("[data-photo-id]").first().waitFor();
  await settle(page);
  // "Load more" (AC-8.72) until the wall is tall enough to scroll through, pressed by a script
  // click so the page does not scroll and no thumbnail further down is requested.
  await pressLoadMoreUntil(page, 9000 + RANGE);
  await settle(page);

  const first = await boxes(page);
  const byId = new Map(first.map((b) => [b.id, b]));
  // Exactly the photos intersecting 0 to 1600 px of the photo area.
  for (const id of requested) {
    const b = byId.get(id);
    expect(b, `requested ${id} is not on the wall`).toBeDefined();
    if (b) expect(intersects(b, -EPS, RANGE + EPS), id).toBe(true);
  }
  const expected = first.filter((b) => intersects(b, EPS, RANGE - EPS)).map((b) => b.id);
  expect(expected.length).toBeGreaterThan(8);
  expect(new Set(requested)).toEqual(new Set([...requested, ...expected]));
  expect(new Set(requested).size).toBe(requested.length);

  // Scroll the photo area to Y and wait: every new request intersects Y to Y + 1600.
  const ranges: [number, number][] = [[0, RANGE]];
  for (const y of [4000, 9000, 2500]) {
    const before = requested.length;
    await scrollAreaTo(page, y);
    await settle(page);
    ranges.push([y, y + RANGE]);
    const now = new Map((await boxes(page)).map((b) => [b.id, b]));
    for (const id of requested.slice(before)) {
      const b = now.get(id);
      expect(b, `requested ${id} is not on the wall`).toBeDefined();
      if (b) expect(intersects(b, y - EPS, y + RANGE + EPS), `${id} at Y=${y}`).toBe(true);
    }
    for (const b of now.values()) if (intersects(b, y + EPS, y + RANGE - EPS)) expect(requested, `${b.id} at Y=${y}`).toContain(b.id);
  }

  // No request for a photo outside every range scrolled through.
  const all = new Map((await boxes(page)).map((b) => [b.id, b]));
  for (const id of requested) {
    const b = all.get(id) ?? byId.get(id);
    if (b) expect(ranges.some(([from, to]) => intersects(b, from - EPS, to + EPS)), id).toBe(true);
  }
});

test("AC-8.37: a photo's box and the page height are final before its image loads", async ({ page }) => {
  await page.setViewportSize(VIEWPORT);
  const { requested, release } = await recordThumbs(page, true);
  await page.goto("./?lang=en");
  await page.locator("[data-photo-id]").first().waitFor();
  await expect.poll(() => requested.length).toBeGreaterThan(8);

  const chosen = requested[Math.floor(requested.length / 2)] ?? "";
  const measure = () =>
    page.evaluate((id) => {
      const el = document.querySelector<HTMLElement>(`[data-photo-id="${id}"]`);
      const img = el?.querySelector("img");
      const r = el?.getBoundingClientRect();
      return {
        box: r ? { x: r.x, y: r.y + window.scrollY, width: r.width, height: r.height } : null,
        imgHeight: img?.getBoundingClientRect().height ?? 0,
        loaded: img ? img.complete && img.naturalWidth > 0 : false,
        page: document.documentElement.scrollHeight,
      };
    }, chosen);

  const before = await measure();
  expect(before.loaded).toBe(false);
  expect(before.box?.height ?? 0).toBeGreaterThan(0);
  release();
  await expect.poll(async () => (await measure()).loaded).toBe(true);
  const after = await measure();
  expect(after.box).toEqual(before.box);
  expect(after.page).toBe(before.page);
  expect(Math.abs(after.imgHeight - (after.box?.height ?? 0))).toBeLessThan(1);
});
