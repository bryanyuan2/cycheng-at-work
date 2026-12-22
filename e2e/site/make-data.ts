// Writes the synthetic data set the site e2e specs build against: 5000 public photos over
// ten years plus a few hidden ones. Run by the webServer entry of playwright.config.ts.
import { rmSync } from "node:fs";
import { resolve } from "node:path";
import { makePhoto, photoId, syntheticPhotos, writeDataDir } from "../../packages/site/test/fixtures.ts";

const out = resolve(process.argv[2] ?? "e2e/site/.data");
rmSync(out, { recursive: true, force: true });
const years = [2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024];
const photos = [
  ...syntheticPhotos(5000, 7, years),
  makePhoto({ id: photoId("hidden-1"), takenAt: "2024-03-03T10:00:00+08:00", hidden: true, tags: ["cat"] }),
];
await writeDataDir(out, photos, { creatorName: "E2E Author", featuredLimit: 8 });
console.log(`wrote ${photos.length} photos to ${out}`);
