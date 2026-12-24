import type { TFunction } from "i18next";
import { beforeAll, describe, expect, it } from "vitest";
import en from "../../../locales/en.json";
import zh from "../../../locales/zh-TW.json";
import { EXIF_SEPARATOR, apertureText, exifSummary, biasText, createI18n, focalLengthText, isoText, shootingSummary, shutterText, type Language, type ShootingSummaryInput } from "../src/index.ts";

const ts = {} as Record<Language, TFunction>;
beforeAll(async () => {
  for (const lang of ["zh-TW", "en"] as const) ts[lang] = (await createI18n({ lang, resources: { "zh-TW": zh, en } })).t;
});

const ALL: Required<ShootingSummaryInput> = { focalLength: 35, focalLength35: 52, fNumber: 2.8, exposureTime: 0.004, iso: 400, exposureBias: 0.67 };
const FOCAL = { "zh-TW": "35 mm（等效 52 mm）", en: "35 mm (52 mm equiv.)" } as const;
const PARTS = (lang: Language) => ({
  focalLength: FOCAL[lang],
  fNumber: "f/2.8",
  exposureTime: "1/250 s",
  iso: "ISO 400",
  exposureBias: "+0.7 EV",
});

describe("shooting summary", () => {
  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-8.35: all fields present, in ${lang}`, () => {
      expect(shootingSummary(ALL, ts[lang])).toBe(`${FOCAL[lang]} · f/2.8 · 1/250 s · ISO 400 · +0.7 EV`);
    });

    it(`AC-8.35: each field missing alone drops it with its separator, in ${lang}`, () => {
      const parts = PARTS(lang);
      for (const field of Object.keys(parts) as (keyof typeof parts)[]) {
        const input: ShootingSummaryInput = { ...ALL, [field]: undefined };
        const expected = Object.entries(parts)
          .filter(([k]) => k !== field)
          .map(([, v]) => v)
          .join(" · ");
        expect(shootingSummary(input, ts[lang]), field).toBe(expected);
      }
      // focalLength35 missing alone: the plain focal length.
      expect(shootingSummary({ ...ALL, focalLength35: undefined }, ts[lang])).toBe("35 mm · f/2.8 · 1/250 s · ISO 400 · +0.7 EV");
    });

    it(`AC-8.35: all missing gives an empty line, and focalLength35 alone shows nothing, in ${lang}`, () => {
      expect(shootingSummary({}, ts[lang])).toBe("");
      expect(shootingSummary({ focalLength35: 52 }, ts[lang])).toBe("");
      expect(shootingSummary({ focalLength: Number.NaN, iso: null, fNumber: undefined }, ts[lang])).toBe("");
    });
  }

  it("AC-8.35: focal length drops a trailing .0 and shows the equivalent only when it differs from the rounded focal length", () => {
    const t = ts.en;
    expect(shootingSummary({ focalLength: 35.0 }, t)).toBe("35 mm");
    expect(shootingSummary({ focalLength: 24.5 }, t)).toBe("24.5 mm");
    expect(shootingSummary({ focalLength: 24.5, focalLength35: 37 }, t)).toBe("24.5 mm (37 mm equiv.)");
    expect(shootingSummary({ focalLength: 50, focalLength35: 50 }, t)).toBe("50 mm");
    expect(shootingSummary({ focalLength: 49.6, focalLength35: 50 }, t)).toBe("49.6 mm");
    expect(shootingSummary({ focalLength: 24.5, focalLength35: 37 }, ts["zh-TW"])).toBe("24.5 mm（等效 37 mm）");
  });

  it("AC-8.35: aperture drops a trailing .0", () => {
    expect(shootingSummary({ fNumber: 2.8 }, ts.en)).toBe("f/2.8");
    expect(shootingSummary({ fNumber: 8 }, ts.en)).toBe("f/8");
    expect(shootingSummary({ fNumber: 8.0 }, ts.en)).toBe("f/8");
  });

  it("AC-8.35: shutter speed as a fraction below 1 s, else seconds to one decimal", () => {
    const s = (exposureTime: number) => shootingSummary({ exposureTime }, ts.en);
    expect(s(1 / 250)).toBe("1/250 s");
    expect(s(0.004)).toBe("1/250 s");
    expect(s(1 / 3)).toBe("1/3 s");
    expect(s(0.8)).toBe("1 s");
    expect(s(1)).toBe("1 s");
    expect(s(2)).toBe("2 s");
    expect(s(1.5)).toBe("1.5 s");
    expect(s(30)).toBe("30 s");
    expect(s(2.04)).toBe("2 s");
  });

  it("AC-8.35: ISO and an exposure bias with an explicit sign, omitted when it rounds to zero", () => {
    expect(shootingSummary({ iso: 400 }, ts.en)).toBe("ISO 400");
    const b = (exposureBias: number) => shootingSummary({ exposureBias }, ts.en);
    expect(b(0.67)).toBe("+0.7 EV");
    expect(b(-1.33)).toBe("-1.3 EV");
    expect(b(1)).toBe("+1.0 EV");
    expect(b(0)).toBe("");
    expect(b(-0)).toBe("");
    expect(b(0.04)).toBe("");
    expect(b(-0.04)).toBe("");
    expect(shootingSummary({ iso: 100, exposureBias: -0.04 }, ts.en)).toBe("ISO 100");
  });
});

describe("per-field shooting formatters", () => {
  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-8.47: the shooting summary equals the per-field cells joined with the separator (${lang})`, () => {
      const cases: ShootingSummaryInput[] = [
        ALL,
        { ...ALL, focalLength35: undefined },
        { ...ALL, focalLength: undefined },
        { ...ALL, exposureBias: -0.02 },
        { ...ALL, exposureTime: 2 },
        { focalLength35: 52 },
        {},
      ];
      for (const exif of cases) {
        const t = ts[lang];
        const cells = [focalLengthText(exif, t), apertureText(exif, t), shutterText(exif, t), isoText(exif, t), biasText(exif, t)];
        expect(cells.filter((c) => c !== undefined).join(EXIF_SEPARATOR)).toBe(shootingSummary(exif, t));
      }
      expect(focalLengthText(ALL, ts[lang])).toBe(FOCAL[lang]);
      expect(biasText({ exposureBias: -0.04 }, ts[lang])).toBeUndefined();
    });
  }
});

describe("EXIF summary of an undated photo", () => {
  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-8.64: the date reads common.dateUnknown instead of a day, in ${lang}`, () => {
      const unknown = ts[lang]("common.dateUnknown");
      expect(unknown).toBe(lang === "en" ? "Unknown" : "未知");
      const line = exifSummary({ takenAt: "2026-11-03T10:00:00", camera: "Acme", lens: "Zoom", dateText: unknown }, lang);
      expect(line).toBe(`${unknown}${EXIF_SEPARATOR}Acme${EXIF_SEPARATOR}Zoom`);
      expect(line).not.toContain("2026");
    });
  }
});
