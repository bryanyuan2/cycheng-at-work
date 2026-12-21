import { crc32, deflateSync } from "node:zlib";

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** Colour chunks that would compete with the embedded profile. */
const COLOUR_CHUNKS = new Set(["iCCP", "sRGB", "gAMA", "cHRM", "cICP"]);

function chunk(type: string, data: Uint8Array): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

/**
 * Tags a PNG with an ICC profile without touching its pixels: any colour chunks are removed
 * and an iCCP chunk is inserted after IHDR. Used to attach the HEIC `colr` profile to the
 * pixels heic-convert returns, so sharp converts them to sRGB correctly (AC-2.2).
 */
export function attachIccToPng(png: Uint8Array, icc: Uint8Array): Buffer {
  const buf = Buffer.from(png.buffer, png.byteOffset, png.byteLength);
  if (!buf.subarray(0, 8).equals(SIGNATURE)) throw new Error("not a PNG");
  const parts: Buffer[] = [SIGNATURE];
  let at = 8;
  while (at + 12 <= buf.length) {
    const length = buf.readUInt32BE(at);
    const type = buf.toString("latin1", at + 4, at + 8);
    const end = at + 12 + length;
    if (end > buf.length) throw new Error("truncated PNG chunk");
    if (!COLOUR_CHUNKS.has(type)) parts.push(buf.subarray(at, end));
    if (type === "IHDR") {
      const name = Buffer.from("ICC profile\0", "latin1");
      // Compression method 0 (zlib), then the compressed profile.
      parts.push(chunk("iCCP", Buffer.concat([name, Buffer.from([0]), deflateSync(icc)])));
    }
    at = end;
  }
  return Buffer.concat(parts);
}
