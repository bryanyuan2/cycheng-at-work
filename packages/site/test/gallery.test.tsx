import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Photo } from "@gallery/shared";
import { applyFilters, parseFilters } from "../src/gallery/filters.ts";
import { makePhoto, photoId } from "./fixtures.ts";
import { fakeSource, installIntersectionObserver, location, renderSite, wallIds } from "./render.tsx";

/** 12 photos in 2023 and 2024 with known tags, cameras, lenses and licenses. */
function photos(): Photo[] {
  const out: Photo[] = [];
  for (let i = 0; i < 12; i++) {
    const year = i < 6 ? 2024 : 2023;
    out.push(
      makePhoto({
        id: photoId(i),
        takenAt: `${year}-${String((i % 6) + 1).padStart(2, "0")}-10T10:00:00+08:00`,
        title: i === 0 ? "台北 101 & <夜景>" : "",
        description: i === 0 ? "Owner text, as is." : "",
        tags: [...(i % 2 === 0 ? ["cat"] : []), ...(i % 3 === 0 ? ["street"] : []), ...(i === 5 ? ["台北"] : [])].sort(),
        exif: i % 4 === 0 ? { camera: "Sony ILCE-7M4", lens: "FE 24-70mm F2.8 GM II" } : { camera: "Fujifilm X-T5", lens: "XF35mmF1.4 R" },
        license: i % 5 === 0 ? "by" : "by-nc-sa",
        width: i % 3 === 0 ? 4000 : 6000,
        height: i % 3 === 0 ? 6000 : 4000,
        sizes:
          i % 3 === 0
            ? { thumb: { width: 320, height: 480 }, medium: { width: 800, height: 1200 }, large: { width: 1365, height: 2048 } }
            : { thumb: { width: 480, height: 320 }, medium: { width: 1200, height: 800 }, large: { width: 2048, height: 1365 } },
      }),
    );
  }
  return out;
}

async function wallReady(count?: number) {
  await waitFor(() => {
    const n = wallIds().length;
    if (count === undefined) expect(n).toBeGreaterThan(0);
    else expect(n).toBe(count);
  });
}

function expectedIds(search: string, list = photos()): string[] {
  return applyFilters(list, parseFilters(search.slice(search.indexOf("?") + 1))).map((p) => p.id);
}

describe("thumbnail wall", () => {
  it("AC-8.13: header, filter row and photo area are stacked with nothing else above the photos", async () => {
    installIntersectionObserver();
    await renderSite(photos(), { url: "/?year=all" });
    await wallReady();
    const header = screen.getByRole("banner");
    const toolbar = screen.getByRole("toolbar", { name: "依標籤篩選" });
    const area = screen.getByRole("region", { name: "相片" });
    expect(header.compareDocumentPosition(toolbar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(toolbar.compareDocumentPosition(area) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const main = screen.getByRole("main");
    // The only thing in <main> before the photo area is the row; no heading or text block
    // besides the status count (AC-8.65).
    const count = screen.getByTestId("photo-count");
    const before = [...main.querySelectorAll("*")].filter((el) => el.compareDocumentPosition(area) & Node.DOCUMENT_POSITION_FOLLOWING && !area.contains(el) && el !== count && !count.contains(el));
    expect(before.some((el) => /^(H[1-6]|P)$/.test(el.tagName))).toBe(false);
    expect(before.every((el) => el.contains(toolbar) || toolbar.contains(el) || el.closest("button") || el.tagName === "DIV" || el.tagName === "svg" || el.closest("svg"))).toBe(true);
  });

  it("AC-8.15: one tag shows only its photos and the count matches the chip; a second tag replaces it; the selected tag again clears", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { url: "/?year=all" });
    await wallReady();
    const cat = screen.getByRole("button", { name: /^cat/ });
    expect(cat).toHaveTextContent("6");
    await user.click(cat);
    await screen.findByText("共 6 張相片");
    await wallReady(6);
    expect(wallIds().sort()).toEqual(expectedIds("?tag=cat").sort());
    await user.click(screen.getByRole("button", { name: /^street/ }));
    await wallReady(4);
    expect(wallIds().sort()).toEqual(expectedIds("?tag=street").sort());
    expect(location()).toBe("/?tag=street&year=all");
    expect(screen.getByRole("button", { name: /^street/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /^cat/ })).toHaveAttribute("aria-pressed", "false");
    await user.click(screen.getByRole("button", { name: /^street/ }));
    await wallReady(12);
    expect(location()).toBe("/?year=all");
    expect(screen.getByRole("button", { name: "全部標籤" })).toHaveAttribute("aria-pressed", "true");
  });

  it("AC-8.14: the filter row holds the years, tags, sort menu and calendar button in that order; on phones the row has the first two and the header one menu", async () => {
    installIntersectionObserver();
    await renderSite(photos(), { url: "/?year=all" });
    await wallReady();
    const header = screen.getByRole("banner");
    const headerMenus = (el: HTMLElement) => within(el).getAllByRole("button").map((b) => b.getAttribute("aria-label"));
    expect(headerMenus(header)).toEqual(["語言", "切換主題"]);
    const row = screen.getByTestId("filter-row");
    const parts = [
      within(row).getByRole("toolbar", { name: "拍攝年份" }),
      within(row).getByRole("toolbar", { name: "依標籤篩選" }),
      within(row).getByRole("button", { name: "排序方式" }),
      within(row).getByRole("button", { name: "年曆檢視" }),
    ];
    parts.slice(1).forEach((el, i) => {
      expect((parts[i] as HTMLElement).compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
    expect(row.lastElementChild).toBe(parts[3]);
    // The button shows the short name, the menu the full ones.
    expect(parts[2]).toHaveTextContent(/^由新到舊$/);
    cleanup();

    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("max-width"),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    await renderSite(photos(), { url: "/?year=all" });
    await wallReady();
    expect(headerMenus(screen.getByRole("banner"))).toEqual(["選單"]);
    const phoneRow = screen.getByTestId("filter-row");
    expect([...phoneRow.children].map((el) => el.getAttribute("data-testid"))).toEqual(["year-bar", "tag-bar", null]);
    expect(within(phoneRow).queryByRole("button", { name: "排序方式" })).toBeNull();
    vi.unstubAllGlobals();
  });

  it("AC-8.16: clicking All tags clears every tag filter", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { url: "/?tag=cat&sort=oldest&year=all" });
    await wallReady(6);
    await user.click(screen.getByRole("button", { name: "全部標籤" }));
    expect(location()).toBe("/?sort=oldest&year=all");
    expect(screen.getByRole("button", { name: "全部標籤" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /^cat/ })).toHaveAttribute("aria-pressed", "false");
  });

  it("AC-8.17: after a sort change the DOM order equals the data order and columns follow the layout", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { url: "/?tag=cat&year=all" });
    await wallReady(6);
    expect(wallIds()).toEqual(expectedIds("?tag=cat"));
    await user.click(screen.getByRole("button", { name: "排序方式" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "拍攝時間：由舊到新" }));
    await waitFor(() => {
      expect(wallIds()).toEqual(expectedIds("?tag=cat&sort=oldest"));
    });
    const { assignColumns } = await import("../src/gallery/masonry.ts");
    const ordered = applyFilters(photos(), parseFilters("?tag=cat&sort=oldest"));
    const cols = [...document.querySelectorAll<HTMLElement>("[data-photo-id]")].map((el) => Number(el.dataset.column));
    expect(cols).toEqual(assignColumns(ordered.map((p) => p.sizes.thumb), 4));
  });

  it("AC-8.49: an untitled thumbnail shows the first 8 characters of its id in its hover text and alt text", async () => {
    const untitled = photoId("untitled");
    const titled = photoId("titled");
    const list = [
      makePhoto({ id: untitled, takenAt: "2024-05-02T09:00:00+08:00", title: "  " }),
      makePhoto({ id: titled, takenAt: "2024-05-01T09:00:00+08:00", title: "Harbour 港口" }),
    ];
    for (const lang of ["zh-TW", "en"] as const) {
      installIntersectionObserver();
      const r = await renderSite(list, { lang, url: "/?year=all" });
      await wallReady(2);
      const card = document.querySelector<HTMLElement>(`[data-photo-id="${untitled}"]`);
      expect(card).not.toBeNull();
      const short = untitled.slice(0, 8);
      expect(card?.textContent).toContain(short);
      expect(card?.textContent).not.toContain(untitled);
      expect(card?.textContent).not.toMatch(/未命名|Untitled/);
      expect(card?.querySelector("img")?.getAttribute("alt")).toMatch(new RegExp(`^${short}\\b`));
      const other = document.querySelector<HTMLElement>(`[data-photo-id="${titled}"]`);
      expect(other?.textContent).toContain("Harbour 港口");
      expect(other?.querySelector("img")?.getAttribute("alt")).toMatch(/^Harbour 港口/);
      r.unmount();
    }
  });

  it("AC-8.18: thumbnails reserve space from width and height and are never cropped", async () => {
    installIntersectionObserver();
    await renderSite(photos(), { url: "/?year=all" });
    await wallReady();
    for (const img of document.querySelectorAll<HTMLImageElement>("[data-photo-id] img")) {
      const w = Number(img.getAttribute("width"));
      const h = Number(img.getAttribute("height"));
      expect(w).toBeGreaterThan(0);
      expect(img.style.aspectRatio.replace(/\s/g, "")).toBe(`${w}/${h}`);
      expect(img.className).not.toMatch(/object-cover|h-\d|aspect-square/);
    }
  });

  it("AC-8.20: tag and sort state are written to the URL and restored when it is opened again", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    const first = await renderSite(photos(), { url: "/?year=all" });
    await wallReady();
    await user.click(screen.getByRole("button", { name: /^street/ }));
    await user.click(screen.getByRole("button", { name: "排序方式" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "拍攝時間：由舊到新" }));
    await waitFor(() => {
      expect(location()).toBe("/?tag=street&sort=oldest&year=all");
    });
    const url = location();
    first.unmount();
    await renderSite(photos(), { url });
    await wallReady(4);
    expect(screen.getByRole("button", { name: /^street/ })).toHaveAttribute("aria-pressed", "true");
    expect(wallIds()).toEqual(expectedIds(url));
    await user.click(screen.getByRole("button", { name: "排序方式" }));
    expect(await screen.findByRole("menuitemradio", { name: /拍攝時間：由舊到新/ })).toHaveAttribute("aria-checked", "true");
  });

  it("AC-8.3: a URL with every condition renders exactly the filter result, also after a re-mount", async () => {
    installIntersectionObserver();
    const url = "/?tag=cat&sort=oldest&year=2024";
    const expected = expectedIds(url);
    expect(expected.length).toBeGreaterThan(0);
    const first = await renderSite(photos(), { url });
    await wallReady(expected.length);
    expect(wallIds()).toEqual(expected);
    first.unmount();
    await renderSite(photos(), { url });
    await wallReady(expected.length);
    expect(wallIds()).toEqual(expected);
  });

  it("AC-8.21: nothing matching shows an empty state whose button brings back all photos", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { url: "/?tag=台北&year=2023" });
    expect(await screen.findByText("沒有符合的相片")).toBeInTheDocument();
    expect(within(screen.getByTestId("not-found-filters")).getByRole("button", { name: "台北" })).toBeInTheDocument();
    expect(wallIds()).toEqual([]);
    await user.click(screen.getByRole("button", { name: "清除篩選" }));
    await wallReady();
    expect(location()).toBe("/?year=all");
    expect(screen.queryByText("沒有符合的相片")).toBeNull();
  });

  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-8.21: the empty state takes the not-found look below the kept rows, with no home link and no 404 (${lang})`, async () => {
      installIntersectionObserver();
      await renderSite(photos(), { url: "/?tag=台北&year=2023&sort=oldest", lang });
      const heading = await screen.findByRole("heading", { name: lang === "en" ? "No matching photos" : "沒有符合的相片" });
      const area = screen.getByRole("region", { name: lang === "en" ? "Photos" : "相片" });
      expect(area.contains(heading)).toBe(true);
      expect(within(area).getByTestId(/^pixel-camera/)).toBeInTheDocument();
      const box = within(area).getByTestId("not-found-filters");
      expect(within(box).getAllByRole("button").map((b) => b.textContent)).toEqual([
        "台北",
        "2023",
        lang === "en" ? "Date taken: oldest first" : "拍攝時間：由舊到新",
      ]);
      const clear = within(area).getByRole("button", { name: lang === "en" ? "Clear filters" : "清除篩選" });
      expect(box.compareDocumentPosition(clear) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(within(area).queryByRole("link")).toBeNull();
      expect(area.textContent).not.toMatch(/404/);
      // The rows stay above the photo area.
      for (const name of lang === "en" ? ["Filter by tag", "Year taken"] : ["依標籤篩選", "拍攝年份"])
        expect(screen.getByRole("toolbar", { name }).compareDocumentPosition(area) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      // The URL is unchanged.
      expect(location()).toBe("/?tag=台北&year=2023&sort=oldest");
    });
  }

  it("AC-8.21: on the wall a chip of the box removes only its condition", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    const box = async () => within(await screen.findByTestId("not-found-filters"));
    await renderSite(photos(), { url: "/?tag=台北&year=2023&sort=oldest" });
    await user.click((await box()).getByRole("button", { name: "拍攝時間：由舊到新" }));
    await waitFor(() => {
      expect(location()).toBe(`/?tag=${encodeURIComponent("台北")}&year=2023`);
    });
    await user.click((await box()).getByRole("button", { name: "2023" }));
    // Dropping the year means every year, not the default one (AC-8.68).
    await waitFor(() => {
      expect(location()).toBe(`/?tag=${encodeURIComponent("台北")}&year=all`);
    });
  });

  it("AC-8.22: chips and the sort menu work with the keyboard and mark selection beyond color", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { url: "/?year=all" });
    await wallReady();
    const all = screen.getByRole("button", { name: "全部標籤" });
    all.focus();
    await user.keyboard("{ArrowRight}");
    const cat = screen.getByRole("button", { name: /^cat/ });
    expect(cat).toHaveFocus();
    await user.keyboard("{Enter}");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^cat/ })).toHaveAttribute("aria-pressed", "true");
    });
    const selected = screen.getByRole("button", { name: /^cat/ });
    expect(selected.querySelector("svg")).not.toBeNull();
    expect(selected.className).not.toMatch(/(^|\s)underline(\s|$)/);
    const street = screen.getByRole("button", { name: /^street/ });
    expect(street).toHaveAttribute("aria-pressed", "false");
    expect(street.querySelector("svg")).toBeNull();
    expect(street.className).not.toMatch(/(^|\s)underline(\s|$)/);
    street.focus();
    await user.keyboard(" ");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^street/ })).toHaveAttribute("aria-pressed", "true");
    });

    const sort = screen.getByRole("button", { name: "排序方式" });
    sort.focus();
    await user.keyboard("{Enter}");
    const current = await screen.findByRole("menuitemradio", { name: /由新到舊/ });
    expect(current).toHaveAttribute("aria-checked", "true");
    expect(within(current).getByText("✓")).toBeInTheDocument();
    await user.keyboard("{ArrowDown}{ArrowDown}");
    await user.keyboard("{Enter}");
    await waitFor(() => {
      expect(location()).toContain("sort=oldest");
    });
  });

  it("AC-8.32: no Filter button and no side panel at 375 px and at 1280 px, in both languages", async () => {
    for (const lang of ["zh-TW", "en"] as const) {
      for (const width of [375, 1280]) {
        Object.defineProperty(window, "innerWidth", { value: width, configurable: true });
        installIntersectionObserver();
        const r = await renderSite(photos(), { lang, url: "/?year=all" });
        await wallReady();
        // Literal strings: the keys are gone. Exact match, so the tag bar and "Clear filters" do not count.
        expect(screen.queryByRole("button", { name: lang === "en" ? /^Filter$/ : /^篩選$/ })).toBeNull();
        expect(screen.queryByRole("dialog")).toBeNull();
        // The sort menu is still there, in the filter row (W4.94).
        expect(screen.getByRole("button", { name: lang === "en" ? "Sort by" : "排序方式" })).toBeInTheDocument();
        r.unmount();
      }
    }
  });

  it("AC-8.32: no locale key starts with gallery.panel. and gallery.filter.clear is gone", () => {
    for (const file of ["zh-TW", "en"]) {
      const json = JSON.parse(readFileSync(join(import.meta.dirname, "../../../locales", `${file}.json`), "utf8")) as { gallery: Record<string, unknown> };
      expect(json.gallery).not.toHaveProperty("panel");
      expect(json.gallery.filter).not.toHaveProperty("clear");
      expect(json.gallery.filter).toHaveProperty("label");
      expect(json.gallery.filter).toHaveProperty("all");
      expect(json.gallery.filter).toHaveProperty("others_other");
    }
  });

  it("AC-8.32: camera, lens and license parameters change nothing, and the next filter change drops them", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    const clean = expectedIds("/?sort=added");
    await renderSite(photos(), { url: "/?camera=Sony+ILCE-7M4&lens=FE+24-70mm+F2.8+GM+II&license=by&lang=en&sort=added&year=all" });
    await wallReady(clean.length);
    expect(wallIds()).toEqual(clean);
    await user.click(screen.getByRole("button", { name: /^cat/ }));
    await waitFor(() => {
      expect(location()).toBe("/?lang=en&tag=cat&sort=added&year=all");
    });
  });

  it("AC-14.10: a license parameter shows the same photos as the URL without it, and a sort change drops it", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    const clean = expectedIds("/?sort=added");
    await renderSite(photos(), { url: "/?license=CC-BY-4.0&sort=added&year=all" });
    await wallReady(clean.length);
    expect(wallIds()).toEqual(clean);
    await user.click(screen.getByRole("button", { name: "排序方式" }));
    await user.click(await screen.findByRole("menuitemradio", { name: /由新到舊/ }));
    await waitFor(() => {
      expect(location()).toBe("/?year=all");
    });
  });

  it("AC-13.10: owner titles and tags show as typed in both languages", async () => {
    for (const lang of ["zh-TW", "en"] as const) {
      installIntersectionObserver();
      const r = await renderSite(photos(), { lang, url: "/?year=all" });
      await wallReady();
      expect(await screen.findByRole("button", { name: /^台北/ })).toBeInTheDocument();
      expect(screen.getAllByText("台北 101 & <夜景>").length).toBeGreaterThan(0);
      r.unmount();
    }
  });

  it("AC-12.5: Enter on a focused thumbnail opens the photo", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { url: "/?tag=cat&year=all" });
    await wallReady(6);
    const first = wallIds()[0] ?? "";
    const link = document.querySelector<HTMLAnchorElement>(`[data-photo-id="${first}"] a`);
    expect(link).not.toBeNull();
    link?.focus();
    await user.keyboard("{Enter}");
    await waitFor(() => {
      expect(location()).toBe(`/photo/${first}`);
    });
  });

  it("AC-8.7: opening a photo changes the URL; back restores the filters and the saved scroll position", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    window.scrollTo = scrollTo;
    await renderSite(photos(), { url: "/?tag=cat&sort=oldest&year=all" });
    await wallReady(6);
    Object.defineProperty(window, "scrollY", { value: 640, configurable: true });
    const id = wallIds()[2] ?? "";
    const link = document.querySelector<HTMLAnchorElement>(`[data-photo-id="${id}"] a`);
    expect(link?.getAttribute("href")).toBe(`/photo/${id}`);
    if (link) await user.click(link);
    await waitFor(() => {
      expect(location()).toBe(`/photo/${id}`);
    });
    await screen.findByTestId("photo-details");
    scrollTo.mockClear();
    await user.click(screen.getByRole("button", { name: "回主頁" }));
    await waitFor(() => {
      expect(location()).toBe("/?tag=cat&sort=oldest&year=all");
    });
    await wallReady(6);
    expect(scrollTo).toHaveBeenCalledWith(0, 640);
    expect(screen.getByRole("button", { name: /^cat/ })).toHaveAttribute("aria-pressed", "true");
    Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
    vi.unstubAllGlobals();
  });
});

describe("loading failures", () => {
  it("AC-8.1: a failed year shows an error with retry instead of an empty wall", async () => {
    installIntersectionObserver();
    const source = fakeSource(photos(), {}, { failYears: [2024] });
    await renderSite(photos(), { source, url: "/?sort=newest" });
    expect(await screen.findByRole("alert")).toHaveTextContent("無法載入相片資料。");
    await act(async () => {
      await Promise.resolve();
    });
  });
});

describe("default sort (W4.2)", () => {
  /** uploadedAt runs opposite to takenAt, so recently added and date newest first differ. */
  function addedPhotos(): Photo[] {
    return photos().map((p, i) => ({ ...p, uploadedAt: `2026-01-${String(i + 1).padStart(2, "0")}T00:00:00.000Z` }));
  }

  it("AC-8.42: without sort the wall is newest first, the menu checks it, and the other sorts write sort=added or sort=oldest", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    const list = addedPhotos();
    await renderSite(list, { url: "/" });
    // Newest first loads progressively: the newest year (6 photos) comes first (AC-8.1).
    await wallReady(6);
    const newest = applyFilters(list, { tags: [], sort: "newest" }).map((p) => p.id);
    expect(newest.slice(0, 6)).not.toEqual(applyFilters(list, { tags: [], sort: "added" }).map((p) => p.id).slice(0, 6));
    expect(wallIds()).toEqual(newest.slice(0, 6));
    expect(location()).toBe("/");

    await user.click(screen.getByRole("button", { name: "排序方式" }));
    expect(await screen.findByRole("menuitemradio", { name: /拍攝時間：由新到舊/ })).toHaveAttribute("aria-checked", "true");
    await user.click(screen.getByRole("menuitemradio", { name: /最近新增/ }));
    await waitFor(() => {
      expect(location()).toBe("/?sort=added");
    });
    await user.click(screen.getByRole("button", { name: "排序方式" }));
    await user.click(await screen.findByRole("menuitemradio", { name: /拍攝時間：由舊到新/ }));
    await waitFor(() => {
      expect(location()).toBe("/?sort=oldest");
    });
    await user.click(screen.getByRole("button", { name: "排序方式" }));
    await user.click(await screen.findByRole("menuitemradio", { name: /拍攝時間：由新到舊/ }));
    await waitFor(() => {
      expect(location()).toBe("/");
    });
    await waitFor(() => {
      expect(wallIds()).toEqual(newest.slice(0, wallIds().length));
    });
  });
});
