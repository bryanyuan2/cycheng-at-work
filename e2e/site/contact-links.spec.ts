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
  "zh-TW": { group: "我的其他連結", tips: ["LinkedIn", "Portfolio"] },
  en: { group: "Find me elsewhere", tips: ["LinkedIn", "Portfolio"] },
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
    await expect(page.getByRole("banner").getByRole("link")).toHaveCount(1);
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

for (const theme of ["Light", "Dark", "EVA"] as const) {
  test(`AC-8.40: ${theme} theme: the contact links have no fill, border or shadow; the logo and the solid briefcase are LinkedIn blue`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await openWall(page, "", "en");
    await page.getByRole("banner").getByRole("button", { name: "Toggle theme" }).click();
    await page.getByRole("menuitemradio", { name: theme }).click();
    const links = page.getByRole("group", { name: TEXT.en.group }).getByRole("link");
    await expect(links).toHaveCount(2);
    for (const i of [0, 1]) {
      await expect(links.nth(i)).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await expect(links.nth(i)).toHaveCSS("border-top-width", "0px");
      await expect(links.nth(i)).toHaveCSS("box-shadow", "none");
      await expect(links.nth(i).locator("svg > path").first()).toHaveCSS("fill", "rgb(10, 102, 194)");
    }
    // The briefcase stands alone: every shape in it is the blue, with no square or white mark.
    const fills = await links.nth(1).locator("svg > *").evaluateAll((shapes) => shapes.map((el) => getComputedStyle(el).fill));
    expect(new Set(fills)).toEqual(new Set(["rgb(10, 102, 194)"]));
    const [a, b] = [await links.nth(0).locator("svg").boundingBox(), await links.nth(1).locator("svg").boundingBox()];
    expect(b?.width).toBe(a?.width);
    expect(b?.y).toBe(a?.y);
  });
}
