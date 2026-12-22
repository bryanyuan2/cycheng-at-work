// Lazy thumbnails with reserved space (FR-8.1). The browser-level checks are e2e/site/lazy.spec.ts.
import { act, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { applyFilters, DEFAULT_FILTERS } from "../src/gallery/filters.ts";
import { mountRange, requestRange } from "../src/gallery/Masonry.tsx";
import { columnsForWidth, layoutMasonry } from "../src/gallery/masonry.ts";
import { syntheticPhotos } from "./fixtures.ts";
import { installIntersectionObserver, renderSite, wallIds } from "./render.tsx";

describe("lazy thumbnails", () => {
  it("AC-8.36: the request range is the photo area from its scrolled position down two viewport heights", () => {
    expect(requestRange({ offset: -120, height: 800 })).toEqual([0, 1600]);
    expect(requestRange({ offset: 0, height: 800 })).toEqual([0, 1600]);
    expect(requestRange({ offset: 5000, height: 800 })).toEqual([5000, 6600]);
    // Boxes are mounted over at least the request range.
    for (const v of [{ offset: -120, height: 800 }, { offset: 5000, height: 800 }]) {
      const [mFrom, mTo] = mountRange(v);
      const [rFrom, rTo] = requestRange(v);
      expect(mFrom).toBeLessThanOrEqual(rFrom);
      expect(mTo).toBeGreaterThanOrEqual(rTo);
    }
  });

  it("AC-8.36 AC-8.37: only photos in the request range get an image URL, and every box has its final size and position", async () => {
    installIntersectionObserver();
    const photos = syntheticPhotos(120, 3, [2024]);
    await renderSite(photos);
    await waitFor(() => {
      expect(wallIds().length).toBeGreaterThan(0);
    });
    await act(async () => {
      await Promise.resolve();
    });
    // jsdom: the photo area starts at the viewport top (offset 0), the viewport is 1024 x 768.
    const ordered = applyFilters(photos, DEFAULT_FILTERS);
    const { placements } = layoutMasonry(ordered.map((p) => p.sizes.thumb), 1024, columnsForWidth(1024), 12);
    const [from, to] = requestRange({ offset: 0, height: window.innerHeight });
    let withSrc = 0;
    for (const el of document.querySelectorAll<HTMLElement>("[data-photo-id]")) {
      const i = ordered.findIndex((p) => p.id === el.dataset.photoId);
      const pl = placements[i];
      if (!pl) throw new Error("placement missing");
      // Final size and position are set on the box itself, image or not.
      expect(parseFloat(el.style.top)).toBeCloseTo(pl.top);
      expect(parseFloat(el.style.height)).toBeCloseTo(pl.height);
      expect(parseFloat(el.style.width)).toBeCloseTo(pl.width);
      const img = el.querySelector("img");
      const inRange = pl.top + pl.height >= from && pl.top <= to;
      expect(img?.hasAttribute("src"), el.dataset.photoId).toBe(inRange);
      expect(img).toHaveAttribute("loading", "eager");
      if (inRange) withSrc++;
    }
    expect(withSrc).toBeGreaterThan(0);
    // Photos further down are neither requested nor mounted yet.
    expect(withSrc).toBeLessThan(photos.length);
  });
});
