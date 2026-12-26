// @vitest-environment jsdom
// W4.2 admin requests (FR-7), with their W4.93 controls: the tab title, common tags (sidebar,
// maintenance), the suggested tags of the edit panels and the public checkbox.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { COMMON_TAGS_FILE, commonTagsDocument, stableStringify } from "@gallery/shared";
import type { Photo } from "@gallery/shared";
import { md5Bytes, writeJsonFile } from "@gallery/shared/node";
import type { Language } from "@gallery/ui";
import type { AdminServer } from "../../server/index.ts";
import type { SaveRequest } from "../../core/index.ts";
import { listBackups } from "../../core/node.ts";
import { makePhoto, recordsOf, snapshot, writeDataDir } from "../../test/fixtures.ts";
import { ADMIN_TITLE_KEY } from "../Providers.tsx";
import { entriesIn, entry, fakeApi, realApi, renderApp, saveButton, sidebar, sidebarGroup, thumbButton, tr, unfold } from "./helpers.tsx";

const LANGS = ["zh-TW", "en"] as const;
const thumbs = () => [...document.querySelectorAll<HTMLElement>('[data-testid="thumb"]')].map((el) => el.dataset.id ?? "");
const id = (n: number) => md5Bytes(`common-${n}`);
/** The sidebar's tag section. */
const tagGroup = (lang: Language) => sidebarGroup(lang, "admin.commonTags.title");
/** Its tag entries as "name count" texts. */
const tagTexts = (lang: Language) => entriesIn(tagGroup(lang)).map((b) => b.textContent);
/** Tag chips (pressable buttons) inside a container, as "name count" pairs. */
const chipsIn = (el: HTMLElement) => within(el).queryAllByRole("button", { hidden: true }).filter((b) => b.hasAttribute("aria-pressed"));
const chipNames = (el: HTMLElement) => chipsIn(el).map((b) => b.textContent);

/**
 * sea: 4 photos (one hidden), cat: 2, dog: 2, unused common tag zebra: 0; street (not common) on 5.
 * Common tags in file order: zebra, dog, sea, cat.
 */
function photos(): Photo[] {
  const tags: string[][] = [["sea", "street"], ["sea", "street"], ["sea", "street"], ["sea"], ["cat", "street"], ["cat"], ["dog", "street"], ["dog"], []];
  return tags.map((t, i) => makePhoto({ id: id(i), takenAt: `2024-04-${String(1 + i).padStart(2, "0")}T10:00:00`, tags: t, hidden: i === 3 }));
}
const COMMON = ["cat", "dog", "sea", "zebra"];

let dir: string;
let server: AdminServer | undefined;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "admin-ui-common-"));
});
afterEach(async () => {
  await server?.close();
  server = undefined;
  rmSync(dir, { recursive: true, force: true });
});

async function realApp(lang: Language, list: Photo[], common?: string[]) {
  await writeDataDir(join(dir, "data"), list, { travel: ["trip"] }, { creatorName: "Owner" });
  if (common) await writeJsonFile(join(dir, "data", COMMON_TAGS_FILE), common, commonTagsDocument);
  const real = await realApi(join(dir, "data"));
  server = real.server;
  const rendered = await renderApp({ api: real.api, lang });
  await waitFor(() => expect(thumbs().length).toBeGreaterThan(0));
  return rendered;
}

async function openPreview(user: Awaited<ReturnType<typeof renderApp>>["user"], lang: Language) {
  await user.click(saveButton(lang));
  return screen.findByRole("dialog", { name: tr(lang, "admin.save.preview") });
}

describe("admin title", () => {
  it("AC-7.15: the header and document.title show admin.title in the current language and follow a language switch without a reload", async () => {
    expect(ADMIN_TITLE_KEY).toBe("admin.title");
    expect(tr("zh-TW", "admin.title")).toBe("cycheng-at-work 工作相片管理");
    expect(tr("en", "admin.title")).toBe("cycheng-at-work admin");
    const { user } = await renderApp({ api: fakeApi([]), lang: "zh-TW" });
    const banner = screen.getByRole("banner");
    expect(banner).toHaveTextContent(tr("zh-TW", "admin.title"));
    expect(document.title).toBe(tr("zh-TW", "admin.title"));
    expect(document.title).not.toBe(tr("zh-TW", "app.name"));

    await user.click(within(banner).getByRole("button", { name: tr("zh-TW", "language.label") }));
    await user.click(await screen.findByRole("menuitemradio", { name: new RegExp(tr("zh-TW", "language.en")) }));
    await waitFor(() => expect(document.title).toBe(tr("en", "admin.title")));
    expect(screen.getByRole("banner")).toHaveTextContent(tr("en", "admin.title"));
    expect(document.documentElement.lang).toBe("en");
  });
});

describe("common tags in the sidebar", () => {
  for (const lang of LANGS) {
    it(`AC-7.16: the tag section lists every common tag by count (hidden included), then name, 0-photo tags last, and filters (${lang})`, async () => {
      const list = photos();
      const { user } = await renderApp({ api: fakeApi(list, {}, ["zebra", "dog", "sea", "cat"]), lang });
      await waitFor(() => expect(thumbs()).toHaveLength(list.length));
      expect(tagTexts(lang)).toEqual(["sea4", "cat2", "dog2", "zebra0"]);

      const cat = () => entry(tagGroup(lang), "cat");
      await user.click(cat());
      await waitFor(() => expect(thumbs()).toEqual([id(5), id(4)]));
      expect(cat()).toHaveAttribute("aria-pressed", "true");
      await user.click(cat());
      await waitFor(() => expect(thumbs()).toHaveLength(list.length));
      expect(cat()).toHaveAttribute("aria-pressed", "false");

      await user.click(entry(tagGroup(lang), "zebra"));
      await waitFor(() => expect(thumbs()).toEqual([]));
      await user.click(entry(tagGroup(lang), "zebra"));

      // A tag that is not a common tag, found by search, is listed first while selected.
      await user.type(within(tagGroup(lang)).getByRole("searchbox"), "str");
      await user.click(entry(tagGroup(lang), "street"));
      await user.clear(within(tagGroup(lang)).getByRole("searchbox"));
      expect(tagTexts(lang)).toEqual(["street5", "sea4", "cat2", "dog2", "zebra0"]);
      // Two tags: photos having both.
      await user.click(entry(tagGroup(lang), "sea"));
      await waitFor(() => expect(thumbs()).toEqual([id(2), id(1), id(0)]));
      await user.click(entry(tagGroup(lang), "street"));
      expect(tagTexts(lang)).toEqual(["sea4", "cat2", "dog2", "zebra0"]);
    });
  }

  it("AC-7.16: without data/common-tags.json the section lists the featured tags and the tool starts normally", async () => {
    const list = photos();
    await realApp("en", list);
    expect(thumbs()).toHaveLength(list.length);
    expect(tagTexts("en")).toEqual(["street5", "sea4", "cat2", "dog2"]);
  });

  for (const lang of LANGS) {
    it(`AC-7.20: the sidebar has the only common tags section, and there is no Filter button or dialog (${lang})`, async () => {
      const list = photos();
      await renderApp({ api: fakeApi(list, {}, COMMON), lang });
      await waitFor(() => expect(thumbs()).toHaveLength(list.length));
      expect(screen.getAllByRole("group", { name: tr(lang, "admin.commonTags.title") })).toHaveLength(1);
      expect(screen.getAllByText(tr(lang, "admin.commonTags.title"))).toHaveLength(1);
      expect(screen.queryByRole("button", { name: lang === "en" ? "Filter" : "篩選" })).toBeNull();
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  }
});

describe("common tag maintenance", () => {
  it("AC-7.17: the add control takes an existing tag, a new tag and an upper-case alias; removal needs a confirmation; all undoable, previewed and saved with a backup", async () => {
    const lang = "en";
    const { user } = await realApp(lang, photos(), ["sea"]);
    const before = snapshot(join(dir, "data"));
    const openManager = async () => {
      await user.click(within(sidebar(lang)).getByRole("button", { name: tr(lang, "admin.sidebar.manage") }));
      return screen.findByRole("dialog", { name: tr(lang, "admin.tags.manage") });
    };
    const closeManager = async () => {
      await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("dialog", { name: tr(lang, "admin.tags.manage") })).toBeNull());
    };

    let manager = await openManager();
    const field = () => within(manager).getByRole("combobox", { name: tr(lang, "admin.commonTags.add") });
    await user.type(field(), "cat{Enter}");
    await user.type(field(), "Night  Market");
    await user.click(within(manager).getByRole("button", { name: tr(lang, "admin.edit.addTag") }));
    await user.type(field(), "TRIP{Enter}");
    expect(field()).toHaveValue("");
    expect(tagTexts(lang)).toEqual(["sea4", "cat2", "night market0", "travel0"]);
    await closeManager();

    // Undo and redo the last add.
    await user.click(screen.getByRole("button", { name: tr(lang, "admin.history.undo") }));
    expect(tagTexts(lang)).toEqual(["sea4", "cat2", "night market0"]);
    await user.click(screen.getByRole("button", { name: tr(lang, "admin.history.redo") }));
    expect(tagTexts(lang)).toEqual(["sea4", "cat2", "night market0", "travel0"]);

    // Remove from tag management: cancel keeps it, confirm removes it.
    manager = await openManager();
    await user.click(within(manager).getByRole("button", { name: tr(lang, "admin.commonTags.remove", { tag: "sea" }) }));
    let confirm = await screen.findByRole("dialog", { name: tr(lang, "admin.commonTags.removeTitle") });
    expect(confirm).toHaveTextContent(tr(lang, "admin.commonTags.removeConfirm", { tag: "sea" }));
    await user.click(within(confirm).getByRole("button", { name: tr(lang, "common.cancel") }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: tr(lang, "admin.commonTags.removeTitle") })).toBeNull());
    expect(tagTexts(lang)).toContain("sea4");
    await user.click(within(manager).getByRole("button", { name: tr(lang, "admin.commonTags.remove", { tag: "sea" }) }));
    confirm = await screen.findByRole("dialog", { name: tr(lang, "admin.commonTags.removeTitle") });
    await user.click(within(confirm).getByRole("button", { name: tr(lang, "admin.commonTags.removeAction") }));
    await waitFor(() => expect(tagTexts(lang)).toEqual(["cat2", "night market0", "travel0"]));
    await closeManager();

    // Undo brings it back; redo removes it again.
    await user.click(screen.getByRole("button", { name: tr(lang, "admin.history.undo") }));
    expect(tagTexts(lang)).toContain("sea4");
    await user.click(screen.getByRole("button", { name: tr(lang, "admin.history.redo") }));
    expect(tagTexts(lang)).toEqual(["cat2", "night market0", "travel0"]);

    // The diff preview lists every common tag change.
    const dialog = await openPreview(user, lang);
    await waitFor(() => expect(dialog.querySelectorAll("[data-common-tag]")).toHaveLength(4));
    expect([...dialog.querySelectorAll("[data-common-tag]")].map((el) => el.textContent)).toEqual([
      tr(lang, "admin.diff.commonTagAdded", { tag: "cat" }),
      tr(lang, "admin.diff.commonTagAdded", { tag: "night market" }),
      tr(lang, "admin.diff.commonTagRemoved", { tag: "sea" }),
      tr(lang, "admin.diff.commonTagAdded", { tag: "travel" }),
    ]);
    expect([...dialog.querySelectorAll('[data-summary="commonTags"]')].map((el) => el.textContent)).toEqual([
      tr(lang, "admin.summary.commonAdded", { value: "cat" }),
      tr(lang, "admin.summary.commonAdded", { value: "night market" }),
      tr(lang, "admin.summary.commonRemoved", { value: "sea" }),
      tr(lang, "admin.summary.commonAdded", { value: "travel" }),
    ]);
    expect(within(dialog).getByText(COMMON_TAGS_FILE)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: tr(lang, "admin.save.confirm") }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: tr(lang, "admin.save.preview") })).toBeNull());

    const data = join(dir, "data");
    expect(readFileSync(join(data, COMMON_TAGS_FILE), "utf8")).toBe(stableStringify(["cat", "night market", "travel"]));
    const backups = await listBackups(join(data, ".backup"), COMMON_TAGS_FILE);
    expect(backups).toHaveLength(1);
    expect(readFileSync(join(data, ".backup", backups[0] as string), "utf8")).toBe(before.get(COMMON_TAGS_FILE));
  });

  it("AC-7.17: renaming and merging a common tag in tag management update the list, and deleting a tag removes it", async () => {
    const lang = "en";
    const list = photos();
    const { user } = await renderApp({ api: fakeApi(list, {}, COMMON), lang });
    await waitFor(() => expect(thumbs()).toHaveLength(list.length));
    await user.click(screen.getByRole("button", { name: tr(lang, "admin.sidebar.manage") }));
    const manager = await screen.findByRole("dialog", { name: tr(lang, "admin.tags.manage") });
    const pick = async (tag: string) => {
      const listed = within(manager).getAllByRole("button", { name: new RegExp(`^${tag}\\d+$`) });
      await user.click(listed[0] as HTMLElement);
    };

    await pick("cat");
    await user.type(within(manager).getByLabelText(tr(lang, "admin.tags.newName")), "Kitty");
    await user.click(within(manager).getByRole("button", { name: tr(lang, "admin.tags.rename") }));
    await pick("dog");
    await user.type(within(manager).getByPlaceholderText(tr(lang, "admin.tags.target")), "sea");
    await user.click(within(manager).getByRole("button", { name: tr(lang, "admin.tags.merge") }));
    await pick("zebra");
    await user.click(within(manager).getByRole("button", { name: tr(lang, "admin.tags.delete") }));
    await user.click(within(manager).getByRole("button", { name: tr(lang, "common.confirm") }));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(tagTexts(lang)).toEqual(["sea6", "kitty2"]);
  });
});

describe("suggested tags in the edit panels", () => {
  for (const lang of LANGS) {
    it(`AC-7.18: in the single edit panel a suggested tag moves to the photo's tags, where a click removes it, one undo step each (${lang})`, async () => {
      const list = photos();
      const api = fakeApi(list, {}, COMMON);
      const { user } = await renderApp({ api, lang });
      await waitFor(() => expect(thumbs()).toHaveLength(list.length));
      await user.click(thumbButton(id(8)));
      const panel = () => within(screen.getByRole("complementary"));
      const suggested = () => chipNames(panel().getByRole("region", { name: tr(lang, "admin.tags.suggested") }));
      const own = () => chipNames(panel().getByRole("region", { name: tr(lang, "admin.edit.tags") }));
      // Most-used tags, not the owner's common tag list: zebra (a common tag on no photo) is not offered.
      expect(suggested()).toEqual(["street", "sea", "cat", "dog"]);
      expect(own()).toEqual([]);
      await user.click(panel().getByRole("button", { name: "dog" }));
      expect(own()).toEqual(["dog"]);
      expect(suggested()).toEqual(["street", "sea", "cat"]);
      await user.click(panel().getByRole("button", { name: "cat" }));
      expect(own()).toEqual(["cat", "dog"]);
      await user.click(panel().getByRole("button", { name: tr(lang, "admin.edit.removeTag", { tag: "dog" }) }));
      expect(own()).toEqual(["cat"]);
      expect(suggested()).toContain("dog");

      // Three clicks, three steps.
      await user.click(screen.getByRole("button", { name: tr(lang, "admin.history.undo") }));
      expect(own()).toEqual(["cat", "dog"]);
      await user.click(screen.getByRole("button", { name: tr(lang, "admin.history.undo") }));
      expect(own()).toEqual(["dog"]);
      await user.click(screen.getByRole("button", { name: tr(lang, "admin.history.redo") }));
      await openPreview(user, lang);
      const req = api.preview.mock.calls.at(-1)?.[0 as never] as unknown as SaveRequest;
      expect(req.photos.find((p) => p.id === id(8))?.tags).toEqual(["cat", "dog"]);
    });
  }

  for (const lang of LANGS) {
    it(`AC-7.18: the panels suggest the 10 most-used tags (most photos first, ties by name) without those already listed, and the tag field lists every tag in that order (${lang})`, async () => {
      // t01 on 12 photos, t02 on 11, ... t12 on 1; b10 and a10 tie with t03 (10 photos each).
      const names = Array.from({ length: 12 }, (_, i) => `t${String(i + 1).padStart(2, "0")}`);
      const list = Array.from({ length: 12 }, (_, i) =>
        makePhoto({
          id: md5Bytes(`top-${i}`),
          takenAt: `2024-05-${String(1 + i).padStart(2, "0")}T10:00:00`,
          tags: [...names.filter((_, k) => i < 12 - k), ...(i < 10 ? ["a10", "b10"] : [])],
        }),
      );
      list.push(makePhoto({ id: md5Bytes("top-none"), takenAt: "2024-04-01T10:00:00" }), makePhoto({ id: md5Bytes("top-none-2"), takenAt: "2024-04-02T10:00:00" }));
      const api = fakeApi(list, {}, ["t12"]);
      const { user } = await renderApp({ api, lang });
      await waitFor(() => expect(thumbs()).toHaveLength(14));
      const usage = ["t01", "t02", "a10", "b10", "t03", "t04", "t05", "t06", "t07", "t08", "t09", "t10", "t11", "t12"];
      /** Focuses the tag field and reads its suggestion list (the tag name of each option, without its count). */
      const suggestions = async () => {
        const field = screen.getByRole("combobox", { name: fieldName });
        await user.click(field);
        const list = document.getElementById(field.getAttribute("aria-controls") ?? "");
        return within(list as HTMLElement).getAllByRole("option").map((o) => o.firstElementChild?.textContent);
      };
      const section = () => within(screen.getByRole("complementary")).getByRole("region", { name: tr(lang, "admin.tags.suggested") });

      // Single edit panel: the photo with only t01 is offered the other 9 of the top 10.
      let fieldName = tr(lang, "admin.edit.tags");
      await user.click(thumbButton(md5Bytes("top-11")));
      expect(chipNames(section())).toEqual(usage.slice(1, 10));
      expect(await suggestions()).toEqual(usage);

      // Batch panel of two photos without tags: all 10, and the section goes once all are listed above it.
      fieldName = tr(lang, "admin.batch.tagInput");
      await user.click(thumbButton(md5Bytes("top-none")));
      await user.keyboard("{Shift>}");
      await user.click(thumbButton(md5Bytes("top-none-2")));
      await user.keyboard("{/Shift}");
      expect(chipNames(section())).toEqual(usage.slice(0, 10));
      expect(await suggestions()).toEqual(usage);
      await user.click(screen.getByRole("button", { name: tr(lang, "admin.selection.selectAllInFilter", { count: 14 }) }));
      expect(within(screen.getByRole("complementary")).queryByRole("region", { name: tr(lang, "admin.tags.suggested") })).toBeNull();
      expect(await suggestions()).toEqual(usage);
    });
  }

  it("AC-7.18: the tag field's list sits under the field, filters by what is typed in usage order, and picks by keyboard or click", async () => {
    const list = photos();
    const api = fakeApi(list, {}, COMMON);
    const { user } = await renderApp({ api, lang: "en" });
    await waitFor(() => expect(thumbs()).toHaveLength(list.length));
    await user.click(thumbButton(id(8)));
    const field = screen.getByRole("combobox", { name: tr("en", "admin.edit.tags") });
    const listbox = () => document.getElementById(field.getAttribute("aria-controls") ?? "") as HTMLElement;
    const options = () => within(listbox()).queryAllByRole("option").map((o) => o.textContent);

    // Focus opens it with every tag, most-used first, each with its count.
    await user.click(field);
    expect(field).toHaveAttribute("aria-expanded", "true");
    expect(options()).toEqual(["street5", "sea4", "cat2", "dog2"]);
    // Typing filters by substring (case ignored) and keeps the usage order.
    await user.type(field, "T");
    expect(options()).toEqual(["street5", "cat2"]);
    // Escape closes the list and keeps the text; Down reopens it on the first option.
    await user.keyboard("{Escape}");
    expect(field).toHaveAttribute("aria-expanded", "false");
    expect(listbox()).not.toBeVisible();
    expect(field).toHaveValue("T");
    await user.keyboard("{ArrowDown}{ArrowDown}");
    const active = within(listbox()).getByRole("option", { selected: true });
    expect(active.textContent).toBe("cat2");
    expect(field).toHaveAttribute("aria-activedescendant", active.id);
    // Enter on the active option adds that tag and clears the field.
    await user.keyboard("{Enter}");
    expect(field).toHaveValue("");
    expect(within(screen.getByRole("complementary")).getByRole("button", { name: tr("en", "admin.edit.removeTag", { tag: "cat" }) })).toBeInTheDocument();
    // A click on an option adds it too.
    await user.type(field, "do");
    await user.click(within(listbox()).getByRole("option", { name: /^dog/ }));
    expect(within(screen.getByRole("complementary")).getByRole("button", { name: tr("en", "admin.edit.removeTag", { tag: "dog" }) })).toBeInTheDocument();
    // Enter with no active option submits the typed text, a new tag included.
    await user.type(field, "harbor{Enter}");
    await openPreview(user, "en");
    const req = api.preview.mock.calls.at(-1)?.[0 as never] as unknown as SaveRequest;
    expect(req.photos.find((p) => p.id === id(8))?.tags).toEqual(["cat", "dog", "harbor"]);
  });

  it("AC-7.18: in the batch panel the list follows the last comma-separated item and a pick completes it", async () => {
    const list = photos();
    const { user } = await renderApp({ api: fakeApi(list, {}, COMMON), lang: "en" });
    await waitFor(() => expect(thumbs()).toHaveLength(list.length));
    await user.click(screen.getByRole("button", { name: tr("en", "admin.selection.selectAllInFilter", { count: list.length }) }));
    const field = screen.getByRole("combobox", { name: tr("en", "admin.batch.tagInput") });
    const listbox = () => document.getElementById(field.getAttribute("aria-controls") ?? "") as HTMLElement;
    await user.type(field, "sea, do");
    expect(within(listbox()).getAllByRole("option").map((o) => o.textContent)).toEqual(["dog2"]);
    await user.keyboard("{ArrowDown}{Enter}");
    expect(field).toHaveValue("sea, dog");
    expect(field).toHaveAttribute("aria-expanded", "false");
  });

  for (const lang of LANGS) {
    it(`AC-7.18: in the batch panel of 30 photos with 12 tagged the chip shows 12/30, one click gives all 30 the tag, the next removes it; saved records change only in tags (${lang})`, async () => {
      const list = Array.from({ length: 30 }, (_, i) =>
        makePhoto({ id: md5Bytes(`batch-common-${i}`), takenAt: `2024-03-${String(1 + (i % 28)).padStart(2, "0")}T08:00:00`, tags: i < 12 ? ["cat"] : ["street"] }),
      );
      const { user } = await realApp(lang, list);
      const before = snapshot(join(dir, "data"));
      await user.click(screen.getByRole("button", { name: tr(lang, "admin.selection.selectAllInFilter", { count: 30 }) }));
      const section = within(screen.getByRole("complementary")).getByRole("region", { name: tr(lang, "admin.edit.tags") });
      const coverage = (have: number) => within(section).getByRole("button", { name: tr(lang, "admin.batch.tagCoverage", { tag: "cat", have, total: 30 }) });
      expect(coverage(12)).toHaveAttribute("aria-pressed", "false");
      await user.click(coverage(12));
      expect(coverage(30)).toHaveAttribute("aria-pressed", "true");
      await user.click(coverage(30));
      expect(within(section).queryByRole("button", { name: /^cat/ })).toBeNull();
      // Each click is one step.
      await user.click(screen.getByRole("button", { name: tr(lang, "admin.history.undo") }));
      expect(coverage(30)).toHaveAttribute("aria-pressed", "true");
      await user.click(screen.getByRole("button", { name: tr(lang, "admin.history.undo") }));
      expect(coverage(12)).toHaveAttribute("aria-pressed", "false");
      await user.click(screen.getByRole("button", { name: tr(lang, "admin.history.redo") }));
      expect(coverage(30)).toHaveAttribute("aria-pressed", "true");

      const dialog = await openPreview(user, lang);
      await waitFor(() => expect(dialog.querySelectorAll("[data-photo]")).toHaveLength(18));
      await user.click(within(dialog).getByRole("button", { name: tr(lang, "admin.save.confirm") }));
      await waitFor(() => expect(screen.queryByRole("dialog", { name: tr(lang, "admin.save.preview") })).toBeNull());
      const after = recordsOf(snapshot(join(dir, "data")));
      for (const [pid, p] of recordsOf(before)) {
        const q = after.get(pid);
        expect(q?.tags).toEqual([...new Set([...p.tags, "cat"])].sort());
        expect({ ...q, tags: [] }).toEqual({ ...p, tags: [] });
      }
    });
  }
});

describe("public checkbox", () => {
  for (const lang of LANGS) {
    it(`AC-7.19: the visibility checkbox is labelled Public, checked for hidden: false, sets hidden to its opposite, and the preview shows the public state (${lang})`, async () => {
      const list = [makePhoto({ id: id(50), takenAt: "2024-01-01T10:00:00" }), makePhoto({ id: id(51), takenAt: "2024-01-02T10:00:00", hidden: true })];
      const { user } = await realApp(lang, list);
      const panel = () => within(screen.getByRole("complementary"));
      const box = () => panel().getByRole("checkbox", { name: tr(lang, "admin.edit.public") });

      await user.click(thumbButton(id(51)));
      unfold();
      expect(box()).not.toBeChecked();
      await user.click(thumbButton(id(50)));
      // A newly uploaded photo (hidden: false) shows it checked.
      expect(box()).toBeChecked();
      await user.click(box());
      expect(box()).not.toBeChecked();

      const dialog = await openPreview(user, lang);
      const row = await waitFor(() => {
        const el = dialog.querySelector(`[data-photo="${id(50)}"] [data-field="hidden"]`);
        if (!el) throw new Error("hidden change not listed yet");
        return el as HTMLElement;
      });
      expect(row.textContent).toBe(
        `${tr(lang, "admin.diff.field.public")}${tr(lang, "admin.diff.yes")}${tr(lang, "admin.diff.arrow")}${tr(lang, "admin.diff.no")}`,
      );
      await user.click(within(dialog).getByRole("button", { name: tr(lang, "admin.save.confirm") }));
      await waitFor(() => expect(screen.queryByRole("dialog", { name: tr(lang, "admin.save.preview") })).toBeNull());
      expect(recordsOf(snapshot(join(dir, "data"))).get(id(50))?.hidden).toBe(true);

      // Checking it again makes the photo public.
      await user.click(box());
      expect(box()).toBeChecked();
      const again = await openPreview(user, lang);
      const row2 = await waitFor(() => {
        const el = again.querySelector(`[data-photo="${id(50)}"] [data-field="hidden"]`);
        if (!el) throw new Error("hidden change not listed yet");
        return el as HTMLElement;
      });
      expect(row2.textContent).toBe(
        `${tr(lang, "admin.diff.field.public")}${tr(lang, "admin.diff.no")}${tr(lang, "admin.diff.arrow")}${tr(lang, "admin.diff.yes")}`,
      );
      // The hidden filter keeps its wording.
      await user.click(within(again).getByRole("button", { name: tr(lang, "common.cancel") }));
      expect(entry(sidebar(lang), tr(lang, "admin.filter.hidden"))).toBeInTheDocument();
      expect(tr(lang, "admin.filter.hidden")).toBe(lang === "en" ? "Hidden" : "已隱藏");
    });
  }
});
