# FR-3 Deduplication and ledger (P0)

> Priority: P0 · Milestone: M1 · Depends on: FR-5 · Main directories: cli, shared

**Requirements**

- The MD5 of the original is the photo id.
- Maintain `data/ledger.jsonl` (append-only; old lines are never rewritten). Each entry has md5, file name, size, S3 path, status, time and version. Status is done, failed or ignored; for one MD5 the last entry wins.
- The ledger is the "done marker": an entry is appended only after every upload and JSON write has succeeded.
- When uploading an original, write its MD5 to the S3 object's custom metadata (x-amz-meta-md5).
- The ledger stores only file names or relative paths, never absolute local paths.
- A cache from "relative path, size, modification time" to MD5, to avoid rereading many files (P2).
- A tool that rebuilds the index and ledger from S3 metadata (P2).

**Acceptance criteria**

- AC-3.1: A file with the same content but a different name is recognized as already processed and skipped.
- AC-3.2: A photo deleted in the admin tool (status ignored) is not uploaded again when put back into the upload folder.
- AC-3.3: The ledger contains no absolute local path.
- AC-3.4: Simulating an interruption after the S3 upload finished but before the ledger was written, a rerun completes correctly and S3 has no duplicate objects.
