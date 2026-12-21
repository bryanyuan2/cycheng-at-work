// MD5 of original files; the photo id.

import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";

/** Lower-case hex MD5 of in-memory data. */
export function md5Bytes(data: Uint8Array | string): string {
  return createHash("md5").update(data).digest("hex");
}

/** Lower-case hex MD5 of a file, streamed so large RAW files are not loaded whole. */
export async function md5File(path: string): Promise<string> {
  const hash = createHash("md5");
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  return hash.digest("hex");
}
