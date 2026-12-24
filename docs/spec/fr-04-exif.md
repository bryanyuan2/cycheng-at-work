# FR-4 EXIF extraction (P0)

> Priority: P0 · Milestone: M1 · Depends on: FR-5 · Main directory: cli

**Principle**: keep only fields people look at while browsing or use for filtering. The originals in S3 keep their full EXIF, so fields can be extracted again later.

**Kept fields**

| Field | Use |
| --- | --- |
| takenAt | Date and time taken; sorting, timeline, year filter |
| year | Derived from takenAt; filtering and per-year files; omitted when dateSource is file (W4.91) |
| dateSource | Where the time came from: exif, file, manual |
| camera | Display (make and model merged, duplicates removed) |
| lens | Display and filtering |
| focalLength | Display: focal length in mm (EXIF FocalLength, 0x920A), rounded to 1 decimal |
| focalLength35 | Display: 35 mm equivalent focal length in mm (EXIF FocalLengthIn35mmFilm, 0xA405), integer |
| fNumber | Display: aperture (EXIF FNumber, 0x829D), rounded to 1 decimal |
| exposureTime | Display: shutter speed in seconds (EXIF ExposureTime, 0x829A), as read |
| iso | Display: ISO sensitivity (EXIF PhotographicSensitivity, 0x8827), integer |
| exposureBias | Display: exposure compensation in EV (EXIF ExposureBiasValue, 0x9204), rounded to 2 decimals |
| geo | Map and place filtering |
| width, height | Actual pixel size after rotation, for layout placeholders |

**Not kept**: exposure program, flash, metering mode, white balance, body and lens serial numbers, owner and copyright strings, software version, color space, white balance, metering, flash, Maker Notes, embedded thumbnails, Orientation.

**Acceptance criteria**

- AC-4.1: The output EXIF object contains only the fields above; missing fields are omitted, never written as null.
- AC-4.2: The date taken is read in the order DateTimeOriginal, CreateDate, file modification time, and dateSource is recorded correctly.
- AC-4.3: A photo with a time zone offset keeps the full offset; one without stores local time, with no time zone added.
- AC-4.4: year is the year in local time. Test case: the year of 2024-12-31T23:30:00-05:00 must be 2024.
- AC-4.5: width and height are the actual size after rotation in the resizing pipeline.
- AC-4.6: GPS coordinates are rounded to 3 decimal places.
- AC-4.7: When EXIF is corrupt or missing, the photo is still processed and does not fail because of it.
- AC-4.8: A photo with GPS records only the reduced coordinates (lat, lng); no external geocoding service is called, and no country or city fields are produced.
- AC-4.9: For a fixture whose EXIF holds FocalLength 35, FocalLengthIn35mmFilm 52, FNumber 2.8, ExposureTime 1/250, ISO 400 and ExposureBiasValue +2/3, the output EXIF object has `focalLength: 35`, `focalLength35: 52`, `fNumber: 2.8`, `exposureTime: 0.004`, `iso: 400` and `exposureBias: 0.67`; for a fixture without these tags none of the six fields is present.
- AC-4.10: A shooting value that is not finite, that is ≤ 0 after rounding (any field but exposureBias) or that comes from a rational with a zero denominator is omitted, never written; a rational with a negative denominator is evaluated as numerator / denominator; ISO and FocalLengthIn35mmFilm use the first SHORT when the count is above 1, and an ISO of 65535 is kept as read; an exposureBias of exactly 0 is kept. `--refresh-meta` fills the six fields for photos uploaded before they existed and changes no manually edited field (see AC-1.7).
- AC-4.11: A photo whose EXIF has neither DateTimeOriginal nor CreateDate is recorded with `dateSource: "file"`, `takenAt` from the file's modification time and no `year`, and is written to `data/photos-unknown.json`, not to a year file; a photo with an EXIF date gets its `year` and year file as before. Both cases in one upload run over fixtures (W4.91).
