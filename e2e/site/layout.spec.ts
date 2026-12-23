import { expect, test, type Page } from "@playwright/test";
import { openWall } from "./helpers.ts";
import { guardPlaceholderImages } from "./placeholder-guard.ts";

guardPlaceholderImages(test);

const WIDTHS = [
  { name: "phone", width: 375, height: 812, columns: 2 },
  { name: "tablet", width: 768, height: 1024, columns: 3 },
  { name: "desktop", width: 1280, height: 900, columns: 4 },
] as const;

async function noHorizontalScroll(page: Page): Promise<void> {
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(scroll).toBeLessThanOrEqual(client);
}

async function columnCount(page: Page): Promise<number> {
  return page.evaluate(() => new Set([...document.querySelectorAll<HTMLElement>("[data-photo-id]")].map((el) => el.dataset.column)).size);
}

for (const w of WIDTHS) {
  test(`AC-8.19: ${w.name} width shows ${w.columns} columns of uncropped thumbnails`, async ({ page }) => {
    await page.setViewportSize({ width: w.width, height: w.height });
    await openWall(page);
    expect(await columnCount(page)).toBe(w.columns);
    // Thumbnails keep their aspect ratio (AC-8.18): rendered height / width equals the reserved ratio.
    const ratios = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLImageElement>("[data-photo-id] img")].slice(0, 12).map((img) => {
        const r = img.getBoundingClientRect();
        return { rendered: r.height / r.width, reserved: Number(img.getAttribute("height")) / Number(img.getAttribute("width")) };
      }),
    );
    for (const r of ratios) expect(Math.abs(r.rendered - r.reserved)).toBeLessThan(0.02);
  });

  test(`AC-12.4: ${w.name} width: the thumbnail wall does not break and has no horizontal scrollbar`, async ({ page }) => {
    await page.setViewportSize({ width: w.width, height: w.height });
    for (const [lang, theme] of [["zh-TW", "light"], ["en", "light"], ["en", "dark"]] as const) {
      await page.addInitScript((value) => {
        window.localStorage.setItem("gallery.theme", value);
      }, theme);
      await openWall(page, "?tag=cat", lang);
      await noHorizontalScroll(page);
      // Every thumbnail lies inside the photo area.
      const area = await page.getByRole("region", { name: lang === "en" ? "Photos" : "相片" }).boundingBox();
      const outside = await page.evaluate((box) => {
        if (!box) return -1;
        return [...document.querySelectorAll<HTMLElement>("[data-photo-id]")].filter((el) => {
          const r = el.getBoundingClientRect();
          return r.left < box.x - 1 || r.right > box.x + box.width + 1;
        }).length;
      }, area);
      expect(outside).toBe(0);
    }
  });

  test(`AC-8.14 AC-8.13: ${w.name} width keeps the sort menu at the right of the tag bar row`, async ({ page }) => {
    await page.setViewportSize({ width: w.width, height: w.height });
    await openWall(page, "?tag=cat&tag=street", "en");
    const header = await page.getByRole("banner").boundingBox();
    const toolbar = await page.getByRole("toolbar", { name: "Filter by tag" }).boundingBox();
    const sort = await page.getByRole("button", { name: "Sort by" }).boundingBox();
    const area = await page.getByRole("region", { name: "Photos" }).boundingBox();
    if (!header || !toolbar || !sort || !area) throw new Error("layout element missing");
    // Stacked: header, then the tag bar row, then the photo area.
    expect(toolbar.y).toBeGreaterThanOrEqual(header.y + header.height - 1);
    expect(area.y).toBeGreaterThanOrEqual(toolbar.y + toolbar.height - 1);
    // Same row as the tags, right of them, inside the viewport, aligned with the photo area's right edge.
    expect(sort.y + sort.height / 2).toBeGreaterThan(toolbar.y);
    expect(sort.y + sort.height / 2).toBeLessThan(toolbar.y + toolbar.height);
    expect(sort.x).toBeGreaterThanOrEqual(toolbar.x + toolbar.width);
    expect(sort.x + sort.width).toBeLessThanOrEqual(w.width);
    expect(Math.abs(sort.x + sort.width - (area.x + area.width))).toBeLessThan(20);
  });
}

test("AC-13.9: in English at 375 px the tag bar, sort menu and buttons are not cut off", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openWall(page, "?tag=sunset", "en");
  await noHorizontalScroll(page);
  const toolbar = page.getByRole("toolbar", { name: "Filter by tag" });
  // Buttons outside the scrollable strips (the tag bar and, since W4.6, the year row) are fully on screen and their text is not clipped.
  const clipped = await page.evaluate(() => {
    const strips = [...document.querySelectorAll('[role="toolbar"]')];
    return [...document.querySelectorAll<HTMLElement>("button")]
      .filter((b) => !strips.some((s) => s.contains(b)) && b.offsetParent !== null)
      .filter((b) => {
        const r = b.getBoundingClientRect();
        return r.left < 0 || r.right > window.innerWidth || b.scrollWidth > b.clientWidth + 1 || r.height > 48;
      })
      .map((b) => b.getAttribute("aria-label") ?? b.textContent);
  });
  expect(clipped).toEqual([]);
  // The tag strip scrolls instead of wrapping: one row, chips keep their text on one line.
  const box = await toolbar.boundingBox();
  expect(box?.height ?? 0).toBeLessThan(60);
  const wrapped = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[role="toolbar"] button')].filter((b) => b.getBoundingClientRect().height > 40).length,
  );
  expect(wrapped).toBe(0);
  // The selected chip is reachable by scrolling the strip.
  await page.getByRole("button", { name: /^sunset/ }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: /^sunset/ })).toBeInViewport();
});

for (const w of WIDTHS) {
  test(`AC-13.9 AC-8.41: ${w.name} width: the app name header and the Back to gallery button fit in both languages`, async ({ page }) => {
    await page.setViewportSize({ width: w.width, height: w.height });
    for (const lang of ["zh-TW", "en"] as const) {
      await openWall(page, "", lang);
      const banner = page.getByRole("banner");
      const name = banner.getByRole("link");
      await expect(name).toHaveCount(1);
      await expect(name).toHaveText(lang === "en" ? "cycheng-at-work" : "cycheng-at-work 工作相片記錄");
      await expect(page).toHaveTitle(lang === "en" ? "cycheng-at-work" : "cycheng-at-work 工作相片記錄");
      // The header stays one row: the name and both menus are on screen and not clipped.
      const header = await banner.boundingBox();
      expect(header?.height ?? 0).toBeLessThan(80);
      const headerClipped = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("header a, header button")]
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return r.left < 0 || r.right > window.innerWidth || el.scrollWidth > el.clientWidth + 1;
          })
          .map((el) => el.getAttribute("aria-label") ?? el.textContent),
      );
      expect(headerClipped).toEqual([]);
      await noHorizontalScroll(page);

      await page.locator("[data-photo-id] a").first().click();
      await expect(page.getByTestId("photo-details")).toBeVisible();
      const back = page.getByRole("button", { name: lang === "en" ? "Back to gallery" : "回主頁" });
      await expect(back).toBeVisible();
      const fits = await back.evaluate((b) => {
        const r = b.getBoundingClientRect();
        return r.left >= 0 && r.right <= window.innerWidth && b.scrollWidth <= b.clientWidth + 1 && r.height <= 48;
      });
      expect(fits).toBe(true);
      await noHorizontalScroll(page);
    }
  });
}
