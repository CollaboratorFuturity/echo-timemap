# echo-timemap

Public 5D TimeMap for the ECHO project (deliverable D5.6): an interactive map of Europe with 493 UNESCO World Heritage sites (the 27 EU member states and 14 more European countries), 92 NE-MO museums and 15 ECHO consortium partners, browsable through time with a sweep timeline.

## Tech Stack

| Layer       | Technology                                              |
| ----------- | ------------------------------------------------------- |
| Backend     | FastAPI (Python 3.11) + SQLAlchemy 2 async + Alembic + PostgreSQL 16 |
| Frontend    | React 18 + TypeScript + Vite 6, built on Node 22; the map is a plain-JavaScript Three.js r184 module (`flatMap.js`) |
| State       | React local state in `TimeMap.tsx`; map data loaded once from the API into `features/timemap/data.ts` |
| Auth        | None for visitors (public, read-only). JWT helpers and `X-Admin-Key` admin auth are scaffolded for Phase 3 |
| Data        | PostgreSQL 16 tables `sources`, `records`, `basemap_countries`, `basemap_insets`, `record_images`, `record_links`, `search_documents`, `stories`, `story_stops`; seeded from `backend/app/seed_data/*.json` on first start |
| Photos      | Wikimedia Commons, found through Wikidata; photo list in the seed data, files copied into the `uploads` volume by `make images` |
| Deploy      | Docker Compose (db + backend + frontend nginx). Live at https://5dtimemap.echoimmersive.eu on server medusa (127.0.0.1:8109/8110 behind a Cloudflare tunnel); local defaults 3000/8000 |
| Fonts       | Montserrat + Roboto (the fonts echoimmersive.eu uses), self-hosted via Fontsource (bundled by Vite) |
| Rate limit  | slowapi with Cloudflare-aware IP resolution             |
| Tests       | Backend: pytest on sqlite (`make test`). Frontend: Vitest 5 unit tests, files `*.test.ts` next to the code (`make test-frontend`, runs in the Node 22 Docker image) |

<!--
  Add rows as your stack grows. Examples:
  | i18n        | react-i18next (10 EU languages)                         |
  | Messaging   | Matrix/Synapse (self-hosted homeserver)                  |
  | Backups     | prodrigestivill/postgres-backup-local (Docker sidecar)   |
-->

## Project Structure

```
echo-timemap/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app: CORS, gzip, rate limiting, /health, migrations + seed on startup
│   │   ├── core/                # config, database, security, rate_limit
│   │   ├── models/timemap.py    # Source, Record, RecordImage, RecordLink, SearchDocument, Country, Inset + RECORD_FIELDS
│   │   ├── schemas/timemap.py   # Public API response models (prototype short keys)
│   │   ├── routers/timemap.py   # /api/v1: sources, records, records/{id}[/images|/related], journeys, journeys/themes, basemap
│   │   ├── services/seed.py     # Loads seed_data into the DB (auto on empty DB; CLI with --reset)
│   │   ├── services/images.py   # Photo rules, downloader (make images), API shape
│   │   ├── services/links.py    # Related links: rules, computation (make links), API shape
│   │   ├── services/search.py   # Searchable text per record (make search), keyword ranking
│   │   ├── services/embeddings.py # Embedding model for search by meaning (baked into the image)
│   │   ├── services/reranker.py # Reranks a journey's shortlist (model baked into the image)
│   │   ├── services/journeys.py # Preset themes, stop rules, journey assembly
│   │   ├── services/stories.py  # Curated stories: list, and a story as a journey
│   │   └── seed_data/           # sources.json, records.json, countries.json, insets.json, images.json, search_glossary.json, search_names.json, search_words.json, stories.json
│   ├── scripts/
│   │   ├── extract_prototype_data.py  # Rebuilds seed_data from a prototype .jsx
│   │   ├── fetch_images.py      # Finds record photos on Wikidata/Wikipedia/Commons, writes seed_data/images.json
│   │   ├── fetch_names.py       # Collects UNESCO record names in 7 languages from Wikidata, writes seed_data/search_names.json
│   │   ├── fetch_unesco.py      # Collects World Heritage facts for the 14 non-EU countries from Wikidata, writes scripts/unesco_wikidata.json
│   │   ├── unesco_new_sites.json  # Drafted fields (name, period, layer, description, coordinates) of those 91 sites
│   │   ├── add_unesco_sites.py  # Merges the two into seed_data/records.json
│   │   ├── search_words_prompt.md  # Instructions a language model follows to write seed_data/search_words.json
│   │   ├── check_search.py      # Are the expected places there? (make search-check, make search-check-holdout; search_queries*.json)
│   │   └── grade_search.py      # Does every stop fit? (make search-graded; search_graded.json)
│   ├── alembic/versions/        # 33d890b0e3d2_timemap_tables.py, 7c2e9a41b6d5_record_images.py, b84d1f7a3c20_record_links.py, e3a9c5d2f118_search_documents.py, 4d7b0e62a9f3_search_embeddings.py, a6c81d4f0b37_search_keywords.py, c2f5d90e7a14_search_words.py, d5a3f7c91e62_search_phrases.py
│   ├── tests/                   # pytest (sqlite, no Docker)
│   ├── requirements.txt
│   ├── .dockerignore            # Keeps .venv and caches out of the image
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── main.tsx             # Entry; imports self-hosted fonts
│   │   ├── App.tsx              # Router: "/" renders TimeMapPage
│   │   ├── api/client.ts        # fetch wrapper for /api/v1
│   │   ├── features/timemap/
│   │   │   ├── TimeMapPage.tsx  # Loads data + map chunk in parallel; splash screen that fades to the map, error screen
│   │   │   ├── data.ts          # Fetches sources/records/basemap; exposes them as live module bindings
│   │   │   ├── TimeMap.tsx      # The page: holds the state (filters, year, selection, journey) and composes the parts below
│   │   │   ├── timemap.css      # All styles of the page, scoped under .tm; colors as CSS variables for light and dark
│   │   │   ├── flatMap.js       # The map (Three.js): flat, top-down; markers, journey path, pointer and keyboard controls
│   │   │   ├── flatMap.d.ts     # Types for flatMap.js
│   │   │   ├── MapStage.tsx     # Mounts flatMap and keeps it in step with the page; stop label, hover label
│   │   │   ├── records.ts       # Record type, heritage-layer colors, fact sentences
│   │   │   ├── *.test.ts        # Vitest unit tests, next to the file they test
│   │   │   ├── Header.tsx       # Brand, the collection in numbers, actions
│   │   │   ├── SideMenu.tsx     # Journey stops, search and filters in folding sections
│   │   │   ├── MenuSection.tsx  # A folding section of the side menu
│   │   │   ├── CountrySelect.tsx # Country filter: dropdown with record counts
│   │   │   ├── TimeBar.tsx      # Play, sweep year, eras, and the folding track with start and end handles
│   │   │   ├── DetailsPanel.tsx # Journey introduction, stop, detour or a single place
│   │   │   ├── Gallery.tsx      # Photos with crossfade, slow zoom, pause, author and license
│   │   │   ├── JourneyStart.tsx # Journey search card: "What would you like to discover?", themes, curated stories
│   │   │   ├── WelcomeCard.tsx  # Greeting after 2 s on the map: guided journey or explore
│   │   │   ├── immersive-echo-logo.png # Logo for dark backgrounds, from the echoimmersive_web repository
│   │   │   ├── Tutorial.tsx     # Four tips with a spotlight, shown with the first journey
│   │   │   ├── HelpDialog.tsx   # "How to read this map"
│   │   │   ├── SitesTable.tsx   # Text alternative to the map for screen readers and keyboards
│   │   │   ├── journeys.ts      # Journey API calls and types
│   │   │   ├── theme.ts         # Light or dark: dark by default, the visitor's choice is remembered
│   │   │   ├── recordExtras.ts  # Photos and related places of the open record, loaded on demand
│   │   │   ├── focusTrap.ts     # Keeps Tab inside a modal dialog
│   │   │   └── Icons.tsx        # Inline icons and the "5D" mark
│   │   ├── components/
│   │   └── pages/
│   ├── index.html
│   ├── nginx.conf               # Serves the build, proxies /api and /uploads to backend
│   ├── .dockerignore            # Keeps local node_modules and dist out of the image
│   └── Dockerfile               # Stages: deps, test (npm test), build, nginx
├── data/
│   └── reference/               # sites.csv, institutions.csv as exported with the prototype (see TODO)
├── docs/
│   ├── API.md                   # Complete API endpoint reference
│   ├── CHANGES.md               # Everything built since main, checks and known problems
│   ├── TODO.md                  # Future features & pending tasks
│   ├── PROGRESS.md              # Implementation progress checklist
│   ├── STYLEGUIDE.md            # Visual design cheatsheet
│   ├── SERVER-INFRASTRUCTURE.md # This app's ports, containers, volumes
│   └── research/                # Package research, analysis & deployment guides, WCAG audit
├── docker-compose.yml
├── Makefile
└── .env.example
```

<!--
  Keep this tree updated as the project grows. This is the map.
  Anyone reading the project for the first time will use this to orient themselves.
-->

## Architecture Notes

- **The page is a set of small components around one map module.** `TimeMap.tsx` holds the state and composes the header, side menu, map, time bar and details panel. The map is `flatMap.js`: an imperative Three.js module that knows nothing about React, panels or the API; `MapStage.tsx` creates it once and passes state changes to it. Styles are in `timemap.css`. The data team's prototype component (`TimeMap.jsx`, 3D columns) was replaced on 2026-11-24. Fonts are imported in `main.tsx`.
- **Data source of truth:** the PostgreSQL tables. On first start, when `sources` is empty, the backend loads `backend/app/seed_data/*.json` (extracted from the prototype by `backend/scripts/extract_prototype_data.py`; the World Heritage sites of 14 non-EU European countries were added on 2026-12-11 with `fetch_unesco.py` and `add_unesco_sites.py`, see `docs/research/timemap-api-deployment.md`). `make seed-reset` wipes the TimeMap tables and reloads the seed files. The CSVs in `data/reference/` were exported separately and do not match the seed data (see TODO).
- **Data loading in the frontend:** `TimeMapPage` fetches `/sources`, `/records` and `/basemap` and downloads the map chunk at the same time. It then calls `setTimemapData()` and renders `<TimeMap />`. `data.ts` exports `SOURCES`, `RECORDS`, `SITE_RECORDS`, `POINT_RECORDS`, `EU_MAP` and `INSETS` as `let` bindings; ES module exports are live, so `TimeMap.tsx` and `MapStage.tsx` read the loaded values. The data is set once, before the component mounts.
- **Record shape:** the API returns records with the prototype's short keys (`n`, `c`, `la`, `sy` ...). `RECORD_FIELDS` in `backend/app/models/timemap.py` maps each short key to a named column. Null fields are left out of responses.
- **Record ids** follow the prototype scheme `<src>-<index>` (`unesco-0`, `nemo-23`, `echo-14`); `seq` keeps the original display order.
- **Source registry:** the `sources` table (label, kind `site` or `point`, marker shape, color, default on, panel order). Point sources without a color get one from the fallback palette in `data.ts`.
- **Map view and controls:** the map is flat, seen from straight above, north up; it never tilts or turns. Drag moves it, the wheel zooms, a click on a marker selects it on release (a drag that starts on a marker moves the map instead). Keys with the map focused: arrows move, plus and minus zoom. The opening zoom fits the mainland and the block of overseas tiles to the element's shape. The view only moves when the visitor moves it or opens a place: closing the details panel keeps the view (no fly back to the whole map), and a panel opening or closing beside the map, or the timeline below it, leaves what is on screen where it was (the ResizeObserver in `flatMap.js` moves the view by as much as the element's middle moved, and the visible map height follows the element's height so the zoom stays). Opening a place flies in one movement to the middle the map will have once the details panel has slid in (`finalMiddle` in `MapStage.tsx`, passed to `flyTo` as `aimX`). The dotted sea is fixed to the window, not to the map element.
- **Time model:** `sy`/`ey` are start/end years, negative = BCE. On the map a marker is small and faded until its start year has arrived on the timeline, then full size; the timeline shows a span (start handle and sweep year), and a marker that began before the span's start is faded too (with the start handle at the far left there is no lower limit: 30 sites start before 3000 BCE). Era buttons (`TimeBar.tsx`): one press shows the beginning to the era's end, a second press only the era (its start to its end), a third goes back; Shift, Cmd or Ctrl with a press selects eras: alone it shows only that era, after a single press it spans both eras, and it adds an era to a span of eras or takes one out (the span has no gaps, so taking out a middle era cuts the span there; an era ends the year before the next starts, so a site is in one era only). A source with no start year on any record (today the ECHO Consortium) is not on the timeline and is always full size; the start year is also in the details panel and the timeline histogram. Markers no longer encode age by height.
- **Hidden overseas tiles:** the backend setting `HIDDEN_INSETS` (`.env`, default since 2026-12-11: every tile but Greenland, the Azores, Madeira and the Canary Islands) leaves tiles and the places on them out of the public API, so out of the map, the sites table, the counts and journeys. The database keeps them; an empty value and a backend restart bring them back. With eight tiles or fewer the tile block has two columns and sits close to the mainland, below Iceland and west of Ireland; with more it has three and starts further west. Position and columns are set by `insetLayout()` in `flatMap.js`; the stored `tile` in `insets.json` is ignored.
- **No third-party requests at runtime.** The built site loads nothing from outside its own origin. External URLs (UNESCO listings, museum sites) are click-through links only.
- **Backend pattern:** Routers -> Services -> Models. All routes under `/api/v1/`, health at `/health`. Public routes are read-only, rate-limited to 120 requests/minute per client IP, gzip-compressed, and sent with `Cache-Control: public, max-age=300`.
- **Production traffic:** visitor -> Cloudflare tunnel -> frontend nginx (`127.0.0.1:8109` on medusa) -> static build; `/api/*` and `/uploads/*` proxied to `backend:8000` on the Docker network. Both published ports are bound to `127.0.0.1`.
- **Record photos:** `scripts/fetch_images.py` matches each UNESCO record to Wikidata by its World Heritage ID and writes the photo list, with author and license, to `seed_data/images.json`. The seeder loads it into `record_images`. `make images` copies the files (960 and 330 px) into the `uploads` volume, and `/records/{id}/images` lists only photos that are on disk. The browser never contacts Wikimedia.
- **Related links:** `app/services/links.py` compares every pair of records on theme, distance and era, keeps a link only when two reasons hold, and stores the facts (not sentences) in `record_links`, up to 8 per record. Links are recomputed from the records, so there is no seed file for them.
- **Guided journeys:** `POST /api/v1/journeys` ranks the records against the visitor's words, (after applying the side-menu filters) reranks the best 30 with a multilingual reranker and drops those it finds far below the best, picks up to 7 dated stops with at most two per country, and returns them in order of start year with photos, related places and the facts to the next stop. Two rankings over `search_documents` are merged: by keyword and by meaning. Meaning uses a multilingual embedding model (FastEmbed) that runs inside the backend and is baked into its image, so a query in French or Polish works and nothing is sent to a third party. `make search-check`, `make search-check-holdout` and `make search-graded` measure result quality. Words that single out records decide what matches, and a query that names a place ("Gaudí", "Visby", "Kölner Dom") must match that name; records are also found by their topics and names in seven other languages and by generated search words in eight languages (hidden search words: `seed_data/search_glossary.json`, `search_names.json`, `search_words.json`); a generic word ("architecture") does not match on its own next to one. When only one or two places match, the journey starts with them and is completed to 3 with related places, which the interface labels as related. Each matching stop also says which words it matched by ("Matched: astronomical clock"), or that it was found by meaning. At a stop the details panel's bottom bar has ← Previous, Play, Next → (Finish on the last stop) and ×, which ends the journey from any stop; the stop's number is on the map, so the bar has no stop dots.
- **Curated stories (2026-12-11):** a story is a journey put together by hand: the places, their order, and a note at each saying why it is there (`seed_data/stories.json`, tables `stories` and `story_stops`, `app/services/stories.py`). It does not depend on search, so it never changes when records are added, and the side-menu filters do not apply to it. `GET /api/v1/stories` lists them for the journey card, where they have their own section, "Curated stories", below the six themes; `GET /api/v1/stories/{id}` returns one in the journey shape. Each stop also carries `year`, the year of what its note tells (Prague's clock, 1410; the town's record starts in 1000): the timeline, the stop list, the map label and the "next stop" line use it. The note replaces the "Matched:" line. First story: "Clocks: keeping time since prehistory", 8 stops from Stonehenge (2500 BCE) to Jodrell Bank (1957). Stories are seeded when their table is empty; after editing `stories.json` on a database that has them, run `make seed-reset`. Notes are drafts until checked (see TODO).
- **Database:** `postgres:16-alpine` container, internal only, volume `pgdata`. Migrations run on backend startup, followed by the seed check.

## API Documentation

**Current Status:** 9 endpoints across 2 domains

**Resources:**
- [API Reference](docs/API.md) - Complete endpoint list with examples
- [Swagger UI](http://localhost:8000/docs) - Interactive docs (when backend is running)

<!--
  Update the endpoint/domain count as the API grows.
-->

## Development Progress

See [docs/PROGRESS.md](docs/PROGRESS.md) for the full implementation checklist.

**Current status**:
- 🚧 **Phase 1 in progress** -- Live at https://5dtimemap.echoimmersive.eu with self-hosted fonts; security headers and the WCAG 2.2 AA re-audit are pending
- ✅ **Phase 2 complete** -- Data in PostgreSQL, public read API, map loads from the API, museum coordinates corrected
- 🚧 **European coverage (2026-12-11)** -- World Heritage sites of 14 non-EU European countries added (91 records, local only); their periods, layers and descriptions were drafted by a language model and await review
- 🚧 **Phase 4 in progress** -- Built, not yet on medusa: record photos (489 of 493 sites, 1,730 photos) and related links (2,074 links for 482 of 600 records), shown in the details panel as a photo gallery and "Did you know?" cards
- 🚧 **Phase 5 in progress** -- Journey search (keyword plus multilingual search by meaning) and the journey interface are built (welcome card and journey search, path with numbered stops, stop list, tutorial) on a flat map with the look of the agreed demo (2026-11-24), not yet on medusa. WCAG 2.2 AA re-checked by measurement; a screen-reader pass is pending. See [guided-discovery-analysis.md](docs/research/guided-discovery-analysis.md)

<!--
  Keep this section as a quick snapshot. The full details live in PROGRESS.md.
  Example:
  - ✅ **Phase 1 complete** -- Auth, navigation, directories
  - 🚧 **Phase 2 in progress** -- File sharing, messaging
-->

## Documentation

All documentation starts on this README and lives in .md files for robustness. Your memory WILL fail, and AI WILL compress and forget certain stuff. That is why every step from research, architecture, structure, installation, development and deployment must absolutely live in the DOCS.

Before coding, read this and all documents. New library/package? Check docs/research/. New feature? Update PROGRESS.md and flag any open items to the user. Setup or deployment changes? Create or update a -deployment.md file in docs/research/. API change? Update API.md. UI changes? Follow STYLEGUIDE.md patterns.

- [API.md](docs/API.md) -- Complete API endpoint reference
- [STYLEGUIDE.md](docs/STYLEGUIDE.md) -- Colors, typography, component patterns
- [CHANGES.md](docs/CHANGES.md) -- Everything built since `main` (photos, related links, journeys, search, interface), how it was checked and what is known to be wrong
- [PROGRESS.md](docs/PROGRESS.md) -- What's built, what's next. Go-to place to track all features developed and in development.
- [TODO.md](docs/TODO.md) -- Future features and pending tasks. All TODOs must be added here always, no questions asked, no "I will add it in a minute" excuses. We do not trust AI context. It gets shrunk at weird intervals, and we don't trust it retains all TODOs. So just document it there.
- [Package Research Guide](docs/research/RESEARCH.md) -- Index of all research, analysis & deployment docs. Explains the 3-stage pipeline (research -> analysis -> deployment) and how to evaluate packages for consistency and interoperability.
  - [Analysis docs](docs/research/) -- Package/Library specific docs generated using the above guide, rationale behind choosing the pack/lib.
  - [Deployment docs](docs/research/) -- Deployment instructions and bug/troubleshooting docs for any feature that has passed the Analysis stage.

### After deploying a feature, update docs in this order:

1. **README.md** -- Tech Stack table, Project Structure tree, Architecture Notes, Development Progress
2. **[PROGRESS.md](docs/PROGRESS.md)** -- Check off completed items, add new sub-items if needed
3. **[TODO.md](docs/TODO.md)** -- when finding TODOs already completed
4. **[API.md](docs/API.md)** -- If endpoints were added, changed, or removed
5. **[docs/research/RESEARCH.md](docs/research/RESEARCH.md)** -- If new analysis or deployment docs were created, update the tables
6. **Relevant deployment doc** in docs/research/ -- Update status, add known issues, troubleshooting

This is not optional. Context gets compressed, memory gets lost, sessions end. The docs are the only thing that survives. Update them before you consider a feature "done".

PS: Remember the mantra: "Every piece of code created must conform to the documentation and libraries we are using. Creating code without first looking at the libraries doc pages on their repos is super risky, and leads to spaghettification of code. Unacceptable and totally avoidable. Always read the docs!"
