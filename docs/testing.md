# Writing tests

Fixed patterns for task-runner: follow them instead of working things out yourself. Tool choices follow section 3 of `docs/plan.md`.

## Naming and location

- Tests go in `packages/<pkg>/test/`, named `*.test.ts(x)`; Playwright tests go in `e2e/*.spec.ts`.
- Every auto AC has at least one test whose name starts with the AC id (CLAUDE.md rule 11):

  ```ts
  it("AC-3.1: skips a file whose MD5 is already done, whatever its name", async () => { … });
  ```

- One `it` checks the behavior of one AC; do not write tests that only check that something exists, such as "the file exists".
- Before finishing, run `npm run verify -- --task <task>`, not just your own test files.

## Using shared

- Import only from `@gallery/shared` (browser-safe) and `@gallery/shared/node` (file I/O, ledger, MD5). The available functions and data shapes are in `packages/shared/API.md`; do not read the shared source.
- Always write JSON with `writeJsonFile(path, value, doc)` and read it with `readJsonFile(path, doc)`; `doc` is one of `photosDocumentFor(year)`, `configDocument`, `aliasesDocument`, `indexDocument`, `syncStateDocument`.
- Validation errors are `SchemaValidationError`; use `expect(…).rejects.toThrow(SchemaValidationError)`.

## Temp directories

One temp directory per test, deleted afterwards; never write to the repo's `data/`.

```ts
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach } from "vitest";

let dir: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "cli-upload-")); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));
```

## Test data

- Never use real photos, and never put absolute local paths (for example a photo folder under the home directory) in code or tests.
- Photo records: write a `makePhoto(overrides)` in your package's `test/fixtures.ts` that returns a complete `Photo` passing `photoSchema`, and change the fields you need with overrides. See `packages/shared/test/fixtures.ts` for the pattern (do not import it across packages).
- Large data: use seeded random numbers (the `prng(seed)` pattern in the same file), so the result is the same every time.
- Test images: put them in `tests/fixtures/`, each as small as possible (a few KB to a few tens of KB), covering the formats listed in section 3 of `docs/plan.md`. Anything sharp can generate inside the test (solid-color JPEG, PNG, WebP, images with a given orientation) should not be a file.
- Time: a function that depends on "now" takes a `now` parameter, or use `vi.useFakeTimers()` and `vi.setSystemTime(…)`.

## S3 and CloudFront mocks

Use `aws-sdk-client-mock`. No real bucket names, keys or endpoints may appear.

```ts
import { mockClient } from "aws-sdk-client-mock";
import { S3Client, PutObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";

const s3 = mockClient(S3Client);
beforeEach(() => s3.reset());

it("AC-1.2: a second run uploads nothing", async () => {
  s3.on(PutObjectCommand).resolves({});
  await upload({ dir, s3: new S3Client({ region: "us-east-1" }) });
  s3.resetHistory();
  await upload({ dir, s3: new S3Client({ region: "us-east-1" }) });
  expect(s3.commandCalls(PutObjectCommand)).toHaveLength(0);
});
```

- To check "no duplicate objects in S3" or "the existing path is reused", use an in-memory fake bucket, a `Map<key, bytes>`: make `PutObjectCommand`, `HeadObjectCommand` and `ListObjectsV2Command` read and write that Map (`s3.on(Cmd).callsFake(input => …)`), and assert on the Map's contents at the end.
- The S3 client is passed in by the caller (dependency injection); never `new S3Client()` at module top level, so tests can replace it.
- CloudFront works the same way: `mockClient(CloudFrontClient)`, asserting the calls and paths of `CreateInvalidationCommand`.

## Interruptions and failures

- "The Nth call fails": `s3.on(PutObjectCommand).resolvesOnce({}).rejectsOnce(new Error("boom")).resolves({})`.
- "Interrupted after the upload finished but before the record was written": split the flow into injectable steps, throw in the step that writes the record, run again, and assert that the final state equals one uninterrupted run.
- When you really need to test a killed process (for example atomic writes), use a child process plus `SIGKILL`; see AC-7.7 in `packages/shared/test/json-io.test.ts` and `test/helpers/write-loop.ts`.

## Components and pages

- Vitest plus Testing Library; the DOM environment is set up by `w2-ui-locales`, and the other packages reuse it.
- Query elements by role and label (`getByRole("button", { name: … })`), never by CSS class.
- Text comes from the locale files: render the same test in `zh-TW` and in `en` and check that both have text and no key leaks through (CLAUDE.md rule 10). Do not hard-code translated content in tests beyond UI text.

## ACs without tests

`manual` and `real-aws` ACs get no fake tests. Only the configuration checks that can be automated become tests (for example the contents of `.gitignore`, or a Deny rule in the bucket policy template); the rest is left to `w5-verify`.
