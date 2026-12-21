# FR-2 File format handling (P0)

> Priority: P0 · Milestone: M1 · Depends on: FR-5 · Main directory: cli

**Principle**: originals are always uploaded unchanged; display images are always converted to WebP.

| Type | How resized images are made |
| --- | --- |
| JPEG, PNG, WebP, TIFF | sharp directly |
| HEIC, HEIF | Decode with `heic-convert` first, then sharp |
| RAW (CR2, CR3, NEF, ARW, RAF, ORF, RW2, DNG) | P2, not in v1: skipped as unsupported (AC-2.7). When added later: extract the embedded JPEG preview with exiftool, then resize |
| Video | Not supported (including GIF); warn and skip |

**Source folder (scan of the owner's photo folder, 2026-12)**: 2229 files, about 5.6 GB, flat (no subfolders): 2210 JPEG, 18 PNG, 1 GIF; no HEIC, no RAW, no RAW plus JPEG pairs. The single GIF is skipped as unsupported (AC-1.6), which the owner accepted. HEIC stays P0 because future photos may come from an iPhone; it is verified with test fixtures only. RAW support is lowered to P2.

**Requirements**

- Three sizes by default: thumb (320 px), medium (1024 px), large (2048 px), on the long edge. When the original's long edge is smaller than a target, the file for that size is still produced, but not upscaled: it keeps the original's pixel size.
- Resized images apply the EXIF orientation, are converted to sRGB, and keep no metadata.
- (P2, with RAW support) A RAW and a JPEG with the same file name are one photo; resized images come from the JPEG, and the other file is recorded as companion.

**Acceptance criteria**

- AC-2.1: Each supported format has at least one test file, and each produces all three sizes with the right orientation; when the original is smaller than a target, all three files are still produced, and none is larger in pixels than the original.
- AC-2.2: For the committed synthetic fixture `tests/fixtures/heic-display-p3.heic` (Display P3 profile, colour patches, no real photo), the large image's colours, converted to Lab, differ from the committed reference `tests/fixtures/heic-display-p3.srgb.png` (made with a standard ICC transform to sRGB) by a mean CIE76 ΔE of at most 5 over 8 colour-patch sample points.
- AC-2.5: Checked with exiftool, the resized images of all three sizes contain no GPS and no other EXIF fields.
- AC-2.6: Originals in S3 have the right Content-Type, and a re-downloaded original has the same MD5 as the local file.
- AC-2.7: A RAW file (any extension in the RAW row above) is listed under "skipped as unsupported" with a warning, is not counted as a failure, and produces no resized image and no ledger entry with status done.

**Deferred to P2 with RAW support** (no owner task until then; the numbers stay reserved)

- (P2) AC-2.3: A RAW with no usable preview is marked failed; no empty or broken image is produced.
- (P2) AC-2.4: A RAW plus JPEG pair appears only once in the gallery, and both originals are uploaded.
