# FR-16 View count per photo (P1)

> Priority: P1 · Milestone: M5 · Depends on: FR-8, FR-9 · Main directories: counter, site

**Requirements**

- Every single photo page shows how many people have seen that photo (owner request of 2026-12-26). Each photo has its own count; there is no total for the gallery and no count on the wall.
- A person is a browser: each browser counts once per photo, however often it opens the photo (owner decision of 2026-12-26). The number is therefore an approximation: another device, a private window or cleared browser data counts again, and Safari clears the mark after seven days without a visit.
- A photo counts once it has been shown for one second in a visible tab, so photos passed quickly with the previous and next buttons do not count.
- The count comes from a small service, an AWS Lambda function with a DynamoDB table, in the package `packages/counter`. It replaced the Cloudflare Worker with a D1 database of wave 4.97 (owner decision of 2026-12-26), in the AWS account that already holds the photos; the counts are carried over once, before the site changes to the new address. The site stays static and holds no gallery data in the service; without the service everything else on the site works.
- New photos need no setup (owner request of 2026-12-26): the upload, sync and deploy steps do not change. The first count of a photo without a record makes the service read the published `data/index.json`; when `photoYears` lists the id, the record is created with the count 1. Existing photos get their record the same way, with no import. Hidden photos are not in that file, so they never get one.
- The photo id is the MD5 of the original, so a new title, tag, date or year keeps the count.
- The service stores only photo ids and counts: no IP address, no cookie, no visitor id. The rate limit keeps addresses in the memory of the running function for one minute at most.
- The count stands on a line of its own under the photo's title (owner decision of 2026-12-26), an eye icon and 「1,284 人看過」 / "Seen by 1,284 people", in the muted text style of the page. Space for the line is kept while the number loads, so nothing moves when it arrives.
- The counts are not in git; the owner exports the DynamoDB table regularly, together with the comment backup.

**Service contract**

| Request | Answer |
| --- | --- |
| `POST /<photo id>` | Adds one, creating the record when needed; `200 {"people": <n>}` |
| `GET /<photo id>` | `200 {"people": <n>}`, `0` for a photo without a record; writes nothing |

`<photo id>` is 32 lower-case hexadecimal digits. Requests have no body and no custom header, so browsers send no preflight. Every answer to the site's origin has `Access-Control-Allow-Origin` with that origin and `Cache-Control: no-store`. The site reads the service's address from the build variable `VITE_COUNTER_URL` (no trailing slash); unset, the site shows no count and sends no request, as in local previews and tests.

**Limits**

- The checks on origin, id and request rate stop casual repeats, not someone who sets out to raise a number.
- GitHub Pages caches `index.json` for 10 minutes, so the first counts of a photo published a moment ago can be refused; the browser is then not marked and counts on its next visit.
- The rate limit is 300 counts a minute from one address, counted by each running copy of the function by itself. Lambda starts more copies under load, so an address can then get through more; at most 5 copies run at once (a new AWS account has a small quota of its own instead).
- AWS has no daily stop as Cloudflare's free plan has: use beyond the free allowance is billed. The number of copies and the table's maximum of 20 reads and 20 writes a second bound what a flood of requests can cost, and the budget alert of `nfr.md` reports it. Over these limits the site shows no count.

**Acceptance criteria**

- AC-16.1: `POST /<id>` of a photo with a record adds exactly one and answers the new count; 20 requests sent together for one id raise it by exactly 20, both when the record exists and when it does not (tests run the function's handler with the DynamoDB client replaced by an in-memory one and `fetch` mocked).
- AC-16.2: Automatic setup: `POST` of an id without a record requests the configured `index.json`; when `photoYears` has the id, the record is created and the answer is `{"people":1}`; when it has not, the answer is 404 and no record is created; when the file cannot be read, the answer is 503 and no record is created. An id added to `index.json` afterwards is counted on its next `POST` with no other step. A `POST` of an id with a record does not request `index.json`.
- AC-16.3: The service answers 403 to a request whose `Origin` is missing or is not the configured site origin, 400 to an id that is not 32 lower-case hexadecimal digits, 405 to methods other than `GET` and `POST`, and 429 to a `POST` from an address that has sent 300 in the current minute; none of these changes the database.
- AC-16.4: `GET /<id>` answers the current count, `0` for an id without a record, and changes nothing in the database.
- AC-16.5: The records of the one table have exactly two attributes, the photo id and the count, and after counting requests that come with a source address and `X-Forwarded-For`, `User-Agent` and `Cookie` headers no stored value contains any of them.
- AC-16.6: On a photo page shown for one second in a visible tab, a browser without the mark `gallery.seen.<id>` in localStorage sends exactly one `POST` for that photo and sets the mark only after a 200 answer; a browser with the mark sends exactly one `GET` and no `POST`. A photo left within one second causes no request, time in a hidden tab does not count towards the second, and an answer that arrives after moving to another photo never shows on that photo. With localStorage unavailable the page still works.
- AC-16.7: The count shows under the photo's `h1` as `photo.views` with the number through `formatNumber` (「1,284 人看過」 in zh-TW; "Seen by 1,284 people" and "Seen by 1 person" in en), with an `aria-hidden` eye icon. With `VITE_COUNTER_URL` unset there is no count, no reserved line and no request; after a failed request, an answer other than 200 or an answer that is not the contract's, the line stays empty with no error message and the rest of the page is unchanged.
- AC-16.8: At 375, 768 and 1280 px, in zh-TW and en, the count stands on one line between the title and what follows it, the page has no horizontal scroll, and the elements after the line have the same position before and after the number arrives (Playwright spec in `e2e/site/`, with the service mocked by `page.route`).
- AC-16.9: On the deployed site a photo opened for the first time shows its count, a reload does not raise it, a second browser raises it by one, and a newly uploaded and published photo starts counting with no setup step.
- AC-16.10: The wall and the not-found page (an unknown id or a hidden photo) send no request to the service, and the photo page's own requests to it start only after the main image has loaded or failed.
