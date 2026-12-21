// Configuration checks for the S3 and repository ACs. The real-bucket halves of AC-6.1, AC-6.2
// and AC-6.6 are verified in w5-verify.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { mockClient } from "aws-sdk-client-mock";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runUpload } from "../src/upload/upload.ts";
import { installFakeBucket, memoryBacking, newClient } from "./helpers/fake-s3.ts";
import { writePhotos } from "./helpers/images.ts";

const REPO = join(import.meta.dirname, "../../..");
const AWS_DIR = join(import.meta.dirname, "../aws");

interface Statement {
  Effect: string;
  Principal: unknown;
  Action: string | string[];
  Resource: string | string[];
  Condition?: Record<string, Record<string, string>>;
}

const policy = JSON.parse(readFileSync(join(AWS_DIR, "bucket-policy.template.json"), "utf8")) as { Statement: Statement[] };
const resources = (s: Statement): string[] => (Array.isArray(s.Resource) ? s.Resource : [s.Resource]);
const allowed = policy.Statement.filter((s) => s.Effect === "Allow");

function git(args: string[]): string {
  return execFileSync("git", args, { cwd: REPO, encoding: "utf8", maxBuffer: 512 * 1024 * 1024 });
}

const s3 = mockClient(S3Client);
let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "cli-config-"));
  s3.reset();
  installFakeBucket(s3, memoryBacking(new Map()));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

async function uploadedPuts(): Promise<PutObjectCommand["input"][]> {
  await writePhotos(join(root, "in"), 2);
  await runUpload(
    { folder: join(root, "in"), dataDir: join(root, "data"), cacheDir: join(root, ".cache"), bucket: "test-bucket" },
    { s3: newClient() },
  );
  return s3.commandCalls(PutObjectCommand).map((c) => c.args[0].input);
}

describe("S3 configuration", () => {
  it("AC-6.1: the bucket policy never grants originals/, and originals are uploaded without any ACL", async () => {
    expect(allowed.length).toBeGreaterThan(0);
    // Every granted resource is one of the public prefixes; never originals/ or the whole bucket.
    for (const s of allowed) {
      for (const r of resources(s)) {
        expect(r).not.toContain("originals");
        expect(r).toMatch(/\/(thumb|medium|large|downloads)\/\*$/);
      }
    }
    const puts = await uploadedPuts();
    const originals = puts.filter((p) => p.Key?.startsWith("originals/"));
    expect(originals).toHaveLength(2);
    for (const p of puts) expect(p.ACL).toBeUndefined();
    for (const p of originals) expect(p.CacheControl).toBeUndefined();
  });

  it("AC-6.2: resized images are readable through CloudFront and carry the immutable cache setting", async () => {
    const granted = allowed.flatMap(resources);
    for (const prefix of ["thumb", "medium", "large"]) expect(granted).toContain(`arn:aws:s3:::\${BUCKET}/${prefix}/*`);
    const derivatives = (await uploadedPuts()).filter((p) => !p.Key?.startsWith("originals/"));
    expect(derivatives).toHaveLength(6);
    for (const p of derivatives) {
      expect(p.CacheControl).toBe("public, max-age=31536000, immutable");
      expect(p.ContentType).toBe("image/webp");
    }
  });

  it("AC-6.6: only CloudFront (OAC, one distribution) may read; Block Public Access is fully on", () => {
    for (const s of allowed) {
      expect(s.Principal).toEqual({ Service: "cloudfront.amazonaws.com" });
      expect(s.Condition?.StringEquals?.["AWS:SourceArn"]).toBe("${DISTRIBUTION_ARN}");
    }
    expect(JSON.stringify(policy)).not.toMatch(/"Principal":\s*"\*"|"AWS":\s*"\*"/);
    const block = JSON.parse(readFileSync(join(AWS_DIR, "public-access-block.json"), "utf8")) as Record<string, boolean>;
    expect(block).toEqual({ BlockPublicAcls: true, IgnorePublicAcls: true, BlockPublicPolicy: true, RestrictPublicBuckets: true });
  });
});

describe("repository hygiene", () => {
  // Access key ids and secret keys as they appear in credential files and env files.
  const KEY_ID = /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/;
  const SECRET = /aws_secret_access_key\s*[=:]\s*["']?[A-Za-z0-9/+]{40}/i;

  it("AC-6.4: no AWS key in any tracked file", () => {
    const files = git(["ls-files", "-z"]).split("\0").filter(Boolean);
    expect(files.length).toBeGreaterThan(0);
    const hits: string[] = [];
    for (const file of files) {
      let text: string;
      try {
        text = readFileSync(join(REPO, file), "latin1");
      } catch {
        continue; // Deleted in the working tree.
      }
      if (KEY_ID.test(text) || SECRET.test(text)) hits.push(file);
    }
    expect(hits).toEqual([]);
  });

  it("AC-6.4: no AWS key anywhere in the commit history", () => {
    const history = git(["log", "--all", "-p", "--no-color", "--format=%H"]);
    expect(history.length).toBeGreaterThan(0);
    expect(KEY_ID.exec(history)?.[0]).toBeUndefined();
    expect(SECRET.exec(history)?.[0]).toBeUndefined();
  });

  it("AC-6.8: .gitignore covers .cache/, data/.backup/, .env and credential files, and none are tracked", () => {
    const lines = readFileSync(join(REPO, ".gitignore"), "utf8").split("\n").map((l) => l.trim());
    for (const entry of [".cache/", "data/.backup/", ".env"]) expect(lines).toContain(entry);
    const samples = [".cache/thumbs/x.webp", "data/.backup/photos-2024.json.bak", ".env", ".env.local", "deploy-key.pem"];
    const ignored = git(["check-ignore", "--no-index", ...samples]).split("\n").filter(Boolean);
    expect(ignored.sort()).toEqual([...samples].sort());
    const tracked = git(["ls-files"]).split("\n");
    for (const file of tracked) {
      expect(file.startsWith(".cache/")).toBe(false);
      expect(file.startsWith("data/.backup/")).toBe(false);
      expect(/(^|\/)\.env(\.|$)/.test(file)).toBe(false);
      expect(file.endsWith(".pem")).toBe(false);
    }
  });
});
