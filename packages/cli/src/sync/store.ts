import { CopyObjectCommand, DeleteObjectCommand, HeadObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import type { S3Client } from "@aws-sdk/client-s3";
import { contentDisposition } from "./content-disposition.ts";

/** Download copies use a short cache so a revoked download stops working within 5 minutes (FR-6). */
export const DOWNLOAD_CACHE_CONTROL = "public, max-age=300";
export const DOWNLOADS_PREFIX = "downloads/";

/** What a download copy is made from: the private original and its record fields. */
export interface CopySource {
  /** Authoritative original key (photo.original.key). */
  originalKey: string;
  /** Target key, downloadKey(originalKey). */
  downloadKey: string;
  /** Original file name (photo.original.name). */
  name: string;
  /** Original Content-Type (photo.original.mime). */
  mime: string;
}

function isNotFound(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const e = error as { name?: unknown; $metadata?: { httpStatusCode?: unknown } };
  return e.name === "NotFound" || e.name === "NoSuchKey" || e.$metadata?.httpStatusCode === 404;
}

/** CopySource header value: bucket plus the URL-encoded key. */
function copySourceOf(bucket: string, key: string): string {
  return `${bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;
}

/** The bucket used by one sync run. The client is always supplied by the caller. */
export class SyncStore {
  readonly client: S3Client;
  readonly bucket: string;

  constructor(client: S3Client, bucket: string) {
    this.client = client;
    this.bucket = bucket;
  }

  /** True when the object exists (HeadObject); a 404 means it does not. */
  async exists(key: string): Promise<boolean> {
    try {
      await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return true;
    } catch (error) {
      if (isNotFound(error)) return false;
      throw error;
    }
  }

  /** Every key under `prefix` (ListObjectsV2, all pages). */
  async list(prefix: string): Promise<string[]> {
    const keys: string[] = [];
    let token: string | undefined;
    do {
      const page = await this.client.send(new ListObjectsV2Command({ Bucket: this.bucket, Prefix: prefix, ContinuationToken: token }));
      for (const object of page.Contents ?? []) if (object.Key) keys.push(object.Key);
      token = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (token);
    return keys;
  }

  /**
   * Server-side copy of a private original to its public download key, with new metadata:
   * attachment Content-Disposition, the 5-minute cache and the original's Content-Type (FR-8.2).
   */
  async copyDownload(source: CopySource): Promise<void> {
    await this.client.send(
      new CopyObjectCommand({
        Bucket: this.bucket,
        Key: source.downloadKey,
        CopySource: copySourceOf(this.bucket, source.originalKey),
        MetadataDirective: "REPLACE",
        ContentDisposition: contentDisposition(source.name),
        CacheControl: DOWNLOAD_CACHE_CONTROL,
        ContentType: source.mime,
      }),
    );
  }

  async delete(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}
