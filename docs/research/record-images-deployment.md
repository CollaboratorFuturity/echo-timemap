# Record Photos -- Deployment

**Status:** Built and verified on the local Docker stack (backend 2026-11-23, interface 2026-11-24); not yet on medusa. The details panel shows the photos in a gallery (`frontend/src/features/timemap/Gallery.tsx`): they crossfade with a slow zoom and advance every 4.6 s, with previous, next and pause; the browser picks the 330 px or 960 px file; author, license and a link to the Commons page are on every photo. The first photo of a journey stop is also its label on the map.
**Design:** [guided-discovery-analysis.md](./guided-discovery-analysis.md) section 5.

## What it does

Each UNESCO record gets up to 4 photos from Wikimedia Commons, with author and license. The photo list is part of the seed data; the files are copied to this server once, so a visitor's browser never contacts Wikimedia.

## Components

| Part | File |
|------|------|
| Model | `backend/app/models/timemap.py` (`RecordImage`) |
| Migration | `backend/alembic/versions/7c2e9a41b6d5_record_images.py` |
| Photo list (seed) | `backend/app/seed_data/images.json` |
| Lookup script | `backend/scripts/fetch_images.py` |
| Rules, downloader, API shape | `backend/app/services/images.py` |
| Seeder | `backend/app/services/seed.py` (`seed_images`) |
| Endpoint | `backend/app/routers/timemap.py` (`GET /api/v1/records/{id}/images`) |
| Response schema | `backend/app/schemas/timemap.py` (`ImageOut`) |
| Tests | `backend/tests/test_images.py` |
| Setting | `IMAGES_USER_AGENT` in `backend/app/core/config.py` |

## How a photo is chosen

No matching by name is involved.

1. A record's `unesco_url` ends in its World Heritage ID (`.../list/785`).
2. Wikidata stores the same ID as property `P757`. The item's lead image (`P18`) comes first (`source` = `wikidata_p18`).
3. Then the photos used in the item's Wikipedia articles, English first, then German, French, Spanish, Italian, going on to the next language while there are fewer than 10 candidates (`source` = `wikipedia_article`).
4. Wikimedia Commons supplies author, license and size.

When the site itself has no Wikidata item, the items of its component parts are used (IDs such as `1363-090`).

**Second try.** A record that gets no photo from the steps above is tried again, in this order:

5. The lead images of the site's component items (`source` = `wikidata_part`).
6. The files in the Commons category that the item or its components name with property `P373`, in the category's own order (`commons_category`).
7. A Wikidata item chosen by hand for that World Heritage ID: its lead image, articles and category (`wikidata_related`).

**Choices made by hand** are in `backend/scripts/image_items.json`, each with its reason:

- `items`: World Heritage ID to Wikidata item, for four sites whose own item has nothing usable or does not exist (Banská Štiavnica, Visby, Eisinga Planetarium, Via Appia).
- `skip`: file titles, or their beginnings, that are not photos of the place (a plaque, an old map, a ship's deck). Applied to every route.

**Rules** (`choose` in `app/services/images.py`): JPEG; file name without map, flag, logo, plan, diagram and similar; original at least 960 px wide; width / height between 0.6 and 2.6; a license; at most 4 per record, in the order found.

**Sizes:** 960 px and 330 px. Wikimedia serves thumbnails only at fixed widths; both are on its list.

## Steps

### Rebuild the photo list (only when records change)

1. **Dev machine, terminal, project root:** `docker run --rm -v "$PWD/backend:/app" -w /app echo-timemap-backend python scripts/fetch_images.py`
   Writes `backend/app/seed_data/images.json`. Queries Wikidata, Wikipedia and Commons; downloads nothing; does not touch the database. Took a few minutes on 2026-11-23 with no rate-limit retries. A request that keeps failing stops the run.
2. Commit the changed `images.json`.

### Load the photo list

Nothing to run. On startup the backend loads `images.json` when `record_images` is empty, also in a database that is already seeded, and logs `TimeMap seed loaded: {'images': N}`. `make seed-reset` reloads it with the rest.

### Download the files

**Server or dev, project root:** `make images` (`sudo docker compose exec backend python -m app.services.images` on the server).

Downloads every rendition that is not yet in the `uploads` volume, under `images/<record id>/<position>-<width>.jpg`. Safe to re-run: existing files are skipped, rate-limited requests are retried, and a file is written under a temporary name first, so it is either absent or complete. It prints `{'downloaded': .., 'already_present': .., 'failed': ..}`.

The endpoint lists a photo only when both of its files are on disk, so the map works before and during the download.

## Operations

| Task | Machine, command |
|------|------------------|
| Download missing files | Server or dev, project root: `make images` |
| Count photo rows | Server or dev, project root: `sudo docker compose exec db psql -U echo_timemap -c "select count(*), count(distinct record_id) from record_images;"` |
| Disk used by photos | Server or dev, project root: `sudo docker compose exec backend du -sh /app/uploads/images` |
| Re-download one record | Delete `/app/uploads/images/<record id>/` in the backend container, then `make images` |

## Verification (2026-11-23, local Docker stack)

| Check | Result |
|-------|--------|
| Migration on PostgreSQL 16 | `record_images` created with its index, unique (`record_id`, `position`) and cascade delete; `alembic_version` = `7c2e9a41b6d5` |
| Lookup | 402 records: 398 with at least one photo, 1,414 photos; 337 records with 3 or more; 3 records with no Wikidata item (2026-11-25; on 2026-11-23, before the fixes below: 381, 1,155 and 255). Two runs in a row gave the identical file |
| Sources | 430 `wikidata_p18`, 943 `wikipedia_article`, 8 `wikidata_part`, 17 `commons_category`, 16 `wikidata_related` |
| Licenses | CC BY-SA 4.0 (333), CC BY-SA 3.0 (320), public domain (162), other CC BY and CC0 variants |
| Load into an already seeded database | First load: backend log `TimeMap seed loaded: {'images': 1155}`. Replacing the list: `make images-reload` printed `{'images': 1414}` |
| Endpoint before download | `GET /api/v1/records/unesco-0/images` returns `[]`; unknown id returns 404 |
| Download (`make images`) | First run `{'downloaded': 2310, 'already_present': 0, 'failed': 0}`. After the last reload, which changed one photo: `{'downloaded': 2, 'already_present': 2826, 'failed': 0}`. 2,828 files, 392 MB, no partial files left |
| Endpoint after download | All 398 records list their photos, 1,414 in total; `unesco-59` (Žatec), which had none, returns 4; `unesco-0` returns its photo with author and license; `/uploads/images/unesco-0/0-960.jpg` served through the frontend nginx as `image/jpeg` (202,752 bytes), the 330 px file 30,950 bytes |
| pytest (sqlite) | 17 passed (8 existing, 9 new) |
| 91 sites of 14 more countries (2026-12-11) | `fetch_images.py` over 493 records: 489 with a photo; all 91 new sites have photos, 316 of them, 4 from a Commons category (St Kilda, looked at: fine). The photos of the 402 EU sites were kept as they were: a fresh run would have changed six of them, because Commons changed. One file added to `skip` (a map of Roman campaigns in Africa under the UK's Roman frontier). `make images`: `{'downloaded': 632, 'already_present': 2828, 'failed': 0}`; 3,460 files, 478 MB |

## Lookup fix of 2026-11-24

A visitor-facing gap (Žatec had no photo although its German Wikipedia article has six) led to two defects in `scripts/fetch_images.py`:

- **File names from other language editions were dropped.** Each Wikipedia names the file namespace in its own language ("Datei:", "Fichier:", "Archivo:"), and Commons only recognizes "File:". Titles are now converted before Commons is asked.
- **Only the first language's article was read.** When it had few photos, the site kept one photo or none. The script now goes on through de, fr, es and it while there are fewer than 10 candidates.

Result of these two: 97 sites gained photos, 6 sites that had none now have some, none lost any.

Then, on 2026-11-25:

- **Second try** for the 15 sites still without a photo (steps 5 to 7 above): 11 more covered. Every photo found this way was looked at; eight unsuitable files went into the `skip` list, and a hand-picked item for the Dacian frontier was dropped because it led to photos of Hadrian's Wall. 4 sites still have no photo; see `docs/TODO.md`.
- **The list was not the same on every run.** Wikidata returns rows in no fixed order, so a site with several lead images could get them in another order. The query now asks for a fixed order.
- **Reloading left old files in place.** Files are stored by record and position. When a site's list changed, the file of the earlier photo stayed and would have been shown under the new photo's author and license. `reload_images` now deletes the files of every place whose photo changed; `make images` then downloads the right ones.

The database loads the photo list only when `record_images` is empty, so a new list needs `make images-reload` (`python -m app.services.seed --images`, then the download). Files of photos that kept their place are not downloaded again.

## Known issues

- 4 of 493 UNESCO records have no photo (see `docs/TODO.md`).
- One country's part of a cross-border site shows the photos of the whole site, often of other countries' parts: photos are found by World Heritage ID (see `docs/TODO.md`).
- 37 photos have no author on Commons; the license is still shown.
- Museums and partners have no photos (see TODO).
- Photos are picked automatically from two curated places and are not reviewed.
