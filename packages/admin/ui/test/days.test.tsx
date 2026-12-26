// @vitest-environment jsdom
// The wall by day (W4.93, AC-7.25): order, grouping, packing into rows, and selecting a whole day.
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Photo } from "@gallery/shared";
import { md5Bytes } from "@gallery/shared/node";
import { makePhoto } from "../../test/fixtures.ts";
import { groupByDay, UNDATED, wallRows, weekdayOf } from "../days.ts";
import type { DayGroup } from "../days.ts";
import { entry, fakeApi, renderApp, sidebar, thumbButton, thumbOf, tr } from "./helpers.tsx";

const id = (n: number) => md5Bytes(`day-${n}`);
const thumbs = () => [...document.querySelectorAll<HTMLElement>('[data-testid="thumb"]')].map((el) => el.dataset.id ?? "");
const selected = () =>
  [...document.querySelectorAll<HTMLElement>('[data-testid="thumb"][aria-selected="true"]')].map((el) => el.dataset.id ?? "");
const heading = (day: string) => document.querySelector(`[data-day="${day}"]`) as HTMLElement;

/** Three on Dec 18 (one tagged), one on Dec 17, one on Nov 26 late in another time zone, two undated. */
function photos(): Photo[] {
  return [
    makePhoto({ id: id(0), takenAt: "2026-11-26T23:30:00-08:00" }),
    makePhoto({ id: id(1), takenAt: "2026-12-17T08:00:00" }),
    makePhoto({ id: id(2), takenAt: "2026-12-18T09:00:00", tags: ["party"] }),
    makePhoto({ id: id(3), takenAt: "2026-12-18T10:00:00" }),
    makePhoto({ id: id(4), takenAt: "2026-12-18T11:00:00" }),
    makePhoto({ id: id(5), takenAt: "2027-01-02T10:00:00", dateSource: "file" }),
    makePhoto({ id: id(6), takenAt: "2027-01-03T10:00:00", dateSource: "file" }),
  ];
}

describe("grouping and packing", () => {
  it("AC-7.25: groups by the written day, newest first, undated last", () => {
    expect(groupByDay(photos()).map((g) => [g.day, g.photos.map((p) => p.id)])).toEqual([
      ["2026-12-18", [id(4), id(3), id(2)]],
      ["2026-12-17", [id(1)]],
      ["2026-11-26", [id(0)]],
      [UNDATED, [id(6), id(5)]],
    ]);
    expect(weekdayOf("2026-12-18", "en")).toBe("Fri");
    expect(weekdayOf("2026-12-18", "zh-TW")).toBe("週五");
  });

  it("AC-7.25: groups share a row only when they fit whole; a long group continues without a second heading", () => {
    const group = (day: string, n: number): DayGroup => ({ day, photos: Array.from({ length: n }, (_, i) => makePhoto({ id: md5Bytes(`${day}-${i}`) })) });
    const rows = wallRows([group("a", 1), group("b", 2), group("c", 2), group("d", 6), group("e", 1), group("f", 1)], 4);
    expect(rows.map((r) => [r.heading, r.segments.map((s) => [s.group.day, s.photos.length, s.column])])).toEqual([
      [true, [["a", 1, 0], ["b", 2, 1]]],
      [true, [["c", 2, 0]]],
      [true, [["d", 4, 0]]],
      [false, [["d", 2, 0]]],
      [true, [["e", 1, 0], ["f", 1, 1]]],
    ]);
    expect(wallRows([], 4)).toEqual([]);
  });
});

describe("the wall by day", () => {
  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-7.25: each day has one heading with date and weekday; two or more photos add a count and a day button (${lang})`, async () => {
      const { user } = await renderApp({ api: fakeApi(photos()), lang });
      await waitFor(() => expect(thumbs()).toEqual([id(4), id(3), id(2), id(1), id(0), id(6), id(5)]));
      expect(document.querySelectorAll("[data-day]")).toHaveLength(4);
      expect(within(heading("2026-12-18")).getByRole("heading")).toHaveTextContent(lang === "en" ? "Fri, Dec 18, 2026" : "2026/12/18（週五）");
      expect(within(heading("2026-12-18")).getByText(tr(lang, "admin.wall.count", { count: 3 }))).toBeInTheDocument();
      expect(within(heading(UNDATED)).getByRole("heading")).toHaveTextContent(tr(lang, "admin.years.unknown"));
      expect(within(heading("2026-12-17")).queryByRole("button")).toBeNull();

      // The day joins what is already selected, and leaves it again.
      await user.click(thumbButton(id(1)));
      const day = () => within(heading("2026-12-18")).getByRole("button");
      expect(day()).toHaveTextContent(tr(lang, "admin.wall.selectDay"));
      await user.click(day());
      expect(selected()).toEqual([id(4), id(3), id(2), id(1)]);
      expect(day()).toHaveTextContent(tr(lang, "admin.wall.clearDay"));
      await user.click(day());
      expect(selected()).toEqual([id(1)]);
    });
  }

  it("regression: heading levels are not skipped, and thumbnails in the DOM are not lazy", async () => {
    await renderApp({ api: fakeApi(photos()) });
    await waitFor(() => expect(thumbs()).toHaveLength(7));
    let previous = 0;
    for (const h of screen.getAllByRole("heading")) {
      const level = Number(h.tagName.slice(1));
      if (previous > 0) expect(level, h.textContent).toBeLessThanOrEqual(previous + 1);
      previous = level;
    }
    for (const img of document.querySelectorAll('[data-testid="thumb"] img')) expect(img).toHaveAttribute("loading", "eager");
  });

  it("AC-7.25: under a filter the day button selects only the photos shown", async () => {
    const { user } = await renderApp({ api: fakeApi(photos()), lang: "en" });
    await waitFor(() => expect(thumbs()).toHaveLength(7));
    await user.click(entry(sidebar("en"), tr("en", "admin.filing.unfiled")));
    await user.click(within(heading("2026-12-18")).getByRole("button"));
    await user.click(screen.getByRole("button", { name: tr("en", "admin.batch.hide") , hidden: true }));
    await user.click(entry(sidebar("en"), tr("en", "admin.sidebar.all")));
    await user.click(entry(sidebar("en"), tr("en", "admin.filter.hidden")));
    await waitFor(() => expect(thumbs()).toEqual([id(4), id(3)]));
  });

  it("AC-7.25: a thumbnail's selection button adds or removes only that photo without a modifier key", async () => {
    const { user } = await renderApp({ api: fakeApi(photos()), lang: "en" });
    await waitFor(() => expect(thumbs()).toHaveLength(7));
    const box = (n: number) => thumbOf(id(n)).querySelector("[data-select-photo]") as HTMLElement;
    expect(box(4)).toHaveAccessibleName(tr("en", "admin.wall.selectPhoto"));
    await user.click(box(4));
    await user.click(box(1));
    expect(selected()).toEqual([id(4), id(1)]);
    expect(box(4)).toHaveAccessibleName(tr("en", "admin.wall.deselectPhoto"));
    await user.click(box(4));
    expect(selected()).toEqual([id(1)]);
  });

  it("AC-7.25: Shift-click and Right follow the display order across days", async () => {
    const { user } = await renderApp({ api: fakeApi(photos()), lang: "en" });
    await waitFor(() => expect(thumbs()).toHaveLength(7));
    await user.click(thumbButton(id(2)));
    await user.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
    expect(selected()).toEqual([id(6)]);
    await user.keyboard("{Shift>}");
    await user.click(thumbButton(id(2)));
    await user.keyboard("{/Shift}");
    expect(selected()).toEqual([id(2), id(1), id(0), id(6)]);
  });
});
