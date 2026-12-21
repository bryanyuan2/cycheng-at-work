import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { S3Client } from "@aws-sdk/client-s3";
import { mockClient } from "aws-sdk-client-mock";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
  it("AC-4.1: the EXIF object holds only camera and lens; everything else is dropped", async () => {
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
    expect(photo?.exif).toEqual({ camera: "NIKON D750", lens: "24.0-120.0 mm f/4.0" });
    const text = readFileSync(join(root, "data", "photos-2022.json"), "utf8");
    for (const dropped of ["Lightroom", "Someone", "123456", "iso", "fNumber", "Orientation"]) expect(text).not.toContain(dropped);
  });

  it("AC-4.1: missing fields are omitted, never written as null", async () => {
    const { photo } = await uploadOne("bare.jpg", await jpegWith({ make: "Acme" }));
    expect(photo?.exif).toEqual({ camera: "Acme" });
    expect(photo && "geo" in photo).toBe(false);
    expect(readFileSync(join(root, "data", `photos-${photo?.year ?? 0}.json`), "utf8")).not.toContain("null");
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
    expect(photo?.year).toBe(2021);
    const { photo: dated } = await uploadOne("dated.jpg", await jpegWith({ dateTimeOriginal: "2018:03:04 05:06:07" }));
    expect(dated?.dateSource).toBe("exif");
    expect(dated?.takenAt).toBe("2018-03-04T05:06:07");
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
    const text = readFileSync(join(root, "data", `photos-${photo?.year ?? 0}.json`), "utf8");
    for (const field of ["country", "city", "place", "address"]) expect(text).not.toContain(field);
  });
});
