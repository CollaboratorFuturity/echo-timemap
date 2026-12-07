# Changes since `main`

Everything built between 2026-11-23 and 2026-12-03 on top of `main` (`29c5f62`): photos, related links, guided journeys, search, and the rebuilt interface. 35 commits on local branches; nothing is pushed, merged or deployed. Details are in the linked documents; this page is the overview, the result of the check of 2026-12-02, and the list of known problems.

## What was built

### Record photos
Photos of UNESCO sites from Wikimedia Commons, with author and license, copied to our server so a visitor's browser never contacts Wikimedia.
- 398 of 402 sites have photos, 1,414 in all (2,828 files, 392 MB). Museums and partners have none.
- `scripts/fetch_images.py` writes `seed_data/images.json`; `make images` downloads the files; `make images-reload` replaces the list.
- Fixed on the way: photos from German, French and Spanish Wikipedia articles were dropped; sites without photos get a second try; files of photos that changed place are deleted on reload.
- [record-images-deployment.md](research/record-images-deployment.md)

### Related links
For each record, up to 8 related places with the facts behind the link (same theme, distance, years apart). 1,589 links for 400 records; 109 records have none. Recomputed with `make links`.
- [record-links-deployment.md](research/record-links-deployment.md)

### Guided journeys
A visitor types an interest or picks a theme and gets up to 7 stops in time order, at most two per country, with photos, related places and the facts leading to the next stop. One or two matches are completed to 3 stops with related places, labeled as related.
- [journey-search-deployment.md](research/journey-search-deployment.md)

### Search
In the order it was built:

| Step | What it does |
|---|---|
| Keyword search | Rare words and words in a place's name weigh more |
| Search by meaning | A multilingual model inside the backend (241 MB, baked into the image); nothing is sent to a third party |
| Specific words decide | "Gaudí architecture" no longer returns every architecture site |
| Place names | A query that names a place must match that name |
| Hidden search words | Topics (60 concepts) and UNESCO names (2,142) in 7 other languages |
| Generated search words | 42,027 words for 509 records in 8 languages, written by a language model, not reviewed by a person |
| Reranker | A second model (0.57 GB) reads the query with each of the best 30 places; its order is merged with the search order |
| Remembered scores, warm-up | A repeated search skips the model; both models run once at startup |
| Fewer wrong stops | Places far below the reranker's best are dropped, related places stop at 3, places matching more words rank first, "universities" finds "university" |
| Themes | A theme's stored words describe a subject and never name a place |

- [vector-search-deployment.md](research/vector-search-deployment.md), [reranker-deployment.md](research/reranker-deployment.md), [fastembed-analysis.md](research/fastembed-analysis.md)

### Interface
- The page is rebuilt to match the agreed demo: a flat map (`flatMap.js`), small components, one stylesheet, light and dark themes, Immersive ECHO fonts, colors and logo. The prototype `TimeMap.jsx` and its rotating camera are gone.
- Welcome card, journey path with numbered stops, photo gallery, "Did you know?" notes, tutorial, side menu that slides, country list with counts.
- WCAG 2.2 AA re-checked by measurement; no screen-reader pass yet. [wcag-audit-5d-timemap.md](research/wcag-audit-5d-timemap.md)
- Unit tests with Vitest; the frontend image uses Node 22. [vitest-analysis.md](research/vitest-analysis.md)

## What a deployment changes

| Area | Change |
|---|---|
| Database | Six migrations, `7c2e9a41b6d5` to `c2f5d90e7a14`: new tables `record_images`, `record_links`, `search_documents`. Existing tables are not changed |
| API | New: `GET /records/{id}/images`, `GET /records/{id}/related`, `GET /journeys/themes`, `POST /journeys`. Existing endpoints unchanged. See [API.md](API.md) |
| Packages | Backend: `fastembed`, `numpy`. Frontend: Montserrat and Roboto replace DM Sans and Playfair Display; `vitest` for tests |
| Settings | `EMBEDDINGS_ENABLED`, `EMBEDDING_THREADS`, `RERANKER_ENABLED`, `RERANKER_THREADS`, `RERANKER_CACHE_SIZE` in `.env`, passed on by `docker-compose.yml` |
| Size | Backend image 2.2 GB; backend memory about 1.8 GB after use (70 MB without the models) |
| By hand | `make images` once after the first start |

## Check of 2026-12-02

Both images rebuilt from commit `9295196`, local Docker stack.

| Check | Result |
|---|---|
| Backend tests | 88 passed (89 after the theme fix of 2026-12-03) |
| Frontend tests, type check, build | 19 passed; no type errors; builds (map chunk 586 kB, over Vite's 500 kB warning) |
| Fresh start on an empty PostgreSQL 16 | Migrates and loads everything: 509 records, 1,414 photo entries, 1,589 links, 509 search documents, all embedded |
| Upgrade of a database at the version of `main` | Passed: 509 records kept, everything else added. A throwaway copy, not the medusa database |
| API | Every endpoint answers as documented; unknown id 404, empty journey request 422; photos served through the frontend |
| Interface | Welcome card, Gothic cathedrals journey, tutorial, a stop with photo and facts: work, no console errors. One browser, one screen size; no keyboard or screen-reader pass |
| `make search-check` | 39 of 42; with the six themes added, 42 of 48 before and 45 of 48 after the theme fix |
| `make search-check-holdout` | 22 of 24 |
| `make search-graded` | Set tuned: 63% of stops fit, 20% wrong. Set check: 65% fit, 12% wrong, 2 queries without a journey |
| The six themes | Three of six gave poor journeys: Roman engineering, Prehistoric art, Wine and farming. Fixed 2026-12-03 (Wine and farming also looked at in the app) |
| Speed of a search | New: 1.1 to 2.3 s; repeated: 0.25 to 0.45 s. One search took over 10 s, the first in the browser right after two other copies of the backend had been running; not seen again, cause not established |

Not checked: medusa, other browsers, phones, accessibility, behavior under load.

## Known problems

1. **Fixed 2026-12-03: three themes.** The place-name rule (`d96370b`) took some of a theme's stored words for place names, so "Wine and farming" became a search for "salt"; the reranker margin (`7b96e14`) shortened them further. No check ran a theme by name; `make search-check` does now. Industrial revolution, first reported here as affected, returned fitting stops throughout.
2. **A single match without related links gives no journey**, although the place is found: "Etruscan tombs", "houblon". 109 records have no link.
3. **Some journeys still hold places that do not fit**: "Moorish palaces" lists Fontainebleau and Drottningholm, "zamki krzyżackie" lists castles that are not Teutonic.
4. **The accuracy numbers have limits.** They come from a language model's grades, not a person's, and the second query set influenced two rules. See "How far to trust these numbers" in [reranker-deployment.md](research/reranker-deployment.md).
5. **Two tuned queries fail that passed before** the fewer-wrong-stops rules: "römische Brücken und Aquädukte" and "Le Corbusier houses".
6. **The generated search words are not reviewed**, and there is no script to make them for new records. Their instructions use "Kopernik", a held-out query, as an example.

All open work is in [TODO.md](TODO.md).

## Corrections made by this check

- **Themes** were never measured; they are now, and three were fixed (2026-12-03).
- **"Never tuned on"** was wrong for the second graded set. Its first result was 88 fit and 19 wrong of 132 stops; two rules came after it.
- **"Etruscan tombs"** finds no journey because the site has no related links, not because the data lacks one.
- **`.env` switches** for the search models had no effect until `864ccfe`, though the documents said they did.
- README, API, TODO and the search documents had entries behind the code: search "by keyword for now", a merge problem already fixed, missing files in the tree, old check results.

## Branches

Each branch contains the ones before it, so merging the last one (`fix/themes`) brings everything. The number is how many commits it has on top of `main`.

| Branch | Commits | Adds |
|---|---|---|
| `docs/guided-discovery` | 1 | Design of Phases 4 and 5 |
| `feat/record-images` | 2 | Photos, backend |
| `feat/record-links` | 3 | Related links, backend |
| `feat/journey-search` | 4 | Journeys by keyword |
| `feat/vector-search` | 5 | Search by meaning |
| `feat/search-quality` | 7 | Repeatable search check; models tried and rejected |
| `feat/detail-photos-related` | 8 | Photos and related places in the details panel |
| `feat/journey-interface` | 9 | Journeys on the map |
| `feat/redesign-theme` | 10 | Fonts and colors |
| `feat/redesign-layout` | 11 | Layout and tutorial |
| `fix/redesign-accessibility` | 12 | Accessibility fixes |
| `feat/flat-map-demo-ui` | 16 | Flat map and rebuilt page, sliding menu |
| `test/frontend-vitest` | 20 | Frontend tests, Node 22, documentation audit |
| `fix/photo-lookup` | 22 | More photos, clean reload |
| `feat/welcome-logo` | 23 | Logo |
| `fix/details-links` | 24 | Link buttons |
| `fix/journey-relevance` | 25 | Specific words decide; related places labeled |
| `fix/journey-named-places` | 26 | Place names |
| `feat/search-words` | 27 | Hidden search words |
| `feat/generated-search-words` | 28 | Generated search words, held-out check |
| `feat/search-reranker` | 29 | Reranker |
| `feat/reranker-cache` | 30 | Remembered scores, warm-up |
| `fix/search-settings-in-compose` | 31 | Search settings reach the backend |
| `feat/journey-precision` | 32 | Fewer wrong stops |
| `feat/graded-search-check` | 33 | Graded search check |
| `docs/changes-overview` | 34 | This page and the corrections above |
| `fix/themes` | 35 | Themes are not place names; themes in the search check |
