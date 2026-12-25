import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { openWall, stubImages } from "./helpers.ts";
import { guardPlaceholderImages } from "./placeholder-guard.ts";

guardPlaceholderImages(test);

test("AC-8.7: back from a photo restores the filters and the real scroll position", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openWall(page, "?tag=cat&sort=oldest");
  await expect(page.getByRole("status").filter({ hasText: /photos|張相片/ })).toBeVisible();
  await page.evaluate(() => {
    window.scrollTo(0, 1500);
  });
  await page.waitForFunction(() => Math.abs(window.scrollY - 1500) < 2);
  // Only thumbnails below the wall's pinned rows (AC-8.69) can be clicked where they are.
  const candidates = await page.locator("[data-photo-id] a").evaluateAll((els) =>
    els.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.top > (document.querySelector("[data-testid=sticky-filters]")?.getBoundingClientRect().bottom ?? 0) && r.bottom < window.innerHeight;
    }).length,
  );
  expect(candidates).toBeGreaterThan(0);
  await page.evaluate(() => {
    const a = [...document.querySelectorAll<HTMLAnchorElement>("[data-photo-id] a")].find((el) => {
      const r = el.getBoundingClientRect();
      return r.top > (document.querySelector("[data-testid=sticky-filters]")?.getBoundingClientRect().bottom ?? 0) && r.bottom < window.innerHeight;
    });
    a?.setAttribute("data-e2e-target", "1");
  });
  await page.locator("[data-e2e-target]").click();
  await expect(page).toHaveURL(/\/gallery\/photo\/[0-9a-f]{32}$/);
  await expect(page.getByTestId("photo-details")).toBeVisible();
  await page.getByRole("button", { name: "下一張" }).click();
  await expect(page).toHaveURL(/\/gallery\/photo\/[0-9a-f]{32}$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/gallery\/\?tag=cat&sort=oldest/);
  await page.waitForFunction(() => Math.abs(window.scrollY - 1500) < 2);
  await expect(page.getByRole("button", { name: /^cat/ })).toHaveAttribute("aria-pressed", "true");
});

test("AC-8.9: reloading a photo page served through GitHub Pages' 404.html shows the page", async ({ page, request }) => {
  await stubImages(page);
  const notFound = await (await request.get("404.html")).text();
  // Like GitHub Pages: any unknown path answers 404 with the content of 404.html.
  await page.route(/\/gallery\/photo\//, (route) => route.fulfill({ status: 404, contentType: "text/html", body: notFound }));
  const index = JSON.parse(readFileSync(resolve("e2e/site/.data/index.json"), "utf8")) as { photoYears: Record<string, number> };
  const id = Object.keys(index.photoYears)[0] ?? "";
  await page.goto(`photo/${id}?lang=en`);
  await expect(page.getByTestId("photo-details")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/gallery/photo/${id}\\?lang=en$`));
  await page.reload();
  await expect(page.getByTestId("photo-details")).toBeVisible();
  await expect(page.getByText("Photo not found")).toHaveCount(0);
});

test("AC-12.5: keyboard only: open a photo, previous and next, Escape back to the wall with its filters", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openWall(page, "?tag=street");
  await page.locator("[data-photo-id] a").first().focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/photo\//);
  await expect(page.getByTestId("photo-details")).toBeVisible();
  await expect(page.getByRole("button", { name: "下一張" })).toBeEnabled();
  const first = page.url();
  await expect(page.getByRole("button", { name: "上一張" })).toBeDisabled();
  await page.keyboard.press("ArrowRight");
  await expect(page).not.toHaveURL(first);
  // The new photo has rendered once it has a previous photo.
  await expect(page.getByRole("button", { name: "上一張" })).toBeEnabled();
  await page.keyboard.press("ArrowLeft");
  await expect(page).toHaveURL(first);
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/gallery\/\?tag=street/);
  await expect(page.getByRole("button", { name: /^street/ })).toHaveAttribute("aria-pressed", "true");
});
