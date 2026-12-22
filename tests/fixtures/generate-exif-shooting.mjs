// Regenerates the AC-4.9 fixture: exif-shooting.jpg, a small synthetic JPEG whose EXIF holds the six
// shooting tags (FocalLength 35, FocalLengthIn35mmFilm 52, FNumber 2.8, ExposureTime 1/250, ISO 400,
// ExposureBiasValue +2/3). No real photo is used; see README.md.
// Usage: node tests/fixtures/generate-exif-shooting.mjs
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const here = dirname(fileURLToPath(import.meta.url));

// Entries of the EXIF IFD, sorted by tag. type 3 = SHORT, 5 = RATIONAL, 10 = SRATIONAL.
const ENTRIES = [
  { tag: 0x829a, type: 5, values: [[1, 250]] }, // ExposureTime
  { tag: 0x829d, type: 5, values: [[28, 10]] }, // FNumber
  { tag: 0x8827, type: 3, values: [400] }, // PhotographicSensitivity
  { tag: 0x9204, type: 10, values: [[2, 3]] }, // ExposureBiasValue
  { tag: 0x920a, type: 5, values: [[35, 1]] }, // FocalLength
  { tag: 0xa405, type: 3, values: [52] }, // FocalLengthIn35mmFilm
];

function buildTiff() {
  const ifd0Size = 2 + 12 + 4; // one entry: the pointer to the EXIF IFD
  const exifOffset = 8 + ifd0Size;
  const head = Buffer.alloc(8 + ifd0Size);
  Buffer.from([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00]).copy(head);
  head.writeUInt16LE(1, 8);
  head.writeUInt16LE(0x8769, 10);
  head.writeUInt16LE(4, 12);
  head.writeUInt32LE(1, 14);
  head.writeUInt32LE(exifOffset, 18);
  const table = Buffer.alloc(2 + ENTRIES.length * 12 + 4);
  table.writeUInt16LE(ENTRIES.length, 0);
  const data = [];
  let dataOffset = exifOffset + table.length;
  ENTRIES.forEach((e, i) => {
    const at = 2 + i * 12;
    const bytes = Buffer.alloc(e.type === 3 ? 2 * e.values.length : 8 * e.values.length);
    e.values.forEach((v, j) => {
      if (e.type === 3) bytes.writeUInt16LE(v, j * 2);
      else if (e.type === 5) {
        bytes.writeUInt32LE(v[0], j * 8);
        bytes.writeUInt32LE(v[1], j * 8 + 4);
      } else {
        bytes.writeInt32LE(v[0], j * 8);
        bytes.writeInt32LE(v[1], j * 8 + 4);
      }
    });
    table.writeUInt16LE(e.tag, at);
    table.writeUInt16LE(e.type, at + 2);
    table.writeUInt32LE(e.values.length, at + 4);
    if (bytes.length <= 4) bytes.copy(table, at + 8);
    else {
      table.writeUInt32LE(dataOffset, at + 8);
      data.push(bytes);
      dataOffset += bytes.length;
    }
  });
  return Buffer.concat([head, table, ...data]);
}

const jpeg = await sharp({ create: { width: 64, height: 48, channels: 3, background: "#6a8caf" } }).jpeg().toBuffer();
const payload = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), buildTiff()]);
const marker = Buffer.alloc(4);
marker.writeUInt16BE(0xffe1, 0);
marker.writeUInt16BE(payload.length + 2, 2);
const out = Buffer.concat([jpeg.subarray(0, 2), marker, payload, jpeg.subarray(2)]);
const file = join(here, "exif-shooting.jpg");
writeFileSync(file, out);
console.log(`wrote ${file} (${out.length} bytes)`);
