// AC-8.40: the header's contact buttons show on desktop only; there they show a tooltip on hover,
// with the photo calendar day tooltip's colors, below the button and inside the viewport.
import { expect, test } from "@playwright/test";
import { openWall } from "./helpers.ts";
import { guardPlaceholderImages } from "./placeholder-guard.ts";

guardPlaceholderImages(test);

const WIDTHS = [
  { name: "desktop", width: 1280, height: 900 },
  { name: "small desktop", width: 1024, height: 768 },
] as const;

const TEXT = {
  "zh-TW": { group: "我的其他連結", tips: ["LinkedIn", "個人頁面"] },
  en: { group: "Find me elsewhere", tips: ["LinkedIn", "Personal site"] },
} as const;

for (const w of WIDTHS) {
  for (const lang of ["zh-TW", "en"] as const) {
    test(`AC-8.40: ${w.name} width, ${lang}: hovering a contact button shows its tooltip below it in the calendar tooltip's colors`, async ({ page }) => {
      await page.setViewportSize({ width: w.width, height: w.height });
      await openWall(page, "", lang);
      const group = page.getByRole("group", { name: TEXT[lang].group });
      const links = group.getByRole("link");
      const tips = group.getByTestId("contact-tip");
      await expect(tips).toHaveCount(2);
      for (const i of [0, 1]) {
        await expect(tips.nth(i)).toBeHidden();
        await links.nth(i).hover();
        await expect(tips.nth(i)).toBeVisible();
        await expect(tips.nth(i)).toHaveText(TEXT[lang].tips[i] ?? "");
        const look = await tips.nth(i).evaluate((tip) => {
          const s = getComputedStyle(tip);
          const probe = document.createElement("div");
          probe.style.background = "var(--tooltip-background)";
          probe.style.color = "var(--tooltip-foreground)";
          document.body.appendChild(probe);
          const want = getComputedStyle(probe);
          const out = { bg: s.backgroundColor, fg: s.color, wantBg: want.backgroundColor, wantFg: want.color };
          probe.remove();
          return out;
        });
        expect(look.bg).toBe(look.wantBg);
        expect(look.fg).toBe(look.wantFg);
        const link = await links.nth(i).boundingBox();
        await expect.poll(async () => (await tips.nth(i).boundingBox())?.y ?? 0).toBeGreaterThanOrEqual((link?.y ?? 0) + (link?.height ?? 0));
        const tip = await tips.nth(i).boundingBox();
        expect(tip?.x ?? -1).toBeGreaterThanOrEqual(0);
        expect((tip?.x ?? 0) + (tip?.width ?? 0)).toBeLessThanOrEqual(w.width);
        // Exclusive (2026-12-25): the other button's tooltip is hidden while this one shows.
        await expect(tips.nth(1 - i)).toBeHidden();
        await page.mouse.move(0, w.height - 1);
        await expect(tips.nth(i)).toBeHidden();
      }
    });
  }
}

for (const w of [
  { name: "phone", width: 375, height: 812 },
  { name: "tablet", width: 1023, height: 1024 },
]) {
  test(`AC-8.40: ${w.name} width: the contact links are not shown`, async ({ page }) => {
    await page.setViewportSize({ width: w.width, height: w.height });
    await openWall(page, "", "en");
    await expect(page.getByTestId("contact-links")).toBeHidden();
    // The app name and the statistics link (AC-17.9) are left.
    await expect(page.getByRole("banner").getByRole("link")).toHaveCount(2);
  });
}

test("AC-8.40: after clicking one contact button, hovering the other shows only the other's tooltip", async ({ page, context }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openWall(page, "", "en");
  const group = page.getByRole("group", { name: TEXT.en.group });
  const links = group.getByRole("link");
  const tips = group.getByTestId("contact-tip");
  const popup = context.waitForEvent("page");
  await links.nth(0).click();
  await (await popup).close();
  await links.nth(1).hover();
  await expect(tips.nth(1)).toBeVisible();
  await expect(tips.nth(0)).toBeHidden();
});

test("AC-8.40: in the EVA theme the contact buttons are the calendar toggle's neon green", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openWall(page, "", "en");
  await page.getByRole("banner").getByRole("button", { name: "Toggle theme" }).click();
  await page.getByRole("menuitemradio", { name: "EVA" }).click();
  await expect(page.locator("html")).toHaveClass(/\beva\b/);
  const links = page.getByRole("group", { name: TEXT.en.group }).getByRole("link");
  await expect(links).toHaveCount(2);
  for (const i of [0, 1]) {
    await expect(links.nth(i)).toHaveCSS("background-color", "rgb(139, 240, 60)");
    await expect(links.nth(i)).toHaveCSS("color", "rgb(18, 15, 28)");
  }
});
