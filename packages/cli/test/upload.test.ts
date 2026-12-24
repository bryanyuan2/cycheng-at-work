import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { mockClient } from "aws-sdk-client-mock";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { aliasesDocument, configDocument, derivativeKey, indexDocument, photosDocumentFor, photosFileName, photoYearKey } from "@gallery/shared";
import type { Photo } from "@gallery/shared";
import { appendLedgerEntries, md5Bytes, readJsonFile, writeJsonFile } from "@gallery/shared/node";
import { renderDerivatives } from "../src/upload/image.ts";
import { formatSummary } from "../src/upload/report.ts";
import { runUpload } from "../src/upload/upload.ts";
import type { UploadDeps, UploadOptions } from "../src/upload/upload.ts";
import { readLedger, readPhotos, snapshotDir, stable } from "./helpers/data.ts";
import { installFakeBucket, memoryBacking, newClient } from "./helpers/fake-s3.ts";
import type { StoredObject } from "./helpers/fake-s3.ts";
import { buildExif, withExifSegment } from "./helpers/exif.ts";
import { solidImage, writeFile, writePhotos } from "./helpers/images.ts";

vi.mock("../src/upload/image.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/upload/image.ts")>();
  return { ...actual, renderDerivatives: vi.fn(actual.renderDerivatives) };
});

const s3 = mockClient(S3Client);
const NOW = new Date("2026-01-02T03:04:05Z");

let root: string;
let folder: string;
let dataDir: string;
let cacheDir: string;
let bucket: Map<string, StoredObject>;
let failPut: ((key: string) => boolean) | undefined;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "cli-upload-"));
  folder = join(root, "in");
  dataDir = join(root, "data");
  cacheDir = join(root, ".cache");
  bucket = new Map();
  failPut = undefined;
  s3.reset();
  installFakeBucket(s3, memoryBacking(bucket), {
    beforePut: (key) => {
      if (failPut?.(key)) throw new Error(`simulated S3 failure for ${key}`);
    },
  });
  vi.mocked(renderDerivatives).mockClear();
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function run(extra: Partial<UploadOptions> = {}, deps: UploadDeps = {}) {
  return runUpload(
    { folder, dataDir, cacheDir, bucket: "test-bucket", ...extra },
    { s3: newClient(), now: () => NOW, ...deps },
  );
}

const keysWith = (prefix: string): string[] => [...bucket.keys()].filter((k) => k.startsWith(prefix)).sort();
const putKeys = (): string[] => s3.commandCalls(PutObjectCommand).map((c) => c.args[0].input.Key ?? "");

function md5Of(rel: string): string {
  return md5Bytes(readFileSync(join(folder, rel)));
}

/** Rewrites every photos-YYYY.json from `photos`, as the admin tool would after an edit. */
async function saveAll(photos: readonly Photo[]): Promise<void> {
  const years = new Set([...readPhotos(dataDir).map(photoYearKey), ...photos.map(photoYearKey)]);
  for (const year of years) {
    const records = photos.filter((p) => photoYearKey(p) === year);
    const file = join(dataDir, photosFileName(year));
    if (records.length === 0) rmSync(file, { force: true });
    else await writeJsonFile(file, records, photosDocumentFor(year));
  }
}

async function editPhoto(id: string, edit: (p: Photo) => Photo): Promise<void> {
  await saveAll(readPhotos(dataDir).map((p) => (p.id === id ? edit(p) : p)));
}

describe("upload: batch run", () => {
  it("AC-1.1: uploads 50 photos with every size, writes 50 records and 50 done ledger entries", async () => {
    await writePhotos(folder, 50);
    const result = await run();
    expect(result.added).toHaveLength(50);
    expect(result.failed).toHaveLength(0);

    const photos = readPhotos(dataDir);
    expect(photos).toHaveLength(50);
    expect(keysWith("originals/")).toHaveLength(50);
    for (const photo of photos) {
      expect(bucket.has(photo.original.key)).toBe(true);
      for (const size of ["thumb", "medium", "large"] as const) expect(bucket.has(derivativeKey(size, photo.id))).toBe(true);
      expect(photo.uploadedAt).toBe(NOW.toISOString());
      expect(existsSync(join(cacheDir, "thumbs", `${photo.id}.webp`))).toBe(true);
    }
    expect(bucket.size).toBe(200);

    const ledger = readLedger(dataDir);
    expect(ledger).toHaveLength(50);
    expect(ledger.every((e) => e.status === "done")).toBe(true);
    expect(new Set(ledger.map((e) => e.md5))).toEqual(new Set(photos.map((p) => p.id)));

    const index = await readJsonFile(join(dataDir, "index.json"), indexDocument);
    expect(Object.keys(index.photoYears)).toHaveLength(50);
  });

  it("AC-1.2: a second run over the same folder adds nothing, uploads nothing and resizes nothing", async () => {
    await writePhotos(folder, 50);
    await run();
    const before = snapshotDir(dataDir);
    s3.resetHistory();
    vi.mocked(renderDerivatives).mockClear();

    const result = await run();
    expect(result.added).toHaveLength(0);
    expect(result.duplicates).toHaveLength(50);
    expect(s3.commandCalls(PutObjectCommand)).toHaveLength(0);
    expect(renderDerivatives).not.toHaveBeenCalled();
    expect(snapshotDir(dataDir)).toEqual(before);
    expect(formatSummary(result)).toContain("Skipped as duplicates: 50");
  });

  it("AC-1.3: --dry-run writes nothing to S3 or data and lists what would be added and skipped", async () => {
    await writePhotos(folder, 3);
    await run();
    writeFile(folder, "new.jpg", await solidImage(99));
    writeFile(folder, "clip.mp4", Buffer.from("not a video"));
    const dataBefore = snapshotDir(dataDir);
    const cacheBefore = snapshotDir(cacheDir);
    s3.resetHistory();

    const result = await run({ dryRun: true }, { s3: newClient() });
    expect(s3.calls()).toHaveLength(0);
    expect(snapshotDir(dataDir)).toEqual(dataBefore);
    expect(snapshotDir(cacheDir)).toEqual(cacheBefore);
    expect(result.added.map((i) => i.file)).toEqual(["new.jpg"]);
    expect(result.duplicates.map((i) => i.file)).toEqual(["photo-000.jpg", "photo-001.jpg", "photo-002.jpg"]);
    expect(result.unsupported.map((i) => i.file)).toEqual(["clip.mp4"]);

    const summary = formatSummary(result);
    expect(summary).toContain("Would add:\n  new.jpg");
    expect(summary).toContain("Would skip as duplicates:\n  photo-000.jpg");
    expect(summary).toContain("Would be added: 1");
  });

  it("AC-1.3: --dry-run on a fresh gallery creates no data directory", async () => {
    await writePhotos(folder, 2);
    const result = await runUpload({ folder, dataDir, cacheDir, dryRun: true });
    expect(result.added).toHaveLength(2);
    expect(existsSync(dataDir)).toBe(false);
    expect(existsSync(cacheDir)).toBe(false);
  });

  it("AC-1.5: one failing photo does not stop the batch, is recorded as failed and reruns with --retry-failed", async () => {
    await writePhotos(folder, 5);
    const bad = md5Of("photo-002.jpg");
    failPut = (key) => key === derivativeKey("medium", bad);

    const first = await run();
    expect(first.added).toHaveLength(4);
    expect(first.failed.map((i) => i.file)).toEqual(["photo-002.jpg"]);
    const failedEntry = readLedger(dataDir).find((e) => e.md5 === bad);
    expect(failedEntry?.status).toBe("failed");
    expect(failedEntry?.error).toContain("simulated S3 failure");
    expect(readPhotos(dataDir).map((p) => p.id)).not.toContain(bad);

    failPut = undefined;
    const plain = await run();
    expect(plain.added).toHaveLength(0);
    expect(plain.previouslyFailed.map((i) => i.file)).toEqual(["photo-002.jpg"]);
    expect(formatSummary(plain)).toContain("--retry-failed");

    const retry = await run({ retryFailed: true });
    expect(retry.added.map((i) => i.file)).toEqual(["photo-002.jpg"]);
    expect(retry.failed).toHaveLength(0);
    expect(readPhotos(dataDir)).toHaveLength(5);
    const entries = readLedger(dataDir).filter((e) => e.md5 === bad);
    expect(entries.map((e) => e.status)).toEqual(["failed", "done"]);
    expect(entries[1]?.key).toBe(entries[0]?.key);
  });

  it("AC-1.5: a corrupt image file fails alone and the rest of the batch is uploaded", async () => {
    await writePhotos(folder, 2);
    writeFile(folder, "broken.jpg", Buffer.from("this is not a jpeg"));
    const result = await run();
    expect(result.added).toHaveLength(2);
    expect(result.failed.map((i) => i.file)).toEqual(["broken.jpg"]);
    expect(readLedger(dataDir).find((e) => e.file === "broken.jpg")?.status).toBe("failed");
  });

  it("AC-1.6: video, GIF and other files are skipped as unsupported with a warning, not as failures", async () => {
    await writePhotos(folder, 1);
    writeFile(folder, "clip.mov", Buffer.from("mov"));
    writeFile(folder, "clip.mp4", Buffer.from("mp4"));
    writeFile(folder, "anim.gif", await solidImage(1, "png"));
    writeFile(folder, "notes.txt", Buffer.from("hello"));
    const log: string[] = [];
    const result = await run({}, { log: (l) => log.push(l) });
    expect(result.added).toHaveLength(1);
    expect(result.failed).toHaveLength(0);
    expect(result.unsupported.map((i) => i.file)).toEqual(["anim.gif", "clip.mov", "clip.mp4", "notes.txt"]);
    for (const file of ["anim.gif", "clip.mov", "clip.mp4", "notes.txt"]) {
      expect(log.some((l) => l.startsWith("warning:") && l.includes(file))).toBe(true);
    }
    const summary = formatSummary(result);
    expect(summary).toContain("Skipped as unsupported: 4");
    expect(summary).toContain("Failed: 0");
    expect(readLedger(dataDir)).toHaveLength(1);
  });
});

describe("upload: maintenance options", () => {
  it("AC-1.7: --force reprocesses done photos without creating new S3 objects", async () => {
    await writePhotos(folder, 3);
    await run();
    const keysBefore = [...bucket.keys()].sort();
    const recordsBefore = readPhotos(dataDir).map(stable);
    s3.resetHistory();

    const result = await run({ force: true });
    expect(result.updated).toHaveLength(3);
    expect(result.added).toHaveLength(0);
    expect([...bucket.keys()].sort()).toEqual(keysBefore);
    expect(putKeys().filter((k) => k.startsWith("originals/")).sort()).toEqual(keysWith("originals/"));
    expect(readPhotos(dataDir).map(stable)).toEqual(recordsBefore);
    expect(readLedger(dataDir).filter((e) => e.status === "done")).toHaveLength(6);
  });

  it("AC-1.7: --regen-thumbs --ids re-uploads resized images only for the given photos", async () => {
    await writePhotos(folder, 3);
    await run();
    const target = md5Of("photo-001.jpg");
    s3.resetHistory();
    const ledgerBefore = readLedger(dataDir);

    const result = await run({ regenThumbs: true, ids: [target] });
    expect(result.updated.map((i) => i.id)).toEqual([target]);
    expect(putKeys().sort()).toEqual([derivativeKey("large", target), derivativeKey("medium", target), derivativeKey("thumb", target)]);
    expect(readLedger(dataDir)).toEqual(ledgerBefore);
  });

  it("AC-1.7: --refresh-meta updates read-only EXIF fields and keeps edited titles, tags and licenses", async () => {
    const jpeg = withExifSegment(
      await solidImage(5),
      buildExif({ make: "Canon", model: "Canon EOS R5", lensModel: "RF24-70mm F2.8 L", dateTimeOriginal: "2023:04:05 06:07:08", gps: { lat: 25.0339, lng: 121.5645 } }),
    );
    writeFile(folder, "a.jpg", jpeg);
    await run();
    const id = md5Of("a.jpg");
    // Records written by an older parser, plus the owner's manual edits.
    await editPhoto(id, (p) => {
      const old: Photo = { ...p, exif: {}, takenAt: "2023-01-01T00:00:00", title: "My title", tags: ["family"], license: "cc0" };
      delete old.geo;
      return old;
    });
    s3.resetHistory();

    const result = await run({ refreshMeta: true });
    expect(result.updated.map((i) => i.id)).toEqual([id]);
    expect(s3.calls()).toHaveLength(0);
    const photo = readPhotos(dataDir).find((p) => p.id === id);
    expect(photo?.exif).toEqual({ camera: "Canon EOS R5", lens: "RF24-70mm F2.8 L" });
    expect(photo?.geo).toEqual({ lat: 25.034, lng: 121.565 });
    expect(photo?.takenAt).toBe("2023-04-05T06:07:08");
    expect(photo?.title).toBe("My title");
    expect(photo?.tags).toEqual(["family"]);
    expect(photo?.license).toBe("cc0");
  });

  it("AC-4.10: --refresh-meta fills the shooting fields of older records and keeps manual edits", async () => {
    writeFile(
      folder,
      "a.jpg",
      withExifSegment(
        await solidImage(6),
        buildExif({ make: "Canon", model: "Canon EOS R5", iso: 400, fNumber: [28, 10], focalLength: [35, 1], focalLength35: 52, exposureTime: [1, 250], exposureBias: [2, 3] }),
      ),
    );
    await run();
    const id = md5Of("a.jpg");
    await editPhoto(id, (p) => ({ ...p, exif: { camera: "Canon EOS R5" }, title: "Kept", description: "Kept too", tags: ["trip"], license: "by", hidden: true }));
    const result = await run({ refreshMeta: true });
    expect(result.updated.map((i) => i.id)).toEqual([id]);
    const photo = readPhotos(dataDir).find((p) => p.id === id);
    expect(photo?.exif).toEqual({ camera: "Canon EOS R5", focalLength: 35, focalLength35: 52, fNumber: 2.8, exposureTime: 0.004, iso: 400, exposureBias: 0.67 });
    expect([photo?.title, photo?.description, photo?.tags, photo?.license, photo?.hidden]).toEqual(["Kept", "Kept too", ["trip"], "by", true]);
  });

  it("AC-8.45: a new photo gets downloadable true, with or without GPS", async () => {
    writeFile(folder, "gps.jpg", withExifSegment(await solidImage(11), buildExif({ gps: { lat: 25.0339, lng: 121.5645 } })));
    writeFile(folder, "plain.jpg", await solidImage(12));
    await run();
    const photos = readPhotos(dataDir);
    expect(photos).toHaveLength(2);
    expect(photos.some((p) => p.geo !== undefined)).toBe(true);
    expect(photos.some((p) => p.geo === undefined)).toBe(true);
    expect(photos.map((p) => p.downloadable)).toEqual([true, true]);
  });

  it("AC-8.45: --force, --regen-thumbs and --refresh-meta keep downloadable false set by the owner", async () => {
    writeFile(folder, "a.jpg", await solidImage(13));
    await run();
    const id = md5Of("a.jpg");
    await editPhoto(id, (p) => ({ ...p, downloadable: false }));
    for (const extra of [{ force: true }, { regenThumbs: true, ids: [id] }, { refreshMeta: true }] satisfies Partial<UploadOptions>[]) {
      await run(extra);
      expect(readPhotos(dataDir).find((p) => p.id === id)?.downloadable).toBe(false);
    }
  });

  it("--tags gives new photos canonical tags through the alias table", async () => {
    mkdirSync(dataDir, { recursive: true });
    await writeJsonFile(join(dataDir, "aliases.json"), { taipei: ["台北"] }, aliasesDocument);
    await writePhotos(folder, 1);
    await run({ tags: ["台北", " Trip "] });
    expect(readPhotos(dataDir)[0]?.tags).toEqual(["taipei", "trip"]);
  });
});

describe("upload: deduplication and ledger", () => {
  it("AC-3.1: a file with the same content under another name is skipped as already processed", async () => {
    writeFile(folder, "a.jpg", await solidImage(1));
    await run();
    rmSync(join(folder, "a.jpg"));
    writeFile(folder, "renamed/b.jpg", await solidImage(1));
    s3.resetHistory();
    const result = await run();
    expect(result.duplicates.map((i) => i.file)).toEqual(["renamed/b.jpg"]);
    expect(result.added).toHaveLength(0);
    expect(s3.commandCalls(PutObjectCommand)).toHaveLength(0);
  });

  it("AC-3.1: two copies of one photo in the same run are uploaded once", async () => {
    writeFile(folder, "a.jpg", await solidImage(1));
    copyFileSync(join(folder, "a.jpg"), join(folder, "copy of a.jpg"));
    const result = await run();
    expect(result.added.map((i) => i.file)).toEqual(["a.jpg"]);
    expect(result.duplicates.map((i) => i.file)).toEqual(["copy of a.jpg"]);
    expect(readPhotos(dataDir)).toHaveLength(1);
  });

  it("AC-3.2: a photo deleted in the admin tool (ledger status ignored) is not uploaded again", async () => {
    writeFile(folder, "a.jpg", await solidImage(1));
    await run();
    const id = md5Of("a.jpg");
    const entry = readLedger(dataDir)[0];
    if (!entry) throw new Error("no ledger entry");
    // What the admin tool does on delete: drop the record, append an ignored entry.
    await saveAll(readPhotos(dataDir).filter((p) => p.id !== id));
    await appendLedgerEntries(join(dataDir, "ledger.jsonl"), [{ ...entry, status: "ignored", at: "2026-01-03T00:00:00Z" }]);
    s3.resetHistory();

    const result = await run();
    expect(result.ignored.map((i) => i.id)).toEqual([id]);
    expect(result.added).toHaveLength(0);
    expect(s3.commandCalls(PutObjectCommand)).toHaveLength(0);
    expect(readPhotos(dataDir)).toHaveLength(0);
    expect((await run({ force: true })).ignored).toHaveLength(1);
  });

  it("AC-3.3: the ledger holds only relative file names, never absolute local paths", async () => {
    writeFile(folder, "2024/trip/a.jpg", await solidImage(1));
    writeFile(folder, "b.jpg", await solidImage(2));
    writeFile(folder, "broken.jpg", Buffer.from("nope"));
    await run();
    const text = readFileSync(join(dataDir, "ledger.jsonl"), "utf8");
    expect(text).not.toContain(root);
    expect(text).not.toContain(tmpdir());
    const files = readLedger(dataDir).map((e) => e.file).sort();
    expect(files).toEqual(["2024/trip/a.jpg", "b.jpg", "broken.jpg"]);
    for (const file of files) expect(file.startsWith("/")).toBe(false);
  });

  it("AC-3.4: interrupted after the S3 upload but before the ledger write, a rerun completes with no duplicate objects", async () => {
    await writePhotos(folder, 2);
    let calls = 0;
    const crashingLedger: UploadDeps["steps"] = {
      appendLedger: () => {
        calls++;
        return Promise.reject(new Error("simulated crash before the ledger write"));
      },
    };
    await expect(run({}, { steps: crashingLedger })).rejects.toThrow("simulated crash");
    expect(calls).toBe(1);
    expect(keysWith("originals/")).toHaveLength(1);
    expect(readLedger(dataDir)).toHaveLength(0);

    const result = await run();
    expect(result.added).toHaveLength(2);
    expect(keysWith("originals/")).toHaveLength(2);
    expect(bucket.size).toBe(8);
    expect(readLedger(dataDir).map((e) => e.status)).toEqual(["done", "done"]);

    // Same final state as one uninterrupted run.
    const interrupted = { photos: readPhotos(dataDir).map(stable), keys: [...bucket.keys()].sort() };
    rmSync(dataDir, { recursive: true });
    bucket.clear();
    await run();
    expect({ photos: readPhotos(dataDir).map(stable), keys: [...bucket.keys()].sort() }).toEqual(interrupted);
  });
});

describe("upload: S3 paths", () => {
  it("AC-6.9: --force after moving the date taken to another month keeps one object, the same path and original.key", async () => {
    // No EXIF: the date comes from the file time.
    const path = writeFile(folder, "a.png", await solidImage(3, "png"), new Date(2024, 2, 15, 12, 0, 0));
    await run();
    const id = md5Of("a.png");
    const before = readPhotos(dataDir)[0];
    expect(before?.original.key).toMatch(/^originals\/2024\/03\//);

    // The file time moves to another month...
    utimesSync(path, new Date(2024, 6, 1, 12, 0, 0), new Date(2024, 6, 1, 12, 0, 0));
    const forced = await run({ force: true });
    expect(forced.updated).toHaveLength(1);
    let photo = readPhotos(dataDir)[0];
    expect(photo?.takenAt.startsWith("2024-07-01")).toBe(true);
    expect(photo?.original.key).toBe(before?.original.key);

    // ...and the owner sets the date by hand to yet another month.
    await editPhoto(id, (p) => ({ ...p, takenAt: "2023-11-20T08:00:00", year: 2023, dateSource: "manual" }));
    await run({ force: true });
    photo = readPhotos(dataDir)[0];
    expect(photo?.takenAt).toBe("2023-11-20T08:00:00");
    expect(photo?.original.key).toBe(before?.original.key);
    expect(keysWith("originals/").filter((k) => k.includes(id))).toEqual([before?.original.key]);
    expect(readLedger(dataDir).every((e) => e.key === before?.original.key)).toBe(true);
  });

  it("AC-6.10: interrupted before the record and ledger, a rerun reuses the existing S3 path even when the month differs", async () => {
    const path = writeFile(folder, "a.png", await solidImage(4, "png"), new Date(2024, 0, 10, 12, 0, 0));
    writeFile(folder, "b.png", await solidImage(5, "png"), new Date(2024, 0, 11, 12, 0, 0));
    const crashingRecord: UploadDeps["steps"] = {
      writeYear: () => Promise.reject(new Error("simulated crash before the record write")),
    };
    await expect(run({}, { steps: crashingRecord })).rejects.toThrow("simulated crash");
    const id = md5Of("a.png");
    const firstKey = keysWith("originals/")[0];
    expect(firstKey).toBe(`originals/2024/01/${id}.png`);
    expect(readPhotos(dataDir)).toHaveLength(0);
    expect(readLedger(dataDir)).toHaveLength(0);

    // The second run parses a different month for the same photo.
    utimesSync(path, new Date(2024, 4, 5, 12, 0, 0), new Date(2024, 4, 5, 12, 0, 0));
    s3.resetHistory();
    const result = await run();
    expect(result.added).toHaveLength(2);
    expect(s3.commandCalls(ListObjectsV2Command).filter((c) => !c.args[0].input.ContinuationToken)).toHaveLength(1);
    const photo = readPhotos(dataDir).find((p) => p.id === id);
    expect(photo?.takenAt.startsWith("2024-05-05")).toBe(true);
    expect(photo?.original.key).toBe(firstKey);
    expect(keysWith("originals/").filter((k) => k.includes(id))).toEqual([firstKey]);
    expect(readLedger(dataDir).find((e) => e.md5 === id)?.key).toBe(firstKey);
  });

  it("AC-2.6: originals keep their bytes and get the right Content-Type, private storage and MD5 metadata", async () => {
    writeFile(folder, "a.jpg", await solidImage(1, "jpeg"));
    writeFile(folder, "b.png", await solidImage(2, "png"));
    writeFile(folder, "c.webp", await solidImage(3, "webp"));
    writeFile(folder, "d.tiff", await solidImage(4, "tiff"));
    writeFile(folder, "e.JPEG", await solidImage(6, "jpeg"));
    copyFileSync(join(import.meta.dirname, "../../../tests/fixtures/heic-display-p3.heic"), join(folder, "f.heic"));
    await run();
    const expected: Record<string, string> = {
      "a.jpg": "image/jpeg",
      "b.png": "image/png",
      "c.webp": "image/webp",
      "d.tiff": "image/tiff",
      "e.JPEG": "image/jpeg",
      "f.heic": "image/heic",
    };
    for (const [file, mime] of Object.entries(expected)) {
      const local = readFileSync(join(folder, file));
      const photo = readPhotos(dataDir).find((p) => p.original.name === file);
      const object = photo ? bucket.get(photo.original.key) : undefined;
      expect(object?.contentType).toBe(mime);
      expect(photo?.original.mime).toBe(mime);
      // The re-downloaded original is byte-identical.
      expect(object ? md5Bytes(object.body) : "").toBe(md5Bytes(local));
      expect(object?.metadata).toEqual({ md5: md5Bytes(local) });
      expect(object?.acl).toBeUndefined();
      expect(object?.storageClass).toBe("GLACIER_IR");
    }
  });
});

describe("upload: review fixes", () => {
  it("AC-1.5: a failure while reprocessing an uploaded photo with --force does not mark it failed", async () => {
    await writePhotos(folder, 2);
    await run();
    const target = md5Of("photo-001.jpg");
    failPut = (key) => key === derivativeKey("medium", target);

    const forced = await run({ force: true });
    expect(forced.failed.map((i) => i.id)).toEqual([target]);
    expect(readLedger(dataDir).filter((e) => e.md5 === target).map((e) => e.status)).toEqual(["done"]);
    expect(readPhotos(dataDir).map((p) => p.id)).toContain(target);

    // Still treated as uploaded: a plain run skips it and the maintenance modes process it.
    failPut = undefined;
    expect((await run()).duplicates.map((i) => i.id)).toContain(target);
    const regen = await run({ regenThumbs: true, ids: [target] });
    expect(regen.notUploaded).toHaveLength(0);
    expect(regen.updated.map((i) => i.id)).toEqual([target]);
    const refreshed = await run({ refreshMeta: true, ids: [target] });
    expect(refreshed.updated.map((i) => i.id)).toEqual([target]);
  });

  it("AC-3.4: interrupted between the two year files of a year change, a rerun leaves the record in one year file", async () => {
    writeFile(folder, "a.png", await solidImage(6, "png"), new Date(2024, 5, 1, 12, 0, 0));
    await run();
    const id = md5Of("a.png");
    // A record from before W4.91 dated from EXIF; --force reads no EXIF date, so it moves to
    // photos-unknown.json (AC-4.11).
    await editPhoto(id, (p) => ({ ...p, takenAt: "2024-06-01T12:00:00", year: 2024, dateSource: "exif" }));

    // The crash hits before photos-2024.json is rewritten.
    const { writeYear } = await import("../src/upload/data.ts");
    const crashOnOldYear: UploadDeps["steps"] = {
      writeYear: (dir, photos, year) =>
        year === 2024 ? Promise.reject(new Error("simulated crash before the old year file")) : writeYear(dir, photos, year),
    };
    await expect(run({ force: true }, { steps: crashOnOldYear })).rejects.toThrow("simulated crash");
    const oldFile = join(dataDir, photosFileName(2024));
    expect(existsSync(oldFile)).toBe(true);
    expect(readPhotos(dataDir).filter((p) => p.id === id).map(photoYearKey)).toEqual([2024, "unknown"]);
    expect(existsSync(join(cacheDir, "pending-move.json"))).toBe(true);

    // A dry run reports the new copy and writes nothing.
    const snapshot = snapshotDir(dataDir);
    await run({ dryRun: true });
    expect(snapshotDir(dataDir)).toEqual(snapshot);

    const rerun = await run();
    expect(rerun.duplicates.map((i) => i.id)).toEqual([id]);
    expect(existsSync(oldFile)).toBe(false);
    const records = readPhotos(dataDir).filter((p) => p.id === id);
    expect(records.map(photoYearKey)).toEqual(["unknown"]);
    expect(records[0]?.dateSource).toBe("file");
    expect(records[0]?.takenAt.startsWith("2024-06-01")).toBe(true);
    const index = await readJsonFile(join(dataDir, "index.json"), indexDocument);
    expect(index.years).toEqual([]);
    expect(index.photoYears[id]).toBe("unknown");
    expect(existsSync(join(cacheDir, "pending-move.json"))).toBe(false);
  });

  it("AC-3.4: a record in two year files with no interrupted move to complete stops the run and changes nothing", async () => {
    writeFile(folder, "a.png", await solidImage(8, "png"), new Date(2024, 5, 1, 12, 0, 0));
    await run();
    const [photo] = readPhotos(dataDir);
    if (!photo) throw new Error("no record");
    // For example both files committed after a crash and checked out on another machine.
    const copy: Photo = { ...photo, takenAt: "2019-03-01T10:00:00", year: 2019, dateSource: "manual" };
    await writeJsonFile(join(dataDir, photosFileName(2019)), [copy], photosDocumentFor(2019));
    const before = snapshotDir(dataDir);
    s3.resetHistory();

    await expect(run()).rejects.toThrow(/more than one year file.*photos-2019\.json, photos-unknown\.json/);
    expect(snapshotDir(dataDir)).toEqual(before);
    expect(s3.calls()).toHaveLength(0);
  });

  it("AC-6.10: a reused S3 path spelled with another extension keeps that extension, so reruns do not fail", async () => {
    writeFile(folder, "a.jpeg", await solidImage(7), new Date(2024, 0, 10, 12, 0, 0));
    const crashingRecord: UploadDeps["steps"] = {
      writeYear: () => Promise.reject(new Error("simulated crash before the record write")),
    };
    await expect(run({}, { steps: crashingRecord })).rejects.toThrow("simulated crash");
    const id = md5Of("a.jpeg");
    const firstKey = keysWith("originals/")[0];
    expect(firstKey).toBe(`originals/2024/01/${id}.jpeg`);

    // The same bytes come back as .jpg.
    renameSync(join(folder, "a.jpeg"), join(folder, "a.jpg"));
    const result = await run();
    expect(result.failed).toHaveLength(0);
    expect(result.added.map((i) => i.id)).toEqual([id]);
    const photo = readPhotos(dataDir).find((p) => p.id === id);
    expect(photo?.original).toMatchObject({ key: firstKey, ext: "jpeg", mime: "image/jpeg", name: "a.jpg" });
    expect(keysWith("originals/")).toEqual([firstKey]);

    const again = await run();
    expect(again.failed).toHaveLength(0);
    expect(again.duplicates.map((i) => i.id)).toEqual([id]);
  });
});

describe("upload: existing record keys", () => {
  it("AC-6.10: a record left by an interrupted run keeps its key and extension when the file is renamed", async () => {
    writeFile(folder, "a.jpeg", await solidImage(9), new Date(2024, 0, 10, 12, 0, 0));
    const crashingLedger: UploadDeps["steps"] = {
      appendLedger: () => Promise.reject(new Error("simulated crash before the ledger write")),
    };
    await expect(run({}, { steps: crashingLedger })).rejects.toThrow("simulated crash");
    const id = md5Of("a.jpeg");
    const key = readPhotos(dataDir)[0]?.original.key;
    expect(key).toBe(`originals/2024/01/${id}.jpeg`);

    renameSync(join(folder, "a.jpeg"), join(folder, "a.jpg"));
    const result = await run();
    expect(result.failed).toHaveLength(0);
    expect(readPhotos(dataDir)[0]?.original).toMatchObject({ key, ext: "jpeg" });
    expect(readLedger(dataDir).map((e) => e.key)).toEqual([key]);
    expect(keysWith("originals/")).toEqual([key]);
  });
});

describe("upload: license", () => {
  it("AC-14.1: new photos get defaultLicense; changing it affects only later uploads", async () => {
    writeFile(folder, "a.jpg", await solidImage(1));
    await run();
    expect(readPhotos(dataDir)[0]?.license).toBe("by-nc-sa");

    mkdirSync(dataDir, { recursive: true });
    await writeJsonFile(join(dataDir, "config.json"), { defaultLicense: "by" }, configDocument);
    writeFile(folder, "b.jpg", await solidImage(2));
    await run();
    const byFile = new Map(readPhotos(dataDir).map((p) => [p.original.name, p.license]));
    expect(byFile.get("a.jpg")).toBe("by-nc-sa");
    expect(byFile.get("b.jpg")).toBe("by");
  });
});

describe("upload: index", () => {
  it("AC-1.1: index.json is recomputed with buildIndex after the upload", async () => {
    await writePhotos(folder, 2);
    await run();
    writeFileSync(join(dataDir, "index.json"), "{}\n");
    await run();
    const index = await readJsonFile(join(dataDir, "index.json"), indexDocument);
    expect(index.years.reduce((n, y) => n + y.count, 0) + index.undatedCount).toBe(2);
  });
});
