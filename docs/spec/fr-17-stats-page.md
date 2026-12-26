# FR-17 Statistics page (P1)

> Priority: P1 · Milestone: M5 · Depends on: FR-8, FR-9, FR-16 · Main directories: counter, site, `.github/workflows`

**Requirements**

- The site has a public page `/stats` with the most seen photos and the daily trend (owner request and decisions of 2026-12-27).
- The numbers are those of FR-16: a person is a browser, counted once per photo. The daily trend adds up the photos, so one person who sees 10 photos on a day adds 10 to it; the page says so.
- A GitHub Actions workflow exports the counts once a day, at 00:17 in Asia/Taipei, and then deploys the site. The page is therefore up to one day old and shows the last day it covers. The photo page keeps its live count.
- The exported data lives on the branch `stats` of this repository, which holds nothing else and is never merged into `main` (owner decision of 2026-12-27). `main` still changes only through pull requests. The branch is also the backup of the counts.
- The site build joins the exported counts with the photo data into one small file, so the page asks no outside service and loads no year file. Hidden photos are left out of the ranking and of the daily totals.
- New photos need no setup: a photo that people have seen is in the next export.
- Layout (owner decision of 2026-12-27): the trend on top as a line chart, the photos below as a grid with their rank and count, and a switch between the last 7 days, the last 30 days and all time. A photo without a title is named by its date taken. On phones (below 640 px) the page has no trend, only the photos (owner decision of 2026-12-27).
- Every page's header has a link to the page, a bar chart icon with the word 「統計」 / "Stats", between the contact links and the language menu; below 640 px only the icon shows. With the phone menu of W4.96 the link becomes an entry of that menu.

**Files on the branch `stats`**

| File | Content |
| --- | --- |
| `counts.json` | `{ "through": "YYYY-MM-DD", "people": { "<photo id>": <n> } }`, the total of every counted photo and the last day covered |
| `daily-YYYY.json` | `{ "YYYY-MM-DD": { "<photo id>": <gain> } }`, for each day of the year the people each photo gained; photos without a gain are left out |

**Published file** `data/stats.json`

| Field | Content |
| --- | --- |
| `through` | Last day covered |
| `daily` | `{ date, people }` for each of the last 30 days up to `through`, from the first exported day on; a day without an entry has 0 |
| `ranks` | `week`, `month` and `all`: at most 50 `{ id, people }` each, most people first, then by id; photos with 0 are left out |
| `photos` | For each ranked id what the page shows: `title`, `takenAt`, `dateSource`, `sizes` |

**Limits**

- The export of a day covers what was counted since the export before it. When a run is missed, the next one adds the missed gains to its own day; the totals are always right.
- The first export puts everything counted before it on its own day.
- GitHub can start a scheduled run late, and switches schedules off in a public repository after 60 days without activity.
- The export needs a Cloudflare API token with the permission Account, D1, Read. It can read every D1 database of the account and change nothing.

**Acceptance criteria**

- AC-17.1: The export takes the counts and the day before the current day in Asia/Taipei: `counts.json` then holds every count and that day, and `daily-YYYY.json` of the day's year holds the gain of each photo since the previous `counts.json`, without photos that gained nothing; the first export takes the previous counts as 0; a photo missing before is counted from 0; earlier days and other years' files are unchanged.
- AC-17.2: An export whose day is already covered by `counts.json` changes no file. A count that went down (corrected by hand) gives no gain and is taken over as it is; a photo whose record is gone leaves `counts.json` and keeps its past gains.
- AC-17.3: When the Cloudflare API does not answer 200, reports an error or answers something else than photo ids with whole counts of 0 or more, when the database holds fewer than half as many photos as the last export (lost or created again; the branch is its backup), or when a file on the branch is not valid, the export fails, writes no file and prints neither the token nor the account id.
- AC-17.4: The workflow `stats.yml` runs on a schedule at 00:17 Asia/Taipei and by hand, does nothing while the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` are not both set (the account id is a secret too, since the logs of a public repository show variables), gives their values only to the export step, pushes only to the branch `stats`, and then runs the deploy workflow on the newest `main`; `contents: write` is given to the export job alone. The deploy workflow takes the branch `stats` into the build when it exists and builds without it when it does not.
- AC-17.5: The site build writes `data/stats.json` as described above from a valid export: windows of 7 and 30 days up to `through`, ties by id, at most 50, no hidden or unknown photo in `ranks`, `photos` or the sums of `daily`. Without an export there is no `stats.json` and the build passes; with an invalid export the build fails.
- AC-17.6: `/stats` shows the heading `stats.title`, the last day covered, and the photos of the chosen period in order, each with its rank, its title or else its date taken (`common.dateUnknown` for an undated one), its count through `formatNumber`, and a link to its photo page. The period is chosen with three buttons (`aria-pressed`), 7 days first, and is kept in the URL as `range=30` or `range=all`, so it survives a reload and coming back from a photo.
- AC-17.7: The trend is a line chart of `daily` with a zero baseline and round axis values. Pointing at a day, or moving with the arrow keys when the chart has the focus, shows that day's date and number; a table with the same values is there for screen readers. One single day shows as a point. Below 640 px the trend section, its heading and its table are not rendered.
- AC-17.8: Without `stats.json` (404) the page says `stats.notReady`; after another failure, an invalid file or when the page's code cannot be loaded it shows the site's load error. A period without any photo says `stats.empty`. None of these breaks the header.
- AC-17.9: The header has the link `site.stats` to `/stats` on the wall, the photo page and the statistics page, in zh-TW and en, with `aria-current="page"` on the statistics page.
- AC-17.10: At 375, 768 and 1280 px, in zh-TW and en, the statistics page has no horizontal scroll, at 768 and 1280 px the chart's axis labels lie inside it, at 375 px there is no chart, and the grid has 2, 3 and 5 columns (Playwright spec in `e2e/site/`).
- AC-17.11: The page's code is in a chunk of its own, not in the main script, and the wall and the photo page do not request `stats.json`.
- AC-17.12: On GitHub, after the owner has set the token and the account id, a run by hand creates the branch `stats` and deploys the site, `/stats` then shows the counts of the photo pages, and the scheduled run adds the next day.
