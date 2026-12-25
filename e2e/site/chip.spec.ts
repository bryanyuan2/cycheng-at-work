import { expect, test } from "@playwright/test";
import { openWall } from "./helpers.ts";
import { guardPlaceholderImages } from "./placeholder-guard.ts";

guardPlaceholderImages(test);

const VIEWPORTS = [
  // Phones have no chips on the wall since AC-8.74 and AC-8.75; 640 px is the smallest width with them.
  { name: "small tablet", width: 640, height: 900 },
  { name: "desktop", width: 1280, height: 900 },
] as const;

for (const lang of ["zh-TW", "en"] as const) {
  for (const v of VIEWPORTS) {
    test(`AC-12.9: a tag chip keeps its height when selected (${lang}, ${v.name})`, async ({ page }) => {
      await page.setViewportSize({ width: v.width, height: v.height });
      await openWall(page, "", lang);
      const chip = page.getByRole("button", { name: /^sunset/ });
      await chip.waitFor();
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
    });
  }
}
