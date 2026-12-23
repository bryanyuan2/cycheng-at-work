import { act, screen, waitFor, within } from "@testing-library/react";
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
  it("AC-8.13: header, tag bar and photo area are stacked with nothing else above the photos", async () => {
    installIntersectionObserver();
    await renderSite(photos());
    await wallReady();
    const header = screen.getByRole("banner");
    const toolbar = screen.getByRole("toolbar", { name: "依標籤篩選" });
    const area = screen.getByRole("region", { name: "相片" });
    expect(header.compareDocumentPosition(toolbar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(toolbar.compareDocumentPosition(area) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const main = screen.getByRole("main");
    // The only things in <main> before the photo area are the tag bar row; no heading or text block.
    const before = [...main.querySelectorAll("*")].filter((el) => el.compareDocumentPosition(area) & Node.DOCUMENT_POSITION_FOLLOWING && !area.contains(el));
    expect(before.some((el) => /^(H[1-6]|P)$/.test(el.tagName))).toBe(false);
    expect(before.every((el) => el.contains(toolbar) || toolbar.contains(el) || el.closest("button") || el.tagName === "DIV" || el.tagName === "svg" || el.closest("svg"))).toBe(true);
  });

  it("AC-8.15: one tag shows only its photos and the count matches the chip; a second tag narrows to both", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos());
    await wallReady();
    const cat = screen.getByRole("button", { name: /^cat/ });
    expect(cat).toHaveTextContent("6");
    await user.click(cat);
    await screen.findByText("共 6 張相片");
    await wallReady(6);
    expect(wallIds().sort()).toEqual(expectedIds("?tag=cat").sort());
    await user.click(screen.getByRole("button", { name: /^street/ }));
    await wallReady(2);
    expect(wallIds().sort()).toEqual(expectedIds("?tag=cat&tag=street").sort());
    expect(location()).toContain("tag=cat");
    expect(location()).toContain("tag=street");
  });

  it("AC-8.16: clicking All clears every tag filter", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { url: "/?tag=cat&tag=street&sort=oldest" });
    await wallReady(2);
    await user.click(screen.getByRole("button", { name: "全部" }));
    expect(location()).toBe("/?sort=oldest");
    expect(screen.getByRole("button", { name: "全部" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /^cat/ })).toHaveAttribute("aria-pressed", "false");
  });

  it("AC-8.17: after a sort change the DOM order equals the data order and columns follow the layout", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { url: "/?tag=cat" });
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
      const r = await renderSite(list, { lang });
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
    await renderSite(photos());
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
    const first = await renderSite(photos());
    await wallReady();
    await user.click(screen.getByRole("button", { name: /^street/ }));
    await user.click(screen.getByRole("button", { name: "排序方式" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "拍攝時間：由舊到新" }));
    await waitFor(() => {
      expect(location()).toBe("/?tag=street&sort=oldest");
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
    const url = "/?tag=cat&sort=oldest&year=2024&camera=Sony+ILCE-7M4&lens=FE+24-70mm+F2.8+GM+II";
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
    await renderSite(photos(), { url: "/?tag=台北&tag=cat" });
    expect(await screen.findByText("沒有符合的相片")).toBeInTheDocument();
    expect(screen.getByText(/目前條件：/)).toHaveTextContent("cat");
    expect(wallIds()).toEqual([]);
    await user.click(screen.getByRole("button", { name: "清除篩選" }));
    await wallReady();
    expect(location()).toBe("/");
    expect(screen.queryByText("沒有符合的相片")).toBeNull();
  });

  it("AC-8.22: chips and the sort menu work with the keyboard and mark selection beyond color", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos());
    await wallReady();
    const all = screen.getByRole("button", { name: "全部" });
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
    const current = await screen.findByRole("menuitemradio", { name: /最近新增/ });
    expect(current).toHaveAttribute("aria-checked", "true");
    expect(within(current).getByText("✓")).toBeInTheDocument();
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{Enter}");
    await waitFor(() => {
      expect(location()).toContain("sort=newest");
    });
  });

  it("AC-8.32: the Filter panel sets year, camera and lens, combined with tags, in the URL", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    const first = await renderSite(photos(), { url: "/?tag=cat" });
    await wallReady();
    await user.click(screen.getByRole("button", { name: "篩選" }));
    const panel = await screen.findByRole("dialog", { name: "篩選相片" });
    await user.click(within(panel).getByRole("button", { name: "年份" }));
    // Year choices match the year row (W4.6): dated years newest first; no "Unknown year" when every photo has an EXIF date.
    expect((await screen.findAllByRole("menuitemradio")).map((o) => o.textContent.replace("✓", "").trim())).toEqual(["不限", "2024", "2023"]);
    await user.click(await screen.findByRole("menuitemradio", { name: "2024" }));
    await user.click(within(panel).getByRole("button", { name: "相機" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "Sony ILCE-7M4" }));
    await user.click(within(panel).getByRole("button", { name: "鏡頭" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "FE 24-70mm F2.8 GM II" }));
    await waitFor(() => {
      expect(location()).toBe("/?tag=cat&year=2024&camera=Sony+ILCE-7M4&lens=FE+24-70mm+F2.8+GM+II");
    });
    const url = location();
    await user.keyboard("{Escape}");
    await wallReady(expectedIds(url).length);
    expect(wallIds()).toEqual(expectedIds(url));
    first.unmount();
    await renderSite(photos(), { url });
    await wallReady(expectedIds(url).length);
    expect(wallIds()).toEqual(expectedIds(url));
  });

  it("AC-14.10: the license filter shows only that license with the right count", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos());
    await wallReady();
    await user.click(screen.getByRole("button", { name: "篩選" }));
    const panel = await screen.findByRole("dialog", { name: "篩選相片" });
    await user.click(within(panel).getByRole("button", { name: "授權" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "CC BY 4.0" }));
    await waitFor(() => {
      expect(location()).toBe("/?license=by");
    });
    const expected = photos().filter((p) => p.license === "by");
    await screen.findByText(`共 ${expected.length} 張相片`);
    await wallReady(expected.length);
    expect(wallIds().sort()).toEqual(expected.map((p) => p.id).sort());
  });

  it("AC-13.10: owner titles and tags show as typed in both languages", async () => {
    for (const lang of ["zh-TW", "en"] as const) {
      installIntersectionObserver();
      const r = await renderSite(photos(), { lang });
      await wallReady();
      expect(await screen.findByRole("button", { name: /^台北/ })).toBeInTheDocument();
      expect(screen.getAllByText("台北 101 & <夜景>").length).toBeGreaterThan(0);
      r.unmount();
    }
  });

  it("AC-12.5: Enter on a focused thumbnail opens the photo", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { url: "/?tag=cat" });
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
    await renderSite(photos(), { url: "/?tag=cat&sort=oldest" });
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
      expect(location()).toBe("/?tag=cat&sort=oldest");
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

  it("AC-8.42: without sort the wall is recently added, the menu checks it, and date sorts write sort=newest or sort=oldest", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    const list = addedPhotos();
    await renderSite(list, { url: "/" });
    await wallReady(12);
    const added = applyFilters(list, { tags: [], sort: "added" }).map((p) => p.id);
    expect(added).not.toEqual(applyFilters(list, { tags: [], sort: "newest" }).map((p) => p.id));
    expect(wallIds()).toEqual(added);
    expect(location()).toBe("/");

    await user.click(screen.getByRole("button", { name: "排序方式" }));
    expect(await screen.findByRole("menuitemradio", { name: /最近新增/ })).toHaveAttribute("aria-checked", "true");
    await user.click(screen.getByRole("menuitemradio", { name: /拍攝時間：由新到舊/ }));
    await waitFor(() => {
      expect(location()).toBe("/?sort=newest");
    });
    await user.click(screen.getByRole("button", { name: "排序方式" }));
    await user.click(await screen.findByRole("menuitemradio", { name: /拍攝時間：由舊到新/ }));
    await waitFor(() => {
      expect(location()).toBe("/?sort=oldest");
    });
    await user.click(screen.getByRole("button", { name: "排序方式" }));
    await user.click(await screen.findByRole("menuitemradio", { name: /最近新增/ }));
    await waitFor(() => {
      expect(location()).toBe("/");
    });
    await waitFor(() => {
      expect(wallIds()).toEqual(added);
    });
  });
});

describe("common tags in the Filter panel (W4.2)", () => {
  async function openPanel(user: ReturnType<typeof userEvent.setup>, name = "篩選") {
    await user.click(screen.getByRole("button", { name }));
    return screen.findByRole("dialog");
  }

  function section(panel: HTMLElement, name: string): HTMLElement {
    return within(panel).getByRole("region", { name });
  }

  it("AC-8.44: lists common tags with a public photo by count, most first, ties by name; a tag with none is absent", async () => {
    for (const lang of ["zh-TW", "en"] as const) {
      installIntersectionObserver();
      const user = userEvent.setup();
      // Counts: cat 6, street 4, 台北 1; "unused" has no public photo.
      const r = await renderSite(photos(), { lang, config: { commonTags: ["unused", "台北", "street", "cat"] } });
      await wallReady();
      const panel = await openPanel(user, lang === "en" ? "Filter" : "篩選");
      const common = section(panel, lang === "en" ? "Common tags" : "常用標籤");
      const chips = within(common).getAllByRole("button");
      expect(chips.map((c) => c.textContent)).toEqual(["cat6", "street4", "台北1"]);
      expect(within(common).queryByRole("button", { name: /unused/ })).toBeNull();
      r.unmount();
    }
  });

  it("AC-8.44: ties are ordered by name", async () => {
    const { commonTagEntries } = await import("../src/gallery/common-tags.ts");
    const index = { tags: [{ name: "b", count: 2 }, { name: "a", count: 2 }, { name: "c", count: 5 }, { name: "z", count: 0 }] };
    expect(commonTagEntries(["z", "b", "a", "c", "missing"], index)).toEqual([
      { name: "c", count: 5 },
      { name: "a", count: 2 },
      { name: "b", count: 2 },
    ]);
  });

  it("AC-8.44: choosing a common tag toggles the same tag filter as the tag bar, including a tag in the More menu", async () => {
    installIntersectionObserver();
    const user = userEvent.setup();
    // featuredLimit 1: only "cat" is a chip; "street" and "台北" sit in the More menu.
    const list = photos();
    await renderSite(list, { config: { commonTags: ["cat", "台北"] }, source: fakeSource(list, { featuredLimit: 1 }) });
    await wallReady();
    expect(screen.queryByRole("button", { name: /^台北/ })).toBeNull();

    let panel = await openPanel(user);
    await user.click(within(section(panel, "常用標籤")).getByRole("button", { name: /^台北/ }));
    await waitFor(() => {
      expect(location()).toBe(`/?tag=${encodeURIComponent("台北")}`);
    });
    expect(within(section(panel, "常用標籤")).getByRole("button", { name: /^台北/ })).toHaveAttribute("aria-pressed", "true");
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    const toolbar = screen.getByRole("toolbar", { name: "依標籤篩選" });
    expect(within(toolbar).getByRole("button", { name: /^台北/ })).toHaveAttribute("aria-pressed", "true");
    await wallReady(1);

    // Choosing it again in the panel removes it from both.
    panel = await openPanel(user);
    await user.click(within(section(panel, "常用標籤")).getByRole("button", { name: /^台北/ }));
    await waitFor(() => {
      expect(location()).toBe("/");
    });
    expect(within(section(panel, "常用標籤")).getByRole("button", { name: /^台北/ })).toHaveAttribute("aria-pressed", "false");
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(within(toolbar).queryByRole("button", { name: /^台北/ })).toBeNull();

    // Selected in the tag bar, it shows selected in the panel; removed in the tag bar, it clears there too.
    await user.click(within(toolbar).getByRole("button", { name: /^cat/ }));
    await waitFor(() => {
      expect(location()).toBe("/?tag=cat");
    });
    panel = await openPanel(user);
    expect(within(section(panel, "常用標籤")).getByRole("button", { name: /^cat/ })).toHaveAttribute("aria-pressed", "true");
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    await user.click(within(toolbar).getByRole("button", { name: /^cat/ }));
    await waitFor(() => {
      expect(location()).toBe("/");
    });
    panel = await openPanel(user);
    expect(within(section(panel, "常用標籤")).getByRole("button", { name: /^cat/ })).toHaveAttribute("aria-pressed", "false");
  });

  it("AC-8.44: without common tags the section is not shown", async () => {
    for (const config of [{}, { commonTags: [] }, { commonTags: ["unused"] }]) {
      installIntersectionObserver();
      const user = userEvent.setup();
      const r = await renderSite(photos(), { config });
      await wallReady();
      const panel = await openPanel(user);
      expect(within(panel).getByRole("button", { name: "年份" })).toBeInTheDocument();
      expect(within(panel).queryByRole("region", { name: "常用標籤" })).toBeNull();
      expect(within(panel).queryByText("常用標籤")).toBeNull();
      r.unmount();
    }
  });
});
