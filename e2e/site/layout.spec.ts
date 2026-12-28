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
      "zh-TW": { tags: "依標籤篩選", photos: "相片", others: /^其他 \d+ 個標籤$/, sort: "排序方式", lang: "語言", theme: "切換主題" },
      en: { tags: "Filter by tag", photos: "Photos", others: /^\d+ other tags$/, sort: "Sort by", lang: "Language", theme: "Toggle theme" },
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
        expect(menus.map((m) => m.label)).toEqual(w.width < 640 ? [n.sort, n.lang, n.theme] : [n.lang, n.theme]);
        for (let i = 1; i < menus.length; i++) expect(menus[i]!.left).toBeGreaterThanOrEqual(menus[i - 1]!.right);
        for (const m of menus) {
          expect(m.left).toBeGreaterThanOrEqual(0);
          expect(m.right).toBeLessThanOrEqual(w.width);
        }
        // Phones show the menus of AC-8.74 and AC-8.75 instead.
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

  test(`AC-8.14: ${w.name} width: opening a photo moves neither the language nor the theme menu`, async ({ page }) => {
    await page.setViewportSize({ width: w.width, height: w.height });
    for (const lang of ["zh-TW", "en"] as const) {
      await openWall(page, "", lang);
      const banner = page.getByRole("banner");
      const boxes = () =>
        // The language and theme menus are always the header's last two buttons.
        banner.getByRole("button").evaluateAll((els) => els.slice(-2).map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
      await expect(banner.getByRole("button")).toHaveCount(w.width < 640 ? 3 : 2);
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

for (const lang of ["zh-TW", "en"] as const) {
  test(`AC-8.14: ${lang}: next to the side menu a chosen day and a long tag never wrap the tag chips`, async ({ page }) => {
    // As long as the longest tag of the real data (19 characters), in place of the rarest one.
    const tag = "when i was an intern";
    await stubImages(page);
    await page.route(/\/(index|photos-2024)[^/]*\.json/, async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replaceAll("extra-12b", tag) });
    });
    for (const width of [1024, 1100, 1170, 1279, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`./?tag=${encodeURIComponent(tag)}&date=2024-12-20&lang=${lang}`);
      await page.locator("[data-photo-id]").first().waitFor();
      const chips = page.getByTestId("tag-bar").getByRole("button");
      await expect(chips.filter({ hasText: tag })).toHaveAttribute("aria-pressed", "true");
      const centers = await page.getByTestId("filter-row").evaluate((row) => {
        const bar = row.querySelector('[data-testid="tag-bar"]');
        const middle = (b: Element) => {
          const r = b.getBoundingClientRect();
          return r.top + r.height / 2;
        };
        const buttons = [...row.querySelectorAll("button")].filter((b) => !b.closest("[inert]"));
        return { tags: buttons.filter((b) => bar?.contains(b)).map(middle), others: buttons.filter((b) => !bar?.contains(b)).map(middle) };
      });
      for (const line of [centers.tags, centers.others]) {
        expect(Math.max(...line) - Math.min(...line), `${String(width)} px`).toBeLessThanOrEqual(2);
      }
      await noHorizontalScroll(page);
    }
  });
}

test("AC-13.9: in English at 375 px the tag bar, sort menu and buttons are not cut off", async ({ page }) => {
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
  // The tag bar is one menu on phones (AC-8.74, 2026-12-25), and chips keep their text on one line.
  const box = await toolbar.boundingBox();
  expect(box?.height ?? 0).toBeLessThan(100);
  const wrapped = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[role="toolbar"] button')].filter((b) => b.getBoundingClientRect().height > 40).length,
  );
  expect(wrapped).toBe(0);
  // The menu shows the selected tag on screen without scrolling.
  await expect(toolbar.getByRole("button", { name: "Filter by tag: sunset" })).toBeInViewport();
});

for (const lang of ["zh-TW", "en"] as const) {
  test(`AC-8.74: ${lang}: at 375 px the tag bar is one menu inside the viewport; from 640 px the chips are back`, async ({ page }) => {
    const n =
      lang === "en"
        ? { tags: "Filter by tag", all: "All tags", current: "Filter by tag: " }
        : { tags: "依標籤篩選", all: "全部標籤", current: "依標籤篩選：" };
    await page.setViewportSize({ width: 375, height: 812 });
    await openWall(page, "", lang);
    const toolbar = page.getByRole("toolbar", { name: n.tags });
    await expect(toolbar.getByRole("button")).toHaveCount(1);
    const trigger = toolbar.getByRole("button", { name: `${n.current}${n.all}` });
    // "All" followed by the number of public photos (AC-8.74).
    await expect(trigger).toHaveText(new RegExp(`^${n.all}[\\d,]+$`));
    await trigger.click();
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    // The opened menu lies inside the viewport and scrolls inside it when the tags do not fit.
    const inside = await menu.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.left >= 0 && r.right <= window.innerWidth && r.top >= 0 && r.bottom <= window.innerHeight;
    });
    expect(inside).toBe(true);
    await noHorizontalScroll(page);
    // Choosing a tag puts it on the button.
    const option = page.getByRole("menuitemradio").nth(1);
    const optionText = (await option.textContent()) ?? "";
    const tag = optionText.replace(/ \(.*\)$/, "");
    const count = optionText.replace(/^.* \((.*)\)$/, "$1");
    await option.click();
    await expect(toolbar.getByRole("button", { name: `${n.current}${tag}` })).toHaveText(`${tag}${count}`);
    await expect(page).toHaveURL(new RegExp(`tag=${encodeURIComponent(tag)}`));
    const triggerBox = await toolbar.getByRole("button").boundingBox();
    if (!triggerBox) throw new Error("tag menu missing");
    expect(triggerBox.x).toBeGreaterThanOrEqual(0);
    expect(triggerBox.x + triggerBox.width).toBeLessThanOrEqual(375);
    await noHorizontalScroll(page);

    // From 640 px up the chips are back, with the chosen one pressed.
    await page.setViewportSize({ width: 640, height: 900 });
    await expect(toolbar.getByRole("button", { name: new RegExp(`^${n.current}`) })).toHaveCount(0);
    await expect(toolbar.getByRole("button", { name: new RegExp(`^${tag}`) }).first()).toHaveAttribute("aria-pressed", "true");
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
      // The header is the app name over the tagline line (ce0f38c). The name may wrap to a second line
      // on phones (Header.tsx TITLE_FIT_CLASS) but never to a third; the tagline wraps on phones too
      // (owner request, 2026-12-25), to at most two lines on a row of its own, and stays one line from the sm width up;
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
      expect(lines.tagline).toBeGreaterThanOrEqual(1);
      expect(lines.tagline).toBeLessThanOrEqual(w.width < 640 ? 2 : 1);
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

// The page's scrollbar narrows the row by 15 px; the chips must be refitted before that frame is painted.
test("AC-8.14: narrowing the row never paints the tag chips on a second line", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await openWall(page);
  const chips = page.getByTestId("tag-bar").getByRole("button");
  await expect(chips.last()).toHaveText(/^其他 \d+ 個標籤$/);
  const before = await chips.count();
  // 16 steps of 15 px: the chips drop out twice, and the photo grid keeps its four columns.
  const shifts = await page.evaluate(async () => {
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const values: number[] = [];
    await document.fonts.ready;
    await frame();
    await frame();
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) values.push((entry as PerformanceEntry & { value: number }).value);
    });
    observer.observe({ type: "layout-shift" });
    for (let step = 1; step <= 16; step++) {
      document.body.style.paddingRight = `${String(step * 15)}px`;
      await frame();
      await frame();
    }
    await frame();
    observer.disconnect();
    return values;
  });
  expect(await chips.count()).toBeLessThan(before);
  expect(Math.max(0, ...shifts)).toBeLessThan(0.05);
});
