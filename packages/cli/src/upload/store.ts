import { ListObjectsV2Command, PutObjectCommand } from "@aws-sdk/client-s3";
import type { S3Client } from "@aws-sdk/client-s3";
import { derivativeKey, isMd5 } from "@gallery/shared";
import type { DerivativeSize } from "@gallery/shared";

/** Resized images never change under the same key (FR-6). */
export const DERIVATIVE_CACHE_CONTROL = "public, max-age=31536000, immutable";
/** Originals are rarely read: Glacier Instant Retrieval, in the private originals/ prefix (FR-6). */
export const ORIGINAL_STORAGE_CLASS = "GLACIER_IR";
export const ORIGINALS_PREFIX = "originals/";

const ORIGINAL_KEY = /^originals\/(?:.+\/)?([0-9a-f]{32})\.[a-z0-9]+$/;

/** The bucket used by one upload run. The client is always supplied by the caller. */
export class PhotoStore {
  readonly client: S3Client;
  readonly bucket: string;
  private originals: Promise<Map<string, string>> | undefined;

  constructor(client: S3Client, bucket: string) {
    this.client = client;
    this.bucket = bucket;
  }

  /**
   * Uploads an original unchanged: private (no ACL; the bucket policy never grants
   * originals/), with its Content-Type and the MD5 in x-amz-meta-md5 (FR-3).
   */
  async putOriginal(key: string, body: Uint8Array, mime: string, md5: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: mime,
        StorageClass: ORIGINAL_STORAGE_CLASS,
        Metadata: { md5 },
      }),
    );
  }

  async putDerivative(size: DerivativeSize, id: string, body: Uint8Array): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: derivativeKey(size, id),
        Body: body,
        ContentType: "image/webp",
        CacheControl: DERIVATIVE_CACHE_CONTROL,
      }),
    );
  }

  /**
   * MD5 -> existing original key, from one listing of originals/ (lazily, at most once per
   * run). Used only when neither the photo record nor the ledger knows the key (AC-6.10).
   */
  existingOriginalKeys(): Promise<Map<string, string>> {
    // A failed listing is not cached, so a later photo tries again.
    this.originals ??= this.listOriginals().catch((error: unknown) => {
      this.originals = undefined;
      throw error;
    });
    return this.originals;
  }

  private async listOriginals(): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    let token: string | undefined;
    do {
      const page = await this.client.send(
        new ListObjectsV2Command({ Bucket: this.bucket, Prefix: ORIGINALS_PREFIX, ContinuationToken: token }),
      );
      for (const object of page.Contents ?? []) {
        const match = object.Key ? ORIGINAL_KEY.exec(object.Key) : null;
        const md5 = match?.[1];
        if (object.Key && md5 && isMd5(md5) && !map.has(md5)) map.set(md5, object.Key);
      }
      token = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (token);
    return map;
  }
}
