# FR-4 EXIF extraction (P0)

> Priority: P0 · Milestone: M1 · Depends on: FR-5 · Main directory: cli

**Principle**: keep only fields people look at while browsing or use for filtering. The originals in S3 keep their full EXIF, so fields can be extracted again later.

**Kept fields**

| Field | Use |
| --- | --- |
| takenAt | Date and time taken; sorting, timeline, year filter |
| year | Derived from takenAt; filtering and per-year files |
| dateSource | Where the time came from: exif, file, manual |
| camera | Display and filtering (make and model merged, duplicates removed) |
| lens | Display and filtering |
| geo | Map and place filtering |
| width, height | Actual pixel size after rotation, for layout placeholders |

**Not kept**: ISO, aperture, shutter speed, focal length, exposure compensation, body and lens serial numbers, owner and copyright strings, software version, color space, white balance, metering, flash, Maker Notes, embedded thumbnails, Orientation.

**Acceptance criteria**

- AC-4.1: The output EXIF object contains only the fields above; missing fields are omitted, never written as null.
- AC-4.2: The date taken is read in the order DateTimeOriginal, CreateDate, file modification time, and dateSource is recorded correctly.
- AC-4.3: A photo with a time zone offset keeps the full offset; one without stores local time, with no time zone added.
- AC-4.4: year is the year in local time. Test case: the year of 2024-12-31T23:30:00-05:00 must be 2024.
- AC-4.5: width and height are the actual size after rotation in the resizing pipeline.
- AC-4.6: GPS coordinates are rounded to 3 decimal places.
- AC-4.7: When EXIF is corrupt or missing, the photo is still processed and does not fail because of it.
- AC-4.8: A photo with GPS records only the reduced coordinates (lat, lng); no external geocoding service is called, and no country or city fields are produced.
