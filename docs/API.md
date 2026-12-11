# API Reference

**Base URL:** `http://localhost:8000/api/v1`

**Interactive Documentation:** When running the backend, visit [http://localhost:8000/docs](http://localhost:8000/docs) for Swagger UI with live API testing.

---

## Overview

echo-timemap API is a RESTful API built with FastAPI. All routes are prefixed with `/api/v1/`.

**Current Status:** 9 endpoints across 2 domains

**Authentication:** Most endpoints require authentication via `Authorization: Bearer <token>` header. Public endpoints are marked with a globe icon.

For echo-timemap, every visitor-facing endpoint is public and read-only. Write operations (Phase 3) use the admin API with an `X-Admin-Key` header.

---

## Table of Contents

<!--
  List your API domains here. Examples:
  1. [Auth](#auth-apiv1auth) - Authentication & account management
  2. [Users](#users-apiv1users) - User profiles & management
  3. [Health](#health) - Health check
-->

1. [TimeMap](#timemap-apiv1) - Sources, map records, photos, related records, journeys, curated stories, basemap
2. [Health](#health) - Health check

---

<!--
  For each domain, use this format:

  ## Domain Name (`/api/v1/domain`)

  Brief description.

  | Method | Endpoint | Description | Auth |
  |--------|----------|-------------|------|
  | `GET`  | `/endpoint` | What it does | Public / Required / Admin |
  | `POST` | `/endpoint` | What it does | Required |

  **Example:**
  ```bash
  POST /api/v1/auth/login
  Content-Type: application/json

  {
    "email": "user@example.com",
    "password": "password"
  }

  # Response:
  {
    "access_token": "eyJ...",
    "token_type": "bearer"
  }
  ```
-->

## TimeMap (`/api/v1`)

Public, read-only data for the map. Every route is rate-limited to `120/minute` per client IP (Cloudflare `CF-Connecting-IP` first), gzip-compressed above 1 kB, and returns `Cache-Control: public, max-age=300`.

| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| `GET`  | `/api/v1/sources` | Source registry in panel order | Public |
| `GET`  | `/api/v1/records` | All map records in display order. Filters: `?src=` (repeatable), `?country=` (exact name) | Public |
| `GET`  | `/api/v1/records/{id}` | One record; `404` if the id is unknown | Public |
| `GET`  | `/api/v1/records/{id}/images` | Photos of one record in display order (up to 4); `[]` if it has none; `404` if the id is unknown | Public |
| `GET`  | `/api/v1/records/{id}/related` | Up to 8 related records, strongest link first, with the facts behind each link; `[]` if it has none; `404` if the id is unknown | Public |
| `GET`  | `/api/v1/journeys/themes` | Names of the preset themes for the welcome card | Public |
| `POST` | `/api/v1/journeys` | A guided journey for a free-text interest or a theme name: up to 7 dated stops in order of start year | Public |
| `GET`  | `/api/v1/stories` | Curated stories for the journey card, in their order there, each with its number of stops | Public |
| `GET`  | `/api/v1/stories/{id}` | A curated story as a journey: its stops in its own order, each with a note; `404` if the id is unknown | Public |
| `GET`  | `/api/v1/basemap` | Country outlines and overseas inset tiles | Public |

**Hidden overseas tiles.** The inset tiles named in the backend setting `HIDDEN_INSETS` are left out of `/basemap`, and the records drawn on them (`ov` with coordinates inside the tile's `bbox`) are left out of every public endpoint: `/records`, `/records/{id}` and its `/images` and `/related` (`404` for such a record; never listed as related), and journeys (never a stop or a detour). Nothing is deleted. Default since 2026-12-11: `martinique,curacao,polynesia,austral,bermuda,henderson,gough`, so only Greenland, the Azores, Madeira and the Canary Islands are shown, and 7 UNESCO records are hidden. An empty value shows everything (`backend/app/services/visibility.py`).

**Example: sources**
```bash
GET /api/v1/sources

# Response:
[
  {"id": "unesco", "label": "UNESCO World Heritage", "kind": "site", "shape": "sphere",
   "color": null, "defaultOn": false, "note": "Marker color = heritage layer; height = start year"},
  {"id": "nemo", "label": "NE-MO museums", "kind": "point", "shape": "diamond",
   "color": "#E0A93B", "defaultOn": true, "note": "Museums, height = founding year"},
  {"id": "echo", "label": "ECHO Consortium", "kind": "point", "shape": "cube",
   "color": "#52C7C0", "defaultOn": true, "note": "Consortium partners, no time dimension yet"}
]
```

**Example: one record**
```bash
GET /api/v1/records/unesco-0

# Response:
{
  "id": "unesco-0", "src": "unesco", "k": "site",
  "n": "Historic Centre of the City of Salzburg", "c": "Austria", "ci": "Salzburg",
  "la": 47.8006, "lo": 13.0433, "sy": 700, "ey": 2025, "og": true,
  "ap": "8th century onwards", "cf": "medium", "fl": "ongoing", "ht": "architecture", "ov": false,
  "d": "Baroque old town, birthplace of Mozart, ecclesiastical and secular architecture",
  "uc": "Cultural", "cr": "ii, iv, vi", "yi": 1996,
  "up": "https://whc.unesco.org/en/list/784", "ow": "https://www.salzburg.info"
}
```

**Record fields** (short keys kept from the prototype; null fields are left out of the response):

| Key | Column | Meaning |
|-----|--------|---------|
| `id` | `id` | `<src>-<index>`, stable |
| `src` | `src` | Source id |
| `k` | `kind_tag` | Kind tag (`site`, `inst`, `echo`) |
| `n`, `c`, `ci` | `name`, `country`, `city` | Name, country, city |
| `la`, `lo` | `lat`, `lon` | WGS84 coordinates |
| `gx` | `geocoding_provenance` | `photon` (automatic), `nominatim` (OpenStreetMap, checked by hand) |
| `sy`, `ey` | `start_year`, `end_year` | Active span, integers, negative = BCE |
| `og` | `ongoing` | Still in use |
| `ap`, `cf`, `fl` | `period_text`, `period_confidence`, `period_parse_flag` | Period as written, confidence, parse flag |
| `ht` | `heritage_layer` | Heritage layer (marker color) |
| `natural_top` | `natural_top` | Natural site drawn at the top of the scale |
| `ov` | `overseas` | Drawn on an inset tile |
| `d` | `description` | Description |
| `uc`, `cr`, `yi` | `unesco_category`, `unesco_criteria`, `inscribed_year` | UNESCO listing data |
| `up`, `ow` | `unesco_url`, `official_url` | Links |
| `ot`, `w`, `fd` | `org_type`, `website`, `founded_year` | Institution data |
| `role`, `net`, `assoc` | `role`, `network`, `associated` | Consortium partner data |

**Example: photos of a record**

```bash
curl http://localhost:8000/api/v1/records/unesco-0/images
# Response:
[
  {"url": "/uploads/images/unesco-0/0-960.jpg", "thumb": "/uploads/images/unesco-0/0-330.jpg",
   "width": 960, "height": 640, "author": "Thomas Pintaric (= Pintaric )", "license": "CC BY-SA 3.0",
   "page": "https://commons.wikimedia.org/wiki/File:SalzburgerAltstadt02b.jpg", "source": "wikidata_p18"}
]
```

`url` (960 px) and `thumb` (330 px) are served by this site. `author` can be null. `source` is `wikidata_p18` (the Wikidata item's lead image), `wikipedia_article`, or, for a site that got no photo that way, `wikidata_part` (lead image of a component site), `commons_category` (a file from the item's Commons category) or `wikidata_related` (from a Wikidata item chosen by hand). A photo is listed only once both of its files have been downloaded (`make images`). Author and license must be shown with every photo.

**Example: related records**

```bash
curl http://localhost:8000/api/v1/records/unesco-3/related
# Response (first of 8):
[
  {"id": "unesco-213", "src": "unesco", "n": "Crespi d'Adda", "c": "Italy", "sy": 1878,
   "score": 3, "km": 531.7, "gap": 30, "layer": "technology"}
]
```

| Key | Meaning |
|-----|---------|
| `id`, `src`, `n`, `c`, `sy` | The related record: id, source, name, country, start year |
| `score` | Same theme 2 + within 150 km 2 + start years within 50 = 1. Always 3 or more, so two reasons hold |
| `km` | Distance between the two records |
| `gap` | Related record's start year minus this record's; positive = it began later. Left out when either is undated |
| `layer` | The heritage layer, when both share it |
| `criteria` | The UNESCO criteria, when both have the same |

Null fields are left out. The response holds facts only; the interface builds the sentence.

**Example: a journey**

```bash
curl -X POST http://localhost:8000/api/v1/journeys -H "Content-Type: application/json" \
  -d '{"q": "Roman engineering", "sources": ["unesco"], "layers": null, "country": null, "lang": "en"}'
# Response (shape; one of 7 stops shown):
{
  "query": "Roman engineering",
  "matches": 14,
  "themes": [],
  "stops": [
    {
      "record": {"id": "unesco-...", "src": "unesco", "n": "Pont du Gard (Roman Aqueduct)", "c": "France", "sy": 0, "...": "..."},
      "via": "match",
      "matched": ["Roman", "aqueduct"],
      "images": [{"url": "/uploads/images/.../0-960.jpg", "thumb": "...", "author": "...", "license": "...", "...": "..."}],
      "related": [{"id": "...", "n": "...", "km": 19.2, "gap": 2, "score": 3}],
      "next": {"id": "...", "n": "Frontiers of the Roman Empire – The Danube Limes (Western Segment)", "km": 856.5, "gap": 0}
    }
  ]
}
```

| Request field | Meaning |
|---------------|---------|
| `q` | Required, 1 to 200 characters. Free text, or the exact name of a preset theme |
| `sources`, `layers`, `country` | Optional; the side-menu filters. Applied before ranking. Omitted or null = no restriction |
| `lang` | Optional, default `en`. Accepted and ignored: the search model handles the query's language itself |

| Response field | Meaning |
|----------------|---------|
| `matches` | Records that matched before stops were chosen. With a reranker, those it found close to its best (at most 30) |
| `stops` | Stops that match what was asked, in order of start year. When fewer than 3 places match, places related to them follow, also in order of start year. `via` is `match` or `related` and says which a stop is; the interface must show the difference. `matched` lists up to 4 words or phrases of the place that match the search, as written in its own text or its hidden search words (for a theme, its stored words); it is empty for a place found by meaning and for a related place. `record` as in `/records/{id}`; `images` as in `/records/{id}/images`; `related` as in `/records/{id}/related`, limited to 2 places that are not stops; `next` holds the distance, year gap and what is shared with the following stop, and is absent on the last stop |
| `themes` | Empty when there are stops. When there are fewer than 3 stops even with related places, `stops` is empty and this lists the preset themes to offer instead |

Stop rules: a start year is required; at most two stops per country unless `country` is set; up to 7 stops. Search is by keyword and by meaning, then reranked (see [journey-search-deployment.md](research/journey-search-deployment.md), [vector-search-deployment.md](research/vector-search-deployment.md) and [reranker-deployment.md](research/reranker-deployment.md)).

**Example: curated stories**

A curated story is a journey put together by hand (`backend/app/seed_data/stories.json`, tables `stories` and `story_stops`): which places, in which order, and a note at each saying why it is there. It does not depend on search, and the side-menu filters do not apply to it. Its answer has the journey shape above, so the interface follows it the same way.

```bash
GET /api/v1/stories
# Response:
[{"id": "clocks", "title": "Clocks: keeping time since prehistory", "intro": "Long before clocks, people in Europe read the time from the sky. ...", "stops": 8}]

GET /api/v1/stories/clocks
# Response (shape; one of 8 stops shown):
{
  "query": "Clocks: keeping time since prehistory",
  "story": "clocks",
  "intro": "Long before clocks, people in Europe read the time from the sky. ...",
  "matches": 8,
  "themes": [],
  "stops": [
    {
      "record": {"id": "unesco-45", "n": "Historic Centre of Prague", "sy": 1000, "...": "..."},
      "via": "story",
      "matched": [],
      "note": "The astronomical clock on Prague's Old Town Hall was made in 1410. ...",
      "year": 1410,
      "images": ["..."],
      "related": ["..."],
      "next": {"id": "unesco-290", "n": "Medieval Town of Toruń", "km": 437.6, "gap": 63}
    }
  ]
}
```

| Field | Meaning |
|-------|---------|
| `story`, `intro` | The story's id and introduction. Absent from a search journey |
| `query` | The story's title |
| `matches` | Its number of stops |
| `stops[].via` | Always `story` |
| `stops[].note` | Why the place is in the story. Absent from a search journey |
| `stops[].year` | The year of what the note tells, an integer, negative = BCE (Prague's clock: 1410; the record's own start year is 1000). The interface moves the timeline there. When the seed file gives none, the record's start year. Absent from a search journey |
| `stops[].next.gap` | Counted between the stops' `year`s, not their start years |

A stop on a hidden overseas tile is left out of the story and of its count in `/stories`.

**Example: basemap**
```bash
GET /api/v1/basemap

# Response (truncated):
{
  "countries": [["Cyprus", [[[33.7, 35.0], [33.6, 34.8], ...]]], ...],
  "insets": {
    "greenland": {"label": "Greenland (DK)", "bbox": [59, 84, -73, -11],
                  "tile": [-33, -42, 16, 18], "outline": [[[-40.88, 65.1], ...]]},
    ...
  }
}
```
`countries` rings and inset `outline` rings are `[lon, lat]` pairs. Inset `bbox` is `[lat_min, lat_max, lon_min, lon_max]`; `tile` is `[x, z, width, depth]` in scene units.

---

## Health

System health check.

| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| `GET`  | `/health` | Health check endpoint | Public |

**Response:**
```json
{
  "status": "healthy",
  "version": "0.1.0"
}
```

Note: `/health` is served at the backend root, outside `/api/v1`. The frontend nginx proxies only `/api/` and `/uploads/`, so on the public port `/health` is answered by the SPA; check it on the backend port.

---

## Authentication

<!--
  Document your auth flow here. Example:

  ### JWT Tokens
  - **Access Token:** Short-lived (30 minutes), used for API requests
  - **Refresh Token:** Long-lived (7 days), used to obtain new access tokens

  **Headers:**
  ```
  Authorization: Bearer <access_token>
  ```
-->

Visitors are anonymous. JWT helpers exist in `backend/app/core/security.py` and stay unused until a feature needs user accounts.

**Admin (Phase 3):**
```
X-Admin-Key: <ADMIN_API_KEY from .env>
```

---

## Error Responses

All error responses follow this format:

```json
{
  "detail": "Error message here"
}
```

**Common Status Codes:**
- `200 OK` - Success
- `201 Created` - Resource created
- `400 Bad Request` - Invalid input
- `401 Unauthorized` - Missing or invalid token
- `403 Forbidden` - Insufficient permissions
- `404 Not Found` - Resource not found
- `422 Unprocessable Entity` - Validation error
- `429 Too Many Requests` - Rate limit exceeded
- `500 Internal Server Error` - Server error

---

## Pagination

<!--
  Document your pagination pattern. Example:

  List endpoints support pagination:

  **Query Parameters:**
  - `?skip=0` - Number of records to skip (default: 0)
  - `?limit=100` - Number of records to return (default: 100, max: 1000)

  **Response:**
  ```json
  {
    "items": [...],
    "total": 150,
    "skip": 0,
    "limit": 100
  }
  ```
-->

---

## Future Endpoints (Planned)

See [PROGRESS.md](PROGRESS.md) for upcoming API features by phase.

**Phase 3: admin API**

| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| `POST`   | `/admin/sources` | Register a new data source | Admin |
| `POST`   | `/admin/sources/{id}/import` | Import a CSV of records into a source | Admin |
| `PATCH`  | `/admin/records/{id}` | Edit a record (coordinates, years, text) | Admin |
| `DELETE` | `/admin/records/{id}` | Remove a record | Admin |

## Database Schema

| Table | Key | Contents |
|-------|-----|----------|
| `sources` | `id` | Registry: `label`, `kind`, `shape`, `color`, `default_on`, `note`, `seq` (panel order) |
| `records` | `id` | One row per marker; `src` FK to `sources.id`; columns as in the record field table; `seq` (display order). Indexes: `src`, `country`, `start_year`, `heritage_layer`, `seq` |
| `basemap_countries` | `id` (serial) | `name`, `rings` (JSONB), `seq` |
| `basemap_insets` | `key` | `label`, `bbox`, `tile`, `outline` (JSONB), `seq` |
| `search_documents` | `record_id` | One row per record (FK to `records.id`, cascade); `text`, its searchable words; `keywords`, its topics in other languages; `other_names`, its name in other languages; `words`, generated search words; `embedding`, `embedding_model`. Computed, never edited or returned by the API |
| `record_links` | `id` (serial) | One row per link from `a_id` to `b_id` (both FK to `records.id`, cascade); `score`, `distance_km`, `year_gap`, `shared_layer`, `shared_criteria`. Unique (`a_id`, `b_id`). Computed, never edited |
| `stories` | `id` | Curated stories: `title`, `intro`, `seq` (order on the journey card). Seeded from `stories.json` when empty |
| `story_stops` | (`story_id`, `position`) | One row per stop: `story_id` FK to `stories.id` (cascade), `position` (0 = first), `record_id` FK to `records.id` (cascade), `year` (nullable), `note` |
| `record_images` | `id` (serial) | One row per photo; `record_id` FK to `records.id` (cascade), `position`, `source`, `commons_title`, `commons_url`, `author`, `license`, `width`, `height`, `remote_url`. Unique (`record_id`, `position`) |

Migrations: `backend/alembic/versions/33d890b0e3d2_timemap_tables.py`, `7c2e9a41b6d5_record_images.py`, `b84d1f7a3c20_record_links.py`, `e3a9c5d2f118_search_documents.py`, `4d7b0e62a9f3_search_embeddings.py`, `a6c81d4f0b37_search_keywords.py`, `c2f5d90e7a14_search_words.py`, `d5a3f7c91e62_search_phrases.py`, `f1b6c8e2a453_stories.py`. Seed: `backend/app/seed_data/*.json`, loaded on first start (3 sources, 509 records, 38 countries, 8 insets, 1,155 photo rows).

---

**Last Updated:** 2026-12-11
**API Version:** v1
