// Regenerates the AC-2.2 fixtures: heic-display-p3.heic and heic-display-p3.srgb.png.
// Runs on macOS only (HEVC encoding uses the built-in `sips` tool); see README.md.
// Usage: node tests/fixtures/generate-heic-p3.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";
import sharp from "sharp";

const here = dirname(fileURLToPath(import.meta.url));

// Display P3 pixel values of the 8 colour patches (4 columns x 2 rows, 64 px each).
// In-gamut for sRGB, so the reference has no clipping and ignoring the profile shows up as a large error.
export const PATCHES = [
  [200, 60, 60],
  [60, 180, 80],
  [60, 80, 200],
  [80, 170, 170],
  [170, 80, 170],
  [190, 190, 70],
  [200, 120, 60],
  [230, 180, 150],
];
const PATCH = 64;
const width = PATCH * 4;
const height = PATCH * 2;

const raw = Buffer.alloc(width * height * 3);
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const rgb = PATCHES[Math.floor(y / PATCH) * 4 + Math.floor(x / PATCH)];
    raw.set(rgb, (y * width + x) * 3);
  }
}

// The Display P3 ICC profile bundled with sharp (libvips), read back from a tagged image.
const tagged = await sharp({ create: { width: 1, height: 1, channels: 3, background: "#808080" } })
  .withIccProfile("p3")
  .png()
  .toBuffer();
const icc = (await sharp(tagged).metadata()).icc;
if (!icc) throw new Error("could not obtain the Display P3 profile");

// PNG with the raw P3 pixel values and an iCCP chunk (no colour transform applied).
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const plain = await sharp(raw, { raw: { width, height, channels: 3 } }).png().toBuffer();
const iccp = chunk("iCCP", Buffer.concat([Buffer.from("Display P3\0\0", "latin1"), deflateSync(icc)]));
const ihdrEnd = 8 + 8 + 13 + 4;
const p3Png = Buffer.concat([plain.subarray(0, ihdrEnd), iccp, plain.subarray(ihdrEnd)]);

const tmp = mkdtempSync(join(tmpdir(), "heic-p3-"));
try {
  const src = join(tmp, "p3.png");
  writeFileSync(src, p3Png);
  const heic = join(here, "heic-display-p3.heic");
  execFileSync("sips", ["-s", "format", "heic", "-s", "formatOptions", "100", src, "--out", heic], { stdio: "ignore" });
  // Reference: a standard ICC transform (lcms2 in libvips) from the lossless P3 source to sRGB.
  await sharp(src).toColourspace("srgb").png().toFile(join(here, "heic-display-p3.srgb.png"));
  console.log(`wrote ${heic} (${readFileSync(heic).length} bytes) and the sRGB reference`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
