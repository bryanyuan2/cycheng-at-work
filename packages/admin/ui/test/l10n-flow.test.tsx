// @vitest-environment jsdom
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { configDocument } from "@gallery/shared";
import type { Photo } from "@gallery/shared";
import type { Language } from "@gallery/ui";
import { md5Bytes, writeJsonFile } from "@gallery/shared/node";
import type { AdminServer } from "../../server/index.ts";
import { makePhoto, recordsOf, snapshot, writeDataDir } from "../../test/fixtures.ts";
import { LICENSE_SHORT_NAMES } from "../license.tsx";
import { bundles, realApi, renderApp, thumbButton, tr } from "./helpers.tsx";

const ids = Array.from({ length: 6 }, (_, i) => md5Bytes(`flow-${i}`));
const TAGS = ["street", "台北"];
function photos(): Photo[] {
  // 0-2 in 2023, 3-5 in 2024.
  return ids.map((id, i) => makePhoto({ id, takenAt: `${2023 + Math.floor(i / 3)}-05-0${1 + i}T10:00:00+08:00`, tags: i % 2 ? [TAGS[1] as string] : [TAGS[0] as string] }));
}

function localePatterns(lang: Language): RegExp[] {
  const out: RegExp[] = [];
  const walk = (o: unknown) => {
    if (typeof o === "string") {
      const escaped = o.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\{\\\{\w+\\\}\\\}/g, ".+");
      out.push(new RegExp(`^${escaped}$`, "s"));
    } else if (o && typeof o === "object") Object.values(o).forEach(walk);
  };
  walk(bundles[lang]);
  return out;
}

/** Glyphs from the shared ui components and separators between translated parts. */
const GLYPHS = new Set(["×", "✓", "·"]);

/**
 * Every visible text node is a locale string (after interpolation) or owner data (tags, years,
 * ids and JSON values in <code>); no text or aria-label looks like an `admin.*` key.
 */
function expectOnlyLocaleText(lang: Language) {
  const patterns = localePatterns(lang);
  // License short names are deliberately untranslated (FR-14); tags and years are owner data.
  const data = new Set([...TAGS, "harbor", "2023", "2024", ...Object.values(LICENSE_SHORT_NAMES)]);
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const bad: string[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = (n.textContent ?? "").trim();
    const parent = n.parentElement;
    if (text === "" || !parent || parent.closest("code, script, style, datalist")) continue;
    // Visually hidden text is not visible. (Radix's toast announcer puts its untranslated default
    // "Notification" there; that comes from @gallery/ui's ToastProvider, see the task report.)
    if (parent.closest('[style*="clip: rect(0"]')) continue;
    if (GLYPHS.has(text) || data.has(text) || /^\d+$/.test(text)) continue;
    if (!patterns.some((p) => p.test(text))) bad.push(text);
  }
  expect(bad).toEqual([]);
  expect(document.body.textContent).not.toMatch(/\badmin\.[\w-]+(\.[\w-]+)+/);
  for (const el of document.querySelectorAll("[aria-label], [title], [placeholder]")) {
    for (const attr of ["aria-label", "title", "placeholder"]) expect(el.getAttribute(attr) ?? "").not.toMatch(/^admin\./);
  }
}

let dir: string;
let server: AdminServer | undefined;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "admin-ui-flow-"));
});
afterEach(async () => {
  await server?.close();
  server = undefined;
  rmSync(dir, { recursive: true, force: true });
});

describe("main admin flows in both languages", () => {
  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-13.11: filter -> select -> batch add tag -> preview diff -> save, then a rejected save (409), all in ${lang}`, async () => {
      await writeDataDir(dir, photos(), {}, { creatorName: "Owner" });
      const real = await realApi(dir);
      server = real.server;
      const { user } = await renderApp({ api: real.api, lang });
      await waitFor(() => expect(document.querySelectorAll('[data-testid="thumb"]').length).toBe(6));
      expectOnlyLocaleText(lang);

      // Filter: year 2024, in the filter panel.
      await user.click(screen.getByRole("button", { name: tr(lang, "admin.filter.open") }));
      const filterPanel = await screen.findByRole("dialog", { name: tr(lang, "admin.filter.title") });
      expectOnlyLocaleText(lang);
      await user.click(within(filterPanel).getByRole("button", { name: tr(lang, "admin.filter.year") }));
      await user.click(await screen.findByRole("menuitemradio", { name: "2024" }));
      await waitFor(() => expect(document.querySelectorAll('[data-testid="thumb"]').length).toBe(3));
      await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("dialog", { name: tr(lang, "admin.filter.title") })).toBeNull());

      // Select: click, then Shift-click.
      await user.click(thumbButton(ids[3] as string));
      await user.keyboard("{Shift>}");
      await user.click(thumbButton(ids[5] as string));
      await user.keyboard("{/Shift}");
      const panel = within(screen.getByRole("complementary"));
      expect(screen.getAllByText(tr(lang, "admin.selection.count", { count: 3 })).length).toBeGreaterThan(0);

      // Batch add tag.
      await user.type(panel.getByLabelText(tr(lang, "admin.batch.tagInput")), "harbor{Enter}");
      expect(panel.getByRole("button", { name: tr(lang, "admin.batch.tagCoverage", { tag: "harbor", have: 3, total: 3 }) })).toBeInTheDocument();
      expect(screen.getByText(tr(lang, "admin.save.unsaved", { count: 3 }))).toBeInTheDocument();
      expectOnlyLocaleText(lang);

      // Preview diff.
      await user.click(screen.getByRole("button", { name: tr(lang, "admin.save.save") }));
      const dialog = await screen.findByRole("dialog", { name: tr(lang, "admin.save.preview") });
      await waitFor(() => expect(dialog.querySelectorAll("[data-photo]")).toHaveLength(3));
      expect(within(dialog).getAllByText(tr(lang, "admin.diff.field.tags"))).toHaveLength(3);
      expect(within(dialog).getByText(tr(lang, "admin.diff.index"))).toBeInTheDocument();
      expectOnlyLocaleText(lang);

      // Save.
      await user.click(within(dialog).getByRole("button", { name: tr(lang, "admin.save.confirm") }));
      await waitFor(() => expect(screen.queryByRole("dialog", { name: tr(lang, "admin.save.preview") })).toBeNull());
      expect(await screen.findByText(tr(lang, "admin.save.saved"))).toBeInTheDocument();
      const records = recordsOf(snapshot(dir));
      expect(ids.filter((id) => records.get(id)?.tags.includes("harbor"))).toEqual(ids.slice(3));
      expectOnlyLocaleText(lang);

      // The files change on disk behind the tool's back; the next save is refused with 409.
      await writeJsonFile(join(dir, "config.json"), { creatorName: "Someone else" }, configDocument);
      const before = snapshot(dir);
      await user.click(panel.getByRole("button", { name: tr(lang, "admin.batch.hide") }));
      await user.click(screen.getByRole("button", { name: tr(lang, "admin.save.save") }));
      const again = await screen.findByRole("dialog", { name: tr(lang, "admin.save.preview") });
      const confirm = within(again).getByRole("button", { name: tr(lang, "admin.save.confirm") });
      await waitFor(() => expect(within(again).queryByRole("alert") ?? (confirm.hasAttribute("disabled") ? null : confirm)).not.toBeNull());
      if (!within(again).queryByRole("alert")) await user.click(confirm);
      const alert = await within(again).findByRole("alert");
      expect(alert).toHaveTextContent(tr(lang, "admin.save.conflict"));
      expect(snapshot(dir)).toEqual(before);
      expectOnlyLocaleText(lang);

      // Reload picks up the new revision; the edit is discarded and nothing was written.
      await user.click(within(alert).getByRole("button", { name: tr(lang, "admin.save.reload") }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      await waitFor(() => expect(screen.queryByText(tr(lang, "admin.save.unsaved", { count: 3 }))).toBeNull());
      expect(snapshot(dir)).toEqual(before);
    });
  }
});
