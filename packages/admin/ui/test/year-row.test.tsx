// @vitest-environment jsdom
// The admin year row (AC-7.21): year chips, Unknown year, the Untagged and Hidden toggles.
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Photo } from "@gallery/shared";
import { md5Bytes } from "@gallery/shared/node";
import { makePhoto } from "../../test/fixtures.ts";
import { fakeApi, renderApp, thumbButton, tr } from "./helpers.tsx";

const thumbs = () => [...document.querySelectorAll<HTMLElement>('[data-testid="thumb"]')].map((el) => el.dataset.id ?? "");
const selected = () => [...document.querySelectorAll('[data-testid="thumb"][aria-selected="true"]')];
const id = (n: number) => md5Bytes(`year-row-${n}`);

/** 2024 x3 (one hidden), 2023 x2 (one untagged), two without an EXIF date (file dates in 2022). */
function photos(): Photo[] {
  const at = (n: number, takenAt: string, extra: Partial<Photo> = {}) => makePhoto({ id: id(n), takenAt, tags: ["x"], ...extra });
  return [
    at(0, "2024-05-01T10:00:00", { tags: ["x", "y"] }),
    at(1, "2024-06-01T10:00:00", { hidden: true }),
    at(2, "2024-07-01T10:00:00", { tags: [] }),
    at(3, "2023-05-01T10:00:00"),
    at(4, "2023-06-01T10:00:00", { tags: [] }),
    at(5, "2022-05-01T10:00:00", { dateSource: "file", tags: [] }),
    at(6, "2022-06-01T10:00:00", { dateSource: "file", hidden: true }),
  ];
}

const row = () => screen.getByRole("toolbar", { name: tr("en", "admin.years.label") });
const chips = () => within(row()).getAllByRole("button");
const chipNamed = (re: RegExp | string) => within(row()).getByRole("button", { name: re });
const hasCheck = (el: HTMLElement) => el.querySelector("svg") !== null;

async function setup() {
  const list = photos();
  const utils = await renderApp({ api: fakeApi(list), lang: "en" });
  await waitFor(() => expect(thumbs()).toHaveLength(list.length));
  return { ...utils, list };
}

describe("admin year row", () => {
  it("AC-7.21: holds All years, the dated years newest first with counts (hidden included), Unknown year, then Untagged and Hidden", async () => {
    await setup();
    expect(chips().map((c) => c.textContent)).toEqual([
      tr("en", "admin.years.all"),
      "20243",
      "20232",
      `${tr("en", "admin.years.unknown")}2`,
      tr("en", "admin.filter.untagged"),
      tr("en", "admin.filter.hidden"),
    ]);
    expect(chipNamed(tr("en", "admin.years.all"))).toHaveAttribute("aria-pressed", "true");
    // The row sits under the common tags row and above the selection row.
    const toolbars = screen.getAllByRole("toolbar");
    expect(toolbars.indexOf(row())).toBeGreaterThan(toolbars.indexOf(screen.getByRole("toolbar", { name: tr("en", "admin.commonTags.title") })));
  });

  it("AC-7.21: Unknown year is absent without file-dated photos", async () => {
    await renderApp({ api: fakeApi([makePhoto({ id: id(0) })]), lang: "en" });
    await waitFor(() => expect(thumbs()).toHaveLength(1));
    expect(within(row()).queryByRole("button", { name: new RegExp(tr("en", "admin.years.unknown")) })).toBeNull();
  });

  it("AC-7.21: one year at a time; Unknown year shows file-dated photos; choosing it again or All years clears it", async () => {
    const { user, list } = await setup();
    await user.click(chipNamed(/^2024/));
    await waitFor(() => expect(thumbs().sort()).toEqual([id(0), id(1), id(2)].sort()));
    expect(chipNamed(/^2024/)).toHaveAttribute("aria-pressed", "true");
    expect(hasCheck(chipNamed(/^2024/))).toBe(true);
    expect(chipNamed(/^2023/)).toHaveAttribute("aria-pressed", "false");
    expect(hasCheck(chipNamed(/^2023/))).toBe(false);
    expect(chipNamed(tr("en", "admin.years.all"))).toHaveAttribute("aria-pressed", "false");

    await user.click(chipNamed(/^2023/));
    await waitFor(() => expect(thumbs().sort()).toEqual([id(3), id(4)].sort()));
    expect(chipNamed(/^2024/)).toHaveAttribute("aria-pressed", "false");

    await user.click(chipNamed(new RegExp(tr("en", "admin.years.unknown"))));
    await waitFor(() => expect(thumbs().sort()).toEqual([id(5), id(6)].sort()));
    await user.click(chipNamed(new RegExp(tr("en", "admin.years.unknown"))));
    await waitFor(() => expect(thumbs()).toHaveLength(list.length));

    await user.click(chipNamed(/^2024/));
    await user.click(chipNamed(tr("en", "admin.years.all")));
    await waitFor(() => expect(thumbs()).toHaveLength(list.length));
    expect(chipNamed(tr("en", "admin.years.all"))).toHaveAttribute("aria-pressed", "true");
  });

  it("AC-7.21: Untagged and Hidden toggle independently, combine with year and tags, and counts never change", async () => {
    const { user } = await setup();
    const before = chips().slice(0, 4).map((c) => c.textContent);
    await user.click(chipNamed(tr("en", "admin.filter.untagged")));
    await waitFor(() => expect(thumbs().sort()).toEqual([id(2), id(4), id(5)].sort()));
    expect(chipNamed(tr("en", "admin.filter.untagged"))).toHaveAttribute("aria-pressed", "true");
    expect(hasCheck(chipNamed(tr("en", "admin.filter.untagged")))).toBe(true);
    expect(chipNamed(tr("en", "admin.filter.hidden"))).toHaveAttribute("aria-pressed", "false");

    await user.click(chipNamed(/^2023/));
    await waitFor(() => expect(thumbs()).toEqual([id(4)]));
    await user.click(chipNamed(/^2023/));
    await user.click(chipNamed(tr("en", "admin.filter.untagged")));
    await user.click(chipNamed(tr("en", "admin.filter.hidden")));
    await waitFor(() => expect(thumbs().sort()).toEqual([id(1), id(6)].sort()));

    // A tag, Hidden and the Unknown year together: photo 6 only.
    await user.click(screen.getByRole("button", { name: /^x/ }));
    await user.click(chipNamed(new RegExp(tr("en", "admin.years.unknown"))));
    await waitFor(() => expect(thumbs()).toEqual([id(6)]));
    await user.click(chipNamed(tr("en", "admin.filter.untagged")));
    await waitFor(() => expect(thumbs()).toEqual([]));
    expect(chips().slice(0, 4).map((c) => c.textContent)).toEqual(before);
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
  });

  it("AC-7.21: changing a chip clears the selection", async () => {
    const { user } = await setup();
    await user.click(thumbButton(id(0)));
    expect(selected()).toHaveLength(1);
    await user.click(chipNamed(/^2023/));
    expect(selected()).toHaveLength(0);
    await user.click(thumbButton(id(3)));
    expect(selected()).toHaveLength(1);
    await user.click(chipNamed(tr("en", "admin.filter.hidden")));
    expect(selected()).toHaveLength(0);
  });

  it("AC-7.21: Right and Left move focus with wrap-around and never change the selected photo", async () => {
    const { user } = await setup();
    await user.click(thumbButton(id(0)));
    expect(selected()).toHaveLength(1);
    const all = chips();
    const last = all[all.length - 1] as HTMLElement;
    all[0]?.focus();
    await user.keyboard("{ArrowRight}");
    expect(all[1]).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(all[0]).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(last).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(all[0]).toHaveFocus();
    // The selection and the edit panel still show the first photo.
    expect(selected().map((e) => (e as HTMLElement).dataset.id)).toEqual([id(0)]);
  });
});

describe("admin chip rows keep their height", () => {
  it("AC-12.9: regression: the tag bar, common tags and year rows always reserve their scrollbar, so selecting a chip never grows them", async () => {
    await setup();
    const rows = ["admin.filter.tagBar", "admin.commonTags.title", "admin.years.label"].map((key) =>
      screen.getByRole("toolbar", { name: tr("en", key) }),
    );
    for (const r of rows) {
      const classes = r.className.split(/\s+/);
      expect(classes).toContain("overflow-x-scroll");
      expect(classes).not.toContain("overflow-x-auto");
    }
  });
});
