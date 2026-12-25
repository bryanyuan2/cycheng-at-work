import { act, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { buildIndex, type GalleryIndex, type Photo, photoYearKey } from "@gallery/shared";
import type { DataSource } from "../src/data/source.ts";
import { makePhoto, photoId } from "./fixtures.ts";
import { fakeSource, installIntersectionObserver, renderSite } from "./render.tsx";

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

  it("AC-8.1: the scroll sentinel loads the next year in the sort direction", async () => {
    const io = installIntersectionObserver();
    const { source } = await renderSite(photos(), { url: "/?sort=newest&year=all" });
    const calls = (source as ReturnType<typeof fakeSource>).calls;
    await waitFor(() => {
      expect(screen.getByTestId("year-sentinel")).toBeInTheDocument();
    });
    await act(async () => {
      io.trigger();
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(calls).toEqual(["index.json", "photos-2024.json", "photos-2023.json"]);
    });
    await act(async () => {
      io.trigger();
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(calls).toEqual(["index.json", "photos-2024.json", "photos-2023.json", "photos-2022.json"]);
    });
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
