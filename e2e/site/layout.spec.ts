import { expect, test, type Page } from "@playwright/test";
import { openWall } from "./helpers.ts";
import { guardPlaceholderImages } from "./placeholder-guard.ts";

guardPlaceholderImages(test);

const WIDTHS = [
  { name: "phone", width: 375, height: 812, columns: 2 },
  { name: "tablet", width: 768, height: 1024, columns: 3 },
  { name: "desktop", width: 1280, height: 900, columns: 4 },
] as const;

async function noHorizontalScroll(page: Page): Promise<void> {
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(scroll).toBeLessThanOrEqual(client);
}

async function columnCount(page: Page): Promise<number> {
  return page.evaluate(() => new Set([...document.querySelectorAll<HTMLElement>("[data-photo-id]")].map((el) => el.dataset.column)).size);
}

for (const w of WIDTHS) {
  test(`AC-8.19: ${w.name} width shows ${w.columns} columns of uncropped thumbnails`, async ({ page }) => {
    await page.setViewportSize({ width: w.width, height: w.height });
    await openWall(page);
    expect(await columnCount(page)).toBe(w.columns);
    // Thumbnails keep their aspect ratio (AC-8.18): rendered height / width equals the reserved ratio.
    const ratios = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLImageElement>("[data-photo-id] img")].slice(0, 12).map((img) => {
        const r = img.getBoundingClientRect();
        return { rendered: r.height / r.width, reserved: Number(img.getAttribute("height")) / Number(img.getAttribute("width")) };
      }),
    );
    for (const r of ratios) expect(Math.abs(r.rendered - r.reserved)).toBeLessThan(0.02);
  });

  test(`AC-12.4: ${w.name} width: the thumbnail wall does not break and has no horizontal scrollbar`, async ({ page }) => {
    await page.setViewportSize({ width: w.width, height: w.height });
    for (const [lang, theme] of [["zh-TW", "light"], ["en", "light"], ["en", "dark"]] as const) {
      await page.addInitScript((value) => {
        window.localStorage.setItem("gallery.theme", value);
      }, theme);
      await openWall(page, "?tag=cat", lang);
      await noHorizontalScroll(page);
      // Every thumbnail lies inside the photo area.
      const area = await page.getByRole("region", { name: lang === "en" ? "Photos" : "相片" }).boundingBox();
      const outside = await page.evaluate((box) => {
        if (!box) return -1;
        return [...document.querySelectorAll<HTMLElement>("[data-photo-id]")].filter((el) => {
          const r = el.getBoundingClientRect();
          return r.left < box.x - 1 || r.right > box.x + box.width + 1;
        }).length;
      }, area);
      expect(outside).toBe(0);
    }
  });

  test(`AC-8.14 AC-8.13: ${w.name} width: sort, language and theme sit in the header; "More" closes the tag bar row`, async ({ page }) => {
    await page.setViewportSize({ width: w.width, height: w.height });
    // "festival" is not featured, so choosing it adds its chip to the row (one tag at a time, AC-8.15).
    await openWall(page, "?tag=festival", "en");
    const banner = page.getByRole("banner");
    const header = await banner.boundingBox();
    const toolbar = await page.getByRole("toolbar", { name: "Filter by tag" }).boundingBox();
    const area = await page.getByRole("region", { name: "Photos" }).boundingBox();
    if (!header || !toolbar || !area) throw new Error("layout element missing");
    // Stacked: header, then the tag bar row, then the photo area.
    expect(toolbar.y).toBeGreaterThanOrEqual(header.y + header.height - 1);
    expect(area.y).toBeGreaterThanOrEqual(toolbar.y + toolbar.height - 1);
    // Header menus, left to right: sort, language, theme; all inside the viewport.
    const menus = await banner.getByRole("button").evaluateAll((els) =>
      els.map((el) => ({ label: el.getAttribute("aria-label"), ...el.getBoundingClientRect().toJSON() as DOMRect })),
    );
    expect(menus.map((m) => m.label)).toEqual(["Sort by", "Language", "Toggle theme"]);
    for (let i = 1; i < menus.length; i++) expect(menus[i]!.left).toBeGreaterThanOrEqual(menus[i - 1]!.right);
    for (const m of menus) {
      expect(m.left).toBeGreaterThanOrEqual(0);
      expect(m.right).toBeLessThanOrEqual(w.width);
    }
    await expect(page.getByRole("main").getByRole("button", { name: "Sort by" })).toHaveCount(0);
    // "More" is the toolbar's last item, outside the chips' strip, at the row's right, on the first line.
    const layout = await page.evaluate(() => {
      const bar = document.querySelector<HTMLElement>('[role="toolbar"][aria-label="Filter by tag"]')!;
      const strip = bar.querySelector<HTMLElement>('[data-testid="tag-strip"]')!;
      const more = [...bar.querySelectorAll<HTMLElement>("button")].at(-1)!;
      const chips = [...strip.querySelectorAll<HTMLElement>("button")].map((b) => b.getBoundingClientRect());
      const css = getComputedStyle(strip);
      const s = strip.getBoundingClientRect();
      const m = more.getBoundingClientRect();
      const row = bar.getBoundingClientRect();
      return {
        moreLabel: more.getAttribute("aria-label"),
        moreInStrip: strip.contains(more),
        moreRightGap: row.right - m.right,
        moreCenterOff: Math.abs(m.top + m.height / 2 - ((chips[0]?.top ?? 0) + (chips[0]?.height ?? 0) / 2)),
        moreInView: m.left >= 0 && m.right <= window.innerWidth,
        wrap: css.flexWrap,
        overflowX: css.overflowX,
        lines: new Set(chips.map((c) => Math.round(c.top))).size,
        chipsInside: chips.every((c) => c.left >= s.left - 1 && c.right <= s.right + 1),
      };
    });
    expect(layout.moreLabel).toBe("More");
    expect(layout.moreInStrip).toBe(false);
    expect(layout.moreRightGap).toBeLessThanOrEqual(16);
    expect(layout.moreCenterOff).toBeLessThanOrEqual(2);
    expect(layout.moreInView).toBe(true);
    if (w.width >= 768) {
      expect(layout.wrap).toBe("wrap");
      expect(layout.chipsInside).toBe(true);
      if (w.width === 768) expect(layout.lines).toBeGreaterThan(1);
    } else {
      expect(layout.wrap).toBe("nowrap");
      expect(["auto", "scroll"]).toContain(layout.overflowX);
      expect(layout.lines).toBe(1);
    }
  });

  test(`AC-8.14: ${w.name} width: opening a photo moves neither the language nor the theme menu`, async ({ page }) => {
    await page.setViewportSize({ width: w.width, height: w.height });
    for (const lang of ["zh-TW", "en"] as const) {
      await openWall(page, "", lang);
      const banner = page.getByRole("banner");
      const boxes = () =>
        // The language and theme menus are always the header's last two buttons.
        banner.getByRole("button").evaluateAll((els) => els.slice(-2).map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
      await expect(banner.getByRole("button")).toHaveCount(3);
      const before = await boxes();
      await page.locator("[data-photo-id] a").first().click();
      await expect(page.getByTestId("photo-details")).toBeVisible();
      await expect(banner.getByRole("button")).toHaveCount(2);
      const after = await boxes();
      for (let i = 0; i < 2; i++) {
        for (const k of ["x", "y", "width", "height"] as const) expect(Math.abs(after[i]![k] - before[i]![k])).toBeLessThanOrEqual(1);
      }
    }
  });
}

test("AC-13.9: in English at 375 px the tag bar, sort menu and buttons are not cut off", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openWall(page, "?tag=sunset", "en");
  await noHorizontalScroll(page);
  const toolbar = page.getByRole("toolbar", { name: "Filter by tag" });
  // Buttons outside the scrollable strips (the tag bar and, since W4.6, the year row) are fully on screen and their text is not clipped.
  const clipped = await page.evaluate(() => {
    const strips = [...document.querySelectorAll('[role="toolbar"]')];
    return [...document.querySelectorAll<HTMLElement>("button")]
      .filter((b) => !strips.some((s) => s.contains(b)) && b.offsetParent !== null)
      .filter((b) => {
        const r = b.getBoundingClientRect();
        return r.left < 0 || r.right > window.innerWidth || b.scrollWidth > b.clientWidth + 1 || r.height > 48;
      })
      .map((b) => b.getAttribute("aria-label") ?? b.textContent);
  });
  expect(clipped).toEqual([]);
  // The tag strip scrolls instead of wrapping: one row, chips keep their text on one line.
  const box = await toolbar.boundingBox();
  expect(box?.height ?? 0).toBeLessThan(60);
  const wrapped = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[role="toolbar"] button')].filter((b) => b.getBoundingClientRect().height > 40).length,
  );
  expect(wrapped).toBe(0);
  // The selected chip is reachable by scrolling the strip.
  await page.getByRole("button", { name: /^sunset/ }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: /^sunset/ })).toBeInViewport();
});

for (const w of WIDTHS) {
  test(`AC-13.9 AC-8.41: ${w.name} width: the app name header and the Back to gallery button fit in both languages`, async ({ page }) => {
    await page.setViewportSize({ width: w.width, height: w.height });
    for (const lang of ["zh-TW", "en"] as const) {
      await openWall(page, "", lang);
      const banner = page.getByRole("banner");
      const name = banner.getByRole("link");
      await expect(name).toHaveCount(1);
      await expect(name).toHaveText(lang === "en" ? "cycheng-at-work" : "cycheng-at-work 工作相片記錄");
      await expect(page).toHaveTitle(lang === "en" ? "cycheng-at-work" : "cycheng-at-work 工作相片記錄");
      // The header is the app name over the tagline line (ce0f38c). The name may wrap to a second line
      // on phones (Header.tsx TITLE_FIT_CLASS) but never to a third, and the tagline stays one line;
      // the name and the menus are on screen and not clipped.
      const lines = await banner.evaluate((h) => {
        const count = (el: Element | null) => {
          if (!el) return 0;
          const lh = parseFloat(getComputedStyle(el).lineHeight);
          return Math.round(el.getBoundingClientRect().height / lh);
        };
        return { name: count(h.querySelector("a")), tagline: count(h.querySelector('[data-testid="app-subtitle"] span')) };
      });
      expect(lines.name).toBeGreaterThanOrEqual(1);
      expect(lines.name).toBeLessThanOrEqual(w.width < 640 ? 2 : 1);
      expect(lines.tagline).toBe(1);
      const headerClipped = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("header a, header button")]
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return r.left < 0 || r.right > window.innerWidth || el.scrollWidth > el.clientWidth + 1;
          })
          .map((el) => el.getAttribute("aria-label") ?? el.textContent),
      );
      expect(headerClipped).toEqual([]);
      await noHorizontalScroll(page);

      await page.locator("[data-photo-id] a").first().click();
      await expect(page.getByTestId("photo-details")).toBeVisible();
      const back = page.getByRole("button", { name: lang === "en" ? "Back to gallery" : "回主頁" });
      await expect(back).toBeVisible();
      const fits = await back.evaluate((b) => {
        const r = b.getBoundingClientRect();
        return r.left >= 0 && r.right <= window.innerWidth && b.scrollWidth <= b.clientWidth + 1 && r.height <= 48;
      });
      expect(fits).toBe(true);
      await noHorizontalScroll(page);
    }
  });
}
