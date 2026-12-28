// Undated photos (W4.91, AC-8.64): last in both date sorts, never shown with a day, loaded from
// photos-unknown.json.
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Photo } from "@gallery/shared";
import { formatDate } from "@gallery/ui";
import en from "../../../locales/en.json";
import zh from "../../../locales/zh-TW.json";
import { previewTitle } from "../src/features/share-preview/preview.ts";
import { applyFilters, parseFilters } from "../src/gallery/filters.ts";
import { initialYears, loadPlan } from "../src/gallery/loading.ts";
import { indexOf, makePhoto, photoId } from "./fixtures.ts";
import { installIntersectionObserver, renderSite, wallIds, type FakeSource } from "./render.tsx";

const UNKNOWN = { "zh-TW": zh.common.dateUnknown, en: en.common.dateUnknown } as const;

/** Undated photos u1 < u2 = u3 (same takenAt, ids decide) and dated photos in 2024 and 2022. */
function photos(): Photo[] {
  const p = (key: string, takenAt: string, extra: Partial<Photo> = {}) => makePhoto({ id: photoId(key), takenAt, ...extra });
  return [
    p("d24-a", "2024-05-01T10:00:00+08:00"),
    p("u1", "2026-11-01T09:00:00", { dateSource: "file" }),
    p("d22-a", "2022-05-01T10:00:00+08:00", { dateSource: "manual" }),
    p("u2", "2026-11-02T09:00:00", { dateSource: "file" }),
    p("d24-b", "2024-07-01T10:00:00+08:00"),
    p("u3", "2026-11-02T09:00:00", { dateSource: "file" }),
    p("u-hidden", "2026-11-03T09:00:00", { dateSource: "file", hidden: true }),
  ];
}

const id = (key: string) => photoId(key);
const ids = (list: readonly Photo[]) => list.map((p) => p.id);
const calls = (source: unknown) => (source as FakeSource).calls;
/** u2 and u3 share takenAt: ordered by id ascending in both directions. */
const [tieFirst, tieSecond] = [id("u2"), id("u3")].sort();

describe("undated photos: order and load plan (unit)", () => {
  const visible = photos().filter((p) => !p.hidden);

  it("AC-8.64: newest first puts every undated photo after the dated ones, newest takenAt first then id", () => {
    expect(ids(applyFilters(visible, parseFilters("sort=newest")))).toEqual([id("d24-b"), id("d24-a"), id("d22-a"), tieFirst, tieSecond, id("u1")]);
  });

  it("AC-8.64: oldest first also puts every undated photo last, oldest takenAt first then id", () => {
    expect(ids(applyFilters(visible, parseFilters("sort=oldest")))).toEqual([id("d22-a"), id("d24-a"), id("d24-b"), id("u1"), tieFirst, tieSecond]);
  });

  it("AC-8.64: recently added keeps its order (uploadedAt, then takenAt newest, then id)", () => {
    const list = visible.map((p, i) => ({ ...p, uploadedAt: `2026-12-0${String(1 + (i % 2))}T00:00:00.000Z` }));
    const added = ids(applyFilters(list, parseFilters("sort=added")));
    const expected = [...list]
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt) || b.takenAt.replace(/[+-]\d{2}:\d{2}$/, "").localeCompare(a.takenAt.replace(/[+-]\d{2}:\d{2}$/, "")) || a.id.localeCompare(b.id))
      .map((p) => p.id);
    expect(added).toEqual(expected);
  });

  it("AC-8.1 AC-8.64: a date sort loads the first year file only, photos-unknown.json after the last year; all-years loading includes it", () => {
    const index = indexOf(photos());
    const newest = loadPlan(index, parseFilters("sort=newest"));
    expect(newest).toEqual({ mode: "progressive", years: [2024, 2022, "unknown"] });
    expect(initialYears(newest)).toEqual([2024]);
    const oldest = loadPlan(index, parseFilters("sort=oldest"));
    expect(initialYears(oldest)).toEqual([2022]);
    expect(loadPlan(index, parseFilters("")).years).toEqual([2024, 2022, "unknown"]);
    expect(loadPlan(index, parseFilters("tag=cat&sort=newest"))).toEqual({ mode: "all", years: [2024, 2022, "unknown"] });
    // Only undated photos: their file is the first one.
    expect(initialYears(loadPlan(indexOf(photos().filter((p) => p.dateSource === "file")), parseFilters("")))).toEqual(["unknown"]);
    // Without undated public photos nothing changes.
    const dated = indexOf(photos().filter((p) => p.dateSource !== "file"));
    expect(initialYears(loadPlan(dated, parseFilters("sort=newest")))).toEqual([2024]);
  });

  it("AC-8.64: the share preview title of an untitled undated photo is its full id, not a date", () => {
    const undated = makePhoto({ id: id("u1"), takenAt: "2026-11-01T09:00:00", dateSource: "file" });
    expect(previewTitle(undated)).toBe(id("u1"));
    expect(previewTitle({ ...undated, title: "Harbour" })).toBe("Harbour");
    expect(previewTitle(makePhoto({ id: id("d"), takenAt: "2024-05-01T10:00:00+08:00" }))).toBe("2024-05-01");
  });
});

describe("undated photos on the wall and the photo page", () => {
  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-8.64: newest first requests index.json and the newest year; "Load more" ends with the undated cards, which read Unknown (${lang})`, async () => {
      installIntersectionObserver();
      const r = await renderSite(photos(), { url: "/?sort=newest", lang });
      await waitFor(() => {
        expect(wallIds()).toEqual([id("d24-b"), id("d24-a")]);
      });
      expect(calls(r.source)).toEqual(["index.json", "photos-2024.json"]);
      await userEvent.click(screen.getByRole("button", { name: (lang === "en" ? en : zh).gallery.loadMore }));
      await waitFor(() => {
        expect(wallIds()).toEqual([id("d24-b"), id("d24-a"), id("d22-a"), tieFirst, tieSecond, id("u1")]);
      });
      expect(calls(r.source)).toEqual(["index.json", "photos-2024.json", "photos-2022.json", "photos-unknown.json"]);
      const card = document.querySelector<HTMLElement>(`[data-photo-id="${id("u1")}"]`);
      expect(card?.textContent).toContain(UNKNOWN[lang]);
      expect(card?.textContent).not.toContain(formatDate("2026-11-01T09:00:00", lang));
      const dated = document.querySelector<HTMLElement>(`[data-photo-id="${id("d24-a")}"]`);
      expect(dated?.textContent).toContain(formatDate("2024-05-01T10:00:00+08:00", lang));
      r.unmount();
    });

    it(`AC-8.64: an undated photo link loads only index.json and photos-unknown.json; Taken reads Unknown and JSON-LD has no dateCreated (${lang})`, async () => {
      installIntersectionObserver();
      const r = await renderSite(photos(), { url: `/photo/${id("u1")}`, lang });
      await screen.findByTestId("photo-details");
      expect(calls(r.source)).toEqual(["index.json", "photos-unknown.json"]);
      await userEvent.click(screen.getByRole("button", { name: lang === "en" ? "Full photo details" : "完整拍攝資訊" }));
      const table = screen.getByRole("table", { name: lang === "en" ? "EXIF details" : "EXIF 資訊" });
      const taken = within(table).getByRole("rowheader", { name: lang === "en" ? "Taken" : "拍攝時間" });
      expect(taken.closest("tr")?.querySelector("td")?.textContent).toBe(UNKNOWN[lang]);
      expect(table.textContent).not.toContain(formatDate("2026-11-01T09:00:00", lang));
      const ld = JSON.parse(document.querySelector('script[type="application/ld+json"]')?.textContent ?? "{}") as Record<string, unknown>;
      expect(ld.name).toBe(id("u1"));
      expect("dateCreated" in ld).toBe(false);
      expect(screen.getByRole("img", { name: new RegExp(UNKNOWN[lang]) })).toBeInTheDocument();
      r.unmount();
    });
  }

  it("AC-8.64: after the owner dates it and the site is rebuilt, the same link opens it from its year file", async () => {
    installIntersectionObserver();
    const dated = photos().map((p) => (p.id === id("u1") ? makePhoto({ ...p, takenAt: "2019-04-05T06:07:08", dateSource: "manual" }) : p));
    const r = await renderSite(dated, { url: `/photo/${id("u1")}` });
    await screen.findByTestId("photo-details");
    expect(calls(r.source)).toEqual(["index.json", "photos-2019.json"]);
    expect(screen.getByRole("heading", { level: 1, name: id("u1") })).toBeInTheDocument();
  });
});
