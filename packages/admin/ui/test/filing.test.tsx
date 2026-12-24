// @vitest-environment jsdom
// Filing status (W4.92, AC-7.24): a photo is filed when it has at least one tag; its year never
// counts. The year row's Unfiled and Filed chips, the badge on unfiled thumbnails and the progress
// count in the toolbar row.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Photo } from "@gallery/shared";
import { md5Bytes } from "@gallery/shared/node";
import type { Language } from "@gallery/ui";
import type { AdminServer } from "../../server/index.ts";
import { makePhoto, recordsOf, snapshot, writeDataDir } from "../../test/fixtures.ts";
import { bundles, fakeApi, realApi, renderApp, thumbButton, thumbOf, tr } from "./helpers.tsx";

const LANGS = ["zh-TW", "en"] as const;
const id = (n: number) => md5Bytes(`filing-${n}`);
const thumbs = () => [...document.querySelectorAll<HTMLElement>('[data-testid="thumb"]')].map((el) => el.dataset.id ?? "");
const selected = () => [...document.querySelectorAll('[data-testid="thumb"][aria-selected="true"]')];

/** Filed: 0 (dated), 1 (hidden), 2 (undated). Unfiled: 3 (dated), 4 (hidden), 5 and 6 (undated). */
function photos(): Photo[] {
  return [
    makePhoto({ id: id(0), takenAt: "2024-05-01T10:00:00", tags: ["sea"] }),
    makePhoto({ id: id(1), takenAt: "2024-06-01T10:00:00", tags: ["sea", "cat"], hidden: true }),
    makePhoto({ id: id(2), takenAt: "2026-11-01T10:00:00", dateSource: "file", tags: ["cat"] }),
    makePhoto({ id: id(3), takenAt: "2023-05-01T10:00:00" }),
    makePhoto({ id: id(4), takenAt: "2023-06-01T10:00:00", hidden: true }),
    makePhoto({ id: id(5), takenAt: "2026-11-02T10:00:00", dateSource: "file" }),
    makePhoto({ id: id(6), takenAt: "2026-11-03T10:00:00", dateSource: "file" }),
  ];
}
const FILED = [id(0), id(1), id(2)];
const UNFILED = [id(3), id(4), id(5), id(6)];

const row = (lang: Language) => screen.getByRole("toolbar", { name: tr(lang, "admin.years.label") });
const filingChip = (lang: Language, key: "unfiled" | "filed") =>
  within(row(lang)).getByRole("button", { name: new RegExp(`^${tr(lang, `admin.filing.${key}`)}\\d+$`) });
const progress = (lang: Language, filed: number, total: number) => screen.getByText(tr(lang, "admin.filing.progress", { filed, total }));
const hasBadge = (photoId: string, lang: Language) =>
  within(thumbOf(photoId)).queryByText(tr(lang, "admin.filing.unfiled")) !== null;
const undo = (lang: Language) => screen.getByRole("button", { name: tr(lang, "admin.history.undo") });
const sorted = (xs: string[]) => [...xs].sort();

async function setup(lang: Language, list = photos()) {
  const utils = await renderApp({ api: fakeApi(list), lang });
  await waitFor(() => expect(thumbs()).toHaveLength(list.length));
  return utils;
}

describe("admin filing status", () => {
  it("AC-7.24: admin.filter.untagged is gone from both locale files and the filing keys exist in both", () => {
    for (const lang of LANGS) {
      const filter = (bundles[lang].admin as Record<string, Record<string, unknown>>).filter;
      expect(filter).not.toHaveProperty("untagged");
      expect(tr(lang, "admin.filing.unfiled")).not.toBe("");
      expect(tr(lang, "admin.filing.filed")).not.toBe("");
    }
    expect(tr("zh-TW", "admin.filing.unfiled")).toBe("未歸檔");
    expect(tr("zh-TW", "admin.filing.filed")).toBe("已歸檔");
    expect(tr("zh-TW", "admin.filing.progress", { filed: 3, total: 7 })).toBe("已歸檔 3 / 7");
  });

  for (const lang of LANGS) {
    it(`AC-7.24: the Unfiled and Filed chips count over all photos (hidden included), come before Hidden, and filter (${lang})`, async () => {
      const { user } = await setup(lang);
      const texts = within(row(lang)).getAllByRole("button").map((c) => c.textContent);
      expect(texts.slice(-3)).toEqual([`${tr(lang, "admin.filing.unfiled")}4`, `${tr(lang, "admin.filing.filed")}3`, tr(lang, "admin.filter.hidden")]);
      expect(filingChip(lang, "unfiled")).toHaveAttribute("aria-pressed", "false");
      expect(filingChip(lang, "filed")).toHaveAttribute("aria-pressed", "false");

      await user.click(filingChip(lang, "unfiled"));
      await waitFor(() => expect(sorted(thumbs())).toEqual(sorted(UNFILED)));
      expect(filingChip(lang, "unfiled")).toHaveAttribute("aria-pressed", "true");

      // At most one at a time: Filed replaces Unfiled.
      await user.click(filingChip(lang, "filed"));
      await waitFor(() => expect(sorted(thumbs())).toEqual(sorted(FILED)));
      expect(filingChip(lang, "filed")).toHaveAttribute("aria-pressed", "true");
      expect(filingChip(lang, "unfiled")).toHaveAttribute("aria-pressed", "false");

      // Combined with year, Hidden and a tag; counts never change.
      const before = within(row(lang)).getAllByRole("button").map((c) => c.textContent);
      await user.click(within(row(lang)).getByRole("button", { name: /^2024/ }));
      await waitFor(() => expect(sorted(thumbs())).toEqual(sorted([id(0), id(1)])));
      await user.click(within(row(lang)).getByRole("button", { name: tr(lang, "admin.filter.hidden") }));
      await waitFor(() => expect(thumbs()).toEqual([id(1)]));
      await user.click(screen.getByRole("button", { name: /^cat\d*$/ }));
      await waitFor(() => expect(thumbs()).toEqual([id(1)]));
      await user.click(within(row(lang)).getByRole("button", { name: /^2024/ }));
      await user.click(filingChip(lang, "unfiled"));
      await waitFor(() => expect(thumbs()).toEqual([]));
      expect(within(row(lang)).getAllByRole("button").map((c) => c.textContent)).toEqual(before);

      // Choosing the selected chip again clears it.
      await user.click(screen.getByRole("button", { name: /^cat\d*$/ }));
      await user.click(within(row(lang)).getByRole("button", { name: tr(lang, "admin.filter.hidden") }));
      await user.click(filingChip(lang, "unfiled"));
      await waitFor(() => expect(thumbs()).toHaveLength(7));
      expect(filingChip(lang, "unfiled")).toHaveAttribute("aria-pressed", "false");
    });
  }

  it("AC-7.24: changing a filing chip clears the selection", async () => {
    const { user } = await setup("en");
    await user.click(thumbButton(id(0)));
    expect(selected()).toHaveLength(1);
    await user.click(filingChip("en", "filed"));
    expect(selected()).toHaveLength(0);
  });

  for (const lang of LANGS) {
    it(`AC-7.24: every unfiled thumbnail shows the Unfiled badge, no filed one does, and the toolbar shows the progress count (${lang})`, async () => {
      await setup(lang);
      for (const pid of UNFILED) expect(hasBadge(pid, lang)).toBe(true);
      for (const pid of FILED) expect(hasBadge(pid, lang)).toBe(false);
      const toolbar = screen.getByRole("toolbar", { name: tr(lang, "admin.toolbar.label") });
      expect(within(toolbar).getByText(tr(lang, "admin.filing.progress", { filed: 3, total: 7 }))).toBeInTheDocument();
    });
  }

  for (const lang of LANGS) {
    it(`AC-7.24: tagging an unfiled photo files it before saving (badge, progress, chip counts, Unfiled filter); undo reverts it; a date alone does not (${lang})`, async () => {
      const { user } = await setup(lang);
      await user.click(filingChip(lang, "unfiled"));
      await waitFor(() => expect(sorted(thumbs())).toEqual(sorted(UNFILED)));

      // A date only: still unfiled.
      await user.click(thumbButton(id(5)));
      const panel = within(screen.getByRole("complementary", { name: tr(lang, "admin.panel.label") }));
      await user.type(panel.getByLabelText(tr(lang, "admin.edit.takenAt")), "2019-07-08T09:10:11{Enter}");
      await waitFor(() => expect(within(row(lang)).getByRole("button", { name: /^2019/ })).toBeInTheDocument());
      expect(hasBadge(id(5), lang)).toBe(true);
      expect(progress(lang, 3, 7)).toBeInTheDocument();

      // A tag: filed, leaves the Unfiled wall.
      await user.click(thumbButton(id(3)));
      await user.type(panel.getByLabelText(tr(lang, "admin.edit.tags")), "harbor{Enter}");
      await waitFor(() => expect(thumbs()).not.toContain(id(3)));
      expect(progress(lang, 4, 7)).toBeInTheDocument();
      expect(filingChip(lang, "unfiled").textContent).toBe(`${tr(lang, "admin.filing.unfiled")}3`);
      expect(filingChip(lang, "filed").textContent).toBe(`${tr(lang, "admin.filing.filed")}4`);

      await user.click(undo(lang));
      await waitFor(() => expect(thumbs()).toContain(id(3)));
      expect(hasBadge(id(3), lang)).toBe(true);
      expect(progress(lang, 3, 7)).toBeInTheDocument();
      expect(filingChip(lang, "unfiled").textContent).toBe(`${tr(lang, "admin.filing.unfiled")}4`);
    });
  }

  it("AC-7.24: a batch tag files every selected photo, one undo step reverts it", async () => {
    const { user } = await setup("en");
    await user.click(filingChip("en", "unfiled"));
    await waitFor(() => expect(thumbs()).toHaveLength(4));
    await user.click(screen.getByRole("button", { name: tr("en", "admin.selection.selectAllInFilter", { count: 4 }) }));
    const panel = within(screen.getByRole("complementary", { name: tr("en", "admin.panel.label") }));
    await user.type(panel.getByLabelText(tr("en", "admin.batch.tagInput")), "harbor{Enter}");
    await waitFor(() => expect(thumbs()).toEqual([]));
    expect(progress("en", 7, 7)).toBeInTheDocument();
    expect(filingChip("en", "unfiled").textContent).toBe(`${tr("en", "admin.filing.unfiled")}0`);
    await user.click(undo("en"));
    await waitFor(() => expect(thumbs()).toHaveLength(4));
    expect(progress("en", 3, 7)).toBeInTheDocument();
  });
});

describe("admin filing status is not stored", () => {
  let dir: string;
  let server: AdminServer | undefined;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "admin-ui-filing-"));
  });
  afterEach(async () => {
    await server?.close();
    server = undefined;
    rmSync(dir, { recursive: true, force: true });
  });

  it("AC-7.24: saving a tag on an unfiled photo changes only its tags; no record gains a field", async () => {
    const list = photos();
    await writeDataDir(join(dir, "data"), list, {}, { creatorName: "Owner" });
    const real = await realApi(join(dir, "data"));
    server = real.server;
    const { user } = await renderApp({ api: real.api, lang: "en" });
    await waitFor(() => expect(thumbs()).toHaveLength(list.length));
    const before = recordsOf(snapshot(join(dir, "data")));

    await user.click(thumbButton(id(3)));
    const panel = within(screen.getByRole("complementary", { name: tr("en", "admin.panel.label") }));
    await user.type(panel.getByLabelText(tr("en", "admin.edit.tags")), "harbor{Enter}");
    await user.click(screen.getByRole("button", { name: tr("en", "admin.save.save") }));
    const dialog = await screen.findByRole("dialog", { name: tr("en", "admin.save.preview") });
    // Confirm only once the preview has loaded, or the click lands on a disabled button.
    await waitFor(() => expect(dialog.querySelectorAll("[data-photo]")).toHaveLength(1));
    await user.click(within(dialog).getByRole("button", { name: tr("en", "admin.save.confirm") }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: tr("en", "admin.save.preview") })).toBeNull());

    const after = recordsOf(snapshot(join(dir, "data")));
    expect(after.size).toBe(before.size);
    for (const [pid, p] of before) {
      const q = after.get(pid);
      if (pid === id(3)) {
        expect(q?.tags).toEqual(["harbor"]);
        expect({ ...q, tags: [] }).toEqual({ ...p, tags: [] });
      } else expect(q).toEqual(p);
      expect(Object.keys(q ?? {}).sort()).toEqual(Object.keys(p).sort());
    }
  });
});
