# Wave 2 pre-run analysis

Scope: `docs/tasks/w2-cli.md`, `w2-ui-locales.md`, `w2-admin-core.md`, the FR files they list, `docs/plan.md`, `docs/spec/open-questions.md`, `docs/tasks/HANDOFF.md` and `packages/shared/API.md`. The owner decisions already in the working tree (shadcn/ui, HEIC P0 with `heic-convert`, RAW to P2, about 2000 photos, AC-5.1 judged on typical data) are treated as settled. The mechanical findings of `wave-analyze.mjs` (open questions #14, #19, #20) are not repeated.

Verdict: no hard blocker from open questions, but there are two spec-level contradictions and one scope hole that would stall a task runner mid-wave. Fix the Must fix items in the `docs/w2-analyze` PR before `/wave-run 2`.

## Blockers

**B1. AC-6.10 cannot pass under the rules in FR-6 (path reuse after an interruption).**
`docs/spec/fr-06-s3-cdn.md` line 12 says an interrupted rerun reuses `original.key` or the ledger key, and computes a path from the date taken "only when neither exists". AC-6.10 (line 27) interrupts after the S3 upload but *before the photo record and ledger are written*, so neither exists. If the two runs parse different months, the rerun computes a new path and leaves two objects for one MD5, which the AC forbids. (AC-3.4 is fine: there the record already exists.)
Proposed fix, in `fr-06-s3-cdn.md` line 12 and `w2-cli.md` Deliverables: when neither `original.key` nor a ledger key exists, the upload does one lazy `ListObjectsV2` on `originals/` per run, builds an `md5 -> key` map from keys ending in `/<md5>.<ext>`, and reuses a hit; only on a miss does it compute the path. `docs/testing.md` already assumes `ListObjectsV2` in the fake bucket. A pre-upload "failed" ledger entry is not an alternative: it would make a plain rerun skip the file and break AC-1.4.

## Must fix before running

**M1. `w2-admin-core` cannot add its own dependencies or write its tests.**
`w2-admin-core.md` lines 18-20 allow only `packages/admin/server/` and `packages/admin/core/`. But (a) Fastify and zustand must be added to `packages/admin/package.json`, which `w3-admin-ui.md` line 21 reserves as "root-level configuration of `packages/admin/`"; (b) `docs/testing.md` puts tests in `packages/<pkg>/test/`, i.e. `packages/admin/test/`, which is also not listed; (c) `packages/admin/src/index.ts` and the `start` script (`node src/index.ts`) are the current layout, while the task creates `server/` and `core/` beside it. `wave-check` would flag every one of these as out of scope.
Fix: add `packages/admin/package.json`, `packages/admin/test/` and `packages/admin/tsconfig*.json` to the editable list of w2-admin-core (and say in w3-admin-ui that it must not touch `package.json` dependencies of server/core). State that the `start` script remains w3's, and that W2 exposes `createServer()` from `server/` as the entry point. Same for `w2-cli.md`: `packages/cli/` already covers `package.json` and `test/`, no change needed.

**M2. The bucket policy / CloudFront / upload-header configuration has no deliverable, yet AC-6.1, 6.2 and 6.6 are owned by `w2-cli`.**
`w2-cli.md` line 48 says "policy and header settings verified with mocks or configuration checks", and `docs/testing.md` ("ACs without tests") mentions "a Deny rule in the bucket policy template". No task creates such a template (grep finds no policy file or IaC task in `docs/tasks/`), and w5-verify needs it to build the real environment. Without it the runner invents one or writes a test of nothing.
Fix: add a deliverable to w2-cli: `packages/cli/aws/` containing `bucket-policy.json` (OAC read grant for `thumb/*`, `medium/*`, `large/*`, `downloads/*` only; no `originals/*`), `cloudfront-notes.md` or a headers-policy JSON, plus tests that (AC-6.1) no policy statement grants `originals/`, and the upload sets no public ACL; (AC-6.2) `PutObject` for derivatives carries `CacheControl: public, max-age=31536000, immutable`; (AC-6.6) the policy has no `Principal: "*"` statement. Also state `downloads/` gets `max-age=300` (that PutObject belongs to W4, but the constant should be defined once).

**M3. AC-2.2 (HEIC colour accuracy) is not testable as written and may be infeasible with `heic-convert` alone.**
`fr-02-formats.md` line 27: "differs from a reference made by a standard sRGB conversion by an average ΔE of at most 5". Undefined: the ΔE formula, the reference tool, and the fixture. Two real problems: (1) prebuilt `sharp` does not decode HEVC, so the fixture cannot be made with sharp and must be a committed binary made once with an external tool (for example macOS `sips`, `heif-enc`); (2) `heic-convert` outputs JPEG/PNG pixels without the HEIC's colour profile, so Display P3 pixels would be read as sRGB and the ΔE would fail unless the pipeline reads the `colr`/ICC profile separately.
Proposed rewording of AC-2.2: "For `tests/fixtures/heic-display-p3.heic` (synthetic, committed, with a Display P3 profile), the large image's colours, converted to Lab, differ from `tests/fixtures/heic-display-p3.srgb.png` (a reference converted with a standard ICC transform and committed) by a mean CIE76 ΔE of at most 5 over 8 colour-patch sample points." Add to w2-cli Deliverables: how the profile is obtained (parse the `colr` box, or exiftool-vendored as a dev tool) and how the fixture was generated (document in `tests/fixtures/README.md`; no real photos). If the profile cannot be read in pure JS, report back rather than weakening the AC.

**M4. `w2-ui-locales` has no deliverable for the helpers its ACs need.**
- AC-13.6 (dates and numbers follow the language) needs `formatDate` / `formatNumber` helpers; none is listed. They must format a `takenAt` string (local wall-clock, possibly with an offset) *without* shifting it to the browser's time zone, otherwise `2025-11-12T23:30:00-05:00` shows 11/13 for a viewer in Taipei and conflicts with the "local time" rule of AC-4.4. Add the deliverable "Intl-based `formatDate(takenAt, lang)` and `formatNumber(n, lang)`" and the rule.
- FR-12 line 11 (themes follow the system and stay in sync with Giscus) needs a theme provider/hook that exposes the resolved theme (W4 reads it for Giscus). Add "theme provider `useTheme()` (system by default, class `dark`, exposes resolved theme)" to Deliverables.
- The i18n code location is not stated: `packages/ui/` and `locales/` are both editable. Decide: `locales/` holds only JSON plus `check-keys`, and the i18next setup, `useLanguage()` hook and formatters live in `packages/ui/src/i18n/`. Write that into the task file so site and admin import from one place.

**M5. AC-7.3 and AC-14.4 contradict the index.json rule.**
Both say "git diff contains only those 30 records". `docs/spec/data-model.md` line 62 says the admin save recomputes `data/index.json` (tag counts change), so the diff also contains `index.json`. Reword both: "the diff of `photos-YYYY.json` files contains only those 30 records (index.json may change only in the derived counts)", and testable as: parsed before/after photo arrays differ exactly in those 30 ids, all other bytes of those files are identical.

## Should fix

**S1. Stale text left by the owner decisions.**
- `docs/spec/risks.md` line 8: "Prebuilt sharp usually lacks HEIC decoding, so an extra tool is needed" should now name `heic-convert` (pure JS, slower, memory use on large HEICs). Line 9 (RAW preview size) is a P2 risk; mark it "(P2)".
- `docs/spec/00-overview.md` line 45 technology list lacks `heic-convert`, `shadcn/ui` and Radix; `exiftool-vendored` is now only needed for tests (AC-2.5) and P2 RAW. Mark it a dev dependency.
- `docs/spec/fr-08-2-original-download.md` line 16 already says P2 for RAW pairs: fine.
- `docs/plan.md` line 64 "5000 thumbnails" for virtual scrolling is consistent with the safety-margin rule; no change.

**S2. S3 settings have no home in the frozen contract.**
`API.md` `Config` has no bucket, region, CloudFront domain or storage class. FR-6 line 7 leaves the storage class open (HANDOFF says "before W5"), but the upload needs a value in W2. Fix in `w2-cli.md`: settings come from environment variables (`.env`, gitignored; `.env.example` committed with placeholders), read in one `packages/cli/src/env.ts`; the storage class default is `STANDARD_IA` as a named constant, changeable later without a contract change. Do not add them to `shared`.

**S3. `w2-cli` AC wording to make them testable.**
- AC-1.1 "50 test photos": fixtures hold about 10 images (`plan.md` line 54). Say the test generates 50 distinct small images with sharp (seeded) into a temp folder.
- AC-1.2 "no resizing": say "the resize function is injected and called 0 times; the S3 mock records 0 write calls".
- AC-1.4 "Killing the program": say "inject a failure after the Nth S3 put (and a second variant using a SIGKILLed child process); the final S3 map, JSON files and ledger equal those of an uninterrupted run".
- Persistence order: the ledger is written last per photo, so JSON and ledger must be committed per photo (or per small chunk), not once at the end of the run. Write that into the Deliverables, otherwise a kill loses everything of the run.
- AC-1.6/2.7: say unsupported files (GIF, video, RAW by extension, case-insensitive) produce no ledger entry at all. Detect RAW by extension, not content: DNG is TIFF-based and sharp would otherwise decode it.
- AC-1.7: "read-only fields" is undefined. Proposed: `--refresh-meta` rewrites `exif`, `geo`, `width`, `height`, `sizes`, `source` and, only when `dateSource != "manual"`, `takenAt`/`year`/`dateSource`; it never touches `title`, `description`, `tags`, `hidden`, `downloadable`, `license`, `geoOverride`, `original`. Add one assertion per field group.
- AC-4.1: "output EXIF object contains only the fields above" mixes the extractor result (takenAt, year, dateSource, camera, lens, geo, width, height) with the stored `exif` object (camera, lens only). Reword: "the extractor result has no keys beyond the 8 listed and no `null`/`undefined` values; the stored `photo.exif` has at most `camera` and `lens`." The "make and model merged, duplicates removed" rule needs an example for a test: make `Canon`, model `Canon EOS R5` gives `Canon EOS R5`.
- AC-4.2: the file-modification-time fallback formats a local time with no offset, so a test depends on the machine's time zone. Say tests set `process.env.TZ` (or `utimes` with a fixed local string) and expect the local wall-clock string.
- AC-4.8: "no external geocoding service is called": test with network access stubbed to throw (`vi.stubGlobal("fetch", …)` and no `http` use), plus the stored record has no keys other than `lat`/`lng`.
- AC-2.6: say it uses the stateful in-memory fake bucket and checks `ContentType` by extension (jpg, png, webp, tif, heic) and `Metadata.md5`; the re-download MD5 compares bucket bytes to the local file.
- AC-6.4 needs a repo-wide history scan; the cli test cannot rely on a full clone in CI (shallow checkout). Either set `fetch-depth: 0` in W0's `ci.yml` (outside this wave) or restrict the automated test to the working tree plus `git log` of what is available and leave "commit history" to w5-verify. Decide which and write it in the task.

**S4. `w2-admin-core` gaps against FR-7 and FR-8.2.**
- GPS confirmation (AC-8.29, 8.33 belong to w3-admin-ui but need server support): add a Deliverable "a batch/single download-switch request returns `withGps` (count of selected photos having `geo` or `geoOverride`) in its preview, and writes only when the request carries `confirmGps: true` if `withGps > 0`", with a test named under AC-7.10 (preview data) or as an unnumbered test.
- Date-taken edit moves the record to the new year file, sets `dateSource: "manual"`, recomputes `year`, keeps `original.key` (cf. AC-6.9), and removes or empties the old year file when it becomes empty. Add as a Deliverable with a test; no AC currently covers FR-7 line 12. Check first whether `photosFileSchema` accepts an empty array (`API.md` does not say).
- Deletion: say the ledger `ignored` entry is appended at save time (not at delete time), so Undo before save stays possible; the entry needs `file`, `bytes`, `key` from the removed record. Also remove the id from `index.json`.
- Read-only fields (FR-7 line 17): the API must reject edits to `id`, `year`, `exif`, `geo`, `width`, `height`, `sizes`, `original`, `uploadedAt`, `source`. Add one test.
- Token delivery ("only the tool's own page can obtain the token", FR-7 line 8) is unspecified. Proposed: the server serves the entry page itself and injects the token into it; `GET /api/*` requires header `X-Admin-Token`; Host must be `127.0.0.1:<port>` or `localhost:<port>`; Origin, when present, must equal the server origin. Write it into the task so W3 builds against it.
- Thumbnails: FR-7 line 9 (read `.cache/thumbs/<id>.webp` first, CDN fallback) needs a server route; no task lists it. Add "`GET /api/thumbs/:id` serves the cache file; 404 when missing (the UI falls back to the CDN)" to Deliverables.
- AC-7.7 (number of kept backups): "latest N copies" has no N and no pruning owner (`API.md` `backupFile`: "pruning left to the caller"). Fix: constant `BACKUP_KEEP = 20` per data file in `core/`, test that after 25 saves exactly 20 `.bak` files remain per file.

**S5. `w2-admin-core` AC wording.**
- AC-7.1: replace "other machines cannot connect" by "the server's bound address is `127.0.0.1` (`server.address()`), and a connection through a non-loopback interface address of the machine is refused".
- AC-7.8: "network disconnected" becomes "with `fetch` and sockets to non-loopback hosts stubbed to throw, the server starts, loads data, edits and saves; no AWS SDK module is imported by `server/` or `core/`".
- AC-7.10 (data layer half): "matches the git diff" requires git in tests. Reword: "the preview lists, per changed photo id, every changed field name with old and new values, and equals the field-level difference between the photo arrays parsed from the files before and after save".
- AC-7.4 data layer half: "tag counts" in the form `n/total` for the selection; define the response shape `{tag, count, total}` in the task.

**S6. `w2-ui-locales` AC wording and scope.**
- AC-12.3: "readable" is vague and a jsdom test cannot render Tailwind. Reword: "tokens are defined as data (`tokens.ts`/CSS variables); a test computes the WCAG contrast ratio of every listed foreground/background pair in both themes: at least 4.5:1 for text and 3:1 for focus rings and borders of controls". List the pairs in the task (text/background, muted text/background, primary button label/primary, destructive label/destructive, link/background, focus ring/background). The "showcase page" is then a visual aid, not the test.
- AC-13.2: define "remembered choice" storage (`localStorage` key `lang`), whether a `?lang=` value is also persisted (propose: yes), and the behaviour of an invalid `lang` (ignored, fall through). "English browser" means `navigator.language` starting with `en`, case-insensitive.
- AC-13.3: page title belongs to the pages of W3. For W2 reword: "switching language re-renders a probe component's text, aria-label and `document.title` set from keys, and sets `document.documentElement.lang`, without reload".
- AC-13.5: also say what happens when a key is missing in both languages (propose: `defaultValue` empty string in production, and a `console.error` in tests), so a key name never appears.
- AC-13.6: give the numeric example: `formatNumber(1234567)` is `1,234,567` in both languages; dates are `2025/11/12` (zh-TW) and `Nov 12, 2025` (en). Requires Node with full ICU (check on the CI Node version).
- AC-13.7: name existing plural keys to test (for example the photo-count key in `gallery.*` is owned by W3, so W2 adds `ui.` or `common.` test keys `common.photoCount_one/_other`), cases 0, 1, 2 in en and any count in zh-TW.
- AC-13.12: reword "rendering with a modified in-memory copy of `locales/en.json` changes the rendered text and no component source file changes". Otherwise the test is circular.
- Lazy loading (FR-13 line 18, "only the current language's file is loaded") has no AC and no deliverable line. Add to Deliverables and test it (the second file is requested only on switching).
- shadcn setup details are open: Tailwind major version (v3 config or v4 CSS-first), `components.json`, alias paths, the `cn` helper (`clsx`, `tailwind-merge`, `class-variance-authority`). Pin them in the task; the choice affects W3 (both apps consume tokens).
- Tag chip (FR-8.1 AC-8.22): the selected state must differ without relying on colour alone (icon, underline or check mark). Add to the chip deliverable so W3 does not need to change `ui`.
- The DOM test environment is "set up by `w2-ui-locales`" per `docs/testing.md`; add "Vitest `jsdom` environment, `@testing-library/react`, `@testing-library/jest-dom` and a shared setup file" to Deliverables, since cli and admin-core run in parallel and must not touch it.

**S7. Lockfile conflicts.**
Three parallel PRs all change `package-lock.json` (allowed by `wave-check` line 32). Add a rule to the wave flow: after merging the first PR, the next branch merges `main` and runs `npm install` to regenerate the lockfile instead of resolving it by hand.

**S8. Reading absent data files.**
`API.md` says `readLedgerFile` tolerates a missing file, but says nothing for `readJsonFile` on a missing `config.json`, `aliases.json` or `photos-YYYY.json` (first upload, empty repo). The cli and admin-core must treat ENOENT as defaults (`configSchema` defaults, `{}` aliases, `[]` photos). State it in both task files; if `readJsonFile` already does this, add a line to `API.md`'s generator notes. This is not a contract change.

## Questions for the owner

**Q1. Showcase page sign-off.** `w2-ui-locales.md` line 31 says "confirm the layout before applying it", and FR-12 line 14 requires template pages to be confirmed first. Who confirms, and when? Proposed: at `/wave-review 2` you review a screenshot of the showcase in light and dark, English and Chinese, and W3 starts only after that. Add the item to the manual checklist of w5-verify or to the W2 close step.

**Q2. Storage class default.** Standard-IA or Glacier Instant Retrieval (FR-6 line 7)? Proposed default `STANDARD_IA` for W2 (see S2); you can change it before W5 with a one-line constant.

**Q3. Backup count N** (FR-7 AC-7.7). Proposed 20 per data file; confirm or change.

**Q4. History scan for AWS keys** (AC-6.4). Is it acceptable that CI scans the working tree only and the full history check is done once by you in w5-verify (S3)? The alternative is `fetch-depth: 0` in CI.

**Q5. The one GIF.** The owner accepted skipping it. Confirm that no ledger entry is written for skipped files (proposed), so the same folder run again lists it again as skipped rather than as a duplicate.

## Owner decisions (2026-12-21)

Decided before this analysis and applied in the same PR: component library shadcn/ui (open question #11); HEIC stays P0, decoded with `heic-convert`; RAW lowered to P2 (AC-2.3 and AC-2.4 deferred, new AC-2.7: RAW is skipped as unsupported); open question #1 answered with the folder scan (2229 files: 2210 JPEG, 18 PNG, 1 GIF; the GIF is skipped); prose figures say about 2000 photos while performance ACs keep 5000 as a safety margin; AC-5.1 accepted as is, judged on typical synthetic data.

On this report:

- B1: applied. FR-6 and `w2-cli.md` now require a lazy ListObjectsV2 MD5 to key fallback when neither `original.key` nor a ledger key exists.
- M1: applied. `w2-admin-core` may edit `packages/admin/test/`, `packages/admin/tsconfig*.json` and the server and core dependencies in `packages/admin/package.json`; `server/` exports `createServer()`; `w3-admin-ui.md` updated to match.
- M2: not applied (owner did not select it). AC-6.1, 6.2 and 6.6 stay with w2-cli as written; the task runner decides how to verify them with mocks or configuration checks.
- M3: applied. AC-2.2 reworded to a committed synthetic fixture, a committed sRGB reference and mean CIE76 ΔE ≤ 5 over 8 sample points; `w2-cli.md` requires reading the HEIC colour profile or stopping to report.
- M4: applied. `w2-ui-locales.md` lists `formatDate`/`formatNumber` (no time zone shift), `useTheme()`, and `packages/ui/src/i18n/` as the i18n code location.
- M5: applied. AC-7.3 and AC-14.4 reworded to compare parsed photo arrays; `index.json` may change only in derived counts.
- S1 to S8 and Q1 to Q5: not applied; kept here as guidance for the task runners and for later decisions.
