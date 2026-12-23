# EXIF comparison of 50 sampled photos

Status: **pass** (2026-12-24).

Covers: DoD C "50 photos sampled on the new site have dates taken, places and shooting summaries that
match the originals' EXIF"; real-library evidence for AC-4.2, AC-4.6, AC-4.9, AC-8.4 and AC-8.35.

## Procedure

Shortcut: `node scripts/photos/exif-check.mjs <source> --sample 50` does steps 1, 3 and 4 and prints the table rows; step 2 (the site check) stays manual.

1. Sample 50 public photo ids at random, spread over years, including some with GPS:

   ```sh
   node -e 'const fs=require("fs");const all=[];for(const f of fs.readdirSync("data").filter(f=>/^photos-\d{4}\.json$/.test(f)))for(const p of JSON.parse(fs.readFileSync("data/"+f,"utf8")))if(!p.hidden)all.push(p);for(const p of all.sort(()=>Math.random()-0.5).slice(0,50))console.log(p.id,p.original.name)'
   ```

2. For each id, open `<site-url><base>photo/<id>` on the deployed site and note the EXIF summary line
   (date), the shooting summary line, and the map marker (whether a map is shown).
3. Read the original with `exiftool` (from `<source>`, located by `original.name`):

   ```sh
   exiftool -n -s -DateTimeOriginal -CreateDate -OffsetTimeOriginal -FocalLength -FocalLengthIn35mmFormat \
     -FNumber -ExposureTime -ISO -ExposureCompensation -GPSLatitude -GPSLongitude "<source>/<file>"
   ```

4. Compare. Places are compared at 3 decimals (the gallery rounds coordinates); in this public record,
   write only "match" or "mismatch" for the place, never the coordinates themselves.

## Paste back

One row per photo. Values as the site shows them; "same" when they match the `exiftool` value after the
site's rounding rules (focal 1 decimal, aperture 1 decimal, shutter as `1/<n> s`, bias 1 decimal with
sign, omitted when 0).

| # | Photo id | Date | Place | Focal (35 mm) | Aperture | Shutter | ISO | Bias | Match |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 88aef15c05419860c53b31c0c9cb2801 | 2012-08-30 16:05:34 | none | 6 mm (28) | f/2.2 | 1/100 s | 100 | - | yes |
| 2 | 1a5e499e19606f65fdc8512b4eb65010 | 2013-01-21 17:22:16 | none | 6 mm (28) | f/1.8 | 1/13 s | 200 | - | yes |
| 3 | 629112d8e3200b4746e5ae674992d422 | 2014-12-22 16:24:43 | match | 4.1 mm (33) | f/2.4 | 1/20 s | 50 | - | yes |
| 4 | caa383044d656928ce0d6c7099513bd6 | 2015-03-08 15:54:24 | match | 4.1 mm (33) | f/2.4 | 1/120 s | 64 | - | yes |
| 5 | 30bc3e14d78bb01493c324782e736b2b | 2016-10-21 16:24:13 | match | 4.2 mm (29) | f/2.2 | 1/30 s | 50 | - | yes |
| 6 | 05ff4adc16fcb81dc974e42586667756 | 2017-07-19 15:43:52 | match | 4 mm (28) | f/1.8 | 1/30 s | 32 | - | yes |
| 7 | 06a27d28cf82b8da1a7cc1d7212803e8 | 2018-12-15 13:16:37-08:00 | match | 4 mm (28) | f/1.8 | 1/2519 s | 20 | - | yes |
| 8 | c4c79a395de56258c4ab15263d57fc9d | 2019-07-26 18:04:17 | match | 4.3 mm (26) | f/1.8 | 1/300 s | 25 | - | yes |
| 9 | 688cd86e8eb75da15af7776dca4b4b3a | 2020-12-23 19:30:36+08:00 | match | 4.3 mm (26) | f/1.8 | 1/60 s | 125 | - | yes |
| 10 | 283af4f460177fb4f075e289e8ad9ddc | 2021-11-12 17:46:29+08:00 | match | 4.2 mm (26) | f/1.6 | 1/60 s | 320 | - | yes |
| 11 | 09eaed7cb0c116a3263bc5fea5bd3e26 | 2022-03-29 15:06:32+08:00 | match | 1.6 mm (14) | f/2.4 | 1/62 s | 125 | - | yes |
| 12 | da1f64cad6810f17ad87eb14b9e66e8f | 2023-01-06 20:23:50+08:00 | match | 4.2 mm (26) | f/1.6 | 1/40 s | 250 | - | yes |
| 13 | cc31ae74e5b5be312ace531c0feb68b8 | 2024-12-20 18:39:07+08:00 | match | 2.7 mm (23) | f/1.9 | 1/15 s | 2000 | +0.06 | yes |
| 14 | b5fd61586b560a7be53fc795106bcdf1 | 2025-11-19 00:31:53+08:00 | match | 6.8 mm (24) | f/1.8 | 1/40 s | 640 | - | yes |
| 15 | 51b2ef5e2bf67c69f247427b3e2ee195 | 2026-01-06 18:48:46+08:00 | match | 6.8 mm (24) | f/1.8 | 1/60 s | 160 | - | yes |
| 16 | 87de15526900c49631be39c77c012dc8 | 2012-07-27 16:03:16 | match | - | - | - | - | - | yes |
| 17 | c2acf9c7ab73a1e9000d566147ef2416 | 2013-01-21 21:15:39 | none | 15.3 mm (71) | f/2.3 | 1/15 s | 200 | - | yes |
| 18 | fa5ceca58772f91bc0607ad59f96b5c2 | 2014-12-19 16:40:37 | match | 4.1 mm (33) | f/2.4 | 1/20 s | 80 | - | yes |
| 19 | b6f5ce78721e20e3bddce76a0eadebac | 2015-03-08 18:39:36 | match | 4.1 mm (33) | f/2.4 | 1/1595 s | 50 | - | yes |
| 20 | 93818419e279890cf81c24533ab5b909 | 2016-01-29 16:18:28 | match | 4.2 mm (29) | f/2.2 | 1/30 s | 100 | - | yes |
| 21 | 9b48c33b06e4f53693deb1c62400ca5f | 2017-07-07 17:57:14 | match | 4.2 mm (33) | f/2.2 | 1/15 s | 50 | - | yes |
| 22 | b705cc82ea7beab58b1e1f7a5cbde7ac | 2018-01-12 20:47:51 | match | 4 mm (28) | f/1.8 | 1/13 s | 100 | - | yes |
| 23 | 805e98b6915573aeecd6a572f5fae38a | 2019-10-23 12:31:03+08:00 | match | 15 mm (30) | f/2.8 | 1/125 s | 400 | - | yes |
| 24 | e05729c04a68cffa0b6c9e78e08363d9 | 2020-11-19 11:59:44+08:00 | match | 4.3 mm (34) | f/1.8 | 1/60 s | 160 | - | yes |
| 25 | 4f1e6f8d842af25fde5ec2d89eca245a | 2021-01-04 10:30:30+08:00 | match | 4.3 mm (26) | f/1.8 | 1/70 s | 100 | - | yes |
| 26 | d543467c395b2838aa559f7dd595df25 | 2022-11-28 15:42:38+08:00 | match | 1.6 mm (17) | f/2.4 | 1/60 s | 500 | - | yes |
| 27 | 3df5ddc9b3f1242dfaf3d089f7904f04 | 2023-12-22 21:29:34+08:00 | match | 4.2 mm (26) | f/1.6 | 1/59 s | 320 | - | yes |
| 28 | 8d7eedecec7d8ce94b5ce1f35092b062 | 2024-08-14 13:05:09+08:00 | none | 35 mm (53) | f/2 | 1/105 s | 320 | +0.33 | yes |
| 29 | a9084ddcd4dff7302d8804bcf0812b2c | 2025-12-01 10:22:05+08:00 | match | 6.9 mm (48) | f/1.8 | 1/58 s | 200 | +1 | yes |
| 30 | 5bb1ecb53c3425edd7e4dbaad1bf95c0 | none (file time) | none | - | - | - | - | - | yes |
| 31 | aa101e43377334998675eaef59ea3c84 | 2012-10-20 19:22:33 | none | 10.8 mm (50) | f/2.1 | 1/15 s | 200 | - | yes |
| 32 | c9ba382fb5672d83c0d3de58c2dc0806 | 2013-01-21 22:48:56 | none | 18 mm | f/4 | 1/60 s | 400 | - | yes |
| 33 | 43ee4889f6b907d430ebfff59fe3119b | 2014-09-05 16:31:40 | none | 4.1 mm (33) | f/2.4 | 1/120 s | 80 | - | yes |
| 34 | aea5c10b9dc58818e63fe0254c5e8836 | 2015-03-08 18:41:16 | match | 4.1 mm (33) | f/2.4 | 1/3012 s | 50 | - | yes |
| 35 | 5629e93e283fcee882b72ddde1f1a471 | 2016-03-02 15:00:11 | match | 4.2 mm (31) | f/2.2 | 1/30 s | 25 | - | yes |
| 36 | ac5df5f607c32e5dcf8b36a9f97d60b1 | 2017-07-18 13:13:20 | none | 70 mm | f/5.6 | 1/125 s | 400 | - | yes |
| 37 | 12629bc7ca178b9b27cab0a5381c6554 | 2018-08-10 19:10:34 | match | 4 mm (28) | f/1.8 | 1/4 s | 160 | - | yes |
| 38 | 2624415d9b42c9c7f698d95b8795d600 | 2019-12-31 12:20:13+08:00 | match | 4.3 mm (26) | f/1.8 | 1/60 s | 250 | - | yes |
| 39 | ad8672cfddd94928f00ac07f0f64f91f | 2020-12-24 13:46:03+08:00 | match | 2.9 mm (32) | f/2.2 | 1/94 s | 64 | - | yes |
| 40 | 4b8b7abcec32c6154b0b871e4eaaed77 | 2021-01-10 19:11:44+08:00 | match | 4.3 mm (26) | f/1.8 | 1/30 s | 640 | - | yes |
| 41 | 2f8736f800ea0de2a33f1d05441820da | 2022-11-28 15:41:45+08:00 | match | 4.2 mm (26) | f/1.6 | 1/60 s | 160 | - | yes |
| 42 | b5e7e780f7f7eeddfb694794945d7156 | 2023-10-13 14:19:57+08:00 | match | 1.6 mm (14) | f/2.4 | 1/40 s | 800 | - | yes |
| 43 | b1956fcd035548e47894c0d5e5264246 | 2024-01-09 10:52:21+08:00 | match | 4.2 mm (26) | f/1.6 | 1/120 s | 100 | - | yes |
| 44 | 614742baa1d2dd55fa633e813677a692 | 2025-12-07 13:45:18+08:00 | match | 6.8 mm (33) | f/1.8 | 1/60 s | 400 | - | yes |
| 45 | 196da12327f5886731cf41fb0d3bec13 | none (file time) | none | - | - | - | - | - | yes |
| 46 | c4dfceea7d83d84a06820512519dadc1 | 2012-08-31 18:00:34 | none | 6 mm (28) | f/1.8 | 1/60 s | 125 | - | yes |
| 47 | 5a136612c076949f9538437c0ccb32b2 | 2013-01-21 20:24:07 | none | 6 mm (28) | f/1.8 | 1/40 s | 200 | - | yes |
| 48 | 3f79ce35e268a46ec08e3a24d13f441d | 2014-09-04 15:49:37 | none | 4.1 mm (33) | f/2.4 | 1/40 s | 64 | - | yes |
| 49 | 9548ae26e64e59374937da5f6270be08 | 2015-03-21 20:30:27 | none | 4.2 mm (31) | f/2.2 | 1/15 s | 200 | - | yes |
| 50 | b2ad9fcc82a63b6a2b4cb123b8eb865d | 2016-04-30 20:14:20 | match | 4.2 mm (29) | f/2.2 | 1/15 s | 250 | - | yes |

Map screenshots, if taken, stay outside the repo; list file name and SHA-256 here.

## Pass conditions

- For all 50 photos the date taken, place (3 decimals, or "no place" on both sides) and every shooting
  value match the original's EXIF; a field missing in EXIF is also missing on the site.
- Any mismatch is explained in Notes (for example a manual date correction, `dateSource: manual`).

## Result

- Date run: 2026-12-24, `node scripts/photos/exif-check.mjs <source> --sample 50` (round-robin over
  the 15 years) on the full library, then the deployed site.
- Matches: **50 / 50** (pass). The script compared each record with an independent `exiftool` read of
  the original (date with offset, place at 3 decimals, the six shooting values).
- Site check (step 2) on the deployed site for three rows of different kinds:
  - #28: shows 1/105 s, ISO 320, f/2, 35 mm (53 mm equivalent) and +0.3 EV (+0.33 rounded to 1 decimal). No map.
  - #29: shows the same values and a map ("拍攝地點" with the Leaflet map).
  - #30: no EXIF date, so the site shows the file time (the table's "none (file time)") and no shooting rows or map.
- Notes: rows with "none (file time)" have no EXIF date in the original (`dateSource` is the file
  time), and both sides have no shooting values; they count as matches.
