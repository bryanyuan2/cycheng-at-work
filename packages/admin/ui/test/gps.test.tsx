// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Photo } from "@gallery/shared";
import { md5Bytes } from "@gallery/shared/node";
import { countWithGps, editorDataFrom } from "../../core/index.ts";
import type { SaveRequest } from "../../core/index.ts";
import { makePhoto } from "../../test/fixtures.ts";
import { downloadGpsCount } from "../gps.ts";
import { fakeApi, renderApp, saveButton, thumbButton, tr, unfold } from "./helpers.tsx";

const id = (i: number) => md5Bytes(`gps-${i}`);
const GEO = { lat: 25.034, lng: 121.565 };

/** 0, 2, 4 have EXIF geo; 1 has only a corrected place; 3 has neither. */
function photos(): Photo[] {
  return [0, 1, 2, 3, 4].map((i) => {
    const p = makePhoto({ id: id(i), takenAt: `2024-01-0${1 + i}T10:00:00`, title: `p${i}` });
    if (i % 2 === 0) p.geo = GEO;
    if (i === 1) p.geoOverride = GEO;
    return p;
  });
}

async function savedRequest(api: ReturnType<typeof fakeApi>, user: Awaited<ReturnType<typeof renderApp>>["user"], lang: "en" | "zh-TW") {
  await user.click(saveButton(lang));
  await waitFor(() => expect(api.preview).toHaveBeenCalled());
  const req = api.preview.mock.calls.at(-1)?.[0 as never] as unknown as SaveRequest;
  await user.click(screen.getByRole("button", { name: tr(lang, "common.cancel") }));
  return req;
}

describe("GPS privacy warning", () => {
  for (const lang of ["en", "zh-TW"] as const) {
    it(`AC-8.29: making a photo with EXIF GPS downloadable shows a privacy warning (${lang})`, async () => {
      const api = fakeApi(photos());
      const { user } = await renderApp({ api, lang });
      await waitFor(() => expect(document.querySelectorAll('[data-testid="thumb"]').length).toBe(5));
      await user.click(thumbButton(id(0)));
      unfold();
      await user.click(screen.getByRole("checkbox", { name: tr(lang, "admin.edit.download") }));
      const dialog = await screen.findByRole("dialog", { name: tr(lang, "admin.download.gpsTitle") });
      expect(within(dialog).getByText(tr(lang, "admin.download.gpsWarning"))).toBeInTheDocument();
      await user.click(within(dialog).getByRole("button", { name: tr(lang, "admin.download.enable") }));
      // The warning stays visible in the panel while the photo is downloadable, outside the folded rows.
      const warning = within(screen.getByRole("complementary")).getByRole("alert");
      expect(warning).toHaveTextContent(tr(lang, "admin.download.gpsWarning"));
      expect(warning.closest("details")).toBeNull();
      expect((await savedRequest(api, user, lang)).photos.find((p) => p.id === id(0))?.downloadable).toBe(true);
    });
  }

  it("AC-8.29: a photo with only a corrected place (geoOverride) or no GPS gets no warning", async () => {
    const api = fakeApi(photos());
    const { user } = await renderApp({ api, lang: "en" });
    await waitFor(() => expect(document.querySelectorAll('[data-testid="thumb"]').length).toBe(5));
    for (const i of [1, 3]) {
      await user.click(thumbButton(id(i)));
      unfold();
      await user.click(screen.getByRole("checkbox", { name: tr("en", "admin.edit.download") }));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(within(screen.getByRole("complementary")).queryByRole("alert")).toBeNull();
    }
    const req = await savedRequest(api, user, "en");
    expect(req.photos.filter((p) => p.downloadable).map((p) => p.id)).toEqual([id(1), id(3)]);
  });

  for (const lang of ["en", "zh-TW"] as const) {
    it(`AC-8.33: a batch download asks to confirm "N of them have GPS" and writes only after confirmation (${lang})`, async () => {
      const api = fakeApi(photos());
      const { user } = await renderApp({ api, lang });
      await user.click(await screen.findByRole("button", { name: tr(lang, "admin.selection.selectAllInFilter", { count: 5 }) }));
      unfold();
      const panel = within(screen.getByRole("complementary"));

      // Cancel: nothing changes.
      await user.click(panel.getByRole("button", { name: tr(lang, "admin.download.enable") }));
      let dialog = await screen.findByRole("dialog", { name: tr(lang, "admin.download.gpsTitle") });
      expect(within(dialog).getByText(tr(lang, "admin.download.gpsConfirm", { count: 3 }))).toBeInTheDocument();
      await user.click(within(dialog).getByRole("button", { name: tr(lang, "common.cancel") }));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(screen.getByRole("button", { name: tr(lang, "admin.history.undo") })).toBeDisabled();

      // Confirm: all five become downloadable in one undoable step.
      await user.click(panel.getByRole("button", { name: tr(lang, "admin.download.enable") }));
      dialog = await screen.findByRole("dialog", { name: tr(lang, "admin.download.gpsTitle") });
      await user.click(within(dialog).getByRole("button", { name: tr(lang, "admin.download.enable") }));
      const req = await savedRequest(api, user, lang);
      expect(req.photos.every((p) => p.downloadable)).toBe(true);
    });
  }

  it("AC-8.33: N comes from countWithGps() over the photos with EXIF geo; a batch without GPS needs no confirmation", async () => {
    const data = editorDataFrom(photos());
    const all = [0, 1, 2, 3, 4].map(id);
    expect(countWithGps(data, all)).toBe(4);
    expect(downloadGpsCount(data, all)).toBe(3);
    expect(downloadGpsCount(data, [id(1), id(3)])).toBe(0);

    const api = fakeApi(photos());
    const { user } = await renderApp({ api, lang: "en" });
    await waitFor(() => expect(document.querySelectorAll('[data-testid="thumb"]').length).toBe(5));
    await user.click(thumbButton(id(1)));
    await user.keyboard("{Control>}");
    await user.click(thumbButton(id(3)));
    await user.keyboard("{/Control}");
    unfold();
    await user.click(within(screen.getByRole("complementary")).getByRole("button", { name: tr("en", "admin.download.enable") }));
    expect(screen.queryByRole("dialog")).toBeNull();
    const req = await savedRequest(api, user, "en");
    expect(req.photos.filter((p) => p.downloadable).map((p) => p.id)).toEqual([id(1), id(3)]);
  });

  it("AC-8.33: the count uses the plural key (1 photo vs several in English)", () => {
    expect(tr("en", "admin.download.gpsConfirm", { count: 1 })).toMatch(/^1 of them has GPS/);
    expect(tr("en", "admin.download.gpsConfirm", { count: 3 })).toMatch(/^3 of them have GPS/);
    expect(tr("zh-TW", "admin.download.gpsConfirm", { count: 3 })).toContain("3");
  });
});
