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
3. Then the photos used in the item's Wikipedia article, English first, then German, French, Spanish, Italian (`source` = `wikipedia_article`).
4. Wikimedia Commons supplies author, license and size.

When the site itself has no Wikidata item, the items of its component parts are used (IDs such as `1363-090`).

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
| Lookup | 402 records: 381 with at least one photo, 1,155 photos; 255 records with 3 or more; 3 records with no Wikidata item; 0 retries |
| Sources | 430 from `wikidata_p18`, 725 from `wikipedia_article` |
| Licenses | CC BY-SA 4.0 (333), CC BY-SA 3.0 (320), public domain (162), other CC BY and CC0 variants |
| Load into an already seeded database | Backend log `TimeMap seed loaded: {'images': 1155}`; 1,155 rows for 381 records |
| Endpoint before download | `GET /api/v1/records/unesco-0/images` returns `[]`; unknown id returns 404 |
| Download (`make images`) | `{'downloaded': 2310, 'already_present': 0, 'failed': 0}`; 381 folders, 325 MB, no partial files left |
| Endpoint after download | All 381 records list their photos, 1,155 in total; `unesco-0` returns its photo with author and license; `/uploads/images/unesco-0/0-960.jpg` served through the frontend nginx as `image/jpeg` (202,752 bytes), the 330 px file 30,950 bytes |
| pytest (sqlite) | 17 passed (8 existing, 9 new) |

## Known issues

- 21 UNESCO records have no photo: 3 have no Wikidata item, the others have no JPEG that passes the rules.
- 37 photos have no author on Commons; the license is still shown.
- Museums and partners have no photos (see TODO).
- Photos are picked automatically from two curated places and are not reviewed.
