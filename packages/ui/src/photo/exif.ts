// EXIF and shooting summary lines of the single photo page (FR-8), shared by the site and the
// admin read-only EXIF section so both show exactly the same text.
import type { TFunction } from "i18next";
import { formatDate } from "../i18n/format.ts";
import type { Language } from "../i18n/languages.ts";

export interface ExifSummaryInput {
  takenAt?: string | null | undefined;
  camera?: string | null | undefined;
  lens?: string | null | undefined;
  /**
   * Text shown in place of the formatted date, for a photo whose date is unknown (`dateSource`
   * "file", W4.91): the caller passes `t("common.dateUnknown")`.
   */
  dateText?: string | null | undefined;
}

export const EXIF_SEPARATOR = " · ";

function present(v: string | null | undefined): v is string {
  return typeof v === "string" && v.trim() !== "";
}

/** `<date> · <camera> · <lens>`; a missing field is left out together with its separator. */
export function exifSummary({ takenAt, camera, lens, dateText }: ExifSummaryInput, lang: Language): string {
  const parts: string[] = [];
  if (present(dateText)) parts.push(dateText.trim());
  else if (present(takenAt)) parts.push(formatDate(takenAt, lang));
  if (present(camera)) parts.push(camera.trim());
  if (present(lens)) parts.push(lens.trim());
  return parts.join(EXIF_SEPARATOR);
}

/** The six shooting fields of a photo's `exif` (FR-4); every one optional. */
export interface ShootingSummaryInput {
  focalLength?: number | null | undefined;
  focalLength35?: number | null | undefined;
  fNumber?: number | null | undefined;
  exposureTime?: number | null | undefined;
  iso?: number | null | undefined;
  exposureBias?: number | null | undefined;
}

/** A usable positive reading; anything else counts as missing. */
function positive(v: number | null | undefined): v is number {
  return typeof v === "number" && Number.isFinite(v) && v > 0;
}

/** One decimal at most, a trailing `.0` dropped: 35 -> "35", 24.5 -> "24.5", 2.80 -> "2.8". */
function oneDecimal(v: number): string {
  return String(Math.round(v * 10) / 10);
}

function focal(focalLength: number, focalLength35: number | null | undefined, t: TFunction): string {
  const mm = oneDecimal(focalLength);
  if (positive(focalLength35) && focalLength35 !== Math.round(focalLength)) {
    return t("photo.exif.focalEquiv", { focal: mm, equiv: String(focalLength35) });
  }
  return t("photo.exif.focal", { value: mm });
}

function shutter(seconds: number, t: TFunction): string {
  if (seconds < 1) {
    const denominator = Math.round(1 / seconds);
    return denominator === 1 ? t("photo.exif.shutterSeconds", { value: "1" }) : t("photo.exif.shutterFraction", { value: String(denominator) });
  }
  return t("photo.exif.shutterSeconds", { value: oneDecimal(seconds) });
}

/** Signed to one decimal; undefined when it rounds to zero (including -0). */
function bias(ev: number, t: TFunction): string | undefined {
  const rounded = Number(ev.toFixed(1));
  if (rounded === 0) return undefined;
  return t("photo.exif.bias", { value: `${rounded > 0 ? "+" : "-"}${Math.abs(rounded).toFixed(1)}` });
}

/** Focal length segment (with the 35 mm equivalent), or undefined when focalLength is missing. */
export function focalLengthText(exif: ShootingSummaryInput, t: TFunction): string | undefined {
  return positive(exif.focalLength) ? focal(exif.focalLength, exif.focalLength35, t) : undefined;
}

/** Aperture segment `f/2.8`, or undefined when missing. */
export function apertureText(exif: ShootingSummaryInput, t: TFunction): string | undefined {
  return positive(exif.fNumber) ? t("photo.exif.aperture", { value: oneDecimal(exif.fNumber) }) : undefined;
}

/** Shutter speed segment `1/250 s`, or undefined when missing. */
export function shutterText(exif: ShootingSummaryInput, t: TFunction): string | undefined {
  return positive(exif.exposureTime) ? shutter(exif.exposureTime, t) : undefined;
}

/** ISO segment `ISO 400`, or undefined when missing. */
export function isoText(exif: ShootingSummaryInput, t: TFunction): string | undefined {
  return positive(exif.iso) ? t("photo.exif.iso", { value: String(exif.iso) }) : undefined;
}

/** Exposure compensation segment `+0.7 EV`, or undefined when missing or rounding to 0. */
export function biasText(exif: ShootingSummaryInput, t: TFunction): string | undefined {
  return typeof exif.exposureBias === "number" && Number.isFinite(exif.exposureBias) ? bias(exif.exposureBias, t) : undefined;
}

/**
 * `<focal> · <aperture> · <shutter> · <ISO> · <bias>` (AC-8.35). A missing field is left out
 * with its separator; the 35 mm equivalent only qualifies a focal length, so it is not shown on
 * its own. Returns "" when nothing is known, and callers then render no line. `t` supplies every
 * piece of text, including the unit symbols (`photo.exif.*`).
 */
export function shootingSummary(exif: ShootingSummaryInput, t: TFunction): string {
  return [focalLengthText(exif, t), apertureText(exif, t), shutterText(exif, t), isoText(exif, t), biasText(exif, t)]
    .filter((part): part is string => part !== undefined)
    .join(EXIF_SEPARATOR);
}
