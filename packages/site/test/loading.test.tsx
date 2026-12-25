import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildIndex, type GalleryIndex, type Photo, photoYearKey } from "@gallery/shared";
import type { DataSource } from "../src/data/source.ts";
import { makePhoto, photoId } from "./fixtures.ts";
import { fakeSource, installIntersectionObserver, location, renderSite } from "./render.tsx";

/** Three photos per year, 2021..2024; "cat" only on 2021 and 2023. */
function photos(): Photo[] {
  const out: Photo[] = [];
  for (const year of [2021, 2022, 2023, 2024]) {
    for (let i = 0; i < 3; i++) {
      out.push(makePhoto({ id: photoId(`${year}-${i}`), takenAt: `${year}-0${i + 1}-10T10:00:00`, tags: year % 2 === 1 ? ["cat"] : ["sea"] }));
    }
  }
  return out;
}

/** A source whose year requests stay pending until released, to observe parallel requests. */
function deferredSource(list: Photo[]): DataSource & { calls: string[]; release: () => void } {
  const calls: string[] = [];
  const waiting: (() => void)[] = [];
  const index: GalleryIndex = buildIndex(list);
  return {
    calls,
    loadIndex: () => {
      calls.push("index.json");
      return Promise.resolve(index);
    },
    loadYear: (year) => {
      calls.push(`photos-${year}.json`);
      return new Promise((resolve) => {
        waiting.push(() => {
          resolve(list.filter((p) => photoYearKey(p) === year));
        });
      });
    },
    release: () => {
      for (const w of waiting.splice(0)) w();
    },
  };
}

/** A viewport tall enough that every photo box is mounted, so the DOM count is the shown count. */
function tallViewport(): void {
  Object.defineProperty(window, "innerHeight", { value: 100_000, configurable: true });
}

function shownCount(): number {
  return document.querySelectorAll("[data-photo-id]").length;
}

/** Brings the wall's end into view: every observed sentinel reports it is intersecting. */
async function reachEnd(io: { trigger: () => void }): Promise<void> {
  await act(async () => {
    io.trigger();
    await Promise.resolve();
  });
}

function shownIds(): string[] {
  return [...document.querySelectorAll<HTMLElement>("[data-photo-id]")].map((el) => el.dataset.photoId ?? "");
}

/** `n` photos in `year`, newest first by index: photo 0 is the newest. */
function yearPhotos(year: number, n: number, tags: string[] = ["sea"]): Photo[] {
  return Array.from({ length: n }, (_, i) =>
    makePhoto({
      id: photoId(`${String(year)}-n${String(i)}`),
      takenAt: `${String(year)}-12-01T${String(23 - Math.floor(i / 60)).padStart(2, "0")}:${String(59 - (i % 60)).padStart(2, "0")}:00`,
      tags: i % 2 === 0 ? ["cat"] : tags,
    }),
  );
}

afterEach(() => {
  Object.defineProperty(window, "innerHeight", { value: 768, configurable: true });
  Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
  vi.unstubAllGlobals();
});

describe("loading years", () => {
  it("AC-8.1: newest first, the default for a plain visit to /, loads only index.json and the newest year", async () => {
    installIntersectionObserver();
    const { source } = await renderSite(photos(), { url: "/" });
    await screen.findAllByRole("link", { name: /2024/ });
    expect((source as ReturnType<typeof fakeSource>).calls).toEqual(["index.json", "photos-2024.json"]);
  });

  it("AC-8.1: oldest first loads only index.json and the oldest year", async () => {
    installIntersectionObserver();
    const { source } = await renderSite(photos(), { url: "/?sort=oldest&year=all" });
    await screen.findAllByRole("link", { name: /2021/ });
    expect((source as ReturnType<typeof fakeSource>).calls).toEqual(["index.json", "photos-2021.json"]);
  });

  it("AC-8.1: a Load more press that needs more photos loads the next year in the sort direction", async () => {
    installIntersectionObserver();
    tallViewport();
    const user = userEvent.setup();
    const { source } = await renderSite(photos(), { url: "/?sort=newest&year=all" });
    const calls = (source as ReturnType<typeof fakeSource>).calls;
    await waitFor(() => {
      expect(shownCount()).toBe(3);
    });
    expect(calls).toEqual(["index.json", "photos-2024.json"]);
    // One press wants 60 photos: every remaining year loads, one at a time, newest first.
    await user.click(screen.getByRole("button", { name: "載入更多" }));
    await waitFor(() => {
      expect(calls).toEqual(["index.json", "photos-2024.json", "photos-2023.json", "photos-2022.json", "photos-2021.json"]);
    });
    await waitFor(() => {
      expect(shownCount()).toBe(12);
    });
    expect(screen.queryByRole("button", { name: "載入更多" })).toBeNull();
  });

  it("AC-8.1: a tag filter loads every year in parallel, one request each, with progress shown", async () => {
    installIntersectionObserver();
    const source = deferredSource(photos());
    await renderSite(photos(), { url: "/?tag=cat&year=all", source });
    await waitFor(() => {
      expect(source.calls.slice(1).sort()).toEqual(["photos-2021.json", "photos-2022.json", "photos-2023.json", "photos-2024.json"]);
    });
    // All four requests are out before any has answered.
    expect(await screen.findByText("正在載入相片（0/4 個年份）")).toBeInTheDocument();
    await act(async () => {
      source.release();
      await Promise.resolve();
    });
    expect(await screen.findByText("共 6 張相片")).toBeInTheDocument();
    expect(source.calls).toHaveLength(5);
  });

  it("AC-8.1: the recently added sort (sort=added) loads every year in parallel with progress", async () => {
    installIntersectionObserver();
    const source = deferredSource(photos());
    await renderSite(photos(), { url: "/?sort=added&year=all", source });
    await waitFor(() => {
      expect(source.calls.slice(1).sort()).toEqual(["photos-2021.json", "photos-2022.json", "photos-2023.json", "photos-2024.json"]);
    });
    // Every year is requested before any has answered, and progress is shown.
    expect(await screen.findByText("正在載入相片（0/4 個年份）")).toBeInTheDocument();
    await act(async () => {
      source.release();
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(document.querySelectorAll("[data-photo-id]")).toHaveLength(12);
    });
    // Only index.json and one request per year: nothing else is fetched.
    expect(source.calls).toHaveLength(5);
    expect(source.calls.every((c) => c === "index.json" || /^photos-\d{4}\.json$/.test(c))).toBe(true);
  });

  it("AC-8.1: tag counts come from index.json (all years) even when one year is loaded", async () => {
    installIntersectionObserver();
    await renderSite(photos());
    const chip = await screen.findByRole("button", { name: /cat/ });
    expect(chip).toHaveTextContent("6");
    expect(screen.getByRole("button", { name: /sea/ })).toHaveTextContent("6");
  });
});

describe("load more", () => {

  for (const [lang, label] of [["zh-TW", "載入更多"], ["en", "Load more"]] as const) {
    it(`AC-8.72: 75 photos show 30 with the button; one press shows 60 and removes it; scrolling to the end then shows 75 (${lang})`, async () => {
      const io = installIntersectionObserver();
      tallViewport();
      const user = userEvent.setup();
      const list = yearPhotos(2024, 75);
      await renderSite(list, { url: "/?year=2024", lang });
      await waitFor(() => {
        expect(shownCount()).toBe(30);
      });
      const order = list.map((p) => p.id);
      expect(shownIds()).toEqual(order.slice(0, 30));
      const button = screen.getByRole("button", { name: label });
      // The button sits in the footer that follows the photo area.
      const footer = screen.getByRole("contentinfo");
      expect(footer).toContainElement(button);
      const area = screen.getByRole("region", { name: lang === "en" ? /photos/i : /相片/ });
      expect(area).not.toContainElement(button);
      expect(area.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      // Before the press, reaching the end shows nothing more.
      expect(screen.queryByTestId("more-sentinel")).toBeNull();
      await reachEnd(io);
      expect(shownCount()).toBe(30);
      await user.click(button);
      await waitFor(() => {
        expect(shownCount()).toBe(60);
      });
      expect(shownIds()).toEqual(order.slice(0, 60));
      expect(screen.queryByRole("button", { name: label })).toBeNull();
      await reachEnd(io);
      await waitFor(() => {
        expect(shownCount()).toBe(75);
      });
      expect(shownIds()).toEqual(order);
      expect(screen.queryByRole("button", { name: label })).toBeNull();
      expect(screen.queryByTestId("more-sentinel")).toBeNull();
    });
  }

  it("AC-8.72: with 30 or fewer matching photos there is no button", async () => {
    installIntersectionObserver();
    tallViewport();
    await renderSite(yearPhotos(2024, 30), { url: "/?year=2024" });
    await waitFor(() => {
      expect(shownCount()).toBe(30);
    });
    expect(screen.queryByRole("button", { name: "載入更多" })).toBeNull();
  });

  it("AC-8.72: year=all newest first loads the next year files only after the press, until the page is full", async () => {
    const io = installIntersectionObserver();
    tallViewport();
    const user = userEvent.setup();
    const list = [...yearPhotos(2024, 20), ...yearPhotos(2023, 25), ...yearPhotos(2022, 40)];
    const { source } = await renderSite(list, { url: "/?year=all" });
    const calls = (source as ReturnType<typeof fakeSource>).calls;
    await waitFor(() => {
      expect(shownCount()).toBe(20);
    });
    expect(calls).toEqual(["index.json", "photos-2024.json"]);
    await user.click(screen.getByRole("button", { name: "載入更多" }));
    await waitFor(() => {
      expect(shownCount()).toBe(60);
    });
    expect(calls).toEqual(["index.json", "photos-2024.json", "photos-2023.json", "photos-2022.json"]);
    expect(shownIds()).toEqual(list.slice(0, 60).map((p) => p.id));
    expect(screen.queryByRole("button", { name: "載入更多" })).toBeNull();
    await reachEnd(io);
    await waitFor(() => {
      expect(shownCount()).toBe(85);
    });
    expect(calls).toHaveLength(4);
    expect(screen.queryByRole("button", { name: "載入更多" })).toBeNull();
  });

  it("AC-8.72: changing the tag, year or sort shows the first 30 of the new result again, with the button", async () => {
    installIntersectionObserver();
    tallViewport();
    const user = userEvent.setup();
    const list = [...yearPhotos(2024, 75), ...yearPhotos(2023, 75)];
    await renderSite(list, { url: "/?year=2024" });
    await waitFor(() => {
      expect(shownCount()).toBe(30);
    });
    const more = async (expected: number) => {
      await user.click(screen.getByRole("button", { name: "載入更多" }));
      await waitFor(() => {
        expect(shownCount()).toBe(expected);
      });
    };
    await more(60);
    await user.click(screen.getByRole("button", { name: /^cat/ }));
    await waitFor(() => {
      expect(shownCount()).toBe(30);
    });
    await more(38);
    await user.click(screen.getByRole("button", { name: /^2023/ }));
    await waitFor(() => {
      expect(shownCount()).toBe(30);
    });
    await more(38);
    await user.click(screen.getByRole("button", { name: /^cat/ }));
    await waitFor(() => {
      expect(shownCount()).toBe(30);
    });
    await more(60);
    await user.click(screen.getByRole("button", { name: /排序|sort/i }));
    await user.click(await screen.findByRole("menuitemradio", { name: /舊到新|oldest/i }));
    await waitFor(() => {
      expect(shownCount()).toBe(30);
    });
  });

  it("AC-8.72: going back from a photo shows as many photos as before, with no button, then restores the scroll", async () => {
    const io = installIntersectionObserver();
    tallViewport();
    const user = userEvent.setup();
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    window.scrollTo = scrollTo;
    const list = yearPhotos(2024, 75);
    await renderSite(list, { url: "/?year=2024" });
    await waitFor(() => {
      expect(shownCount()).toBe(30);
    });
    await user.click(screen.getByRole("button", { name: "載入更多" }));
    await waitFor(() => {
      expect(shownCount()).toBe(60);
    });
    await reachEnd(io);
    await waitFor(() => {
      expect(shownCount()).toBe(75);
    });
    Object.defineProperty(window, "scrollY", { value: 5200, configurable: true });
    const id = list[70]?.id ?? "";
    const link = document.querySelector<HTMLAnchorElement>(`[data-photo-id="${id}"] a`);
    if (link) await user.click(link);
    await waitFor(() => {
      expect(location()).toBe(`/photo/${id}`);
    });
    await screen.findByTestId("photo-details");
    scrollTo.mockClear();
    await user.click(screen.getByRole("button", { name: "回主頁" }));
    await waitFor(() => {
      expect(location()).toBe("/?year=2024");
    });
    await waitFor(() => {
      expect(shownCount()).toBe(75);
    });
    expect(screen.queryByRole("button", { name: "載入更多" })).toBeNull();
    expect(scrollTo).toHaveBeenCalledWith(0, 5200);
  });
});
