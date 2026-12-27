// Browser layout checks of the admin tool (AC-12.4, AC-7.26). Each run starts its own admin server on a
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
  // One photo without an EXIF date so the sidebar has its Unknown year entry.
  const photos = samplePhotos(80).map((p, i) => (i === 0 ? withDerivedYear({ ...p, dateSource: "file" as const }) : p));
  await writeDataDir(join(root, "data"), photos, { travel: ["trip"] }, {});
  // Enough common tags to overflow a phone row, which the sidebar must wrap or cut inside itself.
  const common = ["sunset", "family", "street", "night", "food", "sea", "a rather long common tag name", "never used yet"];
  await writeJsonFile(join(root, "data", COMMON_TAGS_FILE), common, commonTagsDocument);
  admin = await startAdmin({ dataDir: join(root, "data"), cacheDir: join(root, ".cache") });
});

test.afterAll(async () => {
  await admin.server.close();
  rmSync(root, { recursive: true, force: true });
});

/** The tool opens on Unfiled (AC-7.21); this shows every photo, opening the folded sidebar when there is one. */
async function showAllPhotos(page: Page, lang: string) {
  await page.locator('[data-testid="thumb"]').first().waitFor();
  const toggle = page.locator("nav button[aria-expanded]");
  const folded = await toggle.isVisible();
  if (folded) await toggle.click();
  await page.locator("nav").getByRole("button", { name: lang === "en" ? /^All photos/ : /^全部相片/ }).click();
  if (folded) await toggle.click();
}

async function expectNoHorizontalOverflow(page: Page, width: number) {
  const sizes = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    inner: window.innerWidth,
  }));
  expect(sizes.doc).toBeLessThanOrEqual(sizes.inner);
  expect(sizes.body).toBeLessThanOrEqual(sizes.inner);
  for (const selector of ['[role="grid"]', "aside", "nav", '[role="toolbar"]', 'main [role="group"]', "h1"]) {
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
        await showAllPhotos(page, lang);
        const thumbs = page.locator('[data-testid="thumb"]');
        await expect(thumbs.first()).toBeVisible();
        await expectNoHorizontalOverflow(page, vp.width);

        // Filing status (AC-7.24): the progress count fits the header on one line, and the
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

        // Day headings (AC-7.25): the thumbnails of a row share one line, under its headings.
        const rowTops = await page.locator('[role="row"]').evaluateAll((rows) =>
          rows.map((row) => ({
            cells: [...row.querySelectorAll('[role="gridcell"]')].map((el) => el.getBoundingClientRect().top),
            headings: [...row.querySelectorAll("[data-day]")].map((el) => el.getBoundingClientRect().bottom),
          })),
        );
        expect(rowTops.some((r) => r.headings.length > 1)).toBe(true);
        for (const { cells, headings } of rowTops) {
          expect(Math.max(...cells) - Math.min(...cells)).toBeLessThan(1);
          for (const bottom of headings) expect(Math.min(...cells)).toBeGreaterThanOrEqual(bottom - 0.5);
        }

        // Single edit panel.
        await thumbs.first().locator("button").first().click();
        await expect(page.locator("aside input").first()).toBeVisible();
        // The longest save label and every folded row open.
        await page.locator("aside [aria-pressed=false]").first().click();
        await page.locator("aside details").evaluateAll((rows) => {
          for (const row of rows as HTMLDetailsElement[]) row.open = true;
        });
        await expectNoHorizontalOverflow(page, vp.width);
        await expectDeleteFullWidth(page);

        // Batch edit panel with tag counts.
        await page.locator('main [role="group"] button').filter({ hasText: /80/ }).click();
        await expect(page.locator('aside [aria-pressed]').first()).toBeVisible();
        await page.locator("aside [aria-pressed=false]").first().click();
        await page.locator("aside details").evaluateAll((rows) => {
          for (const row of rows as HTMLDetailsElement[]) row.open = true;
        });
        await expectNoHorizontalOverflow(page, vp.width);
        await expectDeleteFullWidth(page);

        // The save dialog, with its full diff open.
        await page.locator('[role="toolbar"] button').last().click();
        const dialog = page.getByRole("dialog");
        await expect(dialog.locator("[data-summary]").first()).toBeVisible();
        await dialog.locator("summary").click();
        const dialogBox = await dialog.boundingBox();
        expect(dialogBox).not.toBeNull();
        if (dialogBox) {
          expect(dialogBox.x).toBeGreaterThanOrEqual(0);
          expect(dialogBox.x + dialogBox.width).toBeLessThanOrEqual(vp.width + 0.5);
          expect(dialogBox.y).toBeGreaterThanOrEqual(0);
          expect(dialogBox.y + dialogBox.height).toBeLessThanOrEqual(vp.height + 0.5);
        }
        expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
        await page.keyboard.press("Escape");

        // The wall stays virtual: far fewer cells than photos.
        expect(await thumbs.count()).toBeLessThan(80);
        expect(await thumbs.count()).toBeGreaterThan(0);
      });
    }
  }
}

/** The panel's last button (delete) fills the width of the folded rows above it. */
async function expectDeleteFullWidth(page: Page) {
  const remove = await page.locator("aside button").last().boundingBox();
  const row = await page.locator("aside details").last().boundingBox();
  expect(remove && row && Math.abs(remove.width - row.width)).toBeLessThan(1);
}

for (const lang of ["zh-TW", "en"] as const) {
  for (const vp of VIEWPORTS) {
    test(`AC-7.26: the sidebar is folded behind a button below 1024 px and always in view at desktop width (${vp.name}, ${lang})`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(`${admin.url}/?lang=${lang}`);
      await page.locator('[data-testid="thumb"]').first().waitFor();
      const sidebar = page.locator("nav");
      const unfiled = sidebar.getByRole("button", { name: lang === "en" ? /^Unfiled/ : /^未歸檔/ });
      const toggle = sidebar.locator("button[aria-expanded]");
      if (vp.width < 1024) {
        await expect(unfiled).toBeHidden();
        await expect(toggle).toHaveText(lang === "en" ? "Showing: Unfiled" : "顯示：未歸檔");
        await toggle.click();
        await unfiled.click();
        await expect(toggle).toHaveText(lang === "en" ? "Showing: All photos" : "顯示：全部相片");
        await expectNoHorizontalOverflow(page, vp.width);
      } else {
        await expect(toggle).toBeHidden();
        const entries = sidebar.getByRole("group").filter({ has: page.locator("ul") }).locator("ul button");
        // To do (Unfiled, Unknown year) and Photos (All, Filed, Hidden) come first.
        for (let i = 0; i < 5; i++) await expect(entries.nth(i)).toBeInViewport({ ratio: 1 });
      }
    });
  }
}
