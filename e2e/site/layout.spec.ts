import { expect, test, type Page } from "@playwright/test";
import { openWall, stubImages } from "./helpers.ts";
import { guardPlaceholderImages } from "./placeholder-guard.ts";

guardPlaceholderImages(test);

const WIDTHS = [
  { name: "phone", width: 375, height: 812, columns: 1 },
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

  test(`AC-8.14 AC-8.13: ${w.name} width: every filter sits on one row under the header, inside the viewport`, async ({ page }) => {
    await page.setViewportSize({ width: w.width, height: w.height });
    const NAMES = {
      "zh-TW": { tags: "依標籤篩選", photos: "相片", others: /^其他 \d+ 個標籤$/, lang: "語言", theme: "切換主題", menu: "選單" },
      en: { tags: "Filter by tag", photos: "Photos", others: /^\d+ other tags$/, lang: "Language", theme: "Toggle theme", menu: "Menu" },
    } as const;
    for (const lang of ["zh-TW", "en"] as const) {
      const n = NAMES[lang];
      // No tag; "extra-12b", the least used tag, always in the menu until chosen (AC-8.69); a chosen day.
      for (const query of ["", "?tag=extra-12b", "?tag=extra-12b&date=2024-12-20"]) {
        await openWall(page, query, lang);
        const banner = page.getByRole("banner");
        const header = await banner.boundingBox();
        const row = await page.getByTestId("filter-row").boundingBox();
        const area = await page.getByRole("region", { name: n.photos }).boundingBox();
        if (!header || !row || !area) throw new Error("layout element missing");
        // Stacked: header, then the filter row, then the photo area.
        expect(row.y).toBeGreaterThanOrEqual(header.y + header.height - 1);
        expect(area.y).toBeGreaterThanOrEqual(row.y + row.height - 1);
        const menus = await banner.getByRole("button").evaluateAll((els) =>
          els.map((el) => ({ label: el.getAttribute("aria-label"), ...el.getBoundingClientRect().toJSON() as DOMRect })),
        );
        expect(menus.map((m) => m.label)).toEqual(w.width < 640 ? [n.menu] : [n.lang, n.theme]);
        for (let i = 1; i < menus.length; i++) expect(menus[i]!.left).toBeGreaterThanOrEqual(menus[i - 1]!.right);
        for (const m of menus) {
          expect(m.left).toBeGreaterThanOrEqual(0);
          expect(m.right).toBeLessThanOrEqual(w.width);
        }
        // The phone row is measured by the tests of AC-8.74 and AC-8.75.
        if (w.width < 640) continue;
        if (w.width === 1280 && !query.includes("date=")) expect(area.y).toBeLessThanOrEqual(140);
        // The tags of the shown year arrive with its file; the menu is the toolbar's last item.
        const tags = page.getByRole("toolbar", { name: n.tags });
        await expect(tags.getByRole("button").last()).toHaveText(n.others);
        const layout = await page.getByTestId("filter-row").evaluate((el, label) => {
          const bar = el.querySelector<HTMLElement>(`[role="toolbar"][aria-label="${label}"]`)!;
          const buttons = [...el.querySelectorAll<HTMLElement>("button")].filter((b) => !b.closest("[inert]"));
          return {
            boxes: buttons.map((b) => ({ text: b.textContent, ...b.getBoundingClientRect().toJSON() as DOMRect })),
            chips: [...bar.querySelectorAll<HTMLElement>("button")].map((b) => b.textContent),
            noScroll: bar.scrollWidth <= bar.clientWidth,
          };
        }, n.tags);
        expect(layout.noScroll).toBe(true);
        await noHorizontalScroll(page);
        for (const b of layout.boxes) {
          expect(b.left).toBeGreaterThanOrEqual(row.x);
          expect(b.right).toBeLessThanOrEqual(row.x + row.width);
        }
        if (query.includes("extra-12b")) expect(layout.chips.at(-2)).toMatch(/^extra-12b/);
        // Below `lg` a chosen day gives the tags a line of their own under the other controls.
        const ownLine = w.width < 1024 && query.includes("date=");
        const isTag = (b: { text: string | null }) => layout.chips.includes(b.text ?? "");
        const line = ownLine ? layout.boxes.filter((b) => !isTag(b)) : layout.boxes;
        if (ownLine) for (const b of layout.boxes.filter(isTag)) expect(b.top).toBeGreaterThanOrEqual(line[0]!.bottom - 1);
        const [first] = line;
        line.forEach((b, i) => {
          expect(Math.abs(b.top + b.height / 2 - (first!.top + first!.height / 2))).toBeLessThanOrEqual(2);
          expect(b.left).toBeGreaterThanOrEqual(i === 0 ? row.x : line[i - 1]!.right);
        });
      }
    }
  });

  // Phones have one menu, which moves into the photo page's toolbar (AC-8.86).
  if (w.width >= 640) test(`AC-8.14: ${w.name} width: opening a photo moves neither the language nor the theme menu`, async ({ page }) => {
    await page.setViewportSize({ width: w.width, height: w.height });
    for (const lang of ["zh-TW", "en"] as const) {
      await openWall(page, "", lang);
      const banner = page.getByRole("banner");
      const boxes = () =>
        // The language and theme menus are always the header's last two buttons.
        banner.getByRole("button").evaluateAll((els) => els.slice(-2).map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
      await expect(banner.getByRole("button")).toHaveCount(2);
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

test("AC-13.9: in English at 375 px the header, chips and buttons are not cut off", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openWall(page, "?tag=sunset", "en");
  await noHorizontalScroll(page);
  const toolbar = page.getByRole("toolbar", { name: "Filter by tag" });
  // Buttons outside the chip rows (the tag bar and, since W4.6, the year row) are fully on screen and their text is not clipped.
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
  // The chips scroll sideways on one line (AC-8.74) and keep their text on one line.
  const box = await toolbar.boundingBox();
  expect(box?.height ?? 0).toBeLessThan(100);
  const wrapped = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[role="toolbar"] button')].filter((b) => b.getBoundingClientRect().height > 44).length,
  );
  expect(wrapped).toBe(0);
  // The selected tag is on screen without scrolling.
  await expect(toolbar.getByRole("button", { name: /^sunset/ })).toBeInViewport({ ratio: 1 });
});

for (const lang of ["zh-TW", "en"] as const) {
  test(`AC-8.74: ${lang}: at 375 px the tag chips scroll sideways by themselves; from 640 px they fit the line`, async ({ page }) => {
    const n =
      lang === "en"
        ? { tags: "Filter by tag", others: /^\d+ other tags$/ }
        : { tags: "依標籤篩選", others: /^其他 \d+ 個標籤$/ };
    await page.setViewportSize({ width: 375, height: 812 });
    // The rare "extra" tags are all of 2024, so a wall of 2022 has other tags (AC-8.79).
    await openWall(page, "?year=2022", lang);
    const toolbar = page.getByRole("toolbar", { name: n.tags });
    const others = toolbar.getByRole("button", { name: n.others });
    await expect(others).toHaveCount(1);
    const overflow = () => toolbar.evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(await overflow()).toBe(true);
    await noHorizontalScroll(page);
    for (const h of await toolbar.getByRole("button").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))) {
      expect(h).toBeGreaterThanOrEqual(44);
    }

    // The menu at the end of the line opens inside the viewport.
    await toolbar.evaluate((el) => {
      el.scrollLeft = el.scrollWidth;
    });
    await others.click();
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    const m = await menu.boundingBox();
    if (!m) throw new Error("menu missing");
    expect(m.x).toBeGreaterThanOrEqual(0);
    expect(m.x + m.width).toBeLessThanOrEqual(375);
    expect(m.y).toBeGreaterThanOrEqual(0);
    expect(m.y + m.height).toBeLessThanOrEqual(812);
    await noHorizontalScroll(page);
    await page.keyboard.press("Escape");

    // The line's last tag, chosen by URL, is brought into view without moving the page.
    await openWall(page, "?year=all&tag=extra-12b", lang);
    expect(await overflow()).toBe(true);
    const chosen = toolbar.getByRole("button", { name: /^extra-12b/ });
    await expect(chosen).toHaveAttribute("aria-pressed", "true");
    await expect(chosen).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => [window.scrollX, window.scrollY])).toEqual([0, 0]);
    await noHorizontalScroll(page);

    await page.setViewportSize({ width: 640, height: 900 });
    await expect(others).toBeVisible();
    await expect.poll(overflow).toBe(false);
    await expect(chosen).toHaveAttribute("aria-pressed", "true");
  });
}

for (const w of WIDTHS) {
  test(`AC-13.9 AC-8.41: ${w.name} width: the app name header and the photo page's back button fit in both languages`, async ({ page }) => {
    await page.setViewportSize({ width: w.width, height: w.height });
    for (const lang of ["zh-TW", "en"] as const) {
      await openWall(page, "?year=2024", lang);
      // A year on the wall gives the back button its longest label (AC-8.41).
      const banner = page.getByRole("banner");
      // The other header links are the owner's contact links (AC-8.40, 2026-12-25); the app name comes first.
      const name = banner.getByRole("link").first();
      await expect(banner.getByRole("link")).toHaveCount(w.width >= 1024 ? 3 : 1);
      await expect(name).toHaveText(lang === "en" ? "cycheng-at-work" : "cycheng-at-work 工作相片記錄");
      await expect(page).toHaveTitle(lang === "en" ? "cycheng-at-work" : "cycheng-at-work 工作相片記錄");
      // The app name over the tagline (ce0f38c), one line each; phones have the name only (AC-8.84).
      const lines = await banner.evaluate((h) => {
        const count = (el: Element | null) => {
          if (!el) return 0;
          const lh = parseFloat(getComputedStyle(el).lineHeight);
          return Math.round(el.getBoundingClientRect().height / lh);
        };
        return { name: count(h.querySelector("a")), tagline: count(h.querySelector('[data-testid="app-subtitle"] span')) };
      });
      expect(lines).toEqual({ name: 1, tagline: w.width < 640 ? 0 : 1 });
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
      const back = page.getByRole("button", { name: lang === "en" ? "Back to 2024 photos" : "回到 2024 年相片" });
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

for (const width of [320, 640]) {
  test(`AC-8.41 AC-8.82: at ${String(width)} px the photo page's toolbar stays on one line`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    for (const lang of ["zh-TW", "en"] as const) {
      await openWall(page, "?year=2024", lang);
      await page.locator("[data-photo-id] a").first().click();
      const back = page.getByRole("button", { name: lang === "en" ? "Back to 2024 photos" : "回到 2024 年相片" });
      const share = page.getByRole("button", { name: lang === "en" ? "Share" : "分享" });
      const [b, s] = await Promise.all([back.boundingBox(), share.boundingBox()]);
      expect(Math.abs((b?.y ?? 0) - (s?.y ?? -100))).toBeLessThanOrEqual(1);
      expect(b?.height).toBeLessThanOrEqual(44);
      // Only the icon shows on phones; the text stays its accessible name.
      expect((b?.width ?? 0) <= 44).toBe(width < 640);
      await noHorizontalScroll(page);
    }
  });
}

for (const width of [640, 1280]) {
  test(`AC-8.78: at ${String(width)} px the tags of the shown year arrive without moving the photo area`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/photos-2024.json*", async (route) => {
      await held;
      await route.continue();
    });
    await stubImages(page);
    await page.goto("./?year=2024&lang=en");
    const tags = page.getByTestId("tag-bar").getByRole("button");
    await expect(tags).toHaveText(["All tags"]);
    const top = () => page.getByRole("region", { name: "Photos" }).evaluate((el) => el.getBoundingClientRect().top);
    const before = await top();
    release();
    await expect(tags.last()).toHaveText(/^\d+ other tags$/);
    await page.locator("[data-photo-id]").first().waitFor();
    expect(await top()).toBe(before);
  });
}
