import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Photo } from "@gallery/shared";
import { makePhoto, photoId } from "./fixtures.ts";
import { fakeSource, installIntersectionObserver, location, renderSite, wallIds } from "./render.tsx";

const NAMES = ["tag-a", "tag-b", "tag-c", "tag-d", "tag-e", "tag-f", "tag-g", "tag-h", "tag-i", "tag-j", "tag-k", "tag-l"];

/** 12 photos in 2024; tag k is on 12 - k photos, so the usage order is tag-a (12) to tag-l (1). */
function photos(): Photo[] {
  return Array.from({ length: 12 }, (_, i) =>
    makePhoto({ id: photoId(`t-${String(i)}`), takenAt: "2024-06-01T10:00:00+08:00", tags: NAMES.slice(0, 12 - i) }),
  );
}

/**
 * Stubbed layout (jsdom has none): the bar is 300 wide, "All" 80, "More" 70, every tag chip 60
 * (tag-l 130 when `wide`); the gap falls back to 8. Line 1 holds "All" and 3 chips, line 2 holds
 * 3 chips and "More".
 */
function stubWidths(wide = false) {
  return vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const el = this as HTMLElement;
    const key = el.dataset.fitKey;
    const width =
      el.dataset.testid === "tag-bar"
        ? 300
        : key === "all"
          ? 80
          : key === "more"
            ? 70
            : key === "tag:tag-l" && wide
              ? 130
              : key !== undefined
                ? 60
                : 0;
    return { x: 0, y: 0, top: 0, left: 0, right: width, bottom: 0, width, height: 0, toJSON: () => ({}) };
  });
}

const MORE = { "zh-TW": "更多", en: "More" } as const;
const ALL = { "zh-TW": "全部", en: "All" } as const;
const bar = () => screen.getByTestId("tag-bar");
/** The bar's items: chip names without their counts, and "More" by its label. */
const items = () =>
  within(bar())
    .getAllByRole("button")
    .map((b) => b.getAttribute("aria-label") ?? b.textContent.replace(/\d+$/, ""));

async function moreOptions(user: ReturnType<typeof userEvent.setup>, lang: "zh-TW" | "en") {
  await user.click(within(bar()).getByRole("button", { name: MORE[lang] }));
  const options = await screen.findAllByRole("menuitemradio");
  return options.map((o) => o.textContent);
}

describe("tag bar two-line fit", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-8.69: usage order fills two lines regardless of featuredTags and featuredLimit; a tag from More replaces the last chip and is restored when cleared (${lang})`, async () => {
      stubWidths();
      installIntersectionObserver();
      const user = userEvent.setup();
      const list = photos();
      await renderSite(list, { lang, url: "/?year=all", source: fakeSource(list, { featuredTags: ["tag-k"], featuredLimit: 2 }) });
      await waitFor(() => {
        expect(wallIds()).toHaveLength(12);
      });
      await waitFor(() => {
        expect(items()).toEqual([ALL[lang], "tag-a", "tag-b", "tag-c", "tag-d", "tag-e", "tag-f", MORE[lang]]);
      });
      expect(await moreOptions(user, lang)).toEqual(["tag-g (6)", "tag-h (5)", "tag-i (4)", "tag-j (3)", "tag-k (2)", "tag-l (1)"]);

      await user.click(screen.getByRole("menuitemradio", { name: "tag-i (4)" }));
      await waitFor(() => {
        expect(location()).toBe("/?tag=tag-i&year=all");
      });
      await waitFor(() => {
        expect(items()).toEqual([ALL[lang], "tag-a", "tag-b", "tag-c", "tag-d", "tag-e", "tag-i", MORE[lang]]);
      });
      expect(within(bar()).getByRole("button", { name: /^tag-i/ })).toHaveAttribute("aria-pressed", "true");
      expect(await moreOptions(user, lang)).toEqual(["tag-f (7)", "tag-g (6)", "tag-h (5)", "tag-j (3)", "tag-k (2)", "tag-l (1)"]);
      await user.keyboard("{Escape}");

      // Choosing the chosen tag again restores the usage order.
      await user.click(within(bar()).getByRole("button", { name: /^tag-i/ }));
      await waitFor(() => {
        expect(items()).toEqual([ALL[lang], "tag-a", "tag-b", "tag-c", "tag-d", "tag-e", "tag-f", MORE[lang]]);
      });
    });
  }

  it("AC-8.69: a wider chosen tag replaces the last two chips; All restores the usage order", async () => {
    stubWidths(true);
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { url: "/?tag=tag-l&year=all" });
    await waitFor(() => {
      expect(items()).toEqual(["全部", "tag-a", "tag-b", "tag-c", "tag-d", "tag-l", "更多"]);
    });
    expect(await moreOptions(user, "zh-TW")).toEqual(["tag-e (8)", "tag-f (7)", "tag-g (6)", "tag-h (5)", "tag-i (4)", "tag-j (3)", "tag-k (2)"]);
    await user.keyboard("{Escape}");
    await user.click(within(bar()).getByRole("button", { name: "全部" }));
    await waitFor(() => {
      expect(items()).toEqual(["全部", "tag-a", "tag-b", "tag-c", "tag-d", "tag-e", "tag-f", "更多"]);
    });
  });

  it("AC-8.69: a URL tag with no public photo shows as the last chip, pressed, with count 0; choosing it clears it", async () => {
    stubWidths();
    installIntersectionObserver();
    const user = userEvent.setup();
    await renderSite(photos(), { url: "/?tag=nowhere&year=all" });
    await waitFor(() => {
      expect(items()).toEqual(["全部", "tag-a", "tag-b", "tag-c", "tag-d", "tag-e", "nowhere", "更多"]);
    });
    const chip = within(bar()).getByRole("button", { name: /^nowhere/ });
    expect(chip).toHaveAttribute("aria-pressed", "true");
    expect(chip).toHaveTextContent(/0$/);
    expect(await moreOptions(user, "zh-TW")).not.toContain("nowhere (0)");
    await user.keyboard("{Escape}");
    await user.click(chip);
    await waitFor(() => {
      expect(location()).toBe("/?year=all");
    });
    await waitFor(() => {
      expect(items()).toEqual(["全部", "tag-a", "tag-b", "tag-c", "tag-d", "tag-e", "tag-f", "更多"]);
    });
  });
});
