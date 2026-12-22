# Wave 4 pre-run analysis

Tasks: `w4-sync` (strong), `w4-deploy-giscus-map` (medium). Open questions #9 and #14 are not blocking (owner decision); #19 is not covered here.

## Owner decisions (2026-12-22)

- All Blocker, Must fix and Should fix proposals below are accepted and applied to the task files and spec in this PR.
- Giscus settings: build-time env variables `VITE_GISCUS_*`; plain script element, no `@giscus/react`.
- Map location: `geoOverride ?? geo`; plain `leaflet`, no `react-leaflet`.
- Deletion confirmation: y/N per batch of at most 100 keys, `--yes` skips, no TTY and no `--yes` means no deletes and a non-zero exit.
- Share preview threshold: at most 60 s extra build time for 2000 photos.
- Dependencies installed: `leaflet` and `@types/leaflet` (dev) in `packages/site`. No `yaml`: the workflow check uses string matching.
- Also corrected: the sync code lives in `packages/cli/src/sync/` (not `packages/cli/sync/`), matching `packages/cli/src/upload/`.
- Open questions #9, #14, #19 do not block this wave.

## Blockers

1. **Giscus settings have no home.** `docs/tasks/w4-deploy-giscus-map.md` (Deliverables, "Giscus with lazy loading...") needs `repo`, `repoId`, `category`, `categoryId`. `packages/shared/API.md` `Config` has no giscus field and `shared` is frozen. Decision needed: build-time env variables (`VITE_GISCUS_REPO`, `VITE_GISCUS_REPO_ID`, `VITE_GISCUS_CATEGORY`, `VITE_GISCUS_CATEGORY_ID`, like `VITE_CDN_BASE_URL` in `packages/site/src/env.ts`), read in `features/comments/`. The runner can proceed with mocked values. The real IDs, the GitHub remote, Discussions and the Giscus app are needed only for w5-verify (AC-11.1, 11.8). Add this to `docs/tasks/HANDOFF.md` "Before you start" for W5.

## Must fix before running

1. **Files outside the editable directories must change.**
   - `/map` route: `packages/site/src/App.tsx` (routes are only `index`, `photo/:id`, `*`) and the header map link (`docs/tasks/w3-site.md` line 34 says W4 adds the link).
   - `sync` command dispatch: `packages/cli/src/index.ts` `main()` only handles `upload`.
   - `docs/tasks/w4-sync.md` allows only "targets of the scripts in root package.json", which is ambiguous.
   - Fix: add to the editable lists `packages/site/src/App.tsx` plus the header file (only the `/map` route and link), and `packages/cli/src/index.ts` (only registering `sync` and `sync-downloads`).
2. **Test locations are unlisted.** Neither task lists `packages/cli/test/`, `packages/site/test/` or `e2e/`. Fix: list the test directories (or state that tests go in `packages/cli/sync/*.test.ts` and `features/*/*.test.tsx`).
3. **Data validation before the build has no implementation owner** (`w4-deploy-giscus-map.md`, "Deployment flow"; AC-9.2). The only editable place is `.github/workflows/`, and no validation script exists (`package.json` scripts have none). Fix: state that the workflow runs an existing check (name it, for example `npm run verify` or a new `node scripts/validate-data.mjs`). If a new script is needed, add `scripts/` to the editable directories and have it use `parseWith` with the `photosYear`/`index`/`config` schemas. Also state how `VITE_BASE_PATH` and `VITE_CDN_BASE_URL` reach the build (GitHub Actions variables). "Live version untouched" holds if deploy is a separate job with `needs: build` and uses `actions/deploy-pages`; name this in the task.
4. **Share preview decision criterion is missing** (`w4-deploy-giscus-map.md`, "first check that build time is acceptable, then decide"). Fix: give a threshold (for example the AC-9.1 10-minute budget: extrapolated build with 2000 photos adds at most 60 s, measured on 200 synthetic photos) and the fallback (record the result in the task file, skip the implementation, list AC-8.12 as skipped in w5-verify). If implemented, it needs the absolute site origin (a new env variable such as `VITE_SITE_URL`) and the CDN URL, must exclude hidden photos (AC-8.5, dist scan) and must emit no `placehold.co` (AC-8.38).
5. **Ambiguous ACs this wave owns** (see "Should fix" for rewordings). The ones that cannot be tested as written: AC-11.3, 11.4, 11.7, AC-8.23 and AC-15.11 (confirmation mechanism).

## Should fix

- **AC-8.23** (`w4-sync`, auto): "network panel" is a Playwright concept, and e2e is not run by CI. Reword: "Rendering the wall, the single photo page and the download slot produces no `src`, `href` or fetch URL containing `originals/`; the only non-derivative URL is the `downloads/` link of a downloadable photo, and it appears only on the single photo page."
- **AC-8.24 / 8.28**: the button needs "format and file size". Define the format as `original.ext` upper-cased (`JPG`) and the size as `original.bytes` in MB with 1 decimal (`7.2 MB`), through `Intl.NumberFormat`. Define the link as `<cdn>/<downloadKey(original.key)>` with the `download` attribute. State where the key comes from (`shared` `downloadKey`, in API.md), so no new contract is needed. Hidden photos are not in the site data, so the test is "a photo with `hidden: true` given directly to the slot renders no button".
- **AC-11.2**: reword to "Giscus is configured with `data-mapping="specific"` and `data-term=<photo.id>`; the same photo rendered from the wall route and from a direct route yields the same term, and two photos yield different terms."
- **AC-11.3**: not observable offline. Reword: "The site never calls the GitHub API; the only Giscus configuration is `strict="1"` with specific mapping, so a discussion is created only by Giscus on first interaction." Real check in w5-verify.
- **AC-11.4**: sign-in is inside the Giscus iframe. Reword: "The embed has reactions enabled, and the slot renders the `photo.comments.loginHint` text (or its replacement key); the site adds no auth code."
- **AC-11.6 / 13.8**: reword to "The script element has `data-lang="zh-TW"` in both site languages; a theme change sends the `setConfig` postMessage with the matching Giscus theme (`light`/`dark`) to the iframe, or reloads with the new `data-theme`."
- **AC-11.7**: "load time unaffected" is untestable. Reword: "Rendering the gallery page adds no `script[src*=giscus]`; the Giscus script is added only after the photo slot mounts and the element is near the viewport (IntersectionObserver mock), and not for the not-found variant."
- **AC-8.30**: reword to "The map component receives the public photos; it renders exactly one marker per photo with `geo` (or `geoOverride`, which one wins is unspecified, see Questions) and none for others; clicking a marker navigates to `/photo/<id>`." Leaflet in jsdom needs `vi.mock("leaflet")` or react-leaflet mocks. The existing `map.empty` key covers the empty state.
- **AC-15.11 / 15.3**: "after the owner confirms" has no mechanism. Define: an interactive y/N prompt batch by batch (state the batch size, for example 100 keys), `--yes` skips the prompt, no TTY without `--yes` means no deletes and exit code non-zero. Test with an injectable `confirm` function.
- **AC-15.6**: without a snapshot, what happens to ignored/deleted photos (no id remains in the JSON, only the ledger)? Define: the full comparison covers `downloads/` against the desired set, plus the ledger `ignored` entries whose original, resized or download keys still exist. State whether the missing-snapshot run can delete (and with confirmation).
- **Deleted photos**: `fr-15-sync.md` derives S3 keys of a deleted photo from the ledger entry `key` (originals) and `derivativeKey(size, id)`. `SyncState` stores only booleans, so the ledger is the only key source. State this in the task so the runner does not need a contract change.
- **Locale prefixes**: `comments.` is a new top-level prefix, but the existing `photo.comments.*` keys (title, loginHint) already exist. State that the runner reuses them and adds `comments.*` only for new strings (for example the Giscus loading and error text). Likewise `map.title` and `map.empty` exist; `download.*` (top level) does not exist (`admin.download.*` is a different prefix), so check `locale-key.mjs` does not confuse the two.
- **Copy details** (`w4-sync`, "Copying and removing in downloads/"): name the S3 calls and headers: `CopyObject` with `MetadataDirective: REPLACE`, `ContentDisposition` (`attachment; filename="<ascii fallback>"; filename*=UTF-8''<RFC 5987>`), `CacheControl: public, max-age=300`, and the original's `ContentType`. Add a test that mocks S3 and asserts exactly these inputs. CopyObject has a 5 GB limit; note that this is acceptable for photos.
- **Configuration checks for AC-6.5/6.7/8.25-8.27** (real-aws, shared with w5-verify): the CORS decision is "no CORS in v1" (`fr-06-s3-cdn.md` line 9). The test should assert that no CORS config exists in `packages/cli/aws/` and the site never uses `fetch` on CDN URLs. Say so, so the runner does not invent CORS settings.
- **AC-15.4 / 15.12**: say how interruption is simulated: a mock S3 client that throws on the Nth command, then a second run against the same mock state.
- **Giscus package**: decide between the `@giscus/react` package and a plain `<script>` element. The plain script is easier to test for AC-11.5/11.7 and needs no dependency (recommended).

## Questions for the owner

1. Giscus: repo name, Discussions category, and who installs the Giscus app (before w5-verify).
2. Map: when a photo has both `geo` and `geoOverride`, which does the map show? (Proposed: `geoOverride ?? geo`, the same as the privacy rule in FR-4.)
3. Build-time threshold for share previews (proposed: at most 60 s extra for 2000 photos).
4. Deletion confirmation batch size (proposed 100 keys) and whether `--yes` is allowed.
5. Is the production deploy done by `actions/deploy-pages` (Pages source "GitHub Actions")? The owner must set this in repository settings.
6. #19 (AWS Budgets threshold) is only needed in w5-verify; no action for this wave. Open questions #9/#14: no contradiction found; the task files say share previews are P1 with a feasibility check, and downloadable defaults to off (`fr-08-2` line "off by default"). The runners can proceed.

## Gaps and orphan deliverables

- No requirement lacks an owner. Giscus lazy loading and "hidden photos and not-found do not load Giscus" (AC-11.5) are covered by the task Done criteria. FR-8 "map link in the header" is an unlisted deliverable (see Must fix 1).
- Spec requirements without a Done criterion in `w4-sync`: "Download traffic monitored with AWS Budgets" (FR-8.2 last bullet) is AWS-side, w5-verify (AC-6.3); the "RAW second download button" is P2, out of scope. State both as out of scope in the task file.
- `w4-deploy-giscus-map` Done criteria list AC-11.2 to 11.7, but the Deliverable "data validation before the build" and "failed build leaves live version" map only to the manual AC-9.1/9.2; add a workflow configuration check (a test that parses `.github/workflows/deploy.yml`: triggers on push to main, validate and build steps come before the deploy step, deploy `needs` build, `permissions` pages/id-token) as the automated part. No AC id exists for it; use AC-9.2 (co-owned, manual in `ac-status.md`) or add a non-AC test.
- Conflicts: none found between the task files, `docs/plan.md` and the spec on technology (Leaflet + OSM, Giscus, Vite, AWS SDK v3 with `aws-sdk-client-mock` all match). `docs/plan.md` section 5 repeats the share preview P1 note.

## Contract (`shared`)

All needed items exist in `packages/shared/API.md`: `syncStateSchema`, `syncStateDocument`, `SYNC_STATE_VERSION`, `downloadKey`, `derivativeKey`, `latestByMd5`, `writeFileAtomic`, `stableStringify`, `Photo.original.{name,bytes,ext,key,mime}`, `Photo.downloadable`, `Photo.hidden`, `LedgerEntry.status`. No contract change is required. Not available in `shared`: a `contentDisposition` helper (build it locally in `packages/cli/sync/`) and a giscus config (use env variables, Blocker 1).

## Dependencies to install

- `leaflet` -> `packages/site` (not in `package.json`)
- `@types/leaflet` -> `packages/site` (dev)
- `react-leaflet` -> `packages/site` (optional; plain Leaflet in an effect is also fine, and mocks more easily)
- `@giscus/react` -> `packages/site` (optional; the plain script is recommended, see Should fix)
- `yaml` or similar -> root devDependency, only if the workflow configuration check parses YAML (otherwise use string matching)
- Already present: `@aws-sdk/client-s3` and `aws-sdk-client-mock` in `packages/cli`; `vitest`, `jsdom`, `@testing-library/*` in `packages/site`. `@aws-sdk/lib-storage` is not needed (copy only).
