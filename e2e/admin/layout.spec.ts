// Browser layout checks of the admin tool (AC-12.4). Each run starts its own admin server on a
// temp data dir; no webServer entry. Run with `npm run e2e` (not in CI).

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { build } from "vite";
import { COMMON_TAGS_FILE, commonTagsDocument, withDerivedYear } from "@gallery/shared";
import { writeJsonFile } from "@gallery/shared/node";
import { startAdmin } from "../../packages/admin/src/index.ts";
import type { StartedAdmin } from "../../packages/admin/src/index.ts";
import { samplePhotos, writeDataDir } from "../../packages/admin/test/fixtures.ts";
import { guardPlaceholderImages } from "../site/placeholder-guard.ts";

guardPlaceholderImages(test);

const VIEWPORTS = [
  { name: "phone", width: 375, height: 812 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1280, height: 800 },
];

let root: string;
let admin: StartedAdmin;

test.beforeAll(async () => {
  // Always build the current UI so the check never runs against a stale dist/.
  await build({ configFile: join(import.meta.dirname, "../../packages/admin/vite.config.ts"), logLevel: "warn" });
  root = mkdtempSync(join(tmpdir(), "admin-e2e-"));
  // No creatorName: the reminder banner is part of the layout under test.
  // One photo without an EXIF date so the Unknown year chip shows in the year row.
  const photos = samplePhotos(80).map((p, i) => (i === 0 ? withDerivedYear({ ...p, dateSource: "file" as const }) : p));
  await writeDataDir(join(root, "data"), photos, { travel: ["trip"] }, {});
  // Enough common tags to overflow a phone row, which must scroll inside itself.
  const common = ["sunset", "family", "street", "night", "food", "sea", "a rather long common tag name", "never used yet"];
  await writeJsonFile(join(root, "data", COMMON_TAGS_FILE), common, commonTagsDocument);
  admin = await startAdmin({ dataDir: join(root, "data"), cacheDir: join(root, ".cache") });
});

test.afterAll(async () => {
  await admin.server.close();
  rmSync(root, { recursive: true, force: true });
});

async function expectNoHorizontalOverflow(page: Page, width: number) {
  const sizes = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    inner: window.innerWidth,
  }));
  expect(sizes.doc).toBeLessThanOrEqual(sizes.inner);
  expect(sizes.body).toBeLessThanOrEqual(sizes.inner);
  // The year row is a toolbar of its own (its name differs per language), found by its All years chip.
  const yearRow = page.locator('[data-year-row]');
  await expect(yearRow).toBeVisible();
  const yearBox = await yearRow.boundingBox();
  expect(yearBox).not.toBeNull();
  if (yearBox) {
    expect(yearBox.x).toBeGreaterThanOrEqual(0);
    expect(yearBox.x + yearBox.width).toBeLessThanOrEqual(width + 0.5);
  }
  for (const selector of ['[role="grid"]', "aside", '[role="toolbar"]', '[role="toolbar"]:has(input)', '[role="group"]']) {
    const box = await page.locator(selector).first().boundingBox();
    expect(box, selector).not.toBeNull();
    if (box) {
      expect(box.x, selector).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, selector).toBeLessThanOrEqual(width + 0.5);
    }
  }
}

for (const theme of ["light", "dark"] as const) {
  for (const lang of ["zh-TW", "en"]) {
    for (const vp of VIEWPORTS) {
      test(`AC-12.4: thumbnail wall and edit panels fit at ${vp.name} width (${vp.width}px, ${lang}, ${theme})`, async ({ page }) => {
        await page.addInitScript((value) => {
          window.localStorage.setItem("gallery.theme", value);
        }, theme);
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto(`${admin.url}/?lang=${lang}`);
        expect(await page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(theme === "dark");
        const thumbs = page.locator('[data-testid="thumb"]');
        await expect(thumbs.first()).toBeVisible();
        await expectNoHorizontalOverflow(page, vp.width);

        // Filing status (AC-7.24): the progress count fits the toolbar row on one line, and the
        // Unfiled badge stays inside its thumbnail.
        const progress = page.locator("[data-filing-progress]");
        await expect(progress).toBeVisible();
        const progressBox = await progress.boundingBox();
        expect(progressBox).not.toBeNull();
        if (progressBox) {
          expect(progressBox.x).toBeGreaterThanOrEqual(0);
          expect(progressBox.x + progressBox.width).toBeLessThanOrEqual(vp.width + 0.5);
          expect(progressBox.height).toBeLessThan(32);
        }
        const badged = thumbs.filter({ has: page.locator("[data-unfiled-badge]") }).first();
        await expect(badged).toBeVisible();
        const cellBox = await badged.boundingBox();
        const badgeBox = await badged.locator("[data-unfiled-badge]").boundingBox();
        expect(cellBox).not.toBeNull();
        expect(badgeBox).not.toBeNull();
        if (cellBox && badgeBox) {
          expect(badgeBox.x).toBeGreaterThanOrEqual(cellBox.x);
          expect(badgeBox.y).toBeGreaterThanOrEqual(cellBox.y);
          expect(badgeBox.x + badgeBox.width).toBeLessThanOrEqual(cellBox.x + cellBox.width + 0.5);
          expect(badgeBox.y + badgeBox.height).toBeLessThanOrEqual(cellBox.y + cellBox.height + 0.5);
        }

        // Single edit panel.
        await thumbs.first().locator("button").click();
        await expect(page.locator("aside input").first()).toBeVisible();
        await expectNoHorizontalOverflow(page, vp.width);

        // Batch edit panel with tag counts.
        await page.locator('[role="group"] button').filter({ hasText: /80/ }).click();
        await expect(page.locator('aside [aria-pressed]').first()).toBeVisible();
        await expectNoHorizontalOverflow(page, vp.width);

        // The wall stays virtual: far fewer cells than photos.
        expect(await thumbs.count()).toBeLessThan(80);
        expect(await thumbs.count()).toBeGreaterThan(0);
      });
    }
  }
}
