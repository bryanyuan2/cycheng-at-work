// Writes the synthetic data set the site e2e specs build against: 5000 public photos over
// ten years, a few without an EXIF date, plus a few hidden ones. Run by the webServer entry of playwright.config.ts.
import { mkdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { addDays, dailyViewsDocument, viewCountsDocument } from "@gallery/shared";
import { writeJsonFile } from "@gallery/shared/node";
import { makePhoto, photoId, syntheticPhotos, writeDataDir } from "../../packages/site/test/fixtures.ts";

const out = resolve(process.argv[2] ?? "e2e/site/.data");
rmSync(out, { recursive: true, force: true });
const years = [2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024];
const photos = [
  ...syntheticPhotos(5000, 7, years),
  // AC-8.48: every EXIF field and a long lens name, for the EXIF table layout spec.
  makePhoto({
    id: photoId("exif-table"),
    takenAt: "2024-03-03T15:04:00+08:00",
    width: 4032,
    height: 3024,
    exif: {
      camera: "Fujifilm X-T5",
      lens: "XF16-55mmF2.8 R LM WR Extra Long Professional Zoom Lens Name With Many Words",
      focalLength: 35,
      focalLength35: 52,
      fNumber: 2.8,
      exposureTime: 0.004,
      iso: 400,
      exposureBias: 0.67,
    },
  }),
  makePhoto({ id: photoId("hidden-1"), takenAt: "2024-03-03T10:00:00+08:00", hidden: true, tags: ["cat"] }),
  // AC-8.54: photos without an EXIF date, so the year row also has its "Unknown year" chip.
  // An early uploadedAt keeps them last in the default "recently added" order.
  ...[1, 2, 3].map((n) =>
    makePhoto({ id: photoId(`undated-${n}`), takenAt: `2024-0${n}-05T09:00:00`, dateSource: "file", uploadedAt: "2025-01-01T00:00:00.000Z" }),
  ),
  // AC-8.59: a busy day, so the photo calendar of the newest year has a day of every level (10+ photos).
  // AC-8.14: their 24 rare tags (extra-01a to extra-12b, one photo each) overflow the tag bar's two lines at every width.
  ...Array.from({ length: 12 }, (_, n) => {
    const nn = String(n + 1).padStart(2, "0");
    return makePhoto({
      id: photoId(`busy-day-${n}`),
      downloadable: true,
      takenAt: `2024-12-20T${String(8 + n).padStart(2, "0")}:00:00+08:00`,
      uploadedAt: "2025-01-01T00:00:00.000Z",
      tags: [`extra-${nn}a`, `extra-${nn}b`],
    });
  }),
];
await writeDataDir(out, photos, { creatorName: "E2E Author", featuredLimit: 8 });

// FR-17: an export of the view counts for the statistics page, 40 days of 60 photos with long numbers.
const THROUGH = "2027-01-30";
const seen = photos.filter((p) => !p.hidden).slice(0, 60);
const days = Array.from({ length: 40 }, (_, i) => addDays(THROUGH, i - 39));
const gain = (day: number, photo: number) => 1 + ((day * 37 + photo * 11) % 23) * (60 - photo);
const daily = Object.fromEntries(days.map((day, d) => [day, Object.fromEntries(seen.map((p, n) => [p.id, gain(d, n)]))]));
const people = Object.fromEntries(seen.map((p, n) => [p.id, days.reduce((sum, _, d) => sum + gain(d, n), 0)]));
const statsDir = join(out, "stats");
mkdirSync(statsDir);
await writeJsonFile(join(statsDir, "counts.json"), { through: THROUGH, people }, viewCountsDocument);
for (const year of ["2026", "2027"]) {
  const inYear = Object.fromEntries(Object.entries(daily).filter(([day]) => day.startsWith(year)));
  await writeJsonFile(join(statsDir, `daily-${year}.json`), inYear, dailyViewsDocument);
}
console.log(`wrote ${photos.length} photos to ${out}`);
