// In-memory or directory-backed fake bucket behind aws-sdk-client-mock (docs/testing.md).
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { ListObjectsV2CommandOutput } from "@aws-sdk/client-s3";
import type { AwsClientStub } from "aws-sdk-client-mock";

export interface StoredObject {
  body: Buffer;
  contentType?: string;
  cacheControl?: string;
  storageClass?: string;
  acl?: string;
  metadata?: Record<string, string>;
}

export interface BucketBacking {
  put: (key: string, object: StoredObject) => void;
  keys: () => string[];
}

export function memoryBacking(map: Map<string, StoredObject>): BucketBacking {
  return { put: (key, object) => map.set(key, object), keys: () => [...map.keys()] };
}

/** One file per object (key URI-encoded), so a child process and the test share the bucket. */
export function dirBacking(dir: string): BucketBacking {
  mkdirSync(dir, { recursive: true });
  return {
    put: (key, object) => {
      writeFileSync(join(dir, encodeURIComponent(key)), object.body);
    },
    keys: () => readdirSync(dir).map((name) => decodeURIComponent(name)),
  };
}

function toBuffer(body: unknown): Buffer {
  if (body instanceof Uint8Array) return Buffer.from(body);
  if (typeof body === "string") return Buffer.from(body);
  throw new Error("fake S3 only accepts in-memory bodies");
}

/** Page size of the fake ListObjectsV2, small so pagination is exercised. */
const PAGE = 2;

export interface FakeBucketOptions {
  /** Called before each put; throw to make that put fail. */
  beforePut?: (key: string) => void;
}

/** Wires PutObject and ListObjectsV2 of the mocked client to `backing`. */
export function installFakeBucket(s3: AwsClientStub<S3Client>, backing: BucketBacking, options: FakeBucketOptions = {}): void {
  s3.on(PutObjectCommand).callsFake((input: PutObjectCommand["input"]) => {
    const key = input.Key ?? "";
    options.beforePut?.(key);
    const object: StoredObject = { body: toBuffer(input.Body) };
    if (input.ContentType) object.contentType = input.ContentType;
    if (input.CacheControl) object.cacheControl = input.CacheControl;
    if (input.StorageClass) object.storageClass = input.StorageClass;
    if (input.ACL) object.acl = input.ACL;
    if (input.Metadata) object.metadata = input.Metadata;
    backing.put(key, object);
    return {};
  });
  s3.on(ListObjectsV2Command).callsFake((input: ListObjectsV2Command["input"]): Partial<ListObjectsV2CommandOutput> => {
    const all = backing
      .keys()
      .filter((k) => k.startsWith(input.Prefix ?? ""))
      .sort();
    const start = input.ContinuationToken ? Number(input.ContinuationToken) : 0;
    const page = all.slice(start, start + PAGE);
    const next = start + PAGE;
    return {
      Contents: page.map((Key) => ({ Key })),
      IsTruncated: next < all.length,
      ...(next < all.length ? { NextContinuationToken: String(next) } : {}),
    };
  });
}

export function newClient(): S3Client {
  return new S3Client({ region: "us-east-1" });
}
