// Builds EXIF blocks for tests, so every tag, offset and corruption is under the test's control.

type FieldValue =
  | { type: 2; value: string }
  | { type: 3 | 4; value: number[] }
  | { type: 5 | 10; value: [number, number][] };
type Field = FieldValue & { tag: number };

export interface ExifSpec {
  make?: string;
  model?: string;
  lensModel?: string;
  software?: string;
  copyright?: string;
  orientation?: number;
  dateTimeOriginal?: string;
  createDate?: string;
  offsetTimeOriginal?: string;
  offsetTimeDigitized?: string;
  /** One SHORT, or several (only the first is meaningful). */
  iso?: number | number[];
  fNumber?: [number, number];
  focalLength?: [number, number];
  focalLength35?: number | number[];
  exposureTime?: [number, number];
  /** SRATIONAL: written as signed 32-bit numerator and denominator. */
  exposureBias?: [number, number];
  bodySerialNumber?: string;
  /** Decimal degrees; written as degrees, minutes, seconds with N/S and E/W refs. */
  gps?: { lat: number; lng: number };
}

function dms(value: number): [number, number][] {
  const abs = Math.abs(value);
  const d = Math.floor(abs);
  const mFloat = (abs - d) * 60;
  const m = Math.floor(mFloat);
  const s = Math.round((mFloat - m) * 60 * 10000);
  return [
    [d, 1],
    [m, 1],
    [s, 10000],
  ];
}

const SIZE: Record<number, number> = { 2: 1, 3: 2, 4: 4, 5: 8, 10: 8 };

function valueBytes(field: Field): Buffer {
  switch (field.type) {
    case 2:
      return Buffer.from(`${field.value}\0`, "latin1");
    case 3: {
      const b = Buffer.alloc(2 * field.value.length);
      field.value.forEach((v, i) => b.writeUInt16LE(v, i * 2));
      return b;
    }
    case 4: {
      const b = Buffer.alloc(4 * field.value.length);
      field.value.forEach((v, i) => b.writeUInt32LE(v, i * 4));
      return b;
    }
    case 5: {
      const b = Buffer.alloc(8 * field.value.length);
      field.value.forEach(([n, d], i) => {
        b.writeUInt32LE(n, i * 8);
        b.writeUInt32LE(d, i * 8 + 4);
      });
      return b;
    }
    case 10: {
      const b = Buffer.alloc(8 * field.value.length);
      field.value.forEach(([n, d], i) => {
        b.writeInt32LE(n, i * 8);
        b.writeInt32LE(d, i * 8 + 4);
      });
      return b;
    }
  }
}

function ifdSize(fields: Field[]): number {
  let size = 2 + fields.length * 12 + 4;
  for (const f of fields) {
    const len = valueBytes(f).length;
    if (len > 4) size += len + (len % 2);
  }
  return size;
}

function writeIfd(fields: Field[], offset: number): Buffer {
  const sorted = [...fields].sort((a, b) => a.tag - b.tag);
  const head = Buffer.alloc(2 + sorted.length * 12 + 4);
  head.writeUInt16LE(sorted.length, 0);
  const data: Buffer[] = [];
  let dataOffset = offset + head.length;
  sorted.forEach((f, i) => {
    const at = 2 + i * 12;
    const bytes = valueBytes(f);
    head.writeUInt16LE(f.tag, at);
    head.writeUInt16LE(f.type, at + 2);
    head.writeUInt32LE(bytes.length / (SIZE[f.type] ?? 1), at + 4);
    if (bytes.length <= 4) {
      bytes.copy(head, at + 8);
    } else {
      head.writeUInt32LE(dataOffset, at + 8);
      const padded = bytes.length % 2 ? Buffer.concat([bytes, Buffer.alloc(1)]) : bytes;
      data.push(padded);
      dataOffset += padded.length;
    }
  });
  return Buffer.concat([head, ...data]);
}

/** A little-endian TIFF block (without the "Exif\0\0" prefix) holding the given tags. */
export function buildExif(spec: ExifSpec): Buffer {
  const ifd0: Field[] = [];
  const exif: Field[] = [];
  const gps: Field[] = [];
  if (spec.make) ifd0.push({ tag: 0x010f, type: 2, value: spec.make });
  if (spec.model) ifd0.push({ tag: 0x0110, type: 2, value: spec.model });
  if (spec.orientation) ifd0.push({ tag: 0x0112, type: 3, value: [spec.orientation] });
  if (spec.software) ifd0.push({ tag: 0x0131, type: 2, value: spec.software });
  if (spec.copyright) ifd0.push({ tag: 0x8298, type: 2, value: spec.copyright });
  if (spec.dateTimeOriginal) exif.push({ tag: 0x9003, type: 2, value: spec.dateTimeOriginal });
  if (spec.createDate) exif.push({ tag: 0x9004, type: 2, value: spec.createDate });
  if (spec.offsetTimeOriginal) exif.push({ tag: 0x9011, type: 2, value: spec.offsetTimeOriginal });
  if (spec.offsetTimeDigitized) exif.push({ tag: 0x9012, type: 2, value: spec.offsetTimeDigitized });
  if (spec.iso !== undefined) exif.push({ tag: 0x8827, type: 3, value: [spec.iso].flat() });
  if (spec.fNumber) exif.push({ tag: 0x829d, type: 5, value: [spec.fNumber] });
  if (spec.focalLength) exif.push({ tag: 0x920a, type: 5, value: [spec.focalLength] });
  if (spec.focalLength35 !== undefined) exif.push({ tag: 0xa405, type: 3, value: [spec.focalLength35].flat() });
  if (spec.exposureTime) exif.push({ tag: 0x829a, type: 5, value: [spec.exposureTime] });
  if (spec.exposureBias) exif.push({ tag: 0x9204, type: 10, value: [spec.exposureBias] });
  if (spec.bodySerialNumber) exif.push({ tag: 0xa431, type: 2, value: spec.bodySerialNumber });
  if (spec.lensModel) exif.push({ tag: 0xa434, type: 2, value: spec.lensModel });
  if (spec.gps) {
    gps.push({ tag: 0x0001, type: 2, value: spec.gps.lat < 0 ? "S" : "N" });
    gps.push({ tag: 0x0002, type: 5, value: dms(spec.gps.lat) });
    gps.push({ tag: 0x0003, type: 2, value: spec.gps.lng < 0 ? "W" : "E" });
    gps.push({ tag: 0x0004, type: 5, value: dms(spec.gps.lng) });
  }
  // Pointer fields are LONGs that fit inline, so IFD0's size is known before the offsets.
  if (exif.length) ifd0.push({ tag: 0x8769, type: 4, value: [0] });
  if (gps.length) ifd0.push({ tag: 0x8825, type: 4, value: [0] });
  const exifOffset = 8 + ifdSize(ifd0);
  const gpsOffset = exifOffset + (exif.length ? ifdSize(exif) : 0);
  for (const f of ifd0) {
    if (f.tag === 0x8769 && f.type === 4) f.value = [exifOffset];
    if (f.tag === 0x8825 && f.type === 4) f.value = [gpsOffset];
  }
  const header = Buffer.from([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00]);
  return Buffer.concat([
    header,
    writeIfd(ifd0, 8),
    exif.length ? writeIfd(exif, exifOffset) : Buffer.alloc(0),
    gps.length ? writeIfd(gps, gpsOffset) : Buffer.alloc(0),
  ]);
}

/** Inserts an APP1 EXIF segment (raw payload after "Exif\0\0") right after the JPEG SOI marker. */
export function withExifSegment(jpeg: Buffer, tiff: Buffer): Buffer {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) throw new Error("not a JPEG");
  const payload = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff]);
  const head = Buffer.alloc(4);
  head.writeUInt16BE(0xffe1, 0);
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([jpeg.subarray(0, 2), head, payload, jpeg.subarray(2)]);
}
