# Related Links -- Deployment

**Status:** Built and verified on the local Docker stack (backend 2026-11-23, interface 2026-11-24); not yet on medusa. The details panel (`frontend/src/features/timemap/DetailsPanel.tsx`) shows up to 2 of them as "Did you know?" cards; the sentence is built by `relatedSentence` in `records.ts`, for example "Only 19 km from here is The Maison Carrée of Nîmes (France), begun 2 years later." Stops of the current journey and the same site listed under another country are left out.
**Design:** [guided-discovery-analysis.md](./guided-discovery-analysis.md) section 6.

## What it does

For each record, the backend keeps up to 8 other records that are related to it, with the facts behind each link. The interface turns those facts into a sentence ("Only 19 km from here is ..., begun just 2 years later"). Nothing is written by a language model, and nothing is fetched from outside.

## Components

| Part | File |
|------|------|
| Model | `backend/app/models/timemap.py` (`RecordLink`) |
| Migration | `backend/alembic/versions/b84d1f7a3c20_record_links.py` |
| Rules and computation | `backend/app/services/links.py` |
| Seeder hook | `backend/app/services/seed.py` |
| Endpoint | `backend/app/routers/timemap.py` (`GET /api/v1/records/{id}/related`) |
| Response schema | `backend/app/schemas/timemap.py` (`RelatedOut`) |
| Tests | `backend/tests/test_links.py` |

## Rules

Every ordered pair of records is compared (`compare` in `app/services/links.py`).

| Signal | Rule | Weight |
|--------|------|--------|
| Same theme | both have the same `heritage_layer` | 2 |
| Nearby | at most 150 km apart (great-circle) | 2 |
| Same era | both have a `start_year`, at most 50 years apart | 1 |

- A link needs a score of at least 3. No single signal reaches 3, so **two reasons always hold**.
- A missing value never counts as shared: two records without a heritage layer are not "the same theme".
- Identical `unesco_criteria` is recorded on the link when present; it does not add to the score.
- Each record keeps its 8 strongest links: highest score first, then nearest.
- `year_gap` is signed: the related record's start year minus this record's (positive = it began later).

The thresholds are constants at the top of `links.py` (`NEARBY_KM`, `SAME_ERA_YEARS`, `MAX_PER_RECORD`).

## When links are computed

Links depend only on the `records` table, so there is no seed file for them.

1. On first start, after the records are seeded.
2. On startup in a database that was seeded earlier, when `record_links` is empty. The backend logs `TimeMap seed loaded: {'links': N}`.
3. With `make seed-reset`.
4. By hand after records change: **server or dev, project root:** `make links` (`sudo docker compose exec backend python -m app.services.links` on the server). It replaces every link and prints `{'links': N}`.

Computation takes about a second for 509 records.

## Operations

| Task | Machine, command |
|------|------------------|
| Recompute all links | Server or dev, project root: `make links` |
| Count links | Server or dev, project root: `sudo docker compose exec db psql -U echo_timemap -c "select count(*), count(distinct a_id) from record_links;"` |
| Change a threshold | Edit the constant in `backend/app/services/links.py`, rebuild the backend, `make links` |

## Verification (2026-11-23, local Docker stack)

| Check | Result |
|-------|--------|
| Migration on PostgreSQL 16 | `record_links` created; `alembic_version` = `b84d1f7a3c20` |
| Build into an already seeded database | Backend log `TimeMap seed loaded: {'links': 1589}` |
| Rows | 1,589 links for 400 of 509 records; scores 3 (1,129), 4 (332), 5 (128); 82 records hold the maximum of 8; 262 links carry shared criteria |
| By source | UNESCO sites 338 of 402; NE-MO museums 62 of 92; ECHO partners 0 of 15 (no year, no theme) |
| `make links` | `{'links': 1589}`, the same result |
| Endpoint | `GET /api/v1/records/unesco-3/related` (Semmering Railway) returns Crespi d'Adda (532 km, 30 years later, same theme), Völklingen Ironworks, Zollverein; `unesco-0` (Salzburg) returns `[]`; unknown id returns 404 |
| pytest (sqlite) | 32 passed (17 existing, 15 new) |

## Known issues

- **109 records have no link**, 64 of them UNESCO sites, Salzburg among them: nothing within 150 km shares their theme or era. Loosening the thresholds would cover more (see TODO).
- Partners can never be linked under these rules.
- Many links join distant sites of the same theme and era (score 3 without "nearby"), such as industrial sites across Europe. That is intended, but the note must say the distance.
