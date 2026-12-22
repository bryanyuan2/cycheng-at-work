# Risks and assumptions

| Risk or assumption | Description and mitigation |
| --- | --- |
| Public repo exposes data | Free GitHub Pages needs a public repo, so anyone can read the gallery JSON. Mitigation: GPS reduced to 3 decimal places (about 100 m); photos that truly must stay private do not go into this system. "Hidden" only guarantees that the site does not show a photo; it is not access control. A hidden photo's resized images can still be fetched by anyone who knows its MD5. |
| Resized image links are public | Anyone with a link can open it. v1 accepts this; signed URLs can come later. |
| Limits of MD5 deduplication | Only byte-identical files are detected; a re-exported or re-graded copy of the same photo counts as a new photo. |
| HEIC decoding | Prebuilt sharp usually lacks HEIC decoding, so an extra tool is needed; the first bulk upload is slower. |
| RAW preview size | Some cameras embed a small preview, possibly under 2048 px; large is then output at the preview's own size, never upscaled. |
| JSON corruption | Reduced by atomic writes, automatic backups, zod validation and git. |
| Unexpected costs | Controlled with Budgets alerts and CloudFront caching. |
| Assumptions | The owner can work with Node.js and an AWS account; volume stays at tens of photos a month; the GitHub repo is public; v1 does not handle video (confirmed by the owner). |
| Downloadable originals | Public copies of originals keep full EXIF (including GPS) and may be downloaded heavily, causing traffic costs. Mitigation: on by default since W4.1 (owner decision 2026-12-22, accepting that the precise GPS of photos with GPS becomes public); turned off per photo or per batch; a warning when GPS is present and a photo is turned on; traffic monitored with Budgets; the originals themselves stay in the private path. |
| Creative Commons licenses cannot be revoked | Once a photo has been published under CC BY-NC-SA and downloaded or shared, a later license change does not apply retroactively. Mitigation: confirm the default license before the first upload; set photos that must not be licensed to arr, or hide them. |
