import type { Page } from "@playwright/test";

// 1x1 PNG served for every CDN image, so the specs need no network and no real photos.
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");

export async function stubImages(page: Page): Promise<void> {
  await page.route("**/cdn/**", (route) => route.fulfill({ status: 200, contentType: "image/png", body: PIXEL }));
}

/** Opens the wall in the given language and waits for the first thumbnails. */
export async function openWall(page: Page, query = "", lang: "zh-TW" | "en" = "zh-TW"): Promise<void> {
  await stubImages(page);
  const sep = query ? "&" : "?";
  await page.goto(`./${query}${sep}lang=${lang}`);
  await page.locator("[data-photo-id]").first().waitFor();
}
