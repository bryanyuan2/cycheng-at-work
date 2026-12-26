import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Photo } from "@gallery/shared";
import type { DataSource } from "../src/data/source.ts";
import { makePhoto, photoId } from "./fixtures.ts";
import { fakeSource, installIntersectionObserver, location, renderSite } from "./render.tsx";

const ID = photoId("main");
const LANGS = ["zh-TW", "en"] as const;
const PHONE_SHOT = { camera: " Apple iPhone 16 Pro ", lens: "back camera", focalLength: 6.8, focalLength35: 34, fNumber: 1.8, exposureTime: 1 / 96, iso: 160, exposureBias: 0.7 };
const MORE = { "zh-TW": "完整拍攝資訊", en: "Full photo details" } as const;

async function open(list: Photo[], options: Parameters<typeof renderSite>[1] = {}) {
  const io = installIntersectionObserver();
  const r = await renderSite(list, { url: `/photo/${ID}`, ...options });
  await screen.findByTestId("photo-details");
  return { ...r, io };
}

/** Renders the wall at `url` and opens a photo from it. */
async function openFromWall(list: Photo[], url: string, id = ID, source?: DataSource) {
  const user = userEvent.setup();
  installIntersectionObserver();
  const r = await renderSite(list, { url, ...(source ? { source } : {}) });
  const link = await waitFor(() => {
    const a = document.querySelector<HTMLAnchorElement>(`[data-photo-id="${id}"] a`);
    expect(a).not.toBeNull();
    return a as HTMLAnchorElement;
  });
  await user.click(link);
  await screen.findByTestId("photo-details");
  return { ...r, user };
}

describe("EXIF summary and folded table", () => {
  for (const lang of LANGS) {
    const sep = lang === "en" ? ", " : "，";
    it(`AC-8.80: the summary shows without a click, the table only after one (${lang})`, async () => {
      const user = userEvent.setup();
      await open([makePhoto({ id: ID, tags: ["cat"], exif: PHONE_SHOT })], { lang });
      const lines = [...screen.getByTestId("exif-summary").querySelectorAll("p")];
      expect(lines.map((p) => p.textContent)).toEqual(["Apple iPhone 16 Pro", ["34 mm", "f/1.8", "1/96 s", "ISO 160"].join(sep)]);
      expect(lines[0]).toHaveClass("font-semibold");
      const more = screen.getByRole("button", { name: MORE[lang] });
      expect(more).toHaveAttribute("aria-expanded", "false");
      expect(screen.queryByRole("table")).toBeNull();
      await user.click(more);
      expect(more).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByRole("table")).toBeInTheDocument();
      await user.keyboard("{Enter}");
      expect(screen.queryByRole("table")).toBeNull();
      await user.keyboard(" ");
      expect(screen.getByRole("table")).toBeInTheDocument();
    });

    it(`AC-8.80: a missing field leaves no separator, and nothing at all leaves no summary (${lang})`, async () => {
      const cases: [Photo["exif"], string[] | null][] = [
        [{ ...PHONE_SHOT, focalLength35: undefined }, ["Apple iPhone 16 Pro", ["6.8 mm", "f/1.8", "1/96 s", "ISO 160"].join(sep)]],
        [{ ...PHONE_SHOT, focalLength: undefined }, ["Apple iPhone 16 Pro", ["f/1.8", "1/96 s", "ISO 160"].join(sep)]],
        [{ ...PHONE_SHOT, fNumber: undefined, iso: undefined }, ["Apple iPhone 16 Pro", ["34 mm", "1/96 s"].join(sep)]],
        [{ ...PHONE_SHOT, camera: undefined }, [["34 mm", "f/1.8", "1/96 s", "ISO 160"].join(sep)]],
        [{ camera: "Olympus" }, ["Olympus"]],
        [{ lens: "Only a lens", exposureBias: 1 }, null],
      ];
      for (const [exif, expected] of cases) {
        const r = await open([makePhoto({ id: ID, exif })], { lang });
        const summary = screen.queryByTestId("exif-summary");
        expect(summary && [...summary.querySelectorAll("p")].map((p) => p.textContent)).toEqual(expected);
        expect(screen.getByRole("button", { name: MORE[lang] })).toBeInTheDocument();
        r.unmount();
      }
    });
  }

  it("AC-8.80: the table stays open when going to the next photo", async () => {
    const user = userEvent.setup();
    await open([makePhoto({ id: ID, takenAt: "2024-05-02T10:00:00" }), makePhoto({ id: photoId("b"), takenAt: "2024-05-01T10:00:00", exif: { camera: "Second" } })]);
    await user.click(screen.getByRole("button", { name: MORE["zh-TW"] }));
    await user.click(screen.getByRole("button", { name: "下一張" }));
    await waitFor(() => {
      expect(screen.getByRole("table")).toHaveTextContent("Second");
    });
  });

  it("AC-8.80: the license heading is as bold as the column's other headings", async () => {
    await open([makePhoto({ id: ID, geo: { lat: 25, lng: 121 } })]);
    expect(screen.getByRole("heading", { name: "授權" })).toHaveClass("font-semibold");
    expect(screen.getByRole("heading", { name: "拍攝地點" })).toHaveClass("font-semibold");
    expect(screen.getByRole("link", { name: "CC BY-NC-SA 4.0" })).not.toHaveClass("font-medium");
  });
});

describe("position and return button", () => {
  const list = [
    makePhoto({ id: photoId("a"), takenAt: "2024-08-01T09:00:00", tags: ["cat"] }),
    makePhoto({ id: ID, takenAt: "2024-05-01T09:00:00", tags: ["cat"] }),
    makePhoto({ id: photoId("b"), takenAt: "2024-02-01T09:00:00" }),
    makePhoto({ id: photoId("old"), takenAt: "2021-02-01T09:00:00" }),
  ];

  it("AC-8.81: reads the position in both languages, counted in the photo's year when opened directly", async () => {
    for (const [lang, text] of [["zh-TW", "第 2 張，共 3 張"], ["en", "Photo 2 of 3"]] as const) {
      const r = await open(list, { lang });
      expect(within(screen.getByTestId("photo-position")).getByText(text)).toBeInTheDocument();
      expect(within(screen.getByTestId("photo-position")).getByText("2 / 3")).toHaveAttribute("aria-hidden", "true");
      r.unmount();
    }
  });

  it("AC-8.81 AC-8.41: opened from the wall both follow its filters", async () => {
    const tagged = await openFromWall(list, "/?tag=cat");
    expect(screen.getByText("第 2 張，共 2 張")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "回到 2024 年相片" })).toBeInTheDocument();
    tagged.unmount();
    // Nothing is counted from files that are not there yet; the last loaded photo brings the next file.
    const { source, user } = await openFromWall(list, "/?year=all");
    expect(screen.getByText("第 2 張，共 4 張")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "回主頁" })).toBeInTheDocument();
    const { calls } = source as ReturnType<typeof fakeSource>;
    expect(calls).not.toContain("photos-2021.json");
    await user.click(screen.getByRole("button", { name: "下一張" }));
    await waitFor(() => {
      expect(calls).toContain("photos-2021.json");
      expect(screen.getByRole("button", { name: "下一張" })).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: "下一張" }));
    expect(await screen.findByText("第 4 張，共 4 張")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "下一張" })).toBeDisabled();
  });
});

describe("next photo in a file that failed to load", () => {
  it("AC-8.81: the next button stays enabled and asks for the file again", async () => {
    const list = [makePhoto({ id: ID, takenAt: "2024-05-01T09:00:00" }), makePhoto({ id: photoId("old"), takenAt: "2021-02-01T09:00:00" })];
    const good = fakeSource(list);
    let online = false;
    let tries = 0;
    const source = {
      loadIndex: () => good.loadIndex(),
      loadYear: (year: Parameters<typeof good.loadYear>[0]) => {
        if (year !== 2021) return good.loadYear(year);
        tries++;
        return online ? good.loadYear(year) : Promise.reject(new Error("offline"));
      },
    };
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { user } = await openFromWall(list, "/?year=all", ID, source);
    await waitFor(() => {
      expect(tries).toBe(1);
    });
    const next = await screen.findByRole("button", { name: "下一張" });
    await waitFor(() => {
      expect(next).toBeEnabled();
    });
    online = true;
    await user.click(next);
    await waitFor(() => {
      expect(tries).toBe(2);
    });
    await user.keyboard("{ArrowRight}");
    await waitFor(() => {
      expect(location()).toBe(`/photo/${photoId("old")}`);
    });
    error.mockRestore();
  });
});

describe("same-day strip", () => {
  const day = (key: string, hour: string, extra: Partial<Photo> = {}) => makePhoto({ id: key === "main" ? ID : photoId(key), takenAt: `2024-05-01T${hour}:00:00+08:00`, ...extra });
  const list = [
    day("late", "18"),
    day("main", "12", { title: "Stage", tags: ["party"] }),
    day("early", "08"),
    day("secret", "09", { hidden: true }),
    makePhoto({ id: photoId("other-day"), takenAt: "2024-05-02T00:00:00+08:00" }),
    makePhoto({ id: photoId("undated"), takenAt: "2024-05-01T10:00:00", dateSource: "file" }),
  ];
  const hrefs = () => within(screen.getByTestId("same-day")).getAllByRole("link").map((a) => a.getAttribute("href"));

  for (const lang of LANGS) {
    it(`AC-8.83: lists the day's public photos with their number, the shown one marked (${lang})`, async () => {
      const { source, io } = await open(list, { lang });
      const strip = screen.getByRole("navigation", { name: lang === "en" ? "Same day" : "同一天" });
      expect(strip).toHaveTextContent(lang === "en" ? "Same day3 photos" : "同一天3 張");
      expect(hrefs()).toEqual([`/photo/${photoId("late")}`, `/photo/${ID}`, `/photo/${photoId("early")}`]);
      const current = within(strip).getAllByRole("link").filter((a) => a.getAttribute("aria-current") === "true");
      expect(current.map((a) => a.getAttribute("href"))).toEqual([`/photo/${ID}`]);
      expect(current[0]).toHaveAccessibleName(/Stage/);
      expect((source as ReturnType<typeof fakeSource>).calls).toEqual(["index.json", "photos-2024.json"]);
      // No thumbnail is requested before the observer reports it near.
      expect(strip.querySelectorAll("img")).toHaveLength(0);
      act(() => {
        io.trigger();
      });
      expect([...strip.querySelectorAll("img")].map((i) => i.getAttribute("src"))).toEqual(
        [photoId("late"), ID, photoId("early")].map((id) => `https://cdn.example.test/thumb/${id}.webp`),
      );
      for (const img of strip.querySelectorAll("img")) expect(img).toHaveAttribute("fetchpriority", "low");
    });
  }

  it("AC-8.83: ignores the tag filter, follows the sort, and the back button still returns to the wall", async () => {
    const { user } = await openFromWall(list, "/?tag=party&sort=oldest");
    expect(hrefs()).toEqual([`/photo/${photoId("early")}`, `/photo/${ID}`, `/photo/${photoId("late")}`]);
    await user.click(within(screen.getByTestId("same-day")).getAllByRole("link")[2] as HTMLElement);
    await waitFor(() => {
      expect(location()).toBe(`/photo/${photoId("late")}`);
    });
    await user.click(screen.getByRole("button", { name: "回到 2024 年相片" }));
    await waitFor(() => {
      expect(location()).toBe("/?tag=party&sort=oldest");
    });
  });

  it("AC-8.83: no strip for a photo alone on its day, one whose only company is hidden, or an undated photo", async () => {
    for (const photos of [
      [day("main", "12"), makePhoto({ id: photoId("other-day"), takenAt: "2024-05-02T00:00:00+08:00" })],
      [day("main", "12"), day("secret", "09", { hidden: true })],
      [day("main", "12", { dateSource: "file", year: undefined }), day("undated", "12", { dateSource: "file", year: undefined })],
    ]) {
      const r = await open(photos);
      expect(screen.queryByTestId("same-day")).toBeNull();
      r.unmount();
    }
  });
});
