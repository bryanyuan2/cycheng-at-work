// Child process for the AC-7.7 crash test: rewrites one photos file forever, alternating
// between two valid versions, until the parent kills it with SIGKILL.
// Text is serialized once up front so nearly all of the loop's time is spent inside
// writeFileAtomic(), making it likely that the kill lands mid-write.
// Usage: node write-loop.ts <file>

import { photosDocumentFor } from "../../src/canonical.ts";
import { serializeDocument, writeFileAtomic } from "../../src/json-io.ts";
import { syntheticPhotos } from "../fixtures.ts";

const file = process.argv[2];
if (!file) throw new Error("usage: write-loop.ts <file>");

const all = syntheticPhotos(20000, 3).filter((p) => p.year === 2020);
const doc = photosDocumentFor(2020);
const texts = [
  serializeDocument(all, doc),
  serializeDocument(all.map((p) => ({ ...p, title: `${p.title} v2`.trim() })), doc),
];

let n = 0;
for (;;) {
  await writeFileAtomic(file, texts[n % 2] as string);
  if (n === 0) process.stdout.write("ready\n");
  n++;
}
