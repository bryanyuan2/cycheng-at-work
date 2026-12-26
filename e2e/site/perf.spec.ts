import { expect, test } from "@playwright/test";
import { openWall } from "./helpers.ts";
import { guardPlaceholderImages } from "./placeholder-guard.ts";

guardPlaceholderImages(test);

// AC-8.2 (browser half): 5000 photos, 20 consecutive filter changes, p95 screen update under 200 ms.
// Measured with the Performance API on the owner's machine; not asserted in CI.
test("AC-8.2: p95 screen update over 20 filter changes on 5000 photos is under 200 ms", async ({ page }) => {
  test.skip(Boolean(process.env.CI), "timing is only asserted on the owner's machine");
  await page.setViewportSize({ width: 1280, height: 900 });
  // Load every year once (a tag filter loads all of them), then time only the filter changes.
  await openWall(page, "?tag=cat");
  await expect(page.getByRole("status").filter({ hasText: /張相片/ })).toBeVisible();
  const tags = ["street", "sunset", "cat", "night", "travel", "台北", "東京", "food"];
  const times = await page.evaluate(async (names) => {
    const out: number[] = [];
    const chip = (name: string) =>
      [...document.querySelectorAll<HTMLButtonElement>('[role="toolbar"] button')].find((b) => b.textContent.startsWith(name));
    for (let i = 0; i < 20; i++) {
      const name = names[i % names.length] ?? "cat";
      const btn = chip(name) ?? chip("全部標籤");
      const t0 = performance.now();
      btn?.click();
      // The update is painted by the next frame after React commits.
      await new Promise<void>((r) => {
        requestAnimationFrame(() => {
          setTimeout(r, 0);
        });
      });
      out.push(performance.now() - t0);
    }
    return out;
  }, tags);
  times.sort((a, b) => a - b);
  const p95 = times[Math.ceil(times.length * 0.95) - 1] ?? Infinity;
  console.log(`AC-8.2 p95 filter update: ${p95.toFixed(1)} ms (5000 photos, 20 changes)`);
  expect(p95).toBeLessThan(200);
});
