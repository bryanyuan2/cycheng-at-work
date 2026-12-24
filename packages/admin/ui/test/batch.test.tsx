// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Photo } from "@gallery/shared";
import { md5Bytes } from "@gallery/shared/node";
import type { SaveRequest } from "../../core/index.ts";
import { makePhoto } from "../../test/fixtures.ts";
import { fakeApi, renderApp, tr } from "./helpers.tsx";

function photos30(): Photo[] {
  return Array.from({ length: 30 }, (_, i) =>
    makePhoto({
      id: md5Bytes(`batch-${i}`),
      takenAt: `2024-03-${String(1 + i).padStart(2, "0")}T08:00:00`,
      tags: [...(i < 12 ? ["cat"] : []), "street"],
    }),
  );
}

async function previewRequest(api: ReturnType<typeof fakeApi>, user: Awaited<ReturnType<typeof renderApp>>["user"], lang: "en" | "zh-TW") {
  await user.click(screen.getByRole("button", { name: tr(lang, "admin.save.save") }));
  await waitFor(() => expect(api.preview).toHaveBeenCalled());
  const req = api.preview.mock.calls.at(-1)?.[0 as never] as unknown as SaveRequest;
  await user.click(screen.getByRole("button", { name: tr(lang, "common.cancel") }));
  return req;
}

describe("batch panel", () => {
  for (const lang of ["en", "zh-TW"] as const) {
    it(`AC-7.4: shows tag counts like 12/30 and a click adds the tag to or removes it from the whole batch (${lang})`, async () => {
      const api = fakeApi(photos30());
      const { user } = await renderApp({ api, lang });
      await user.click(await screen.findByRole("button", { name: tr(lang, "admin.selection.selectAllInFilter", { count: 30 }) }));
      // The selection's own tags (the most-used tags section below may repeat a chip).
      const panel = within(screen.getByRole("complementary", { name: tr(lang, "admin.panel.label") })).getByRole("region", { name: tr(lang, "admin.edit.tags") });
      const cat = within(panel).getByRole("button", { name: tr(lang, "admin.batch.tagCoverage", { tag: "cat", have: 12, total: 30 }) });
      expect(cat).toHaveAttribute("aria-pressed", "false");
      expect(within(panel).getByRole("button", { name: tr(lang, "admin.batch.tagCoverage", { tag: "street", have: 30, total: 30 }) })).toHaveAttribute(
        "aria-pressed",
        "true",
      );

      // Partial tag: a click adds it to all 30.
      await user.click(cat);
      const all = within(panel).getByRole("button", { name: tr(lang, "admin.batch.tagCoverage", { tag: "cat", have: 30, total: 30 }) });
      expect(all).toHaveAttribute("aria-pressed", "true");
      let req = await previewRequest(api, user, lang);
      expect(req.photos.filter((p) => p.tags.includes("cat"))).toHaveLength(30);

      // Tag on every photo: a click removes it from all 30.
      await user.click(within(panel).getByRole("button", { name: tr(lang, "admin.batch.tagCoverage", { tag: "cat", have: 30, total: 30 }) }));
      expect(within(panel).queryByRole("button", { name: /^cat/ })).toBeNull();
      req = await previewRequest(api, user, lang);
      expect(req.photos.filter((p) => p.tags.includes("cat"))).toHaveLength(0);
      expect(req.photos.every((p) => p.tags.includes("street"))).toBe(true);
    });
  }

  it("AC-7.4: counts follow the selection (Shift range of 5 photos)", async () => {
    const api = fakeApi(photos30());
    const { user } = await renderApp({ api, lang: "en" });
    await waitFor(() => expect(document.querySelectorAll('[data-testid="thumb"]').length).toBe(30));
    const buttons = [...document.querySelectorAll<HTMLElement>('[data-testid="thumb"] button')];
    // Photos 10..14: two with "cat" (10 and 11), five with "street".
    await user.click(buttons[10] as HTMLElement);
    await user.keyboard("{Shift>}");
    await user.click(buttons[14] as HTMLElement);
    await user.keyboard("{/Shift}");
    const panel = within(screen.getByRole("complementary", { name: tr("en", "admin.panel.label") })).getByRole("region", { name: tr("en", "admin.edit.tags") });
    expect(within(panel).getByRole("button", { name: tr("en", "admin.batch.tagCoverage", { tag: "cat", have: 2, total: 5 }) })).toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: tr("en", "admin.batch.tagCoverage", { tag: "street", have: 5, total: 5 }) })).toBeInTheDocument();
  });
});
