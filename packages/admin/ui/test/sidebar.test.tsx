// @vitest-environment jsdom
// The filter sidebar (W4.93; AC-7.21 and AC-7.26): groups, counts, single choice, years, tag search, and
// the wall heading that names the filter.
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Photo } from "@gallery/shared";
import { md5Bytes } from "@gallery/shared/node";
import { makePhoto } from "../../test/fixtures.ts";
import { entriesIn, entry, fakeApi, renderApp, sidebar, sidebarGroup, thumbButton, tr } from "./helpers.tsx";

const LANGS = ["zh-TW", "en"] as const;
const thumbs = () => [...document.querySelectorAll<HTMLElement>('[data-testid="thumb"]')].map((el) => el.dataset.id ?? "");
const selected = () => [...document.querySelectorAll('[data-testid="thumb"][aria-selected="true"]')];
const id = (n: number) => md5Bytes(`sidebar-${n}`);
const texts = (el: HTMLElement) => entriesIn(el).map((b) => b.textContent);
const en = (key: string) => entry(sidebar("en"), tr("en", key));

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

async function setup(list = photos(), common: string[] = []) {
  const utils = await renderApp({ api: fakeApi(list, {}, common), lang: "en" });
  await waitFor(() => expect(thumbs()).toHaveLength(list.length));
  return utils;
}

describe("admin sidebar", () => {
  for (const lang of LANGS) {
    it(`AC-7.21: holds To do, Photos, Common tags and Year taken in this order, each entry with its count over all photos (${lang})`, async () => {
      await renderApp({ api: fakeApi(photos()), lang });
      await waitFor(() => expect(thumbs()).toHaveLength(7));
      const keys = ["admin.sidebar.todo", "admin.sidebar.photos", "admin.commonTags.title", "admin.years.label"];
      expect(within(sidebar(lang)).getAllByRole("group")).toEqual(keys.map((key) => sidebarGroup(lang, key)));
      expect(texts(sidebarGroup(lang, "admin.sidebar.todo"))).toEqual([`${tr(lang, "admin.filing.unfiled")}3`, `${tr(lang, "admin.years.unknown")}2`]);
      expect(texts(sidebarGroup(lang, "admin.sidebar.photos"))).toEqual([
        `${tr(lang, "admin.sidebar.all")}7`,
        `${tr(lang, "admin.filing.filed")}4`,
        `${tr(lang, "admin.filter.hidden")}2`,
      ]);
      expect(texts(sidebarGroup(lang, "admin.years.label"))).toEqual(["20243", "20232"]);
      expect(entry(sidebar(lang), tr(lang, "admin.sidebar.all"))).toHaveAttribute("aria-pressed", "true");
    });
  }

  for (const lang of LANGS) {
    it(`AC-7.21: opens with Unfiled alone, showing exactly the photos with no tag; All photos shows the rest (${lang})`, async () => {
      const { user } = await renderApp({ api: fakeApi(photos()), lang, initialFilter: true });
      await waitFor(() => expect(thumbs()).toEqual([id(2), id(4), id(5)]));
      const on = entriesIn(sidebar(lang)).filter((b) => b.getAttribute("aria-pressed") === "true");
      expect(on).toEqual([entry(sidebar(lang), tr(lang, "admin.filing.unfiled"))]);
      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(tr(lang, "admin.filing.unfiled"));
      expect(selected()).toHaveLength(0);
      await user.click(entry(sidebar(lang), tr(lang, "admin.sidebar.all")));
      await waitFor(() => expect(thumbs()).toHaveLength(7));
    });
  }

  it("AC-7.21: Unknown year is absent without file-dated photos", async () => {
    await setup([makePhoto({ id: id(0) })]);
    expect(texts(sidebarGroup("en", "admin.sidebar.todo"))).toEqual([`${tr("en", "admin.filing.unfiled")}1`]);
  });

  it("AC-7.21: one year at a time; Unknown year and a year turn each other off; choosing it again clears it", async () => {
    const { user } = await setup();
    await user.click(entry(sidebar("en"), "2024"));
    await waitFor(() => expect(thumbs()).toEqual([id(2), id(1), id(0)]));
    expect(entry(sidebar("en"), "2024")).toHaveAttribute("aria-pressed", "true");
    await user.click(entry(sidebar("en"), "2023"));
    await waitFor(() => expect(thumbs()).toEqual([id(4), id(3)]));
    expect(entry(sidebar("en"), "2024")).toHaveAttribute("aria-pressed", "false");
    await user.click(en("admin.years.unknown"));
    await waitFor(() => expect(thumbs()).toEqual([id(6), id(5)]));
    expect(entry(sidebar("en"), "2023")).toHaveAttribute("aria-pressed", "false");
    await user.click(en("admin.years.unknown"));
    await waitFor(() => expect(thumbs()).toHaveLength(7));
  });

  const pressed = () => entriesIn(sidebar("en")).filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.querySelector("span")?.textContent);
  const heading = () => screen.getByRole("heading", { level: 1 }).textContent;

  it("AC-7.21: one label at a time across the groups; choosing it again clears it", async () => {
    const { user } = await setup();
    const labels: [string, number[]][] = [
      ["2024", [2, 1, 0]],
      ["x", [3, 1, 0, 6]],
      [tr("en", "admin.filter.hidden"), [1, 6]],
      ["y", [0]],
      [tr("en", "admin.filing.filed"), [3, 1, 0, 6]],
      ["2023", [4, 3]],
    ];
    for (const [label, ids] of labels) {
      await user.click(entry(sidebar("en"), label));
      await waitFor(() => expect([...thumbs()].sort()).toEqual(ids.map(id).sort()));
      expect(pressed()).toEqual([label]);
      expect(heading()).toBe(label);
    }
    await user.click(entry(sidebar("en"), "2023"));
    expect(pressed()).toEqual([tr("en", "admin.sidebar.all")]);
  });

  it("AC-7.21: the To do entries combine with each other and with a label, counts never change, and All photos clears everything", async () => {
    const { user } = await setup();
    const [unfiled, unknown, hidden] = [tr("en", "admin.filing.unfiled"), tr("en", "admin.years.unknown"), tr("en", "admin.filter.hidden")];
    const before = texts(sidebar("en"));
    expect(heading()).toBe(tr("en", "admin.sidebar.all"));
    await user.click(en("admin.filing.unfiled"));
    await user.click(en("admin.years.unknown"));
    await waitFor(() => expect(thumbs()).toEqual([id(5)]));
    expect(pressed()).toEqual([unfiled, unknown]);
    expect(heading()).toBe(`${unfiled} · ${unknown}`);
    expect(screen.getByText(tr("en", "admin.wall.count", { count: 1 }))).toBeInTheDocument();

    // A year turns Unknown year off and keeps Unfiled.
    await user.click(entry(sidebar("en"), "2023"));
    await waitFor(() => expect(thumbs()).toEqual([id(4)]));
    expect(pressed()).toEqual([unfiled, "2023"]);
    // Unknown year turns the year off; a tag turns Unfiled off.
    await user.click(en("admin.years.unknown"));
    expect(pressed()).toEqual([unfiled, unknown]);
    await user.click(entry(sidebar("en"), "x"));
    await waitFor(() => expect(thumbs()).toEqual([id(6)]));
    expect(pressed()).toEqual([unknown, "x"]);
    await user.click(en("admin.filter.hidden"));
    expect(pressed()).toEqual([unknown, hidden]);
    expect(heading()).toBe(`${unknown} · ${hidden}`);
    expect(texts(sidebar("en"))).toEqual(before);

    await user.click(en("admin.sidebar.all"));
    await waitFor(() => expect(thumbs()).toHaveLength(7));
    expect(pressed()).toEqual([tr("en", "admin.sidebar.all")]);
  });

  it("AC-7.21: changing an entry clears the selection, and Manage opens tag management", async () => {
    const { user } = await setup();
    for (const key of ["admin.filing.filed", "admin.filter.hidden", "admin.sidebar.all"]) {
      const first = thumbs()[0] as string;
      await user.click(thumbButton(first));
      expect(selected()).toHaveLength(1);
      await user.click(en(key));
      expect(selected()).toHaveLength(0);
    }
    await user.click(screen.getByRole("button", { name: tr("en", "admin.sidebar.manage") }));
    expect(await screen.findByRole("dialog", { name: tr("en", "admin.tags.manage") })).toBeInTheDocument();
  });

  it("AC-7.21: with 6 years the 4 newest are listed, a button lists all, and a selected older year stays", async () => {
    const list = Array.from({ length: 6 }, (_, i) => makePhoto({ id: id(i), takenAt: `${2019 + i}-01-01T10:00:00`, tags: ["x"] }));
    const { user } = await setup(list);
    const years = () => texts(sidebarGroup("en", "admin.years.label"));
    expect(years()).toEqual(["20241", "20231", "20221", "20211"]);
    await user.click(screen.getByRole("button", { name: tr("en", "admin.years.showAll", { count: 6 }) }));
    expect(years()).toEqual(["20241", "20231", "20221", "20211", "20201", "20191"]);
    await user.click(entry(sidebar("en"), "2019"));
    await waitFor(() => expect(thumbs()).toEqual([id(0)]));
    await user.click(screen.getByRole("button", { name: tr("en", "admin.years.showFewer") }));
    expect(years()).toEqual(["20241", "20231", "20221", "20211", "20191"]);
  });

  it("AC-7.26: the search lists every tag containing the text, common or not; clearing it brings the common tags back", async () => {
    const tags = [["Night Market"], ["night walk", "sea"], ["sea"], ["food"]].map((t) => t.map((x) => x.toLowerCase()));
    const list = tags.map((t, i) => makePhoto({ id: id(i), takenAt: `2024-01-0${1 + i}T10:00:00`, tags: t }));
    const { user } = await setup(list, ["food", "nightshift"]);
    const group = () => sidebarGroup("en", "admin.commonTags.title");
    const field = screen.getByRole("searchbox", { name: tr("en", "admin.sidebar.searchTags", { count: 5 }) });
    expect(texts(group())).toEqual(["food1", "nightshift0"]);
    await user.type(field, "NIGHT");
    expect(texts(group())).toEqual(["night market1", "night walk1", "nightshift0"]);
    await user.click(entry(group(), "night walk"));
    await waitFor(() => expect(thumbs()).toEqual([id(1)]));
    await user.clear(field);
    expect(texts(group())).toEqual(["night walk1", "food1", "nightshift0"]);
    await user.click(entry(group(), "night walk"));
    await user.type(field, "zzz");
    expect(texts(group())).toEqual([]);
    expect(within(group()).getByRole("status")).toHaveTextContent(tr("en", "admin.sidebar.noTagFound"));
    await user.clear(field);

    await user.click(within(group()).getByRole("button", { name: tr("en", "admin.sidebar.allTags", { count: 5 }) }));
    expect(texts(group())).toEqual(["sea2", "food1", "night market1", "night walk1", "nightshift0"]);
    await user.click(within(group()).getByRole("button", { name: tr("en", "admin.sidebar.fewerTags") }));
    expect(texts(group())).toEqual(["food1", "nightshift0"]);
  });

  it("AC-7.26: a button that names the current filter opens and closes the folded sidebar", async () => {
    const { user } = await setup();
    await user.click(entry(sidebar("en"), "2023"));
    const toggle = screen.getByRole("button", { name: tr("en", "admin.sidebar.toggle", { current: "2023" }) });
    const body = document.getElementById(toggle.getAttribute("aria-controls") ?? "") as HTMLElement;
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(body.className.split(/\s+/)).toContain("hidden");
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(body.className.split(/\s+/)).not.toContain("hidden");
  });
});
