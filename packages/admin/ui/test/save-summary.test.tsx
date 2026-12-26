// @vitest-environment jsdom
// The save dialog's summary (W4.93, AC-7.29): identical changes merged into one sentence each.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { md5Bytes } from "@gallery/shared/node";
import type { PhotoChange } from "../../core/index.ts";
import type { AdminServer } from "../../server/index.ts";
import { makePhoto, writeDataDir } from "../../test/fixtures.ts";
import { summarizePhotos } from "../summary.ts";
import { realApi, renderApp, saveButton, thumbButton, tr, unfold } from "./helpers.tsx";

const id = (n: number) => md5Bytes(`summary-${n}`);

describe("summarizePhotos", () => {
  const change = (n: number, fields: PhotoChange["fields"], extra: Partial<PhotoChange> = {}): PhotoChange => ({
    id: id(n),
    kind: "modified",
    fromYear: 2024,
    toYear: 2024,
    fields,
    ...extra,
  });

  it("AC-7.29: photos share a sentence for the same tag or the same new value, whatever the old one was; the most photos come first", () => {
    const out = summarizePhotos([
      change(0, [{ field: "title", before: "a", after: "Trip" }, { field: "license", before: "by", after: "cc0" }]),
      change(1, [{ field: "tags", before: ["x"], after: ["sea", "sky"] }, { field: "license", before: "arr", after: "cc0" }]),
      change(2, [{ field: "tags", before: [], after: ["sea"] }]),
      change(3, [{ field: "tags", before: [], after: ["sea"] }, { field: "title", before: "b", after: "" }]),
    ]);
    expect(out).toEqual([
      { kind: "tagAdded", value: "sea", ids: [id(1), id(2), id(3)] },
      { kind: "license", value: "cc0", ids: [id(0), id(1)] },
      { kind: "title", value: "Trip", ids: [id(0)] },
      { kind: "tagAdded", value: "sky", ids: [id(1)] },
      { kind: "tagRemoved", value: "x", ids: [id(1)] },
      { kind: "titleCleared", value: "", ids: [id(3)] },
    ]);
  });

  it("AC-7.29: every field has a sentence; year and date source follow from the date and have none", () => {
    const kinds = (fields: PhotoChange["fields"]) => summarizePhotos([change(0, fields)]).map((s) => [s.kind, s.value]);
    const source = { field: "dateSource", before: "exif", after: "manual" };
    expect(kinds([source, { field: "takenAt", before: "2024-01-01T00:00:00", after: "2023-01-01T00:00:00" }, { field: "year", before: 2024, after: 2023 }])).toEqual([
      ["takenAt", "2023-01-01T00:00:00"],
    ]);
    expect(kinds([{ field: "dateSource", before: "manual", after: "file" }, { field: "takenAt", before: "a", after: "b" }, { field: "year", before: 2024 }])).toEqual([
      ["takenAtCleared", ""],
    ]);
    // A date confirmed as it was still shows up.
    expect(kinds([source])).toEqual([["other", "dateSource"]]);
    expect(kinds([{ field: "hidden", before: false, after: true }])).toEqual([["hidden", ""]]);
    expect(kinds([{ field: "hidden", before: true, after: false }])).toEqual([["shown", ""]]);
    expect(kinds([{ field: "downloadable", before: false, after: true }])).toEqual([["downloadOn", ""]]);
    expect(kinds([{ field: "downloadable", before: true, after: false }])).toEqual([["downloadOff", ""]]);
    expect(kinds([{ field: "description", before: "", after: "Hi" }])).toEqual([["description", "Hi"]]);
    expect(kinds([{ field: "geoOverride", after: { lat: 25.034, lng: 121.565 } }])).toEqual([["place", "25.034, 121.565"]]);
    expect(kinds([{ field: "geoOverride", before: { lat: 1, lng: 2 } }])).toEqual([["placeCleared", ""]]);
    expect(kinds([{ field: "somethingNew", after: 1 }])).toEqual([["other", "somethingNew"]]);
    expect(summarizePhotos([change(0, [], { kind: "deleted" })])).toEqual([{ kind: "deleted", value: "", ids: [id(0)] }]);
  });
});

describe("save dialog", () => {
  let dir: string;
  let server: AdminServer | undefined;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "admin-ui-summary-"));
  });
  afterEach(async () => {
    await server?.close();
    server = undefined;
    rmSync(dir, { recursive: true, force: true });
  });

  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-7.29: one sentence per change with its photos, the backup note and a folded full diff; the save button counts the photos (${lang})`, async () => {
      const t = (key: string, vars = {}) => tr(lang, key, vars);
      const list = Array.from({ length: 8 }, (_, i) => makePhoto({ id: id(i), takenAt: `2024-01-0${1 + i}T10:00:00`, tags: ["x"] }));
      await writeDataDir(dir, list, {}, { creatorName: "Owner" });
      const real = await realApi(dir);
      server = real.server;
      const { user } = await renderApp({ api: real.api, lang });
      await waitFor(() => expect(document.querySelectorAll('[data-testid="thumb"]')).toHaveLength(8));
      expect(saveButton(lang)).toHaveAccessibleName(t("admin.save.save"));
      const panel = () => within(screen.getByRole("complementary"));
      const range = async (a: number, b: number) => {
        await user.click(thumbButton(id(a)));
        await user.keyboard("{Shift>}");
        await user.click(thumbButton(id(b)));
        await user.keyboard("{/Shift}");
      };

      // A tag on 7 photos, 2 hidden, one title, one deleted.
      await range(0, 6);
      await user.type(panel().getByRole("combobox"), "sea{Enter}");
      await range(0, 1);
      unfold();
      await user.click(panel().getByRole("button", { name: t("admin.batch.hide") }));
      await user.click(thumbButton(id(2)));
      await user.type(panel().getByLabelText(t("admin.edit.title")), "Harbour{Enter}");
      await user.click(thumbButton(id(7)));
      await user.click(panel().getByRole("button", { name: t("admin.photo.delete") }));
      await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: t("common.delete") }));
      expect(saveButton(lang)).toHaveAccessibleName(t("admin.save.saveCount", { count: 8 }));

      await user.click(saveButton(lang));
      const dialog = await screen.findByRole("dialog", { name: t("admin.save.preview") });
      const sentences = await waitFor(() => {
        const found = [...within(dialog).getByRole("list", { name: t("admin.summary.label") }).querySelectorAll<HTMLElement>("[data-summary]")];
        expect(found).toHaveLength(4);
        return found;
      });
      const by = (kind: string) => sentences.find((s) => s.dataset.summary === kind) as HTMLElement;
      const text = (kind: string) => by(kind).querySelector("p")?.textContent;
      expect(sentences[0]).toBe(by("tagAdded"));
      expect(text("tagAdded")).toBe(t("admin.summary.tagAdded", { count: 7, value: "sea" }));
      expect(text("hidden")).toBe(t("admin.summary.hidden", { count: 2 }));
      expect(text("title")).toBe(t("admin.summary.title", { count: 1, value: "Harbour" }));
      expect(text("deleted")).toBe(t("admin.summary.deleted", { count: 1 }));
      const images = (kind: string) => [...by(kind).querySelectorAll("img")].map((el) => el.getAttribute("src"));
      expect(images("tagAdded")).toHaveLength(5);
      expect(within(by("tagAdded")).getByText(t("admin.summary.more", { count: 2 }))).toBeInTheDocument();
      expect(images("hidden").sort()).toEqual([`/thumbs/${id(0)}.webp`, `/thumbs/${id(1)}.webp`].sort());
      expect(images("deleted")).toEqual([`/thumbs/${id(7)}.webp`]);
      expect(within(dialog).getByText(t("admin.save.note"))).toBeInTheDocument();
      const diff = dialog.querySelector("details") as HTMLDetailsElement;
      expect(diff.open).toBe(false);
      expect(diff.querySelectorAll("[data-photo]")).toHaveLength(8);
    });
  }
});
