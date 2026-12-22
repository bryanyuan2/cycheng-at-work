import { isTakenAt } from "@gallery/shared";
import type { DateSource, LatLng } from "@gallery/shared";
import type { RawExif } from "./exif-reader.ts";

/** The reduced metadata kept from EXIF (FR-4). Missing fields are omitted, never null. */
export interface PhotoMeta {
  takenAt: string;
  dateSource: Exclude<DateSource, "manual">;
  exif: {
    camera?: string;
    lens?: string;
    focalLength?: number;
    focalLength35?: number;
    fNumber?: number;
    exposureTime?: number;
    iso?: number;
    exposureBias?: number;
  };
  geo?: LatLng;
}

const EXIF_DATE = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/;
const OFFSET = /^(?:Z|[+-]\d{2}:\d{2})$/;

/** "2024:05:01 10:20:30" (+ optional offset) -> "2024-05-01T10:20:30[+08:00]"; undefined when invalid. */
export function exifDateToTakenAt(value: string | undefined, offset: string | undefined): string | undefined {
  if (!value) return undefined;
  const m = EXIF_DATE.exec(value.trim());
  if (!m) return undefined;
  const [, y, mo, d, h, mi, s] = m;
  const local = `${y}-${mo}-${d}T${h}:${mi}:${s}`;
  if (Number(y) < 1800) return undefined;
  const off = offset?.trim();
  const withOffset = off && OFFSET.test(off) ? `${local}${off}` : local;
  if (isTakenAt(withOffset)) return withOffset;
  return isTakenAt(local) ? local : undefined;
}

function pad(n: number, width = 2): string {
  return String(n).padStart(width, "0");
}

/**
 * A file modification time as the machine's local wall-clock time with its UTC offset,
 * e.g. "2024-05-01T10:20:30+08:00".
 */
export function fileTimeToTakenAt(mtime: Date): string {
  const local =
    `${pad(mtime.getFullYear(), 4)}-${pad(mtime.getMonth() + 1)}-${pad(mtime.getDate())}` +
    `T${pad(mtime.getHours())}:${pad(mtime.getMinutes())}:${pad(mtime.getSeconds())}`;
  const minutes = -mtime.getTimezoneOffset();
  const sign = minutes >= 0 ? "+" : "-";
  const abs = Math.abs(minutes);
  return `${local}${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** Make and model merged, with the make dropped when the model already names it. */
export function cameraName(make: string | undefined, model: string | undefined): string | undefined {
  const mk = make?.trim();
  const md = model?.trim();
  if (!md) return mk || undefined;
  if (!mk) return md;
  const brand = (mk.split(" ")[0] ?? mk).toLowerCase();
  if (md.toLowerCase().startsWith(brand)) return md;
  return `${mk} ${md}`;
}

function round3(value: number): number {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/** A shooting value rounded to `decimals`; undefined when not finite or not above 0 after rounding. */
function positive(value: number | undefined, decimals: number): number | undefined {
  if (value === undefined || !Number.isFinite(value)) return undefined;
  const rounded = decimals < 0 ? value : roundTo(value, decimals);
  return rounded > 0 ? rounded : undefined;
}

function toDegrees(parts: number[] | undefined): number | undefined {
  if (!parts || parts.length === 0) return undefined;
  const [d = 0, m = 0, s = 0] = parts;
  const value = d + m / 60 + s / 3600;
  return Number.isFinite(value) ? value : undefined;
}

/** GPS position rounded to 3 decimal places (AC-4.6); undefined when missing or out of range. */
export function gpsToGeo(raw: RawExif): LatLng | undefined {
  const lat = toDegrees(raw.gpsLatitude);
  const lng = toDegrees(raw.gpsLongitude);
  if (lat === undefined || lng === undefined) return undefined;
  const signedLat = raw.gpsLatitudeRef?.toUpperCase().startsWith("S") ? -lat : lat;
  const signedLng = raw.gpsLongitudeRef?.toUpperCase().startsWith("W") ? -lng : lng;
  if (Math.abs(signedLat) > 90 || Math.abs(signedLng) > 180) return undefined;
  // 0,0 is what many devices write when they have no fix.
  if (signedLat === 0 && signedLng === 0) return undefined;
  return { lat: round3(signedLat), lng: round3(signedLng) };
}

/**
 * Builds the kept metadata. Date order: DateTimeOriginal, CreateDate, file modification time
 * (AC-4.2). An offset is kept when EXIF records one, otherwise local time is stored (AC-4.3).
 */
export function buildMeta(raw: RawExif, mtime: Date): PhotoMeta {
  const original = exifDateToTakenAt(raw.dateTimeOriginal, raw.offsetTimeOriginal ?? raw.offsetTime);
  const created = original ? undefined : exifDateToTakenAt(raw.createDate, raw.offsetTimeDigitized ?? raw.offsetTime);
  const exifDate = original ?? created;
  const meta: PhotoMeta = exifDate
    ? { takenAt: exifDate, dateSource: "exif", exif: {} }
    : { takenAt: fileTimeToTakenAt(mtime), dateSource: "file", exif: {} };
  const camera = cameraName(raw.make, raw.model);
  // The lens model is the lens name; a lens make alone says nothing useful.
  const lens = raw.lensModel;
  if (camera) meta.exif.camera = camera;
  if (lens) meta.exif.lens = lens;
  const shooting = {
    focalLength: positive(raw.focalLength, 1),
    focalLength35: positive(raw.focalLength35, 0),
    fNumber: positive(raw.fNumber, 1),
    exposureTime: positive(raw.exposureTime, -1),
    iso: positive(raw.iso, 0),
    exposureBias:
      raw.exposureBias !== undefined && Number.isFinite(raw.exposureBias) ? roundTo(raw.exposureBias, 2) : undefined,
  };
  for (const [name, value] of Object.entries(shooting) as [keyof typeof shooting, number | undefined][]) {
    if (value !== undefined) meta.exif[name] = value;
  }
  const geo = gpsToGeo(raw);
  if (geo) meta.geo = geo;
  return meta;
}
