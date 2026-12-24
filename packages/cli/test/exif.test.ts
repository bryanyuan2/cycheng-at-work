import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { S3Client } from "@aws-sdk/client-s3";
import { mockClient } from "aws-sdk-client-mock";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync, readdirSync } from "node:fs";
import { indexDocument, photosDocumentFor, photosFileName, photoYearKey, UNKNOWN_YEAR } from "@gallery/shared";
import { parseDocument } from "@gallery/shared/node";
import { readExif } from "../src/upload/exif-reader.ts";
import { buildMeta, cameraName, fileTimeToTakenAt } from "../src/upload/metadata.ts";
import { runUpload } from "../src/upload/upload.ts";
import { readPhotos } from "./helpers/data.ts";
import { buildExif, withExifSegment } from "./helpers/exif.ts";
import type { ExifSpec } from "./helpers/exif.ts";
import { installFakeBucket, memoryBacking, newClient } from "./helpers/fake-s3.ts";
import { orientedImage, solidImage, writeFile } from "./helpers/images.ts";

const s3 = mockClient(S3Client);
let root: string;
const MTIME = new Date(2021, 5, 7, 8, 9, 10);

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "cli-exif-"));
  s3.reset();
  installFakeBucket(s3, memoryBacking(new Map()));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  vi.restoreAllMocks();
});

async function uploadOne(name: string, data: Buffer, mtime = MTIME) {
  const folder = join(root, "in");
  writeFile(folder, name, data, mtime);
  const result = await runUpload(
    { folder, dataDir: join(root, "data"), cacheDir: join(root, ".cache"), bucket: "test-bucket" },
    { s3: newClient() },
  );
  const photo = readPhotos(join(root, "data")).find((p) => p.original.name === name);
  return { result, photo };
}

async function jpegWith(spec: ExifSpec): Promise<Buffer> {
  return withExifSegment(await solidImage(11, "jpeg", 64, 48), buildExif(spec));
}

const meta = (spec: ExifSpec) => buildMeta(readExif(buildExif(spec)), MTIME);

describe("EXIF: kept fields", () => {
  it("AC-4.1: the EXIF object holds only the kept fields; everything else is dropped", async () => {
    const { photo } = await uploadOne(
      "full.jpg",
      await jpegWith({
        make: "NIKON CORPORATION",
        model: "NIKON D750",
        lensModel: "24.0-120.0 mm f/4.0",
        software: "Lightroom",
        copyright: "Someone",
        iso: 400,
        fNumber: [28, 10],
        bodySerialNumber: "123456",
        orientation: 1,
        dateTimeOriginal: "2022:02:03 04:05:06",
      }),
    );
    expect(photo?.exif).toEqual({ camera: "NIKON D750", lens: "24.0-120.0 mm f/4.0", fNumber: 2.8, iso: 400 });
    const text = readFileSync(join(root, "data", "photos-2022.json"), "utf8");
    for (const dropped of ["Lightroom", "Someone", "123456", "Orientation"]) expect(text).not.toContain(dropped);
  });

  it("AC-4.1: missing fields are omitted, never written as null", async () => {
    const { photo } = await uploadOne("bare.jpg", await jpegWith({ make: "Acme" }));
    expect(photo?.exif).toEqual({ camera: "Acme" });
    expect(photo && "geo" in photo).toBe(false);
    expect(readFileSync(join(root, "data", photo ? photosFileName(photoYearKey(photo)) : "none"), "utf8")).not.toContain("null");
    expect(meta({})).toEqual({ takenAt: fileTimeToTakenAt(MTIME), dateSource: "file", exif: {} });
  });

  it("AC-4.1: make and model are merged without repeating the brand", () => {
    expect(cameraName("Canon", "Canon EOS R5")).toBe("Canon EOS R5");
    expect(cameraName("NIKON CORPORATION", "NIKON Z 6")).toBe("NIKON Z 6");
    expect(cameraName("FUJIFILM", "X-T4")).toBe("FUJIFILM X-T4");
    expect(cameraName(undefined, "X100V")).toBe("X100V");
    expect(cameraName("Apple", undefined)).toBe("Apple");
  });
});

describe("EXIF: date taken", () => {
  it("AC-4.2: DateTimeOriginal wins over CreateDate and the file time", () => {
    expect(meta({ dateTimeOriginal: "2020:01:02 03:04:05", createDate: "2019:09:09 09:09:09" })).toMatchObject({
      takenAt: "2020-01-02T03:04:05",
      dateSource: "exif",
    });
  });

  it("AC-4.2: CreateDate is used when DateTimeOriginal is missing or invalid", () => {
    expect(meta({ createDate: "2019:09:09 09:09:09" })).toMatchObject({ takenAt: "2019-09-09T09:09:09", dateSource: "exif" });
    expect(meta({ dateTimeOriginal: "0000:00:00 00:00:00", createDate: "2019:09:09 09:09:09" })).toMatchObject({
      takenAt: "2019-09-09T09:09:09",
      dateSource: "exif",
    });
  });

  it("AC-4.2: without EXIF dates the file modification time is used and dateSource is file", async () => {
    const { photo } = await uploadOne("nodate.png", await solidImage(3, "png"));
    expect(photo?.dateSource).toBe("file");
    expect(photo?.takenAt.startsWith("2021-06-07T08:09:10")).toBe(true);
    expect(photo?.year).toBeUndefined();
    const { photo: dated } = await uploadOne("dated.jpg", await jpegWith({ dateTimeOriginal: "2018:03:04 05:06:07" }));
    expect(dated?.dateSource).toBe("exif");
    expect(dated?.takenAt).toBe("2018-03-04T05:06:07");
  });

  it("AC-4.11: in one run, a photo without an EXIF date goes to photos-unknown.json with no year, a dated one to its year file", async () => {
    const folder = join(root, "in");
    const dataDir = join(root, "data");
    writeFile(folder, "undated.png", await solidImage(21, "png"), MTIME);
    writeFile(folder, "dated.jpg", await jpegWith({ dateTimeOriginal: "2018:03:04 05:06:07" }), MTIME);
    const result = await runUpload({ folder, dataDir, cacheDir: join(root, ".cache"), bucket: "test-bucket" }, { s3: newClient() });
    expect(result.failed).toEqual([]);
    expect(readdirSync(dataDir).filter((n) => n.startsWith("photos-")).sort()).toEqual(["photos-2018.json", "photos-unknown.json"]);

    const unknown = parseDocument(readFileSync(join(dataDir, "photos-unknown.json"), "utf8"), photosDocumentFor(UNKNOWN_YEAR));
    expect(unknown).toHaveLength(1);
    const undated = unknown[0];
    expect(undated?.original.name).toBe("undated.png");
    expect(undated?.dateSource).toBe("file");
    expect(undated?.takenAt).toBe(fileTimeToTakenAt(MTIME));
    expect(undated && "year" in undated).toBe(false);
    expect(readFileSync(join(dataDir, "photos-unknown.json"), "utf8")).not.toContain('"year"');
    // The original's S3 path still comes from the file time on first upload.
    expect(undated?.original.key).toMatch(/^originals\/2021\/06\//);
    expect(existsSync(join(dataDir, "photos-2021.json"))).toBe(false);

    const dated = parseDocument(readFileSync(join(dataDir, "photos-2018.json"), "utf8"), photosDocumentFor(2018));
    expect(dated.map((p) => [p.original.name, p.year, p.dateSource])).toEqual([["dated.jpg", 2018, "exif"]]);

    const index = parseDocument(readFileSync(join(dataDir, "index.json"), "utf8"), indexDocument);
    expect(index.years).toEqual([{ year: 2018, count: 1 }]);
    expect(index.undatedCount).toBe(1);
    expect(undated && index.photoYears[undated.id]).toBe(UNKNOWN_YEAR);
  });

  it("AC-4.3: an EXIF time zone offset is kept in full", async () => {
    const { photo } = await uploadOne(
      "tz.jpg",
      await jpegWith({ dateTimeOriginal: "2024:12:31 23:30:00", offsetTimeOriginal: "-05:00" }),
    );
    expect(photo?.takenAt).toBe("2024-12-31T23:30:00-05:00");
    expect(photo?.year).toBe(2024);
    expect(meta({ createDate: "2023:07:01 10:00:00", offsetTimeDigitized: "+09:30" }).takenAt).toBe("2023-07-01T10:00:00+09:30");
  });

  it("AC-4.4: the uploaded record's year is the local-time year (2024-12-31T23:30:00-05:00 is 2024)", async () => {
    const { photo } = await uploadOne(
      "newyear.jpg",
      await jpegWith({ dateTimeOriginal: "2024:12:31 23:30:00", offsetTimeOriginal: "-05:00" }),
    );
    expect(photo?.year).toBe(2024);
    expect(photo?.original.key).toMatch(/^originals\/2024\/12\//);
  });

  it("AC-4.3: without an offset the local time is stored with no time zone added", async () => {
    const { photo } = await uploadOne("local.jpg", await jpegWith({ dateTimeOriginal: "2024:06:01 12:00:00" }));
    expect(photo?.takenAt).toBe("2024-06-01T12:00:00");
    expect(meta({ dateTimeOriginal: "2024:06:01 12:00:00", offsetTimeOriginal: "garbage" }).takenAt).toBe("2024-06-01T12:00:00");
  });
});

describe("EXIF: size and position", () => {
  it("AC-4.5: width and height are the size after rotation", async () => {
    const { photo } = await uploadOne("rotated.jpg", await orientedImage("jpeg", 6, 300, 150));
    expect([photo?.width, photo?.height]).toEqual([150, 300]);
    expect([photo?.sizes.large.width, photo?.sizes.large.height]).toEqual([150, 300]);
    const { photo: upright } = await uploadOne("upright.jpg", await orientedImage("jpeg", 1, 300, 150));
    expect([upright?.width, upright?.height]).toEqual([300, 150]);
  });

  it("AC-4.6: GPS coordinates are rounded to 3 decimal places", () => {
    expect(meta({ gps: { lat: 25.033964, lng: 121.564468 } }).geo).toEqual({ lat: 25.034, lng: 121.564 });
    expect(meta({ gps: { lat: -33.856784, lng: -151.215297 } }).geo).toEqual({ lat: -33.857, lng: -151.215 });
  });

  it("AC-4.7: corrupt EXIF does not fail the photo", async () => {
    const valid = buildExif({ make: "Acme", dateTimeOriginal: "2020:01:01 00:00:00" });
    // Truncated in the middle of IFD0, and an IFD pointer far past the end.
    const truncated = valid.subarray(0, 20);
    const badPointer = Buffer.from(valid);
    badPointer.writeUInt32LE(0x7fffffff, 4);
    const garbage = Buffer.from("II*\0garbage-garbage-garbage", "latin1");
    for (const [name, tiff] of [
      ["truncated.jpg", truncated],
      ["pointer.jpg", badPointer],
      ["garbage.jpg", garbage],
    ] as const) {
      const { result, photo } = await uploadOne(name, withExifSegment(await solidImage(name.length, "jpeg"), tiff));
      expect(result.failed).toEqual([]);
      expect(photo?.dateSource).toBe("file");
      expect(photo?.exif).toEqual({});
    }
    expect(readExif(Buffer.from([1, 2, 3]))).toEqual({});
  });

  it("AC-4.7: a photo with no EXIF at all is processed", async () => {
    const { result, photo } = await uploadOne("none.webp", await solidImage(12, "webp"));
    expect(result.failed).toEqual([]);
    expect(photo?.dateSource).toBe("file");
  });

  it("AC-4.8: GPS gives only reduced lat and lng; no geocoding call, no country or city", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { photo } = await uploadOne("gps.jpg", await jpegWith({ gps: { lat: 35.689487, lng: 139.691706 } }));
    expect(photo?.geo).toEqual({ lat: 35.689, lng: 139.692 });
    expect(Object.keys(photo?.geo ?? {}).sort()).toEqual(["lat", "lng"]);
    expect(fetchSpy).not.toHaveBeenCalled();
    const text = readFileSync(join(root, "data", photo ? photosFileName(photoYearKey(photo)) : "none"), "utf8");
    for (const field of ["country", "city", "place", "address"]) expect(text).not.toContain(field);
  });
});

const FIXTURE = join(import.meta.dirname, "..", "..", "..", "tests", "fixtures", "exif-shooting.jpg");
const SHOOTING = ["focalLength", "focalLength35", "fNumber", "exposureTime", "iso", "exposureBias"];

describe("EXIF: shooting values", () => {
  it("AC-4.9: the committed fixture yields the six shooting fields", async () => {
    const { photo } = await uploadOne("shooting.jpg", readFileSync(FIXTURE));
    expect(photo?.exif).toEqual({ focalLength: 35, focalLength35: 52, fNumber: 2.8, exposureTime: 0.004, iso: 400, exposureBias: 0.67 });
  });

  it("AC-4.9: a photo without these tags has none of the six fields", async () => {
    const { photo } = await uploadOne("plain.jpg", await jpegWith({ make: "Acme", model: "One" }));
    for (const key of SHOOTING) expect(photo?.exif && key in photo.exif).toBe(false);
    expect(meta({ make: "Acme" }).exif).toEqual({ camera: "Acme" });
  });

  it("AC-4.10: invalid shooting values are omitted, the first SHORT is used and ISO 65535 is kept", () => {
    // Zero or rounds-to-zero values, and rationals with a zero denominator.
    const dropped = meta({
      focalLength: [4, 100],
      fNumber: [4, 100],
      exposureTime: [1, 0],
      iso: 0,
      focalLength35: 0,
      exposureBias: [1, 0],
    }).exif;
    for (const key of SHOOTING) expect(key in dropped).toBe(false);
    expect(meta({ focalLength: [0, 1], fNumber: [0, 0], exposureTime: [0, 5] }).exif).toEqual({});
    // Non-finite values never reach the record.
    const bad = buildMeta({ focalLength: Number.NaN, fNumber: Number.POSITIVE_INFINITY, exposureTime: -1, iso: -5, exposureBias: Number.NaN }, MTIME);
    expect(bad.exif).toEqual({});
    // A negative denominator is numerator / denominator.
    expect(meta({ exposureBias: [-2, -3] }).exif.exposureBias).toBe(0.67);
    expect(meta({ exposureBias: [2, -3] }).exif.exposureBias).toBe(-0.67);
    // Several SHORTs: the first one counts; 65535 is kept as read.
    expect(meta({ iso: [100, 200, 400], focalLength35: [50, 70] }).exif).toEqual({ iso: 100, focalLength35: 50 });
    expect(meta({ iso: 65535 }).exif.iso).toBe(65535);
    // Rounding: 1 decimal for focal length and aperture, as read for the shutter speed.
    expect(meta({ focalLength: [1049, 100], fNumber: [14, 10], exposureTime: [1, 8000] }).exif).toEqual({
      focalLength: 10.5,
      fNumber: 1.4,
      exposureTime: 0.000125,
    });
  });

  it("AC-4.10: an exposureBias of exactly 0 is kept", async () => {
    expect(meta({ exposureBias: [0, 1] }).exif).toEqual({ exposureBias: 0 });
    const { photo } = await uploadOne("zero.jpg", await jpegWith({ exposureBias: [0, 3] }));
    expect(photo?.exif).toEqual({ exposureBias: 0 });
  });
});
