# Guided Discovery -- Feature Analysis

**Date:** 2026-11-23
**For:** Phase 4 (related links) and Phase 5 (guided journeys and interface redesign)
**Status:** Design agreed, nothing built. An interactive mock-up exists outside the repository (single HTML file, real seed data, keyword matching only).

**Recommendation:** YES -- build in the order given under "Build order". One new backend library (FastEmbed, see [fastembed-analysis.md](./fastembed-analysis.md)); no model or third-party call at visit time.

---

## 1. What the feature is

The visitor is asked what they are interested in. The map answers with a short journey: 6 to 8 places, ordered through time, each with photos, its description, facts, and the reason the next stop follows. The visitor can leave the path at any stop and come back.

Three things have to exist on the backend for that: photos, links between records, and a search that works across all data sources.

**Rule kept from the project:** no third-party runtime requests. Everything external is collected ahead of time by scripts and served from our own database and `uploads` volume.

## 2. Decisions

| Topic | Decision (2026-11-23) |
|-------|-----------------------|
| Photos | Wikimedia Commons, reached through Wikidata. Trusted picks only, no human review step |
| Related links | Computed from our own data: theme, distance, era, UNESCO criteria. Two reasons must hold |
| Architect, style, type of place | Later addition, read from Wikidata into normalized tables |
| Journey search | Keyword search plus vector search, merged. Covers all sources; honors the side-menu filters |
| Search language | Multilingual: visitors may type in their own language. Results are shown in English |
| Embedding model | `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` via FastEmbed |
| Stories | The one-line `description` already ingested, plus computed facts |
| Language model at visit time | None |

## 3. How it works

```mermaid
sequenceDiagram
    autonumber
    actor Dev as Developer
    participant Scripts as Offline scripts
    participant Wiki as Wikidata / Wikipedia / Commons
    participant DB as PostgreSQL + uploads
    participant API as FastAPI backend
    actor Visitor

    note over Dev,DB: BUILD TIME (make images, make seed-reset)
    Dev->>Scripts: run
    Scripts->>Wiki: World Heritage ID -> lead photo, article photos, author, license
    Wiki-->>Scripts: photo files and credits
    Scripts->>DB: record_images + files in uploads
    Scripts->>DB: record_links (compare every pair of records)
    Scripts->>DB: search_documents (text + embedding per record)

    note over DB,Visitor: VISIT TIME (no third-party calls)
    Visitor->>API: POST /journeys {q, sources, layers, country, lang}
    API->>API: embed q with the multilingual model
    API->>DB: keyword + vector search, filtered by sources
    DB-->>API: top 30 records
    API->>API: keep 6-8 dated records, order by year
    API->>DB: links, images for the stops
    DB-->>API: bridges, "Did you know?" facts, photos
    API-->>Visitor: journey (stops, descriptions, photos, notes)
```

## 4. Data model

```mermaid
classDiagram
    direction TB
    class Record {
        <<existing>>
        id
        src
        name
        description
        start_year
        heritage_layer
        unesco_url
    }
    class Source {
        <<existing>>
        id
        label
        kind
    }
    class RecordImage {
        record_id
        position
        source
        commons_url
        author
        license
        path_960
        path_330
    }
    class RecordLink {
        a_id
        b_id
        score
        distance_km
        year_gap
        shared_layer
        shared_criteria
    }
    class SearchDocument {
        record_id
        source_id
        text
        tsv
        embedding
    }
    Source --> Record : one source, many records
    Record --> RecordImage : up to 4 photos
    Record --> RecordLink : up to 8 links
    Record --> SearchDocument : one search row
    note for RecordLink "a_id and b_id are both Record ids:\nthe record, and the related one"
```

Each new table gets an Alembic migration and follows the existing models -> schemas -> routers -> services pattern.

## 5. Images

- **Join key:** each UNESCO record's `unesco_url` ends in its World Heritage ID (`.../list/785`). Wikidata stores the same ID as property `P757`, so the match is exact. All 402 records have the ID.
- **Sources, in order:** the item's lead image (`P18`), then the photos used in its Wikipedia article (English first, then other languages). Nothing else: no keyword search, no "photos nearby".
- **Filters:** JPEG; original at least 800 px wide; aspect ratio 0.6 to 2.6; license present; file names containing map, flag, logo, plan, diagram are dropped; at most 4 per record.
- **Storage:** two widths (960 and 330 px; Wikimedia serves fixed widths only) in the `uploads` volume, served from our origin. Author and license are stored and shown under every photo (CC BY and CC BY-SA require it).
- **Script:** `backend/scripts/fetch_images.py`, run with `make images`. Sequential, backs off when rate-limited, retries failures, descriptive User-Agent. About 30 minutes for a full run.

**Measured on the seed data (Wikidata, 2026-11-23):**

| | Sites out of 402 |
|---|---|
| Lead image (`P18`) | 394 |
| Wikipedia article in some language | 384 |
| English Wikipedia article | 325 |
| Matched only through a component part of the site | 31 |
| No Wikidata item for the ID | 3 |

A first collection run on 2026-11-20 reached only 261 sites because rate-limited requests were skipped. The script must retry until each request succeeds or is confirmed empty.

**As built:** 398 sites have at least one photo that passes the filters, 1,414 photos in total (2026-11-25, after fixes to the lookup and a second try for sites left without; 381 and 1,155 on 2026-11-23). See [record-images-deployment.md](./record-images-deployment.md).

**Museums and partners** have no World Heritage ID. 90 of 92 museums have a `website`, which could be matched against Wikidata `P856`; untested. Until then they have no photos.

## 6. Related links ("Did you know?")

Built from data, not written by a model, so a note cannot state something false.

| Signal | Rule | Weight | Pairs in the seed data |
|--------|------|--------|------------------------|
| Same theme | same `heritage_layer` | 2 | 9,155 |
| Nearby | within 150 km | 2 | 1,411 |
| Same era | start years within 50 | 1 | 3,084 |
| Same UNESCO criteria | identical `unesco_criteria` | shown when present | 3,884 |

- A link needs a score of at least 3, so two reasons must hold.
- `backend/scripts/build_links.py` scores every pair (80,601 for the sites) and keeps the top 8 per record. It runs with seeding and whenever records change.
- The table stores facts (`distance_km`, `year_gap`, what is shared). A template per language turns them into the sentence, for example: "Only 19 km from here is The Maison Carrée of Nîmes (France), begun just 2 years later."
- The mock-up uses looser thresholds (250 km, 100 years). Final values are a tuning choice.

**As built (2026-11-23):** 1,589 links for 400 of 509 records with the thresholds above; 64 UNESCO sites have none. Criteria are recorded on a link but do not add to its score. See [record-links-deployment.md](./record-links-deployment.md).

**Later -- links through shared entities.** The same Wikidata items hold type of place, architect and style. They would be stored in `entities` (Wikidata ID, label, kind) and `record_entities`. Coverage on the site's own item (2026-11-23): type of place 367, inception 97, part of 72, architectural style 67, architect 39, religion 28, founded by 17, material 13. Architect and style are sparse because many sites are whole town centers; reading each site's component parts would raise coverage.

## 7. Journey search

**One index for every source.** `search_documents` has one row per record. The text is assembled from the fields that source has:

| Source | Fields |
|--------|--------|
| UNESCO sites | name, description, heritage layer, period, criteria, city, country |
| NE-MO museums | name, organization type, city, country, founding year |
| ECHO partners | name, role, network, city, country |

A new source only declares which of its fields go into the text.

**Matching.** PostgreSQL full-text search (`tsv`) for exact names, plus vectors for meaning. Descriptions average 61 characters, so meaning matters: there are few words to match on.

**Vector storage.** One embedding per record (384 numbers), stored in a binary column (float32, 1.5 KB per record) and compared in memory. With 509 records this is under a megabyte and a sub-millisecond comparison. See "Alternatives" for pgvector.

**Request.** The side-menu filters travel with the search and are applied before ranking:

```
POST /api/v1/journeys
{ "q": "Roman engineering", "sources": ["unesco", "nemo"], "layers": [...], "country": null, "lang": "en" }
```

### Steps

**1. Search ranks the candidates**

Keyword and vector search each rank the records against what the visitor typed, and the two rankings are merged. The side menu filters (data sources, heritage layers, country) are applied first, so only allowed records can be ranked. The top 30 go forward.

**2. Rules pick the stops from those 30**

Going down the list from the best match:

- **Must have a year.** A record with no origin year is skipped, because the journey is ordered in time.
- **At most two per country.** Without this, a search like "Roman engineering" would return seven places in Italy. This is what spreads the journey across Europe.
- **Stop when the journey is full.** The mock-up takes exactly 7; the design says 6 to 8.

**3. Reorder by time**

The chosen stops are then sorted by origin year, oldest first. So the order you travel in is chronological, not best-match-first.

**As built (2026-11-23), keyword search only:** ranking runs in Python instead of PostgreSQL full-text, there is no response cache, journeys have up to 7 stops, and the two-per-country rule is lifted when one country is chosen. `GET /api/v1/journeys/themes` lists the themes. Reasons and test results: [journey-search-deployment.md](./journey-search-deployment.md).

**Other behavior.** Between neighbors, the strongest `record_links` row becomes the "next stop" line. Undated records (25 sites, 2 museums, all 15 partners) are never stops; they appear as notes. Fewer than 3 matches returns the preset themes instead of a journey. Preset themes are stored queries. Responses are cached by normalized query, filters and language; existing rate limits apply.

## 8. Stories

Each stop shows the one-line `description` plus computed facts (age, distance, UNESCO listing year, nearest museum).

Side note: `fetch_images.py` could later also store the opening paragraph of each site's Wikipedia article (384 sites have one) for longer stories, with attribution (CC BY-SA).

## 9. Interface (Phase 5)

Settled in the mock-up. It keeps the current organization of the page: side menu, map, timeline, details panel.

| Area | Design |
|------|--------|
| Header | Three bands: brand (menu button, "5D" mark, "TimeMap", "Immersive ECHO · Creative Europe"); the original facts "402 sites · 107 institutions · real coordinates" at the right of the middle band; actions (light/dark switch, "Ask for a journey") |
| Welcome card | "What would you like to discover?" with a free-text field and six preset themes; "or explore the map freely" |
| Tutorial | Four tips with a spotlight, shown once: the map, the timeline, the side menu, the details panel |
| Side menu | Retractable. Sections fold: Your journey (stops), Search, Country (custom dropdown with site counts), Data sources, Heritage layer with All / None |
| Map | Flat, seen from straight above, north up. Drag moves it, the wheel zooms, pins are clickable. White land with thin borders and a soft shadow on a pale dotted sea |
| Markers | Flat dots, one size, color = heritage layer, white rim. Ring = period not standardized. Smaller and faded = not yet begun at the chosen year. Numbered badges for journey stops |
| Inset tiles | One block of equal tiles, two per row, west of the mainland (since 2026-12-11: four tiles, below Iceland and west of Ireland) |
| Timeline | Retractable strip. Hidden by default; opened during the tutorial; the visitor can open it any time. Stop markers appear on it during a journey |
| Details panel | Photo gallery (crossfade with slow zoom, credit under each photo), description, facts, "Did you know?" notes with a detour link, "Next stop" line, ← Previous / Play / Next → / × (the × ends the journey from any stop; until 2026-12-10 a row of stop dots stood left of the buttons) |
| Themes | Light (default) and dark, using the Immersive ECHO palette |

Tokens are in [STYLEGUIDE.md](../STYLEGUIDE.md) under "Planned redesign".

**Built 2026-11-24** as described in the table, including the flat map. Differences: institutions (museums, ECHO partners) keep their source shapes as flat markers; the welcome card shows the logo from a file in this repository (added 2026-11-25), since it may not be loaded from another site; the photo slideshow has a pause button.

**Conflicts with the rules at the time, and how they were resolved:**

- **Camera.** The camera was reworked on 2026-11-18 (left-drag pans, right-drag rotates, 45° elevation). The mock-up is flat and top-down with no rotation. Resolved: the flat map was chosen; the rotate control is gone.
- **Age on the map.** Column height encodes origin age today. A flat map drops that; age is then read from the timeline and the details panel only.
- **Fonts.** Montserrat and Roboto must be self-hosted through Fontsource like the current fonts. The mock-up loads them from Google.
- **`TimeMap.jsx` is the delivered prototype.** This redesign replaces most of it, so the WCAG 2.2 AA items in `wcag-audit-5d-timemap.md` must be re-checked: keyboard map controls, the `role="slider"` timeline, the `aria-live` count, the screen-reader data table, focus rings, contrast, 24 px targets.

## 10. Planned endpoints and scripts

| Endpoint | Returns |
|----------|---------|
| `POST /api/v1/journeys` | ordered stops with descriptions, photos and notes |
| `GET /api/v1/records/{id}/images` | photos with author and license |
| `GET /api/v1/records/{id}/related` | link facts for "Did you know?" |

| Script | Fills | Run |
|--------|-------|-----|
| `scripts/fetch_images.py` | `app/seed_data/images.json` (loaded into `record_images` by the seeder) | by hand when records change |
| `app/services/images.py` | photo files in `uploads` | `make images` |
| `app/services/links.py` | `record_links` | with seeding, on startup when empty, `make links` |
| `app/services/search.py` | `search_documents` | with seeding, on startup when empty, `make search` |

## 11. Packages

| Package | Where | Status |
|---------|-------|--------|
| `fastembed` | backend | New. [fastembed-analysis.md](./fastembed-analysis.md) |
| `httpx` | backend scripts | Already in `requirements.txt` |
| `@fontsource/montserrat`, `@fontsource/roboto` | frontend | New, same mechanism as the current Fontsource fonts |

## 12. Alternatives considered

| Option | Verdict |
|--------|---------|
| **pgvector** for vector storage | Not now. It needs a different database image (the project runs `postgres:16-alpine`; no Alpine pgvector image was found), the `Vector` column type does not exist in the sqlite test setup, and registration with the async `asyncpg` driver under SQLAlchemy is not shown in the pgvector-python README. At 509 records an index brings no benefit. Revisit above a few tens of thousands of records |
| Hosted embedding or language-model API | Rejected: sends the visitor's typed interest to a third party at visit time |
| English-only embedding model (`bge-small-en-v1.5`, `bge-base-en-v1.5`, `all-MiniLM-L6-v2`) | Rejected: visitors may search in other languages. The last two already run on medusa for other apps |
| Larger multilingual models (`multilingual-e5-large`, `bge-m3`) | Rejected: over 2 GB each for 509 short records |
| Notes written by a language model | Rejected: cannot be trusted without review |
| Photos from keyword or location search on Commons | Rejected: source of wrong-subject photos; would need a reviewer |
| Wikipedia paragraph as the story | Deferred, see section 8 |

## 13. Footprint on medusa

Measured 2026-11-23 unless marked.

| | Today | Added |
|---|---|---|
| Memory | about 130 MB for the three containers | about 0.65 GB for the model (measured 2026-11-23; the estimate was 0.3 to 0.5 GB) |
| Disk | 49 MB database | about 300 KB per photo in both sizes: 0.3 to 0.5 GB for 1,000 to 1,600 photos; 0.22 GB model |

Medusa: 12 CPU threads, 15 GB memory with about 7 GB available, 79 GB disk free (82% used), shared with about 65 other containers. Disk is the resource to watch.

## 14. Build order

1. Images (independent, visible straight away)
2. Links and "Did you know?" notes
3. Journey search, keyword only, filters included
4. Vector search
5. Interface redesign, once the conflicts in section 9 are resolved

## 15. Open items

- Try about 20 real queries in several languages before fixing the model choice.
- Measure the model's memory use inside the backend container.
- Tune the link thresholds (150 km / 50 years against 250 km / 100 years).
- Photos for museums and partners.
- Decide the camera and the fate of height-as-age (section 9).

---

*Compiled by: Claude (AI assistant), with the project owner's decisions of 2026-11-20 to 2026-11-23*
*Confidence: High for the measured figures; Medium for the memory estimate and for search quality, which are untested*
