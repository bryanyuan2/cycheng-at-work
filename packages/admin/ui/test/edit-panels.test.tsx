// @vitest-environment jsdom
// The edit panels' W4.93 layout: folded batch rows with their values (AC-7.27), and the single panel's
// order, previous and next buttons and date pickers (AC-7.28), and its link to the published site (AC-7.31).
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Photo } from "@gallery/shared";
import { md5Bytes } from "@gallery/shared/node";
import type { Language } from "@gallery/ui";
import type { SaveRequest } from "../../core/index.ts";
import { makePhoto } from "../../test/fixtures.ts";
import { fullTime, joinTakenAt, splitTakenAt } from "../date-fields.ts";
import { entry, fakeApi, pick, renderApp, saveButton, sidebar, thumbButton, tr, unfold } from "./helpers.tsx";

const id = (n: number) => md5Bytes(`edit-panel-${n}`);
const thumbs = () => [...document.querySelectorAll<HTMLElement>('[data-testid="thumb"]')].map((el) => el.dataset.id ?? "");
const selected = () =>
  [...document.querySelectorAll<HTMLElement>('[data-testid="thumb"][aria-selected="true"]')].map((el) => el.dataset.id ?? "");
const panel = () => screen.getByRole("complementary");
const rows = () => [...panel().querySelectorAll<HTMLDetailsElement>("details")];
const row = (label: string) => {
  const found = rows().find((r) => r.querySelector("summary")?.firstElementChild?.textContent === label);
  if (!found) throw new Error(`no row named ${label}`);
  return found;
};
const valueOf = (label: string) => row(label).querySelector("summary")?.children[1]?.textContent;

async function setup(list: Photo[], lang: Language = "en") {
  const api = fakeApi(list);
  const utils = await renderApp({ api, lang });
  await waitFor(() => expect(thumbs()).toHaveLength(list.length));
  const sent = async () => {
    await utils.user.click(saveButton(lang));
    await waitFor(() => expect(api.preview).toHaveBeenCalled());
    const req = api.preview.mock.calls.at(-1)?.[0 as never] as unknown as SaveRequest;
    await utils.user.click(screen.getByRole("button", { name: tr(lang, "common.cancel") }));
    return req;
  };
  return { ...utils, sent };
}

describe("batch panel rows", () => {
  it("AC-7.27: a tag chosen from the list with the mouse is added with the button beside the field", async () => {
    const { user, sent } = await setup([
      makePhoto({ id: id(0), tags: ["sea"] }),
      makePhoto({ id: id(1) }),
      makePhoto({ id: id(2) }),
    ]);
    await user.click(thumbButton(id(1)));
    await user.keyboard("{Control>}");
    await user.click(thumbButton(id(2)));
    await user.keyboard("{/Control}");
    const field = within(panel()).getByRole("combobox");
    await user.click(field);
    await user.click(within(panel()).getByRole("option", { name: /sea/ }));
    await user.click(within(panel()).getByRole("button", { name: tr("en", "admin.edit.addTag") }));
    expect(field).toHaveValue("");
    expect((await sent()).photos.map((p) => p.tags)).toEqual([["sea"], ["sea"], ["sea"]]);
  });

  const mixed = () => [
    makePhoto({ id: id(0), takenAt: "2024-01-01T10:00:00", tags: ["sea"], license: "by", geoOverride: { lat: 1, lng: 2 } }),
    makePhoto({ id: id(1), takenAt: "2024-01-02T10:00:00", tags: ["sea", "cat"], hidden: true }),
    makePhoto({ id: id(2), takenAt: "2024-01-03T10:00:00", tags: ["dog"], downloadable: true }),
  ];

  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-7.27: rows show counts or that values vary; a chosen value applies to all in one step and is then shown (${lang})`, async () => {
      const { user, sent } = await setup(mixed(), lang);
      const t = (key: string, vars = {}) => tr(lang, key, vars);
      await user.click(screen.getByRole("button", { name: t("admin.selection.selectAllInFilter", { count: 3 }) }));
      expect(within(panel()).getByRole("heading", { name: t("admin.selection.count", { count: 3 }) })).toBeInTheDocument();
      expect(rows().map((r) => r.querySelector("summary")?.firstElementChild?.textContent)).toEqual([
        t("admin.batch.otherTags"),
        t("admin.edit.public"),
        t("admin.batch.setDownload"),
        t("admin.edit.license"),
        t("admin.panel.place"),
      ]);
      expect(rows().every((r) => !r.open)).toBe(true);
      expect(valueOf(t("admin.batch.otherTags"))).toBe("");
      expect(valueOf(t("admin.edit.public"))).toBe(t("admin.batch.someHidden", { shown: 2, hidden: 1 }));
      expect(valueOf(t("admin.batch.setDownload"))).toBe(t("admin.batch.someDownload", { on: 1, total: 3 }));
      expect(valueOf(t("admin.edit.license"))).toBe(t("admin.batch.varies"));
      expect(valueOf(t("admin.panel.place"))).toBe(t("admin.batch.varies"));

      await user.click(row(t("admin.edit.public")).querySelector("summary") as HTMLElement);
      expect(row(t("admin.edit.public")).open).toBe(true);
      await user.click(within(row(t("admin.edit.public"))).getByRole("button", { name: t("admin.batch.hide") }));
      expect(valueOf(t("admin.edit.public"))).toBe(t("admin.batch.allHidden"));
      await user.click(within(row(t("admin.edit.public"))).getByRole("button", { name: t("admin.batch.show") }));
      expect(valueOf(t("admin.edit.public"))).toBe(t("admin.batch.allPublic"));

      unfold();
      await user.click(within(row(t("admin.batch.setDownload"))).getByRole("button", { name: t("admin.download.enable") }));
      expect(valueOf(t("admin.batch.setDownload"))).toBe(t("admin.batch.allDownload"));
      await user.click(screen.getByRole("button", { name: t("admin.batch.setLicense") }));
      await user.click(await screen.findByRole("menuitemradio", { name: /^CC BY 4\.0 ·/ }));
      expect(valueOf(t("admin.edit.license"))).toBe("CC BY 4.0");
      await user.click(within(row(t("admin.panel.place"))).getByRole("button", { name: t("admin.edit.clearPlace") }));
      expect(valueOf(t("admin.panel.place"))).toBe(t("admin.batch.noPlace"));

      // One step each: undoing the place brings only the place back.
      await user.click(screen.getByRole("button", { name: t("admin.history.undo") }));
      expect(valueOf(t("admin.panel.place"))).toBe(t("admin.batch.varies"));
      expect(valueOf(t("admin.edit.license"))).toBe("CC BY 4.0");
      const req = await sent();
      expect(req.photos.every((p) => !p.hidden && p.downloadable && p.license === "by")).toBe(true);
    });
  }

  it("AC-7.27: no tag shows twice; the row for removing and replacing has its own field", async () => {
    const { user, sent } = await setup([...mixed(), makePhoto({ id: id(3), takenAt: "2024-01-04T10:00:00", tags: ["food"] })]);
    await user.click(thumbButton(id(2)));
    await user.keyboard("{Shift>}");
    await user.click(thumbButton(id(1)));
    await user.keyboard("{/Shift}");
    const chips = [...panel().querySelectorAll("button[aria-pressed]")].map((b) => (b.textContent).replace(/ \(.*/, ""));
    expect([...chips].sort()).toEqual(["cat", "dog", "food", "sea"]);

    unfold();
    const other = within(row(tr("en", "admin.batch.otherTags")));
    await user.type(other.getByRole("textbox"), "sea, dog");
    await user.click(other.getByRole("button", { name: tr("en", "admin.batch.removeTags") }));
    expect(other.getByRole("textbox")).toHaveValue("");
    await user.type(other.getByRole("textbox"), "trip");
    await user.click(other.getByRole("button", { name: tr("en", "admin.batch.replaceTag") }));
    const req = await sent();
    expect(req.photos.map((p) => p.tags)).toEqual([["sea"], ["trip"], ["trip"], ["food"]]);
    await user.click(screen.getByRole("button", { name: tr("en", "admin.history.undo") }));
    expect((await sent()).photos.map((p) => p.tags)).toEqual([["sea"], ["cat"], [], ["food"]]);
  });
});

describe("batch date taken", () => {
  const list = () => [
    makePhoto({ id: id(0), takenAt: "2024-01-01T10:00:00" }),
    makePhoto({ id: id(1), takenAt: "2024-01-03T10:20:30+08:00" }),
    makePhoto({ id: id(2), takenAt: "2026-11-02T09:00:00+08:00", dateSource: "file" }),
  ];
  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-7.30: names the current days, applies a date with or without a time to all in one step, then empties the fields (${lang})`, async () => {
      const { user, sent } = await setup(list(), lang);
      const t = (key: string, vars = {}) => tr(lang, key, vars);
      await user.click(screen.getByRole("button", { name: t("admin.selection.selectAllInFilter", { count: 3 }) }));
      const form = within(panel()).getByRole("form", { name: t("admin.edit.takenAt") });
      const dateField = within(form).getByLabelText(t("admin.edit.takenAt"), { selector: "input" });
      const timeField = within(form).getByLabelText(t("admin.edit.time"));
      const button = within(form).getByRole("button", { name: t("admin.batch.applyDate", { count: 3 }) });
      const range = t("admin.batch.dateRange", { from: "2024-01-01", to: "2024-01-03" });
      expect(form).toHaveTextContent(t("admin.batch.dateSomeUnknown", { range, count: 1 }));
      expect(button).toBeDisabled();
      expect(form.compareDocumentPosition(rows()[0] as HTMLElement) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

      fireEvent.change(dateField, { target: { value: "2025-12-20" } });
      await user.click(button);
      expect(dateField).toHaveValue("");
      expect(form).toHaveTextContent("2025-12-20");
      const byId = async () => Object.fromEntries((await sent()).photos.map((p) => [p.id, p]));
      const dated = await byId();
      expect([0, 1, 2].map((n) => dated[id(n)]?.takenAt)).toEqual([
        "2025-12-20T10:00:00",
        "2025-12-20T10:20:30+08:00",
        "2025-12-20T00:00:00+08:00",
      ]);
      expect(Object.values(dated).every((p) => p.dateSource === "manual" && p.year === 2025)).toBe(true);

      fireEvent.change(dateField, { target: { value: "2025-12-21" } });
      fireEvent.change(timeField, { target: { value: "18:30" } });
      await user.click(button);
      expect(timeField).toHaveValue("");
      const timed = await byId();
      expect([0, 1, 2].map((n) => timed[id(n)]?.takenAt)).toEqual([
        "2025-12-21T18:30:00",
        "2025-12-21T18:30:00+08:00",
        "2025-12-21T18:30:00+08:00",
      ]);

      await user.click(screen.getByRole("button", { name: t("admin.history.undo") }));
      expect(form).toHaveTextContent("2025-12-20");
      await user.click(screen.getByRole("button", { name: t("admin.history.undo") }));
      expect(form).toHaveTextContent(t("admin.batch.dateSomeUnknown", { range, count: 1 }));
    });
  }

  it("AC-7.30: a selection without any date says so", async () => {
    const { user } = await setup(list().map((p) => ({ ...p, dateSource: "file" as const, year: undefined })));
    await user.click(screen.getByRole("button", { name: tr("en", "admin.selection.selectAllInFilter", { count: 3 }) }));
    expect(within(panel()).getByRole("form")).toHaveTextContent(tr("en", "admin.batch.dateAllUnknown"));
  });
});

describe("single edit panel", () => {
  const list = () => [
    makePhoto({ id: id(0), takenAt: "2024-01-01T10:00:00", tags: ["sea"] }),
    makePhoto({ id: id(1), takenAt: "2024-01-02T10:20:30+08:00", title: "Harbour" }),
    makePhoto({ id: id(2), takenAt: "2024-01-03T10:00:00" }),
    makePhoto({ id: id(3), takenAt: "2026-11-02T09:00:00", dateSource: "file" }),
  ];
  const dateField = () => within(panel()).getByLabelText(tr("en", "admin.edit.takenAt"));
  const timeField = () => within(panel()).getByLabelText(tr("en", "admin.edit.time"));

  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-7.28: shows preview, file name, tags, title, date, time, folded rows with values, then delete, in this order (${lang})`, async () => {
      const { user } = await setup(list(), lang);
      const t = (key: string) => tr(lang, key);
      await user.click(thumbButton(id(1)));
      const p = within(panel());
      const inOrder = [
        panel().querySelector("[data-panel-preview]"),
        panel().querySelector("[data-file-name]"),
        p.getByRole("combobox"),
        p.getByRole("region", { name: t("admin.tags.suggested") }),
        p.getByLabelText(t("admin.edit.title")),
        p.getByLabelText(t("admin.edit.takenAt")),
        p.getByLabelText(t("admin.edit.time")),
        ...rows(),
        p.getByRole("button", { name: t("admin.photo.delete") }),
      ] as HTMLElement[];
      inOrder.forEach((el, i) => {
        const next = inOrder[i + 1];
        if (next) expect(el.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      });
      expect(inOrder[0]).toHaveAttribute("src", `/thumbs/${id(1)}.webp`);
      expect(inOrder[1]).toHaveTextContent("DSCF0001.JPG");
      expect(rows().map((r) => r.querySelector("summary")?.firstElementChild?.textContent)).toEqual([
        t("admin.edit.description"),
        t("admin.panel.publicAndDownload"),
        t("admin.edit.license"),
        t("admin.panel.place"),
        t("admin.edit.readonlyExif"),
      ]);
      expect(valueOf(t("admin.edit.description"))).toBe(t("admin.panel.notSet"));
      expect(valueOf(t("admin.panel.publicAndDownload"))).toBe(`${t("admin.edit.public")} · ${t("admin.panel.downloadOff")}`);
      expect(valueOf(t("admin.edit.license"))).toBe("CC BY-NC-SA 4.0");
      expect(valueOf(t("admin.panel.place"))).toBe(t("admin.exif.none"));
      expect(valueOf(t("admin.edit.readonlyExif"))).toBe("Fujifilm X-T5");
    });
  }

  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-7.31: the preview links to the photo's page on the published site and follows the selection (${lang})`, async () => {
      const { user } = await setup(list(), lang);
      const link = () => within(panel()).queryByRole("link", { name: tr(lang, "admin.panel.viewOnSite") });
      await user.click(thumbButton(id(2)));
      expect(link()).toHaveAttribute("href", `https://bryanyuan2.github.io/cycheng-at-work/photo/${id(2)}/`);
      expect(link()).toHaveAttribute("target", "_blank");
      expect(link()).toContainElement(panel().querySelector("[data-panel-preview]"));
      await user.click(within(panel()).getByRole("button", { name: tr(lang, "admin.panel.next") }));
      expect(link()).toHaveAttribute("href", `https://bryanyuan2.github.io/cycheng-at-work/photo/${id(1)}/`);
      await user.click(screen.getByRole("button", { name: tr(lang, "admin.selection.selectAllInFilter", { count: 4 }) }));
      expect(link()).toBeNull();
    });
  }

  it("AC-7.31: a photo saved as hidden has no link; an unsaved change of the public checkbox changes nothing", async () => {
    const { user } = await setup([
      makePhoto({ id: id(0), takenAt: "2024-01-02T10:00:00", hidden: true }),
      makePhoto({ id: id(1), takenAt: "2024-01-01T10:00:00" }),
    ]);
    const link = () => within(panel()).queryByRole("link");
    const toggle = async () => {
      unfold();
      await user.click(within(panel()).getByRole("checkbox", { name: tr("en", "admin.edit.public") }));
    };
    await user.click(thumbButton(id(0)));
    expect(panel().querySelector("[data-panel-preview]")).toBeInTheDocument();
    expect(link()).toBeNull();
    await toggle();
    expect(link()).toBeNull();
    await user.click(thumbButton(id(1)));
    expect(link()).toBeInTheDocument();
    await toggle();
    expect(link()).toBeInTheDocument();
  });

  it("AC-7.28: previous and next follow the display order, stop at the ends, and keep opened rows open", async () => {
    const { user } = await setup(list());
    const button = (key: string) => within(panel()).getByRole("button", { name: tr("en", key) });
    await user.click(thumbButton(id(2)));
    expect(button("admin.panel.previous")).toBeDisabled();
    await user.click(within(panel()).getByText(tr("en", "admin.edit.description")));
    await user.click(button("admin.panel.next"));
    expect(selected()).toEqual([id(1)]);
    expect(row(tr("en", "admin.edit.description")).open).toBe(true);
    await user.click(button("admin.panel.next"));
    await user.click(button("admin.panel.next"));
    expect(selected()).toEqual([id(3)]);
    expect(button("admin.panel.next")).toBeDisabled();
    await user.click(button("admin.panel.previous"));
    expect(selected()).toEqual([id(0)]);
  });

  it("AC-7.28: a photo tagged while Unfiled is on leaves the wall, and next is the photo that followed it", async () => {
    const { user } = await setup(list());
    await user.click(entry(sidebar("en"), tr("en", "admin.filing.unfiled")));
    await waitFor(() => expect(thumbs()).toEqual([id(2), id(1), id(3)]));
    await user.click(thumbButton(id(1)));
    await user.type(within(panel()).getByRole("combobox"), "trip{Enter}");
    await waitFor(() => expect(thumbs()).toEqual([id(2), id(3)]));
    await user.click(within(panel()).getByRole("button", { name: tr("en", "admin.panel.next") }));
    expect(selected()).toEqual([id(3)]);
  });

  it("AC-7.28: an undated photo given a date leaves the wall, and previous and next still start from its old place", async () => {
    const { user } = await setup([1, 2, 3, 4].map((n) => makePhoto({ id: id(n), dateSource: "file" })));
    await user.click(entry(sidebar("en"), tr("en", "admin.years.unknown")));
    const before = thumbs();
    await user.click(thumbButton(before[2] ?? ""));
    pick([dateField(), "2020-05-06"]);
    await waitFor(() => expect(thumbs()).toEqual([before[0], before[1], before[3]]));
    await user.click(within(panel()).getByRole("button", { name: tr("en", "admin.panel.next") }));
    expect(selected()).toEqual([before[3]]);
  });

  it("AC-7.28: previous and next start from the photo shown, not from the one just taken out of the selection", async () => {
    const { user } = await setup(list());
    const [first, second, third] = thumbs();
    await user.click(thumbButton(first ?? ""));
    await user.keyboard("{Control>}");
    await user.click(thumbButton(second ?? ""));
    await user.click(thumbButton(first ?? ""));
    await user.keyboard("{/Control}");
    expect(selected()).toEqual([second]);
    await user.click(within(panel()).getByRole("button", { name: tr("en", "admin.panel.next") }));
    expect(selected()).toEqual([third]);
  });

  it("AC-7.28: date and time commit once when both are left, keeping seconds and the UTC offset", async () => {
    const { user, sent } = await setup(list());
    await user.click(thumbButton(id(1)));
    expect(dateField()).toHaveValue("2024-01-02");
    expect(timeField()).toHaveValue("10:20:30");
    pick([dateField(), "2024-02-03"], [timeField(), "11:22:33"]);
    const taken = async (n: number) => (await sent()).photos.find((p) => p.id === id(n))?.takenAt;
    expect(await taken(1)).toBe("2024-02-03T11:22:33+08:00");
    await user.click(screen.getByRole("button", { name: tr("en", "admin.history.undo") }));
    expect(await taken(1)).toBe("2024-01-02T10:20:30+08:00");
    expect(screen.getByRole("button", { name: tr("en", "admin.history.undo") })).toBeDisabled();
    // An empty time counts as midnight.
    pick([timeField(), ""]);
    expect(await taken(1)).toBe("2024-01-02T00:00:00+08:00");
  });

  it("AC-7.28: on an undated photo a date alone means midnight, and a time alone changes nothing", async () => {
    const { user, sent } = await setup(list());
    await user.click(thumbButton(id(3)));
    pick([timeField(), "08:00:00"]);
    expect(timeField()).toHaveValue("");
    expect(screen.getByRole("button", { name: tr("en", "admin.history.undo") })).toBeDisabled();
    pick([dateField(), "2020-05-06"]);
    expect((await sent()).photos.find((p) => p.id === id(3))).toMatchObject({ takenAt: "2020-05-06T00:00:00", dateSource: "manual", year: 2020 });
  });

  it("AC-7.28: a half-typed date is put back instead of clearing the stored one", async () => {
    const { user } = await setup(list());
    await user.click(thumbButton(id(1)));
    const field = dateField() as HTMLInputElement;
    // The browser reports an incomplete date as an empty value with badInput set.
    Object.defineProperty(field, "validity", { configurable: true, value: { badInput: true } });
    act(() => {
      field.focus();
      fireEvent.change(field, { target: { value: "" } });
      field.blur();
    });
    expect(field).toHaveValue("2024-01-02");
    expect(screen.getByRole("button", { name: tr("en", "admin.history.undo") })).toBeDisabled();
  });

  it("AC-7.28: takenAt splits into picker values and back", () => {
    expect(splitTakenAt("2024-01-02T10:20:30.123+08:00")).toEqual({ date: "2024-01-02", time: "10:20:30", offset: "+08:00" });
    expect(splitTakenAt("2024-01-02T10:20:30")).toEqual({ date: "2024-01-02", time: "10:20:30", offset: "" });
    expect(fullTime("10:20")).toBe("10:20:00");
    expect(joinTakenAt({ date: "2024-01-02", time: "" }, "Z")).toBe("2024-01-02T00:00:00Z");
  });
});
