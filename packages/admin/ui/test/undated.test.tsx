// @vitest-environment jsdom
// Undated photos in the admin tool (W4.91): empty date field, "Unknown" date, dating and clearing.
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Photo } from "@gallery/shared";
import { md5Bytes } from "@gallery/shared/node";
import type { Language } from "@gallery/ui";
import { makePhoto } from "../../test/fixtures.ts";
import type { SaveRequest } from "../../core/index.ts";
import { fakeApi, renderApp, thumbButton, tr } from "./helpers.tsx";

const id = (n: number) => md5Bytes(`admin-undated-${String(n)}`);
const thumbs = () => [...document.querySelectorAll<HTMLElement>('[data-testid="thumb"]')].map((el) => el.dataset.id ?? "");

function photos(): Photo[] {
  return [
    makePhoto({ id: id(0), takenAt: "2024-05-01T10:00:00", exif: { camera: "Acme" } }),
    makePhoto({ id: id(1), takenAt: "2026-11-02T09:00:00", dateSource: "file", exif: { camera: "Acme" } }),
    makePhoto({ id: id(2), takenAt: "2026-11-03T09:00:00", dateSource: "file", exif: {} }),
  ];
}

const row = (lang: Language) => screen.getByRole("toolbar", { name: tr(lang, "admin.years.label") });
const chipTexts = (lang: Language) => within(row(lang)).getAllByRole("button").map((c) => c.textContent);
const panel = (lang: Language) => within(screen.getByRole("complementary", { name: tr(lang, "admin.panel.label") }));
const dateField = (lang: Language) => panel(lang).getByLabelText(tr(lang, "admin.edit.takenAt"));

async function setup(lang: Language) {
  const list = photos();
  const utils = await renderApp({ api: fakeApi(list), lang });
  await waitFor(() => expect(thumbs()).toHaveLength(list.length));
  return utils;
}

describe("admin: undated photos", () => {
  for (const lang of ["en", "zh-TW"] as const) {
    it(`AC-7.22: an undated photo has an empty date field and an Unknown summary date; dating it moves it to its year chip, and undo restores it (${lang})`, async () => {
      const { user } = await setup(lang);
      const unknown = tr(lang, "admin.years.unknown");
      expect(chipTexts(lang)).toEqual([tr(lang, "admin.years.all"), "20241", `${unknown}2`, tr(lang, "admin.filter.untagged"), tr(lang, "admin.filter.hidden")]);

      await user.click(thumbButton(id(1)));
      expect(dateField(lang)).toHaveValue("");
      const summary = panel(lang).getByTestId("exif-summary").textContent;
      expect(summary).toBe(`${tr(lang, "common.dateUnknown")} · Acme`);
      expect(summary).not.toContain("2026");

      await user.click(dateField(lang));
      await user.type(dateField(lang), "2019-07-08T09:10:11{Enter}");
      await waitFor(() => expect(chipTexts(lang)).toEqual([tr(lang, "admin.years.all"), "20241", "20191", `${unknown}1`, tr(lang, "admin.filter.untagged"), tr(lang, "admin.filter.hidden")]));
      expect(dateField(lang)).toHaveValue("2019-07-08T09:10:11");

      await user.click(screen.getByRole("button", { name: tr(lang, "admin.history.undo") }));
      await waitFor(() => expect(chipTexts(lang)).toEqual([tr(lang, "admin.years.all"), "20241", `${unknown}2`, tr(lang, "admin.filter.untagged"), tr(lang, "admin.filter.hidden")]));
      expect(dateField(lang)).toHaveValue("");
    });

    it(`AC-7.23: clearing the date field of a dated photo counts it under Unknown year; clearing an undated photo's changes nothing (${lang})`, async () => {
      const { user } = await setup(lang);
      const unknown = tr(lang, "admin.years.unknown");
      await user.click(thumbButton(id(0)));
      expect(dateField(lang)).toHaveValue("2024-05-01T10:00:00");
      await user.clear(dateField(lang));
      await user.keyboard("{Enter}");
      await waitFor(() => expect(chipTexts(lang)).toEqual([tr(lang, "admin.years.all"), `${unknown}3`, tr(lang, "admin.filter.untagged"), tr(lang, "admin.filter.hidden")]));
      expect(dateField(lang)).toHaveValue("");
      expect(panel(lang).getByTestId("exif-summary").textContent).toBe(`${tr(lang, "common.dateUnknown")} · Acme`);
      await user.click(screen.getByRole("button", { name: tr(lang, "admin.history.undo") }));
      await waitFor(() => expect(dateField(lang)).toHaveValue("2024-05-01T10:00:00"));

      await user.click(thumbButton(id(2)));
      await user.click(dateField(lang));
      await user.keyboard("{Enter}");
      expect(chipTexts(lang)).toEqual([tr(lang, "admin.years.all"), "20241", `${unknown}2`, tr(lang, "admin.filter.untagged"), tr(lang, "admin.filter.hidden")]);
      expect(screen.queryByText(tr(lang, "admin.save.unsaved", { count: 1 }))).toBeNull();
    });

    it(`AC-7.23: dating an undated photo and clearing it again before saving restores its file time (${lang})`, async () => {
      const list = photos();
      const api = fakeApi(list);
      const { user } = await renderApp({ api, lang });
      await waitFor(() => expect(thumbs()).toHaveLength(list.length));
      const unknown = tr(lang, "admin.years.unknown");
      await user.click(thumbButton(id(1)));
      await user.click(dateField(lang));
      await user.type(dateField(lang), "2019-07-08T09:10:11{Enter}");
      await waitFor(() => expect(dateField(lang)).toHaveValue("2019-07-08T09:10:11"));
      await user.clear(dateField(lang));
      await user.keyboard("{Enter}");
      await waitFor(() => expect(chipTexts(lang)).toEqual([tr(lang, "admin.years.all"), "20241", `${unknown}2`, tr(lang, "admin.filter.untagged"), tr(lang, "admin.filter.hidden")]));
      expect(dateField(lang)).toHaveValue("");
      expect(panel(lang).getByTestId("exif-summary").textContent).toBe(`${tr(lang, "common.dateUnknown")} · Acme`);

      // The record sent with the save preview is the original undated record again.
      (document.activeElement as HTMLElement | null)?.blur();
      await user.keyboard("{Control>}s{/Control}");
      await waitFor(() => expect(api.preview).toHaveBeenCalled());
      const request = (api.preview.mock.calls[0] as unknown as [SaveRequest])[0];
      expect(request.photos.find((p) => p.id === id(1))).toEqual(list[1]);
    });
  }
});
