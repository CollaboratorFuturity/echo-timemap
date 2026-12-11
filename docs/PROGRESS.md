# Implementation Progress

Multi-phase build plan for echo-timemap. Each phase produces a runnable increment. ALL DEVELOPMENT MUST CONFORM WITH THE RELATED LIBRARIES AND DATABASE SCHEMES. ALWAYS SEARCH FOR THE PROPER DOCUMENTATION OF LIBRARIES AND READ THEM TO MAKE SURE THE CODE CONFORMS TO WHAT THE LIBRARIES EXPECT.

---

## Phase 1: Prototype on the platform **IN PROGRESS**

<!--
  STATUS options: NOT STARTED / IN PROGRESS / COMPLETE
-->

### Backend
- [x] FastAPI + PostgreSQL + Alembic scaffold, notifications removed
- [x] `/health` endpoint with passing pytest (`make test`)
- [x] Generate production `.env` on the server (`SECRET_KEY`, `ADMIN_API_KEY`, `POSTGRES_PASSWORD` via `openssl rand -hex 32`)
- [x] Stop publishing the backend port on the server's external interfaces (backend and frontend bound to `127.0.0.1`; only the tunnel route faces the public)

### Frontend
- [x] Prototype `5d-timemap-v2.jsx` mounted unchanged as `src/features/timemap/TimeMap.jsx` at route `/`
- [x] Google Fonts link removed; DM Sans (300-700) and Playfair Display (500, 700) self-hosted through Fontsource
- [x] Body margin reset in `index.html` to match the prototype page
- [x] `make check` and `npm run build` pass; production build renders in Chromium with zero console errors and zero third-party requests, matching the prototype screenshot (104 of 1,296,000 pixels differ, anti-aliasing)
- [x] Full Docker stack (db, backend, frontend nginx) builds and serves the map with `/api` proxied to the backend
- [x] Camera controls reworked (2026-11-18): left-drag pans, right-drag rotates, fixed 45° elevation, north-up start, wheel zoom, keyboard pan/rotate/zoom; math in `cameraRig.js`; verified with a camera-math check and 49 browser checks
- [ ] On-screen camera controls for WCAG 2.5.7, touch rotate and zoom, reset view (see TODO)
- [ ] Security headers in `frontend/nginx.conf` (CSP, `X-Content-Type-Options`, `Referrer-Policy`)
- [ ] WCAG 2.2 AA re-audit of the v2 component (existing audit covers the earlier a11y build)

### Deploy
- [x] Choose server and ports: medusa, 8109 and 8110, recorded in `docs/SERVER-INFRASTRUCTURE.md`
- [x] Assign the public hostname: `5dtimemap.echoimmersive.eu`, recorded in `docs/SERVER-INFRASTRUCTURE.md`
- [x] Add the hostname as a published application route on medusa's Cloudflare tunnel and to `ALLOWED_ORIGINS`
- [x] Deploy on medusa with `sudo docker compose up -d --build`; map loads on the public URL (2026-11-09)

---

## Phase 2: Data in PostgreSQL + public read API **COMPLETE**

### Backend
- [x] Models and migration for `sources`, `records`, `basemap_countries`, `basemap_insets` (`alembic/versions/33d890b0e3d2_timemap_tables.py`)
- [x] `scripts/extract_prototype_data.py` extracts the prototype arrays into `app/seed_data/*.json` (3 sources, 509 records, 38 countries, 8 insets)
- [x] Seed loads on first start when the DB is empty; `make seed-reset` reloads; restart leaves data untouched
- [x] `GET /api/v1/sources`, `/api/v1/records` (`?src=`, `?country=`), `/api/v1/records/{id}`, `/api/v1/basemap`; rate-limited, gzip, 5-minute cache header
- [x] Tests: seed counts, idempotent seed, API output equal to seed files, filters, 404, basemap (`make test`, 8 passed)
- [x] API output on PostgreSQL compared with the original prototype file: 509 of 509 records equal, basemap and insets identical
- [x] Corrected 26 museum coordinates (9 wrong-city geocodes, 17 capital fallbacks) via OpenStreetMap/Nominatim, `gx` = `nominatim` (`scripts/geocode_applied.json`)
- [x] Startup migration runs with the backend's own interpreter (`sys.executable`), so it also works outside Docker
- [x] European coverage (2026-12-11): the World Heritage sites of 14 non-EU European countries added (United Kingdom, Switzerland, Norway, Ukraine, Bosnia and Herzegovina, Albania, Montenegro, Serbia, Iceland, North Macedonia, Vatican City, Andorra, Moldova, San Marino): 91 records, 493 UNESCO sites, 600 records. Facts from Wikidata (`scripts/fetch_unesco.py`), drafted fields in `scripts/unesco_new_sites.json`, merged by `scripts/add_unesco_sites.py`; other names, search words (50,235 entries in all) and photos for all 91 (316 photos); base map gains Serbia, Kosovo, Malta, Georgia and Andorra (43 countries), three overseas tiles for UK sites (11), tile block in three columns. Backend tests 92 passed (clean container), frontend tests 20 passed, frontend builds. Search check 43 of 48 (was 45: "Industrial revolution" and "Prehistoric art" now fail, see TODO), held-out 22 of 24 (unchanged), graded: tuned 65% fit / 18% wrong (was 63% / 20%), check 67% / 10% (was 65% / 12%), 49 new stops not graded. Checked in the browser by the owner; drafted fields not yet reviewed by a person

### Frontend
- [x] `TimeMapPage` loads sources, records and basemap from the API, with a loading state (`role="status"`) and an error state (`role="alert"`, retry button)
- [x] Inline data arrays removed from `TimeMap.jsx`; it reads from `data.ts` (other changes: header count uses `SITE_RECORDS.length`; camera fly-to uses `sceneXZ` for every source so overseas museums fly to their inset tile)
- [x] Three.js and the map split into a lazy chunk: first load 185.82 kB JS (61.59 kB gzip), map chunk 585.67 kB (153.14 kB gzip), was 1,011.16 kB in one file
- [x] Map rendered through the Docker stack matches the prototype screenshot (105 of 1,296,000 pixels differ); detail panel matches (28 pixels)

---

## Phase 3: Admin API + data import **NOT STARTED**

### Backend
- [ ] `/admin/*` routes with `X-Admin-Key` (sources, CSV import, record edit/delete)
- [ ] CSV import validates years (negative = BCE), coordinates, and required fields per source kind

### Frontend
- [ ] `_adminPanel` integration for record editing and source import

---

## Phase 4: Related links and photos **IN PROGRESS**

Design agreed 2026-11-23: [guided-discovery-analysis.md](research/guided-discovery-analysis.md). Photos: [record-images-deployment.md](research/record-images-deployment.md). Links: [record-links-deployment.md](research/record-links-deployment.md). The follow-a-path mode planned here earlier is now Phase 5.

### Backend
- [x] `record_images` model and migration (`7c2e9a41b6d5`); `scripts/fetch_images.py` matches each record's World Heritage ID to Wikidata (`P757`), takes the lead image (`P18`) then the Wikipedia article photos, and writes `app/seed_data/images.json` (398 of 402 sites, 1,414 photos since the lookup fixes of 2026-11-24 and 25; 381 and 1,155 before); the seeder loads it, also into an already seeded database
- [x] `make images` downloads two sizes (960 and 330 px) into `uploads`; re-runnable, retries rate-limited requests
- [x] `GET /api/v1/records/{id}/images` lists the photos whose files are on the server, with author and license (`make test`, 17 passed)
- [x] Lookup fixed (2026-11-24): photos from German, French and Spanish articles were being dropped (their file names start with "Datei:", "Fichier:", "Archivo:"), and only the first language's article was read; 97 sites gained photos. `make images-reload` replaces the photo list in a database that already has one
- [x] Second try for sites left without a photo (2026-11-25): component sites, the item's Commons category, and four Wikidata items chosen by hand (`scripts/image_items.json`, which also lists files to skip); 11 more sites covered. The lookup now gives the same list on every run. `make images-reload` deletes the files of photos that changed place
- [ ] Run `make images` on medusa after deploying (3,460 files, 478 MB when run locally, 2026-12-11)
- [x] `record_links` model and migration (`b84d1f7a3c20`); `app/services/links.py` scores every pair of records (same heritage layer 2, within 150 km 2, start years within 50 = 1), requires a score of 3 so two reasons always hold, keeps the top 8 per record; runs with seeding, on startup when the table is empty, and with `make links` (1,589 links for 400 of 509 records)
- [x] `GET /api/v1/records/{id}/related` returning link facts (distance, signed year gap, shared layer, shared criteria), strongest first (`make test`, 32 passed)
- [ ] Later: threads through Wikidata entities (type of place, architect, style) in `entities` and `record_entities`

### Frontend
- [x] Photo gallery in the details panel (`Gallery.tsx`): crossfade with a slow zoom, previous / next / pause, author and license on every photo; a colored band when a record has no photo
- [x] "Did you know?" cards in the details panel (`DetailsPanel.tsx`), up to two, built from link facts by `relatedSentence` in `records.ts`, each with "Take a detour there"; the same site listed under another country is left out

---

## Phase 5: Guided journeys and interface redesign **IN PROGRESS**

Design: [guided-discovery-analysis.md](research/guided-discovery-analysis.md). Keyword search: [journey-search-deployment.md](research/journey-search-deployment.md). Vector search: [vector-search-deployment.md](research/vector-search-deployment.md). Library: [fastembed-analysis.md](research/fastembed-analysis.md).

### Backend
- [x] `search_documents` model and migration (`e3a9c5d2f118`); `app/services/search.py` assembles one text per record from the descriptive fields it fills in; built with seeding, on startup when empty, and with `make search`; ranking in Python (rare words and words in the name weigh more)
- [x] `POST /api/v1/journeys`, keyword search: filters (sources, layers, country) applied before ranking; best 30; up to 7 dated stops with at most two per country (lifted when one country is chosen); ordered by start year; each stop with record, photos, related places off the path and the facts to the next stop; fewer than 3 stops returns the preset themes (`make test`, 44 passed)
- [x] `GET /api/v1/journeys/themes`: the six preset themes, stored as searches
- [x] Vector search: FastEmbed with `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`, one embedding per record in `search_documents`, merged with the keyword ranking; model baked into the backend image so the server makes no download at run time
- [x] Repeatable quality check, `make search-check`: 28 fixed queries with expected places; baseline 21 pass. Wikipedia context and a larger model were tried against it and rejected
- [x] Relevance fix (2026-11-25): the query words that single out records decide what matches, so "Gaudí architecture" no longer returns every architecture site; a journey with one or two matches starts with them and is completed with related places, marked `via: related` and labeled in the interface. A query that names a place ("gaudí work", "visby") must match that name, so other records with "Works" in their name are kept out. Quality check: 32 of 39 (the 28 original queries unchanged at 21)
- [x] Hidden search words (2026-11-25): each record is also found by its topics in seven other languages (`seed_data/search_glossary.json`, 60 concepts) and, for UNESCO records, by its name in those languages (`scripts/fetch_names.py` -> `seed_data/search_names.json`, 2,142 names from Wikidata); columns `search_documents.keywords` and `.other_names`, migration `a6c81d4f0b37`. A query that names a place is answered by keyword only. Quality check: 40 of 42 (was 32 of 39)
- [x] Generated search words (2026-11-25): every record has words a visitor might search it by, in eight languages, written by a language model (`seed_data/search_words.json`, 42,027 entries; instructions in `backend/scripts/search_words_prompt.md`); column `search_documents.words`, migration `c2f5d90e7a14`. A second, never-tuned query list (`make search-check-holdout`, 24 queries) went from 14 to 21 passing; the tuned list stays at 40 of 42
- [x] Reranker (2026-11-25): `BAAI/bge-reranker-v2-m3-int8` baked into the backend image reranks a journey's best 30 candidates; its order is merged with the search order (`app/services/reranker.py`, `search.blend`). Tuned list 41 of 42 (was 40), held-out list 22 of 24 (was 21). Costs about 0.9 GB more memory and up to about 1.5 s per broad search (see `docs/research/reranker-deployment.md`)
- [x] Faster repeated searches (2026-11-25): the reranker remembers its scores per query and place (`CachedReranker`, `RERANKER_CACHE_SIZE`), so a repeated search takes about 0.2 s instead of 1.5 s; both search models are run once at startup, so the first visitor no longer waits about 3.5 s for them. Search results are unchanged
- [x] Search settings reach the backend (2026-11-25): `docker-compose.yml` passes `EMBEDDINGS_ENABLED`, `EMBEDDING_THREADS`, `RERANKER_ENABLED`, `RERANKER_THREADS` and `RERANKER_CACHE_SIZE` from `.env` (listed in `.env.example`). Before, `.env` had no effect on them, though the deployment docs said it switched the models off
- [x] Fewer wrong journey stops (2026-11-25): places the reranker finds far below its best are no longer stops (unless they have every query word), related places complete a journey to 3 instead of 7, a record matching more query words ranks first, and "-ies" plurals are singular. Judged place by place by a language model, on the second of two query sets: wrong stops 42 -> 18 (24% -> 12%), stops that fit 94 -> 95. That set is not untouched: two of the rules were added after its first result (42 -> 19 wrong, 94 -> 88 fit, one journey lost), and some of its subjects follow from failures in the first set. It also shortened three themes that were already wrong (fixed 2026-12-03). Tuned list 39 of 42 (was 41; see `docs/research/reranker-deployment.md`), held-out list 22 of 24
- [x] Graded search check (2026-11-25): the 60 queries and 517 grades behind the fewer-wrong-stops measurement are in `backend/scripts/search_graded.json`; `make search-graded` (`scripts/grade_search.py`) reports per set how many stops fit and how many do not, and lists stops not graded yet. Today: set tuned 63% fit, 20% wrong; set check 65% fit, 12% wrong
- [x] Check of everything built so far (2026-12-02): tests, builds, database upgrade and fresh start, API, interface and search checks; results and problems found in [CHANGES.md](CHANGES.md)
- [x] Themes fixed (2026-12-03): a theme's stored words never name a place, so "Wine and farming" returns vineyards again instead of salt mines. The six themes are part of `make search-check`: 45 of 48 (42 before the fix); held-out list and graded check unchanged (`make test`, 89 passed)
- [x] "Matched:" line on journey stops (2026-12-10): each stop carries `matched`, the words or phrases that put it there, or an empty list when found by meaning; hidden search words are stored one phrase per line (migration `d5a3f7c91e62`). Search results unchanged: 45 of 48 and 22 of 24, identical output (backend tests 92 passed in the Docker image, frontend tests 20 passed). Not yet looked at in a browser
- [x] Query trial (26 requests in 8 languages) and memory measured in the backend container: about 0.7 GB with the model loaded (results in the deployment document)

### Frontend
- [x] Camera decision: first built on the 45° map, then changed the same day (2026-11-24) to the flat top-down map of the mock-up; column height no longer shows age
- [x] Welcome card (`JourneyStart.tsx`): "What would you like to discover?", free-text field, preset themes, skip to free exploration; opens once per browser session and from "Ask for a journey" in the header
- [x] Journey mode: introduction with "Begin", a path that draws itself from stop to stop with numbered badges, a label on the stop reached (all in `flatMap.js`), other markers faded, timeline glided to each stop's start year; the details panel (`DetailsPanel.tsx`) shows the stop, the facts to the next stop, ← Previous / Play / Next → / × (ends the journey from any stop; the row of stop dots was removed 2026-12-10, the stop number is on the map), detours and a way back, and "Finish" on the last stop
- [x] Stop markers on the timeline track (`TimeBar.tsx`); stop list in the side menu under "Your journey" (`SideMenu.tsx`)
- [x] Timeline span (2026-12-10): a start handle (a bar, 24 px target, its own `role="slider"`) next to the round sweep handle; the map shows sites that began between the two; an era button pressed once shows everything up to the era's end, pressed again only that era (its start to its end); Shift, Cmd or Ctrl with a press selects eras: with nothing chosen it shows only that era, after one press it shows both eras, and it adds to a span of eras, always with the eras between; on an era already chosen it takes it out (an end era shrinks the span, a middle era cuts it there, the last one left returns to the whole timeline) (also with Enter or Space, and Ctrl-click on a Mac) (filled button, histogram outside the span faded), a third time goes back; a click on the track moves the nearer handle; Play and journey glides start the span at the beginning again. Builds and passes the unit tests; not yet tried in a browser
- [x] The map keeps its view when the details panel closes (2026-12-10): no fly back to the whole map, and a panel opening or closing beside the map no longer shifts it (`flatMap.js` resize); opening a place flies in one movement to the middle the map will have once the panel has slid in (`finalMiddle` in `MapStage.tsx`, `aimX` in `flatMap.flyTo`); opening or closing the timeline keeps the zoom and what is on screen (the visible map height follows the element's height); the dotted sea is laid out from the window's corner, so the side menu no longer drags it along (`background-attachment: fixed` on `.stage`). Builds and passes the unit tests; not yet tried in a browser
- [x] Four-tip tutorial with a spotlight (`Tutorial.tsx`), shown once per browser with the first journey (map, timeline, side menu, details panel); the timeline opens for it and closes after
- [x] Replay the tutorial: "How to use this map" in the help dialog opens the welcome card with a tutorial switch (2026-12-10; checked locally in headless Chrome, not yet on medusa)
- [x] First view is the map: continental Europe, side menu closed, only museums and ECHO partners; after 2 s a centered welcome card dims the page (guided journey or explore). Journeys search all sources until the visitor picks some (2026-12-11; checked locally, not yet on medusa)
- [x] "I’ll explore myself" opens the side menu and timeline with a two-tip overlay (2026-12-11; checked locally in headless Chrome, not yet on medusa)
- [x] Redesign of the layout: three-band header (brand, the collection in numbers, actions), side menu that slides away, with folding sections (`MenuSection.tsx`), country dropdown with record counts (`CountrySelect.tsx`), All / None for layers, timeline track folded away until opened, light and dark themes
- [x] Page rebuilt to match the mock-up (2026-11-24): flat map module `flatMap.js` (white land, dotted sea, flat dots with a white rim, source shapes for institutions, inset tiles in one block, path that draws itself, numbered badges, stop label on the map), `timemap.css` in place of inline styles, hero welcome card, details panel with gallery (crossfade, slow zoom, pause), facts, "Did you know?" cards, next stop and controls; prototype `TimeMap.jsx` and `cameraRig.js` removed
- [x] ECHO Consortium markers are no longer faded (2026-12-10): a source with no start year on any record is drawn at full size on the map (`flatMap.js`); before, its markers looked switched off, most visibly with all heritage layers hidden. Checked in the browser by the owner
- [x] Overseas tiles reduced to four (2026-12-11): Martinique, Curaçao, French Polynesia, French Austral Lands, Bermuda, Henderson Island and Gough Island are hidden with the backend setting `HIDDEN_INSETS`, with the 7 UNESCO sites on them (`app/services/visibility.py`); records and tiles stay in the database (600 and 11). The tile block in `flatMap.js` has two columns again for eight tiles or fewer. Backend tests 93 passed (clean container), frontend tests 20 passed, frontend builds. Checked in the browser by the owner
- [x] Curated stories (2026-12-11): journeys put together by hand, with a note at each stop and the year it stands for (`seed_data/stories.json`, tables `stories` and `story_stops`, migration `f1b6c8e2a453`, `app/services/stories.py`, `GET /stories` and `GET /stories/{id}`, `make stories-reload`). Their own section "Curated stories" on the journey search card, below the six themes; the details panel shows the story's introduction and each stop's note; timeline, stop list, map label and next-stop line use the story's years. First story: "Clocks: keeping time since prehistory", 8 stops (13 drafted; Newgrange, Maeshowe, Bourges, Bern and Strasbourg taken out the same day); notes are drafts until checked. Backend tests 101 passed, frontend tests pass, builds
- [x] Preset themes fixed for the new countries (2026-12-11): the six themes skip the reranker margin, so one place echoing the theme's name (Ironbridge for "Industrial revolution") no longer cuts the journey to 2 matches; "Prehistoric art" searches for art words instead of "megalithic neolithic bronze", so Altamira, Swabian Jura and Tanum are stops and the dolmens are not (`journeys.py`). Backend tests 94 passed; search check 45 of 48, held-out 22 of 24, graded check unchanged
- [x] Overseas tile block moved toward the mainland (2026-12-11): with two columns (eight tiles or fewer) the block starts at `left: -28`, `top: -40` instead of -43, -47 (`insetLayout()` in `flatMap.js`), so it sits below Iceland and about 5 scene units west of Ireland, level with Scotland down to the Bay of Biscay; the three-column layout keeps its old place. Frontend tests 20 passed, frontend builds, local frontend container rebuilt. Checked in the browser by the owner
- [x] Frontend unit tests: Vitest 5 (`make test-frontend`), 19 tests for the sentence builders, colors, distance and the data split; frontend image on Node 22
- [x] Immersive ECHO logo on the welcome card (2026-11-25): `immersive-echo-logo.png`, copied from the website repository `echoimmersive_web` (`public/logos/logo-horizontal-light.png`) and served from this origin
- [x] Montserrat (500 to 700) and Roboto (400, 500, 700) self-hosted through Fontsource; DM Sans and Playfair Display removed; no third-party requests
- [x] Immersive ECHO colors in both themes (CSS variables in `timemap.css`, map colors in `flatMap.js`, heritage-layer colors in `records.ts`); dark is the default theme since 2026-12-10 (light until then)
- [x] WCAG 2.2 AA re-check of the redesigned component (2026-11-24): contrast, field borders, 24 px targets, page title, landmarks, focus handling in dialogs fixed; results in the audit addendum
- [x] Fainter markers outside the timeline selection (2026-12-10): 10% opacity (5% during a journey), 50% while hovered (`flatMap.js`). Builds; the hover has not been tried in a browser
- [x] Splash screen (2026-12-11): the page opens on a dark screen with the Immersive ECHO logo, the name and a line that fills, held for at least 2.4 s on the first view of a browser session (0.7 s on later loads), then leaves (texts first, then the dark dissolves; lengths are constants in `TimeMapPage.tsx`) to the map already drawn beneath, and the welcome card waits for it (`TimeMapPage.tsx`, `.splash` in `timemap.css`). No hold and no fade under `prefers-reduced-motion`. Seen in headless Chrome only
- [ ] Screen-reader pass (NVDA, VoiceOver) and a physical-keyboard pass of the redesigned page; 2.5.7 Dragging Movements is still not met
- [ ] Review with Lynch (the flat map replaced the 45° map and its rotate control), then push the branches
- [ ] Deploy Phases 4 and 5 to medusa: rebuild both images (the backend build downloads the 241 MB search model and the 0.57 GB reranker; the frontend builds on Node 22), run `make seed-reset` (medusa's database holds the 509 records of 2026-11-09 and the backend only seeds an empty one), check the log for `Search documents embedded: 600` and `Reranker loaded`, run `make images` (3,460 files, 478 MB), confirm about 1.8 GB of backend memory is acceptable (5.6 GB available on 2026-11-25).

---

<!--
  Add more phases as needed. Keep the pattern:

  ## Phase N: Name **STATUS**
  ### Backend
  - [ ] / [x] Task description
  ### Frontend
  - [ ] / [x] Task description

  When a phase is done, mark it **COMPLETE** and check off all items.
  When infrastructure work doesn't fit a phase, add a standalone section:

  ## Infrastructure: {{Feature Name}} **COMPLETE**
  - [x] Task description
  **Documentation:** [deployment-doc.md](research/deployment-doc.md)

  Tips:
  - Break phases into backend/frontend sections
  - Each checkbox should be a concrete, verifiable deliverable
  - Link to deployment docs when a feature ships
  - Don't delete completed phases -- they're the project history
-->
