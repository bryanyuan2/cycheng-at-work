import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { countBy, readPhotos, yearKeyOf } from "../scripts/photos/lib.mjs";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "photos-lib-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("photo batch scripts: data reading", () => {
  it("AC-5.7: readPhotos reads photos-unknown.json with the year files, and undated records count as unknown", () => {
    writeFileSync(join(dir, "photos-2024.json"), JSON.stringify([{ id: "a", year: 2024 }, { id: "b", year: 2024 }]));
    writeFileSync(join(dir, "photos-unknown.json"), JSON.stringify([{ id: "c", dateSource: "file" }]));
    writeFileSync(join(dir, "index.json"), JSON.stringify({ photoYears: {} }));
    const photos = readPhotos(dir) as { id: string; year?: number }[];
    expect(photos.map((p) => p.id)).toEqual(["a", "b", "c"]);
    expect(countBy(photos, yearKeyOf)).toEqual({ 2024: 2, unknown: 1 });
  });
});
