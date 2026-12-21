# FR-2 File format handling (P0)

> Priority: P0 · Milestone: M1 · Depends on: FR-5 · Main directory: cli

**Principle**: originals are always uploaded unchanged; display images are always converted to WebP.

| Type | How resized images are made |
| --- | --- |
| JPEG, PNG, WebP, TIFF | sharp directly |
| HEIC, HEIF | Decode with heic-convert or a system tool first, then sharp |
| RAW (CR2, CR3, NEF, ARW, RAF, ORF, RW2, DNG) | Extract the embedded JPEG preview with exiftool, then resize |
| Video | Not supported (including GIF); warn and skip |

**Requirements**

- Three sizes by default: thumb (320 px), medium (1024 px), large (2048 px), on the long edge. When the original's long edge is smaller than a target, the file for that size is still produced, but not upscaled: it keeps the original's pixel size.
- Resized images apply the EXIF orientation, are converted to sRGB, and keep no metadata.
- A RAW and a JPEG with the same file name are one photo; resized images come from the JPEG, and the other file is recorded as companion.

**Acceptance criteria**

- AC-2.1: Each supported format has at least one test file, and each produces all three sizes with the right orientation; when the original is smaller than a target, all three files are still produced, and none is larger in pixels than the original.
- AC-2.2: For a HEIC shot on iPhone (Display P3), the resized image differs from a reference made by a standard sRGB conversion by an average ΔE of at most 5.
- AC-2.3: A RAW with no usable preview is marked failed; no empty or broken image is produced.
- AC-2.4: A RAW plus JPEG pair appears only once in the gallery, and both originals are uploaded.
- AC-2.5: Checked with exiftool, the resized images of all three sizes contain no GPS and no other EXIF fields.
- AC-2.6: Originals in S3 have the right Content-Type, and a re-downloaded original has the same MD5 as the local file.
