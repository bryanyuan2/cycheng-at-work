// @vitest-environment jsdom
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Photo } from "@gallery/shared";
import { md5Bytes } from "@gallery/shared/node";
import { diffFields } from "../../core/index.ts";
import type { AdminServer } from "../../server/index.ts";
import { makePhoto, recordsOf, snapshot, writeDataDir } from "../../test/fixtures.ts";
import { SELECTION_TAG_INPUT_ID } from "../components/TagInput.tsx";
import { fakeApi, pick, realApi, renderApp, thumbButton, tr, unfold } from "./helpers.tsx";

const ids = [0, 1, 2, 3].map((i) => md5Bytes(`kbd-${i}`));
function photos(): Photo[] {
  return ids.map((id, i) => makePhoto({ id, takenAt: `2024-06-0${1 + i}T09:00:00+08:00`, title: `photo ${i}`, tags: ["street"] }));
}

const panel = () => screen.getByRole("complementary");
const selectedIds = () =>
  [...document.querySelectorAll('[data-testid="thumb"][aria-selected="true"]')].map((el) => el.getAttribute("data-id"));

let dir: string;
let server: AdminServer | undefined;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "admin-ui-kbd-"));
});
afterEach(async () => {
  await server?.close();
  server = undefined;
  rmSync(dir, { recursive: true, force: true });
});

describe("diff preview and keyboard shortcuts", () => {
  it("AC-7.10: the diff preview lists every changed field and matches what the save writes (Ctrl+S previews, Ctrl+S again saves)", async () => {
    await writeDataDir(dir, photos(), {}, { creatorName: "Owner" });
    const real = await realApi(dir);
    server = real.server;
    const before = snapshot(dir);
    const { user } = await renderApp({ api: real.api, lang: "en" });
    const id = ids[1] as string;
    await waitFor(() => expect(document.querySelectorAll('[data-testid="thumb"]').length).toBe(4));
    await user.click(thumbButton(id));

    const p = within(panel());
    unfold();
    await user.clear(p.getByLabelText(tr("en", "admin.edit.title")));
    await user.type(p.getByLabelText(tr("en", "admin.edit.title")), "Harbour{Enter}");
    await user.type(p.getByLabelText(tr("en", "admin.edit.description")), "Evening walk");
    pick([p.getByLabelText(tr("en", "admin.edit.takenAt")), "2023-12-31"], [p.getByLabelText(tr("en", "admin.edit.time")), "23:00:00"]);
    await user.keyboard("t");
    expect(document.activeElement?.id).toBe(SELECTION_TAG_INPUT_ID);
    await user.keyboard("harbor{Enter}");
    await user.click(p.getByRole("checkbox", { name: tr("en", "admin.edit.public") }));
    await user.click(p.getByRole("checkbox", { name: tr("en", "admin.edit.download") }));
    await user.click(p.getByRole("button", { name: tr("en", "admin.edit.license") }));
    await user.click(await screen.findByRole("menuitemradio", { name: /^CC BY 4\.0 ·/ }));
    await user.type(p.getByLabelText(tr("en", "admin.edit.lat")), "25.0339");
    await user.type(p.getByLabelText(tr("en", "admin.edit.lng")), "121.5645");
    await user.click(p.getByRole("button", { name: tr("en", "admin.edit.applyPlace") }));

    // Ctrl+S opens the diff preview.
    (document.activeElement as HTMLElement | null)?.blur();
    await user.keyboard("{Control>}s{/Control}");
    const dialog = await screen.findByRole("dialog", { name: tr("en", "admin.save.preview") });
    const item = await waitFor(() => {
      const el = dialog.querySelector(`[data-photo="${id}"]`);
      if (!el) throw new Error("photo change not listed yet");
      return el;
    });
    // The full diff is folded under the summary.
    const diff = item.closest("details") as HTMLDetailsElement;
    expect(diff.open).toBe(false);
    await user.click(within(dialog).getByText(tr("en", "admin.save.fullDiff")));
    expect(diff.open).toBe(true);
    const listed = [...item.querySelectorAll("[data-field]")].map((el) => el.getAttribute("data-field")).sort();
    expect(listed).toEqual(["dateSource", "description", "downloadable", "geoOverride", "hidden", "license", "tags", "takenAt", "title", "year"]);
    expect(within(item as HTMLElement).getByText(tr("en", "admin.diff.moved", { from: 2024, to: 2023 }))).toBeInTheDocument();
    for (const field of listed) {
      // `hidden` is described as the public state (AC-7.19).
      const label = field === "hidden" ? "public" : (field as string);
      expect(within(item as HTMLElement).getByText(tr("en", `admin.diff.field.${label}`))).toBeInTheDocument();
    }
    const listedFiles = [...dialog.querySelectorAll("li code")].map((el) => el.textContent).filter((f) => f.endsWith(".json")).sort();

    // Ctrl+S in the preview saves exactly what was previewed.
    await user.keyboard("{Control>}s{/Control}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: tr("en", "admin.save.preview") })).toBeNull());
    const after = snapshot(dir);
    const changedFiles = [...new Set([...before.keys(), ...after.keys()])].filter((f) => before.get(f) !== after.get(f) && f.endsWith(".json")).sort();
    expect(listedFiles).toEqual(changedFiles);
    const written = diffFields(recordsOf(before).get(id) as Photo, recordsOf(after).get(id) as Photo).map((f) => f.field).sort();
    expect(written).toEqual(listed);
    // Every other record is unchanged.
    for (const other of ids.filter((x) => x !== id)) expect(recordsOf(after).get(other)).toEqual(recordsOf(before).get(other));
    expect(recordsOf(after).get(id)).toMatchObject({
      title: "Harbour",
      description: "Evening walk",
      takenAt: "2023-12-31T23:00:00+08:00",
      year: 2023,
      dateSource: "manual",
      tags: ["harbor", "street"],
      hidden: true,
      downloadable: true,
      license: "by",
      geoOverride: { lat: 25.034, lng: 121.565 },
    });
  });

  it("AC-7.10: two confirms in the same tick (Ctrl+S plus a click on confirm) send exactly one save and no false conflict", async () => {
    await writeDataDir(dir, photos(), {}, { creatorName: "Owner" });
    const real = await realApi(dir);
    server = real.server;
    const save = vi.fn(real.api.save);
    const { user } = await renderApp({ api: { ...real.api, save }, lang: "en" });
    const id = ids[0] as string;
    await waitFor(() => expect(document.querySelectorAll('[data-testid="thumb"]').length).toBe(4));
    await user.click(thumbButton(id));
    const p = within(panel());
    await user.clear(p.getByLabelText(tr("en", "admin.edit.title")));
    await user.type(p.getByLabelText(tr("en", "admin.edit.title")), "Once{Enter}");

    (document.activeElement as HTMLElement | null)?.blur();
    await user.keyboard("{Control>}s{/Control}");
    const dialog = await screen.findByRole("dialog", { name: tr("en", "admin.save.preview") });
    const confirm = within(dialog).getByRole("button", { name: tr("en", "admin.save.confirm") });
    await waitFor(() => expect(confirm).toBeEnabled());

    // Both fire before React re-renders, so `save.busy` is still false for the second one.
    act(() => {
      fireEvent.keyDown(window, { key: "s", ctrlKey: true });
      fireEvent.click(confirm);
      fireEvent.keyDown(window, { key: "s", ctrlKey: true });
    });

    await waitFor(() => expect(screen.queryByRole("dialog", { name: tr("en", "admin.save.preview") })).toBeNull());
    expect(save).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(tr("en", "admin.save.conflict"))).toBeNull();
    expect(recordsOf(snapshot(dir)).get(id)).toMatchObject({ title: "Once" });
  });

  it("AC-7.10: Left and Right switch photos, T then Enter adds a tag, Ctrl+Z undoes and Ctrl+Shift+Z redoes", async () => {
    const { user } = await renderApp({ api: fakeApi(photos()), lang: "en" });
    await waitFor(() => expect(document.querySelectorAll('[data-testid="thumb"]').length).toBe(4));
    // Newest first: Right goes to the older photo.
    await user.click(thumbButton(ids[2] as string));
    expect(selectedIds()).toEqual([ids[2]]);
    await user.keyboard("{ArrowRight}");
    expect(selectedIds()).toEqual([ids[1]]);
    expect(screen.getByRole("heading", { name: "photo 1" })).toBeInTheDocument();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(selectedIds()).toEqual([ids[0]]);
    await user.keyboard("{ArrowLeft}");
    expect(selectedIds()).toEqual([ids[1]]);

    await user.keyboard("t");
    expect(document.activeElement?.id).toBe(SELECTION_TAG_INPUT_ID);
    await user.keyboard("sunset{Enter}");
    const removeSunset = () => within(panel()).queryByRole("button", { name: tr("en", "admin.edit.removeTag", { tag: "sunset" }) });
    expect(removeSunset()).toBeInTheDocument();
    // Inside the text field Ctrl+Z stays the browser's text undo; on the page it undoes the edit.
    (document.activeElement as HTMLElement | null)?.blur();
    await user.keyboard("{Control>}z{/Control}");
    expect(removeSunset()).toBeNull();
    await user.keyboard("{Control>}{Shift>}z{/Shift}{/Control}");
    expect(removeSunset()).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: tr("en", "admin.history.undo") }));
    expect(removeSunset()).toBeNull();
    await user.click(screen.getByRole("button", { name: tr("en", "admin.history.redo") }));
    expect(removeSunset()).toBeInTheDocument();
  });

  it("AC-12.5: with the keyboard alone, T focuses the tag input of the selection and Enter adds the tag to every selected photo", async () => {
    const { user } = await renderApp({ api: fakeApi(photos()), lang: "zh-TW" });
    await waitFor(() => expect(document.querySelectorAll('[data-testid="thumb"]').length).toBe(4));
    // Keyboard only: Tab to the first thumbnail, Enter selects it, Shift+Enter on the next extends the range.
    const first = thumbButton(ids[3] as string);
    while (document.activeElement !== first) await user.tab();
    await user.keyboard("{Enter}");
    await user.tab();
    await user.keyboard("{Shift>}{Enter}{/Shift}");
    await user.tab();
    await user.keyboard("{Shift>}{Enter}{/Shift}");
    expect(selectedIds()).toEqual([ids[3], ids[2], ids[1]]);
    await user.keyboard("t");
    expect(document.activeElement.id).toBe(SELECTION_TAG_INPUT_ID);
    await user.keyboard("sea{Enter}");
    const tags = within(panel()).getByRole("region", { name: tr("zh-TW", "admin.edit.tags") });
    expect(within(tags).getByRole("button", { name: tr("zh-TW", "admin.batch.tagCoverage", { tag: "sea", have: 3, total: 3 }) })).toBeInTheDocument();
  });
});
