import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { S3Client } from "@aws-sdk/client-s3";
import { mockClient } from "aws-sdk-client-mock";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildIndex, deriveYear, indexDocument, photosDocumentFor, photoYearKey, stableStringify, UNKNOWN_YEAR, type Photo } from "@gallery/shared";
import { parseDocument, serializeDocument, writeJsonFile } from "@gallery/shared/node";
import { migrateUndated } from "../src/migrate/undated.ts";
import { snapshotDir } from "./helpers/data.ts";
import { makePhoto } from "./helpers/sync-fixtures.ts";

const s3 = mockClient(S3Client);
let dataDir: string;

beforeEach(() => {
  dataDir = join(mkdtempSync(join(tmpdir(), "cli-migrate-")), "data");
  mkdirSync(dataDir, { recursive: true });
  s3.reset();
});
afterEach(() => {
  rmSync(join(dataDir, ".."), { recursive: true, force: true });
  vi.restoreAllMocks();
});

/** A record as written before W4.91: file-dated photos still carry the year of their file time. */
function legacy(photo: Photo): Record<string, unknown> {
  return photo.dateSource === "file" ? { ...photo, year: deriveYear(photo.takenAt) } : { ...photo };
}

function writeLegacyYear(year: number, photos: readonly Photo[]): void {
  writeFileSync(join(dataDir, `photos-${String(year)}.json`), stableStringify(photos.map(legacy)));
}

const fixtures = {
  dated2024: makePhoto(1, { takenAt: "2024-03-01T10:00:00+08:00", title: "dated" }),
  manual2024: makePhoto(2, { takenAt: "2024-05-01T10:00:00", dateSource: "manual", tags: ["cat"] }),
  undated2024: makePhoto(3, { takenAt: "2024-07-01T10:00:00", dateSource: "file", description: "no exif" }),
  undated2026a: makePhoto(4, { takenAt: "2026-11-02T09:00:00", dateSource: "file", downloadable: true }),
  undated2026hidden: makePhoto(5, { takenAt: "2026-11-03T09:00:00", dateSource: "file", hidden: true }),
};

function writeFixtures(): void {
  writeLegacyYear(2024, [fixtures.dated2024, fixtures.manual2024, fixtures.undated2024]);
  writeLegacyYear(2026, [fixtures.undated2026a, fixtures.undated2026hidden]);
  writeFileSync(join(dataDir, "config.json"), stableStringify({ featuredTags: [], featuredLimit: 8 }));
}

describe("migrate-undated", () => {
  it("AC-5.7: moves every file-dated record (hidden too) into photos-unknown.json without its year and changes nothing else", async () => {
    writeFixtures();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const result = await migrateUndated(dataDir);

    const undatedIds = [fixtures.undated2024, fixtures.undated2026a, fixtures.undated2026hidden].map((p) => p.id).sort();
    expect(result.moved).toEqual(undatedIds);
    expect(result.deleted).toEqual(["photos-2026.json"]);
    expect(readdirSync(dataDir).filter((n) => n.startsWith("photos-")).sort()).toEqual(["photos-2024.json", "photos-unknown.json"]);

    const unknown = parseDocument(readFileSync(join(dataDir, "photos-unknown.json"), "utf8"), photosDocumentFor(UNKNOWN_YEAR));
    expect(unknown.map((p) => p.id).sort()).toEqual(undatedIds);
    expect(readFileSync(join(dataDir, "photos-unknown.json"), "utf8")).not.toContain('"year"');
    const year2024 = parseDocument(readFileSync(join(dataDir, "photos-2024.json"), "utf8"), photosDocumentFor(2024));
    expect(year2024.map((p) => p.id)).toEqual([fixtures.dated2024.id, fixtures.manual2024.id]);

    // Every field but year is as before, original.key included; dated records are untouched.
    const after = new Map([...unknown, ...year2024].map((p) => [p.id, p]));
    for (const before of Object.values(fixtures)) {
      const migrated = after.get(before.id);
      expect(migrated).toEqual(before);
      expect(migrated?.original.key).toBe(before.original.key);
    }

    const index = parseDocument(readFileSync(join(dataDir, "index.json"), "utf8"), indexDocument);
    expect(readFileSync(join(dataDir, "index.json"), "utf8")).toBe(
      serializeDocument(buildIndex(Object.values(fixtures), { featuredTags: [], featuredLimit: 8 }), indexDocument),
    );
    expect(index.years).toEqual([{ year: 2024, count: 2 }]);
    expect(index.undatedCount).toBe(2);

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(s3.calls()).toHaveLength(0);
  });

  it("AC-5.7: a second run changes no byte", async () => {
    writeFixtures();
    await migrateUndated(dataDir);
    const before = snapshotDir(dataDir);
    const second = await migrateUndated(dataDir);
    expect(second).toEqual({ moved: [], written: [], deleted: [] });
    expect(snapshotDir(dataDir)).toEqual(before);
  });

  it("AC-5.7: interrupted after its first write, no record is lost and a rerun finishes like an uninterrupted run", async () => {
    writeFixtures();
    let writes = 0;
    await expect(
      migrateUndated(dataDir, {
        writePhotos: async (path, photos, year) => {
          if (writes++ > 0) throw new Error("simulated crash");
          return writeJsonFile(path, photos, photosDocumentFor(year));
        },
      }),
    ).rejects.toThrow("simulated crash");
    // Every record is still in some photo file (the undated ones possibly twice).
    const present = new Set<string>();
    for (const name of readdirSync(dataDir).filter((n) => n.startsWith("photos-"))) {
      for (const p of JSON.parse(readFileSync(join(dataDir, name), "utf8")) as { id: string }[]) present.add(p.id);
    }
    expect([...present].sort()).toEqual(Object.values(fixtures).map((p) => p.id).sort());

    await migrateUndated(dataDir);
    const interrupted = snapshotDir(dataDir);
    rmSync(dataDir, { recursive: true, force: true });
    mkdirSync(dataDir, { recursive: true });
    writeFixtures();
    await migrateUndated(dataDir);
    expect(interrupted).toEqual(snapshotDir(dataDir));
    const unknown = parseDocument(readFileSync(join(dataDir, "photos-unknown.json"), "utf8"), photosDocumentFor(UNKNOWN_YEAR));
    expect(unknown.every((p) => photoYearKey(p) === UNKNOWN_YEAR)).toBe(true);
  });

  it("AC-5.7: a record in two files with different content stops the run", async () => {
    writeFixtures();
    const copy = { ...fixtures.undated2026a, title: "different" };
    await writeJsonFile(join(dataDir, "photos-unknown.json"), [copy], photosDocumentFor(UNKNOWN_YEAR));
    await expect(migrateUndated(dataDir)).rejects.toThrow(/more than one photo file/);
  });
});
