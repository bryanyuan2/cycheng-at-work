import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { mockClient } from "aws-sdk-client-mock";
import convertHeic from "heic-convert";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { renderDerivatives, SIZE_PX } from "../src/upload/image.ts";
import type { ProcessedImage } from "../src/upload/image.ts";
import { RAW_EXTS } from "../src/upload/formats.ts";
import { formatSummary } from "../src/upload/report.ts";
import { runUpload } from "../src/upload/upload.ts";
import { deltaE76 } from "./helpers/color.ts";
import { readLedger, readPhotos } from "./helpers/data.ts";
import { buildExif, withExifSegment } from "./helpers/exif.ts";
import { installFakeBucket, memoryBacking, newClient } from "./helpers/fake-s3.ts";
import type { StoredObject } from "./helpers/fake-s3.ts";
import { orientedImage, sampleRgb, solidImage, writeFile } from "./helpers/images.ts";
import type { OutFormat } from "./helpers/images.ts";

const FIXTURES = join(import.meta.dirname, "../../../tests/fixtures");
const HEIC = readFileSync(join(FIXTURES, "heic-display-p3.heic"));
const HEIC_REFERENCE = readFileSync(join(FIXTURES, "heic-display-p3.srgb.png"));

const s3 = mockClient(S3Client);
let root: string;
let bucket: Map<string, StoredObject>;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "cli-formats-"));
  bucket = new Map();
  s3.reset();
  installFakeBucket(s3, memoryBacking(bucket));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function byName(image: ProcessedImage): Record<string, { width: number; height: number; data: Buffer }> {
  return Object.fromEntries(image.derivatives.map((d) => [d.size, d]));
}

const FORMATS: OutFormat[] = ["jpeg", "png", "webp", "tiff"];

describe("formats: sizes and orientation", () => {
  it.each(FORMATS)("AC-2.1: %s produces all three sizes, correctly oriented, never larger than the original", async (format) => {
    // 300x150 stored, orientation 6 (rotate 90 degrees clockwise): displayed 150x300, red on top.
    const image = await renderDerivatives(await orientedImage(format, 6), "image");
    expect(image.derivatives.map((d) => d.size)).toEqual(["thumb", "medium", "large"]);
    expect(image.source).toBe("direct");
    for (const d of image.derivatives) {
      expect(d.width).toBe(150);
      expect(d.height).toBe(300);
      expect((await sharp(d.data).metadata()).format).toBe("webp");
      const [r1, , b1] = await sampleRgb(d.data, 75, 40);
      const [r2, , b2] = await sampleRgb(d.data, 75, 260);
      expect(r1).toBeGreaterThan(200);
      expect(b1).toBeLessThan(60);
      expect(b2).toBeGreaterThan(200);
      expect(r2).toBeLessThan(60);
    }
  });

  it("AC-2.1: a large original is reduced to 320, 1024 and 2048 px on the long edge", async () => {
    const big = await solidImage(1, "jpeg", 3000, 2000);
    const sizes = byName(await renderDerivatives(big, "image"));
    expect([sizes.thumb?.width, sizes.thumb?.height]).toEqual([SIZE_PX.thumb, 213]);
    expect([sizes.medium?.width, sizes.medium?.height]).toEqual([SIZE_PX.medium, 683]);
    expect([sizes.large?.width, sizes.large?.height]).toEqual([SIZE_PX.large, 1365]);
  });

  it("AC-2.1: an original smaller than a target still gets every size, none larger than the original", async () => {
    const small = await solidImage(2, "png", 600, 400);
    const image = await renderDerivatives(small, "image");
    const sizes = byName(image);
    expect([sizes.thumb?.width, sizes.thumb?.height]).toEqual([320, 213]);
    expect([sizes.medium?.width, sizes.medium?.height]).toEqual([600, 400]);
    expect([sizes.large?.width, sizes.large?.height]).toEqual([600, 400]);
  });

  it("AC-2.1: HEIC is decoded with heic-convert into all three sizes with the patches in place", async () => {
    const image = await renderDerivatives(HEIC, "heic");
    expect(image.source).toBe("heic-convert");
    expect([image.width, image.height]).toEqual([256, 128]);
    for (const d of image.derivatives) {
      expect([d.width, d.height]).toEqual([256, 128]);
      // Top-left patch is red, bottom-right is light skin tone: orientation is preserved.
      const [r, g, b] = await sampleRgb(d.data, 32, 32);
      expect(r).toBeGreaterThan(180);
      expect(g).toBeLessThan(90);
      expect(b).toBeLessThan(90);
      const [r2, g2] = await sampleRgb(d.data, 224, 96);
      expect(r2).toBeGreaterThan(200);
      expect(g2).toBeGreaterThan(150);
    }
  });
});

describe("formats: colour", () => {
  const centers = Array.from({ length: 8 }, (_, i) => [(i % 4) * 64 + 32, Math.floor(i / 4) * 64 + 32] as const);

  async function meanDeltaE(image: Buffer): Promise<number> {
    let total = 0;
    for (const [x, y] of centers) total += deltaE76(await sampleRgb(image, x, y), await sampleRgb(HEIC_REFERENCE, x, y));
    return total / centers.length;
  }

  it("AC-2.2: the HEIC Display P3 profile is applied, the large image is within mean CIE76 dE 5 of the sRGB reference", async () => {
    const large = byName(await renderDerivatives(HEIC, "heic")).large;
    if (!large) throw new Error("no large image");
    expect(await meanDeltaE(large.data)).toBeLessThanOrEqual(5);
    // The check is sensitive: the same pixels without the profile are far off.
    const unprofiled = Buffer.from(new Uint8Array(await convertHeic({ buffer: HEIC, format: "PNG" })));
    expect(await meanDeltaE(unprofiled)).toBeGreaterThan(5);
  });
});

describe("formats: metadata", () => {
  /** WebP chunk ids; any EXIF, XMP or ICC data would show up as its own chunk. */
  function webpChunks(data: Buffer): string[] {
    expect(data.toString("latin1", 0, 4)).toBe("RIFF");
    expect(data.toString("latin1", 8, 12)).toBe("WEBP");
    const ids: string[] = [];
    let at = 12;
    while (at + 8 <= data.length) {
      const id = data.toString("latin1", at, at + 4);
      const size = data.readUInt32LE(at + 4);
      ids.push(id);
      // VP8X feature flags: ICC (0x20), EXIF (0x08) and XMP (0x04) must all be off.
      if (id === "VP8X") expect((data[at + 8] ?? 0) & 0x2c).toBe(0);
      at += 8 + size + (size % 2);
    }
    return ids;
  }

  it("AC-2.5: resized images of all three sizes carry no GPS, EXIF, XMP or colour profile", async () => {
    const tagged = await sharp(await solidImage(7, "jpeg", 800, 600))
      .withIccProfile("p3")
      .withXmp('<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"/></x:xmpmeta>')
      .jpeg()
      .toBuffer();
    const source = withExifSegment(
      tagged,
      buildExif({ make: "Acme", model: "Cam 1", dateTimeOriginal: "2024:01:02 03:04:05", gps: { lat: 35.6895, lng: 139.6917 }, software: "Editor 9" }),
    );
    expect((await sharp(source).metadata()).exif).toBeDefined();
    writeFile(root, "in/a.jpg", source);
    await runUpload(
      { folder: join(root, "in"), dataDir: join(root, "data"), cacheDir: join(root, ".cache"), bucket: "test-bucket" },
      { s3: newClient() },
    );
    const derivatives = [...bucket.entries()].filter(([k]) => !k.startsWith("originals/"));
    expect(derivatives).toHaveLength(3);
    for (const [, object] of derivatives) {
      const meta = await sharp(object.body).metadata();
      expect(meta.exif).toBeUndefined();
      expect(meta.xmp).toBeUndefined();
      expect(meta.icc).toBeUndefined();
      for (const id of webpChunks(object.body)) expect(["VP8 ", "VP8L", "VP8X", "ALPH"]).toContain(id);
      const text = object.body.toString("latin1");
      for (const marker of ["Exif", "GPS", "Acme", "Editor 9", "xmpmeta"]) expect(text).not.toContain(marker);
    }
  });
});

describe("formats: RAW", () => {
  it("AC-2.7: RAW files are skipped as unsupported with a warning, not failed, with no image and no done entry", async () => {
    const folder = join(root, "in");
    for (const ext of RAW_EXTS) writeFile(folder, `IMG_0001.${ext.toUpperCase()}`, Buffer.from(`fake ${ext} data`));
    writeFile(folder, "lower.cr2", Buffer.from("fake raw"));
    const log: string[] = [];
    const result = await runUpload(
      { folder, dataDir: join(root, "data"), cacheDir: join(root, ".cache"), bucket: "test-bucket" },
      { s3: newClient(), log: (l) => log.push(l) },
    );
    expect(result.unsupported).toHaveLength(RAW_EXTS.length + 1);
    expect(result.failed).toHaveLength(0);
    expect(result.added).toHaveLength(0);
    expect(log.filter((l) => l.startsWith("warning: skipped as unsupported") && l.includes("RAW"))).toHaveLength(RAW_EXTS.length + 1);
    expect(s3.commandCalls(PutObjectCommand)).toHaveLength(0);
    expect(readLedger(join(root, "data")).filter((e) => e.status === "done")).toHaveLength(0);
    expect(readPhotos(join(root, "data"))).toHaveLength(0);
    expect(formatSummary(result)).toContain(`Skipped as unsupported: ${RAW_EXTS.length + 1}`);
  });
});
