import { describe, expect, it } from "vitest";
import { parseUploadArgs } from "../src/upload/args.ts";
import { runUpload, UsageError } from "../src/upload/upload.ts";

const defaults = { cwd: "/work", dataDir: "/repo/data", cacheDir: "/repo/.cache", bucket: "test-bucket" };
const ID = "0123456789abcdef0123456789abcdef";

describe("upload arguments", () => {
  it("parses every option and resolves the folder against the caller's directory", () => {
    const options = parseUploadArgs(
      ["photos", "--dry-run", "--retry-failed", "--force", "--tags", "a, b,,c"],
      defaults,
    );
    expect(options).toEqual({
      folder: "/work/photos",
      dataDir: "/repo/data",
      cacheDir: "/repo/.cache",
      bucket: "test-bucket",
      dryRun: true,
      retryFailed: true,
      force: true,
      tags: ["a", "b", "c"],
    });
    expect(parseUploadArgs(["/abs", "--regen-thumbs", "--ids", ID.toUpperCase()], defaults)).toMatchObject({
      folder: "/abs",
      regenThumbs: true,
      ids: [ID],
    });
  });

  it("rejects missing folders, unknown options and invalid combinations", async () => {
    expect(() => parseUploadArgs([], defaults)).toThrow(UsageError);
    expect(() => parseUploadArgs(["x", "--nope"], defaults)).toThrow(UsageError);
    const base = { folder: "/x", dataDir: "/d", cacheDir: "/c", dryRun: true };
    await expect(runUpload({ ...base, regenThumbs: true, refreshMeta: true })).rejects.toThrow(UsageError);
    await expect(runUpload({ ...base, ids: [ID] })).rejects.toThrow(UsageError);
    await expect(runUpload({ ...base, regenThumbs: true, ids: ["nope"] })).rejects.toThrow(UsageError);
    await expect(runUpload({ ...base, dryRun: false })).rejects.toThrow(UsageError);
  });
});
