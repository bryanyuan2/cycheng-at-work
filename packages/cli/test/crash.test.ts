import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { S3Client } from "@aws-sdk/client-s3";
import { mockClient } from "aws-sdk-client-mock";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runUpload } from "../src/upload/upload.ts";
import { readLedger, readPhotos } from "./helpers/data.ts";
import { dirBacking, installFakeBucket, newClient } from "./helpers/fake-s3.ts";
import { writePhotos } from "./helpers/images.ts";

const CHILD = join(import.meta.dirname, "helpers/upload-child.ts");
const PHOTOS = 6;
/** Four puts per photo (three sizes and the original). */
const PUTS_PER_PHOTO = 4;

const s3 = mockClient(S3Client);
let root: string;
let folder: string;

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "cli-crash-"));
  folder = join(root, "in");
  await writePhotos(folder, PHOTOS);
  s3.reset();
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

interface Gallery {
  dataDir: string;
  cacheDir: string;
  bucketDir: string;
}

function gallery(name: string): Gallery {
  return { dataDir: join(root, name, "data"), cacheDir: join(root, name, ".cache"), bucketDir: join(root, name, "bucket") };
}

/** Starts an upload in a child process and SIGKILLs it right before its Nth S3 put. */
function uploadAndKill(g: Gallery, blockAtPut: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CHILD, folder, g.dataDir, g.cacheDir, g.bucketDir, String(blockAtPut)], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stderr = "";
    child.stderr.on("data", (d: Buffer) => (stderr += d.toString()));
    child.stdout.on("data", (d: Buffer) => {
      if (d.toString().includes("blocked")) child.kill("SIGKILL");
    });
    child.on("exit", (_code, signal) => {
      if (signal === "SIGKILL") resolve();
      else reject(new Error(`child was not killed (exit ${String(_code)}): ${stderr}`));
    });
  });
}

async function uploadInProcess(g: Gallery): Promise<void> {
  s3.reset();
  installFakeBucket(s3, dirBacking(g.bucketDir));
  const result = await runUpload({ folder, dataDir: g.dataDir, cacheDir: g.cacheDir, bucket: "test-bucket" }, { s3: newClient() });
  expect(result.failed).toEqual([]);
}

function state(g: Gallery) {
  const photos = readPhotos(g.dataDir).map((p) => ({ ...p, uploadedAt: "" }));
  const done = readLedger(g.dataDir).filter((e) => e.status === "done");
  return {
    photos,
    done: done.map((e) => `${e.md5} ${e.file} ${e.key}`).sort(),
    keys: dirBacking(g.bucketDir).keys().sort(),
  };
}

describe("upload: interrupted runs", () => {
  it.each([2, 9, 15, 21])(
    "AC-1.4: killed before S3 put #%i, a rerun completes and equals one uninterrupted run",
    async (blockAtPut) => {
      const reference = gallery("reference");
      await uploadInProcess(reference);
      const expected = state(reference);
      expect(expected.photos).toHaveLength(PHOTOS);
      expect(expected.keys).toHaveLength(PHOTOS * PUTS_PER_PHOTO);

      const crashed = gallery("crashed");
      await uploadAndKill(crashed, blockAtPut);
      const partial = state(crashed);
      expect(partial.done.length).toBeLessThan(PHOTOS);
      expect(partial.keys).toHaveLength(blockAtPut - 1);

      await uploadInProcess(crashed);
      const after = state(crashed);
      expect(after).toEqual(expected);
      // A third run has nothing left to do.
      await uploadInProcess(crashed);
      expect(state(crashed)).toEqual(expected);
    },
    60_000,
  );
});
