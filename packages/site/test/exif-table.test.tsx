import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import type { Photo } from "@gallery/shared";
import { LanguageProvider, formatDate, formatTime, createI18n, shootingSummary, type Language } from "@gallery/ui";
import en from "../../../locales/en.json";
import zh from "../../../locales/zh-TW.json";
import { ExifTable } from "../src/photo/ExifTable.tsx";
import { makePhoto, photoId } from "./fixtures.ts";
import { installIntersectionObserver, renderSite } from "./render.tsx";

const ID = photoId("table");
const FULL_EXIF = {
  camera: " Fujifilm X-T5 ",
  lens: "XF35mmF1.4 R",
  focalLength: 35,
  focalLength35: 52,
  fNumber: 2.8,
  exposureTime: 0.004,
  iso: 400,
  exposureBias: 0.67,
};
const LABELS = {
  "zh-TW": ["拍攝時間", "相機", "鏡頭", "焦距", "光圈", "快門", "ISO", "曝光補償", "尺寸"],
  en: ["Taken", "Camera", "Lens", "Focal length", "Aperture", "Shutter speed", "ISO", "Exposure compensation", "Dimensions"],
} as const;
const OPTIONAL = ["camera", "lens", "focalLength", "fNumber", "exposureTime", "iso", "exposureBias"] as const;

afterEach(() => {
  window.localStorage.clear();
});

async function openPhoto(photo: Photo, lang: Language) {
  installIntersectionObserver();
  const r = await renderSite([photo], { url: `/photo/${ID}`, lang });
  await screen.findByTestId("photo-details");
  // The table is folded when the page opens (AC-8.80).
  await userEvent.click(screen.getByRole("button", { name: lang === "en" ? "Full photo details" : "完整拍攝資訊" }));
  return r;
}

function rowsOf(table: HTMLElement): [string, string][] {
  return within(table)
    .getAllByRole("row")
    .map((tr) => [within(tr).getByRole("rowheader").textContent, within(tr).getByRole("cell").textContent] as [string, string]);
}

const RESOURCES = { "zh-TW": zh, en };

async function renderTable(photo: Photo, lang: Language) {
  window.localStorage.setItem("gallery.lang", lang);
  const r = render(
    <LanguageProvider resources={RESOURCES}>
      <div data-testid="ready">
        <ExifTable photo={photo} />
      </div>
    </LanguageProvider>,
  );
  await screen.findByTestId("ready");
  return r;
}

describe("EXIF table", () => {
  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-8.46: all fields present, in order, after the tags and before the license (${lang})`, async () => {
      const takenAt = "2024-03-03T15:04:00+08:00";
      await openPhoto(makePhoto({ id: ID, takenAt, tags: ["cat"], exif: FULL_EXIF }), lang);
      const table = screen.getByRole("table", { name: lang === "en" ? "EXIF details" : "EXIF 資訊" });
      expect(rowsOf(table).map((r) => r[0])).toEqual([...LABELS[lang]]);
      for (const th of within(table).getAllByRole("rowheader")) expect(th).toHaveAttribute("scope", "row");
      const follows = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
      expect(follows(screen.getByLabelText(lang === "en" ? "Tags" : "標籤"), table)).toBe(true);
      expect(follows(table, screen.getByRole("heading", { name: /授權|License/ }))).toBe(true);
      expect(follows(screen.getByTestId("exif-summary"), table)).toBe(true);
      // The admin's summary lines are not used here.
      expect(screen.getByTestId("photo-details")).not.toHaveTextContent(`${formatDate(takenAt, lang)} · Fujifilm X-T5`);
      expect(screen.getByTestId("photo-details")).not.toHaveTextContent("f/2.8 · 1/250 s");
    });

    for (const field of OPTIONAL) {
      it(`AC-8.46: ${field} missing alone leaves out only its row (${lang})`, async () => {
        const exif = { ...FULL_EXIF, [field]: undefined };
        await openPhoto(makePhoto({ id: ID, exif }), lang);
        const labels = rowsOf(screen.getByRole("table")).map((r) => r[0]);
        const dropped = [{ camera: 1, lens: 2, focalLength: 3, fNumber: 4, exposureTime: 5, iso: 6, exposureBias: 7 }[field]];
        expect(labels).toEqual(LABELS[lang].filter((_, i) => !dropped.includes(i)));
        expect(document.body.textContent).not.toMatch(/undefined|null/);
      });
    }

    it(`AC-8.46: the dimensions row is left out unless both sizes are positive integers (${lang})`, async () => {
      await openPhoto(makePhoto({ id: ID, exif: FULL_EXIF, width: 0 }), lang);
      expect(rowsOf(screen.getByRole("table")).map((r) => r[0])).not.toContain(LABELS[lang][8]);
    });

    it(`AC-8.46: all optional fields missing leaves only the Taken row (${lang})`, async () => {
      await openPhoto(makePhoto({ id: ID, exif: {}, width: 0, height: 0 }), lang);
      expect(rowsOf(screen.getByRole("table")).map((r) => r[0])).toEqual([LABELS[lang][0]]);
    });

    it(`AC-8.46: the exposure bias row is left out when it rounds to 0 and focalLength35 alone shows no row (${lang})`, async () => {
      await openPhoto(makePhoto({ id: ID, exif: { exposureBias: -0.04, focalLength35: 52 } }), lang);
      const labels = rowsOf(screen.getByRole("table")).map((r) => r[0]);
      expect(labels).not.toContain(LABELS[lang][7]);
      expect(labels).not.toContain(LABELS[lang][3]);
    });

    it(`AC-8.46: no table is rendered when no row has a value (${lang})`, async () => {
      const photo = { ...makePhoto({ id: ID, exif: {}, width: 0, height: 0 }), takenAt: undefined } as unknown as Photo;
      await renderTable(photo, lang);
      expect(screen.queryByRole("table")).toBeNull();
    });

    it(`AC-8.47: the Taken cell follows formatDate and formatTime, with the offset (${lang})`, async () => {
      const cases: [string, string][] = [
        ["2024-03-03T15:04:00+08:00", "+08:00"],
        ["2024-03-03T15:04:00-05:00", "-05:00"],
        ["2024-03-03T15:04:00Z", "+00:00"],
        ["2024-03-03T15:04:00", ""],
      ];
      for (const [takenAt, offset] of cases) {
        const r = await openPhoto(makePhoto({ id: ID, takenAt, exif: {} }), lang);
        const cell = rowsOf(screen.getByRole("table"))[0]?.[1];
        expect(cell).toBe(`${formatDate(takenAt, lang)} ${formatTime(takenAt, lang)}${offset ? ` (UTC${offset})` : ""}`);
        r.unmount();
        window.localStorage.clear();
      }
    });

    it(`AC-8.47: a date-only takenAt shows the date alone (${lang})`, async () => {
      const photo = { ...makePhoto({ id: ID, exif: {} }), takenAt: "2024-03-03" };
      await renderTable(photo, lang);
      expect(rowsOf(screen.getByRole("table"))[0]?.[1]).toBe(formatDate("2024-03-03", lang));
    });

    it(`AC-8.47: the cells equal the shooting summary segments and the dimensions use formatNumber (${lang})`, async () => {
      const { t } = await createI18n({ lang, resources: { "zh-TW": zh, en } });
      await openPhoto(makePhoto({ id: ID, exif: FULL_EXIF, width: 4032, height: 3024 }), lang);
      const rows = rowsOf(screen.getByRole("table"));
      expect(rows[1]?.[1]).toBe("Fujifilm X-T5");
      expect(rows[2]?.[1]).toBe("XF35mmF1.4 R");
      expect(rows.slice(3, 8).map((r) => r[1]).join(" · ")).toBe(shootingSummary(FULL_EXIF, t));
      expect(rows[8]?.[1]).toBe("4,032 × 3,024 px");
    });
  }

  it("regression: every field name of the EXIF table is semibold", async () => {
    await renderTable(makePhoto({ id: ID, exif: FULL_EXIF, width: 4032, height: 3024 }), "en");
    const headers = within(screen.getByRole("table")).getAllByRole("rowheader");
    expect(headers).toHaveLength(LABELS.en.length);
    for (const th of headers) {
      expect(th).toHaveClass("font-semibold");
      expect(th).not.toHaveClass("font-medium");
    }
  });
});
