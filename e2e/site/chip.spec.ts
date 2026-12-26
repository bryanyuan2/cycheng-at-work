import { expect, test } from "@playwright/test";
import { openWall } from "./helpers.ts";
import { guardPlaceholderImages } from "./placeholder-guard.ts";

guardPlaceholderImages(test);

const VIEWPORTS = [
  // Phones have no chips on the wall (AC-8.74); below about 700 px the menu may hold every tag.
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1280, height: 900 },
] as const;

for (const lang of ["zh-TW", "en"] as const) {
  for (const v of VIEWPORTS) {
    test(`AC-12.9: a tag chip keeps its height when selected (${lang}, ${v.name})`, async ({ page }) => {
      await page.setViewportSize({ width: v.width, height: v.height });
      await openWall(page, "", lang);
      // The first tag after "All tags": on a tablet only a few fit the line.
      const label = await page.getByTestId("tag-bar").getByRole("button").nth(1).locator("span").first().innerText();
      const chip = page.getByTestId("tag-bar").getByRole("button", { name: new RegExp(`^${label}`) });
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
