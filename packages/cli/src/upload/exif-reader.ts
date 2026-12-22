/**
 * Minimal, defensive TIFF/EXIF reader. It reads only the tags FR-4 needs and never throws:
 * corrupt or truncated data yields whatever could be read before the damage (AC-4.7).
 */

/** Raw tag values read from EXIF, before any interpretation. */
export interface RawExif {
  make?: string;
  model?: string;
  lensMake?: string;
  lensModel?: string;
  dateTimeOriginal?: string;
  createDate?: string;
  offsetTime?: string;
  offsetTimeOriginal?: string;
  offsetTimeDigitized?: string;
  gpsLatitudeRef?: string;
  gpsLatitude?: number[];
  gpsLongitudeRef?: string;
  gpsLongitude?: number[];
  focalLength?: number;
  focalLength35?: number;
  fNumber?: number;
  exposureTime?: number;
  iso?: number;
  exposureBias?: number;
}

const TAG = {
  make: 0x010f,
  model: 0x0110,
  exifIfd: 0x8769,
  gpsIfd: 0x8825,
  dateTimeOriginal: 0x9003,
  createDate: 0x9004,
  offsetTime: 0x9010,
  offsetTimeOriginal: 0x9011,
  offsetTimeDigitized: 0x9012,
  exposureTime: 0x829a,
  fNumber: 0x829d,
  iso: 0x8827,
  exposureBias: 0x9204,
  focalLength: 0x920a,
  focalLength35: 0xa405,
  lensMake: 0xa433,
  lensModel: 0xa434,
  gpsLatitudeRef: 0x0001,
  gpsLatitude: 0x0002,
  gpsLongitudeRef: 0x0003,
  gpsLongitude: 0x0004,
} as const;

/** Byte size of one value of each TIFF field type. */
const TYPE_SIZE: Readonly<Record<number, number>> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

interface Entry {
  type: number;
  count: number;
  /** Offset of the value bytes inside the TIFF buffer. */
  valueOffset: number;
}

class TiffView {
  readonly buf: Uint8Array;
  readonly view: DataView;
  readonly little: boolean;

  constructor(buf: Uint8Array) {
    if (buf.length < 8) throw new Error("TIFF header too short");
    this.buf = buf;
    this.view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    const order = String.fromCharCode(buf[0] ?? 0, buf[1] ?? 0);
    if (order !== "II" && order !== "MM") throw new Error("not a TIFF header");
    this.little = order === "II";
    if (this.u16(2) !== 42) throw new Error("bad TIFF magic");
  }

  u16(offset: number): number {
    return this.view.getUint16(offset, this.little);
  }

  u32(offset: number): number {
    return this.view.getUint32(offset, this.little);
  }

  readIfd(offset: number): Map<number, Entry> {
    const entries = new Map<number, Entry>();
    if (offset < 8 || offset + 2 > this.buf.length) return entries;
    const count = this.u16(offset);
    for (let i = 0; i < count; i++) {
      const at = offset + 2 + i * 12;
      if (at + 12 > this.buf.length) break;
      const tag = this.u16(at);
      const type = this.u16(at + 2);
      const n = this.u32(at + 4);
      const size = TYPE_SIZE[type];
      if (size === undefined) continue;
      const total = size * n;
      const valueOffset = total <= 4 ? at + 8 : this.u32(at + 8);
      if (valueOffset + total > this.buf.length) continue;
      entries.set(tag, { type, count: n, valueOffset });
    }
    return entries;
  }

  ascii(entry: Entry | undefined): string | undefined {
    if (!entry || (entry.type !== 2 && entry.type !== 7)) return undefined;
    const bytes = this.buf.subarray(entry.valueOffset, entry.valueOffset + entry.count);
    const end = bytes.indexOf(0);
    // EXIF ASCII is 7-bit; latin1 keeps odd bytes visible instead of failing.
    const text = Buffer.from(end >= 0 ? bytes.subarray(0, end) : bytes).toString("latin1");
    const trimmed = text.replace(/\s+/g, " ").trim();
    return trimmed === "" ? undefined : trimmed;
  }

  long(entry: Entry | undefined): number | undefined {
    if (!entry || entry.count < 1) return undefined;
    if (entry.type === 4) return this.u32(entry.valueOffset);
    if (entry.type === 3) return this.u16(entry.valueOffset);
    return undefined;
  }

  /** The first value of a RATIONAL or SRATIONAL as numerator / denominator; undefined for a zero denominator. */
  rational(entry: Entry | undefined): number | undefined {
    if (!entry || entry.count < 1 || (entry.type !== 5 && entry.type !== 10)) return undefined;
    const num = entry.type === 5 ? this.u32(entry.valueOffset) : this.view.getInt32(entry.valueOffset, this.little);
    const den = entry.type === 5 ? this.u32(entry.valueOffset + 4) : this.view.getInt32(entry.valueOffset + 4, this.little);
    if (den === 0) return undefined;
    const value = num / den;
    return Number.isFinite(value) ? value : undefined;
  }

  rationals(entry: Entry | undefined): number[] | undefined {
    if (!entry || (entry.type !== 5 && entry.type !== 10)) return undefined;
    const out: number[] = [];
    for (let i = 0; i < entry.count; i++) {
      const at = entry.valueOffset + i * 8;
      const num = entry.type === 5 ? this.u32(at) : this.view.getInt32(at, this.little);
      const den = entry.type === 5 ? this.u32(at + 4) : this.view.getInt32(at + 4, this.little);
      if (den === 0) return undefined;
      out.push(num / den);
    }
    return out;
  }
}

/** Strips an optional "Exif\0\0" prefix (as in JPEG APP1 and sharp's metadata().exif). */
function tiffStart(buf: Uint8Array): Uint8Array {
  const prefix = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00];
  return prefix.every((b, i) => buf[i] === b) ? buf.subarray(6) : buf;
}

/**
 * Reads the FR-4 tags from a TIFF structure (an EXIF block, with or without the "Exif\0\0"
 * prefix, or a whole TIFF file). Returns an empty object for unreadable input.
 */
export function readExif(data: Uint8Array | undefined): RawExif {
  const out: RawExif = {};
  if (!data) return out;
  let tiff: TiffView;
  try {
    tiff = new TiffView(tiffStart(data));
  } catch {
    return out;
  }
  const safely = (fn: () => void): void => {
    try {
      fn();
    } catch {
      // A damaged field or IFD is skipped; the rest is still used.
    }
  };
  let ifd0 = new Map<number, Entry>();
  safely(() => {
    ifd0 = tiff.readIfd(tiff.u32(4));
  });
  safely(() => {
    const make = tiff.ascii(ifd0.get(TAG.make));
    const model = tiff.ascii(ifd0.get(TAG.model));
    if (make) out.make = make;
    if (model) out.model = model;
  });
  safely(() => {
    const pointer = tiff.long(ifd0.get(TAG.exifIfd));
    if (pointer === undefined) return;
    const exif = tiff.readIfd(pointer);
    const fields = [
      ["dateTimeOriginal", TAG.dateTimeOriginal],
      ["createDate", TAG.createDate],
      ["offsetTime", TAG.offsetTime],
      ["offsetTimeOriginal", TAG.offsetTimeOriginal],
      ["offsetTimeDigitized", TAG.offsetTimeDigitized],
      ["lensMake", TAG.lensMake],
      ["lensModel", TAG.lensModel],
    ] as const;
    for (const [name, tag] of fields) {
      safely(() => {
        const value = tiff.ascii(exif.get(tag));
        if (value) out[name] = value;
      });
    }
    const numbers = [
      ["focalLength", () => tiff.rational(exif.get(TAG.focalLength))],
      ["focalLength35", () => tiff.long(exif.get(TAG.focalLength35))],
      ["fNumber", () => tiff.rational(exif.get(TAG.fNumber))],
      ["exposureTime", () => tiff.rational(exif.get(TAG.exposureTime))],
      ["iso", () => tiff.long(exif.get(TAG.iso))],
      ["exposureBias", () => tiff.rational(exif.get(TAG.exposureBias))],
    ] as const;
    for (const [name, read] of numbers) {
      safely(() => {
        const value = read();
        if (value !== undefined) out[name] = value;
      });
    }
  });
  safely(() => {
    const pointer = tiff.long(ifd0.get(TAG.gpsIfd));
    if (pointer === undefined) return;
    const gps = tiff.readIfd(pointer);
    const latRef = tiff.ascii(gps.get(TAG.gpsLatitudeRef));
    const lat = tiff.rationals(gps.get(TAG.gpsLatitude));
    const lngRef = tiff.ascii(gps.get(TAG.gpsLongitudeRef));
    const lng = tiff.rationals(gps.get(TAG.gpsLongitude));
    if (latRef) out.gpsLatitudeRef = latRef;
    if (lat) out.gpsLatitude = lat;
    if (lngRef) out.gpsLongitudeRef = lngRef;
    if (lng) out.gpsLongitude = lng;
  });
  return out;
}
