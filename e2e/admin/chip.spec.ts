// Admin half of AC-12.9: a tag chip of the tag management dialog keeps its rendered height when
// selected (the filters are sidebar entries since W4.93). Starts its own admin server on a temp data dir, with the UI built into its
// own temp directory so it never races the layout spec's build. Run with `npm run e2e` (not in CI).

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { build } from "vite";
import { COMMON_TAGS_FILE, commonTagsDocument } from "@gallery/shared";
import { writeJsonFile } from "@gallery/shared/node";
import { startAdmin } from "../../packages/admin/src/index.ts";
import type { StartedAdmin } from "../../packages/admin/src/index.ts";
import { samplePhotos, writeDataDir } from "../../packages/admin/test/fixtures.ts";
import { guardPlaceholderImages } from "../site/placeholder-guard.ts";

guardPlaceholderImages(test);

const VIEWPORTS = [
  { name: "phone", width: 375, height: 812 },
  { name: "desktop", width: 1280, height: 800 },
] as const;

let root: string;
let admin: StartedAdmin;

test.beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), "admin-e2e-chip-"));
  const distDir = join(root, "dist");
  await build({
    configFile: join(import.meta.dirname, "../../packages/admin/vite.config.ts"),
    logLevel: "warn",
    build: { outDir: distDir, emptyOutDir: true },
  });
  await writeDataDir(join(root, "data"), samplePhotos(40));
  await writeJsonFile(join(root, "data", COMMON_TAGS_FILE), ["sunset", "family", "never used"], commonTagsDocument);
  admin = await startAdmin({ dataDir: join(root, "data"), cacheDir: join(root, ".cache"), distDir });
});

test.afterAll(async () => {
  await admin.server.close();
  rmSync(root, { recursive: true, force: true });
});

for (const lang of ["zh-TW", "en"] as const) {
  for (const v of VIEWPORTS) {
    test(`AC-12.9: an admin tag chip keeps its height when selected (${lang}, ${v.name})`, async ({ page }) => {
      await page.setViewportSize({ width: v.width, height: v.height });
      await page.goto(`${admin.url}/?lang=${lang}`);
      await page.locator('[data-testid="thumb"]').first().waitFor();
      const toggle = page.locator("nav button[aria-expanded]");
      if (await toggle.isVisible()) await toggle.click();
      await page.locator("nav").getByRole("button", { name: lang === "en" ? "Manage" : "管理", exact: true }).click();
      const row = page.getByRole("dialog");
      const chip = row.getByRole("button", { name: /^sunset\s*\d+$/ });
      await chip.waitFor();
      await expect(chip).toHaveAttribute("aria-pressed", "false");
      const before = await chip.boundingBox();
      await chip.click();
      await expect(chip).toHaveAttribute("aria-pressed", "true");
      const after = await chip.boundingBox();
      expect(before).not.toBeNull();
      expect(after).not.toBeNull();
      expect(after?.height).toBe(before?.height);
      // Regression: the chip does not widen either (check icon, bold text), so its row never grows or wraps.
      expect(after?.width).toBeCloseTo(before?.width ?? 0, 1);
      await expect(chip.locator("svg")).toHaveCount(1);
      // The 0-photo chip has the same height as the others.
      const unused = await row.getByRole("button", { name: /^never used\s*0$/ }).boundingBox();
      expect(unused?.height).toBe(before?.height);
    });
  }
}
