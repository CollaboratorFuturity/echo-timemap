# TimeMap Database and API -- Deployment

**Status:** Deployed 2026-11-09 on medusa (see timemap-frontend-deployment.md for the server steps). Verified on PostgreSQL 16 in the sandbox 2026-11-05. European countries added 2026-12-11, local only: a deployed database needs `make seed-reset` to load them.

## Components

| Part | File |
|------|------|
| Models + short-key map | `backend/app/models/timemap.py` (`Source`, `Record`, `Country`, `Inset`, `RECORD_FIELDS`) |
| Migration | `backend/alembic/versions/33d890b0e3d2_timemap_tables.py` |
| Seed files | `backend/app/seed_data/sources.json`, `records.json`, `countries.json`, `insets.json` |
| Seed extraction | `backend/scripts/extract_prototype_data.py` |
| Seeder | `backend/app/services/seed.py` |
| Router | `backend/app/routers/timemap.py` |
| Response schemas | `backend/app/schemas/timemap.py` |
| Tests | `backend/tests/test_timemap_api.py` |

## Startup sequence

1. `alembic upgrade head` runs with the backend's own interpreter (`sys.executable`); failures are logged with Alembic's stderr.
2. If `sources` is empty, the seed files are loaded in one transaction and the backend logs `TimeMap seed loaded: {...}`.
3. Requests are served. A restart with existing data skips step 2.

## Seed provenance

The seed files were produced from the data team's `5d-timemap-v2.jsx` (2026-11-02 handoff):

1. **Dev machine, terminal, `backend/`:** `python scripts/extract_prototype_data.py <path>/5d-timemap-v2.jsx`
2. Output: `sources=3 records=509 {'unesco': 402, 'nemo': 92, 'echo': 15} countries=38 insets=8`

The script parses the JSON array constants directly and checks the `SOURCES` registry in the file against its own transcription (ids, labels, kinds, shapes, notes, colors); it stops if they differ.

## Coordinate corrections (2026-11-05)

26 NE-MO records were re-geocoded: 9 automatic (`photon`) geocodes placed in the wrong city, and all 17 records placed at their country's capital (`capital_fallback`).

1. **Dev machine, terminal, `backend/`:** `python scripts/geocode_records.py scripts/geocode_fixes.json scripts/geocode_results.json` queries OpenStreetMap through Nominatim (one request per second) and writes the top candidates for review.
2. Each candidate was checked against the institution's published address; seven needing a second query were looked up by street address.
3. Reviewed values are in `scripts/geocode_applied.json` (coordinates, city, pinned building, query used).
4. **Dev machine, terminal, `backend/`:** `python scripts/apply_geocode_fixes.py scripts/geocode_applied.json` writes them into `app/seed_data/records.json`, setting `gx` = `nominatim`.
5. **Server or dev, project root:** `make seed-reset` loads the change into a running database.

Rule for organizations with several sites: the pin marks the organization's own address. Texel museum foundation -> Ecomare, De Koog; Universcience -> Cité des sciences, Paris; Amgueddfa Cymru -> National Museum Cardiff. Pernik City Art Gallery -> its hall in the Palace of Culture; Kamianets-Podilskyi museum-reserve -> the Old Fortress.

Güímar (Tenerife) is flagged `ov: true` so it draws on the Canary Islands tile.

Cross-check of the remaining 66 `photon` pins against OpenStreetMap by name: 37 matched, 35 of them within 1 km and 2 within 2.4 km (National Museum of Ireland and Prague City Museum, both multi-site); 29 had no name match in OpenStreetMap and keep their automatic coordinates.

## European countries added (2026-12-11)

The 402 UNESCO sites of the handoff cover exactly the 27 EU member states. The map is meant to be European, so the World Heritage sites of 14 more countries were added: United Kingdom 35, Switzerland 13, Norway 8, Ukraine 8, Bosnia and Herzegovina 5, Albania 4, Montenegro 4, Serbia 4, Iceland 3, North Macedonia 2, Vatican City 2, Andorra 1, Moldova 1, San Marino 1. Together 91 records (`unesco-402` to `unesco-492`), 493 UNESCO sites, 600 records.

Left out until decided (see `docs/TODO.md`): Belarus, Turkey, Georgia, Armenia, Azerbaijan, Russia, and the Medieval Monuments in Kosovo (listed by UNESCO under Serbia). Liverpool is not included: it was removed from the World Heritage List in 2021.

1. **Dev machine, terminal, project root:** `docker run --rm -v "$PWD/backend:/app" -w /app echo-timemap-backend python scripts/fetch_unesco.py` writes `backend/scripts/unesco_wikidata.json`: every Wikidata item with a World Heritage ID (`P757`) in one of the 14 countries (`P17`), with labels, coordinates, criteria (`P2614`), year of inscription (qualifier of `P1435`), website and location. Wikidata is CC0. 95 site-and-country pairs; four were not used (Liverpool, Kosovo, and two country errors on Wikidata, listed under `left_out` in the draft).
2. `backend/scripts/unesco_new_sites.json` holds the fields that need judgment, one entry per site and country: official name, city, coordinates and their source, year that country's part was inscribed, period (`ap`, `sy`, `ey`, `og`, `cf`, `fl`), heritage layer, one-line description. **Drafted by Claude (a language model) on 2026-12-11 and not yet reviewed by a person.**
3. **Same place:** `... python scripts/add_unesco_sites.py` merges them into `records.json`. Criteria, category (Cultural, Natural, Mixed, from the criteria) and website come from the Wikidata facts. UNESCO records stay in order of country, and `seq` is renumbered for all records in file order; ids of existing records are unchanged and no existing record changed otherwise. The script prints where the draft's year of inscription differs from Wikidata's: 7 places, all one country's part added after the first inscription (Beech Forests in Albania 2017, Bosnia and Herzegovina, North Macedonia and Switzerland 2021; Ohrid in Albania 2019; Moravian Church Settlements in the United Kingdom 2024; the Holy See's properties in Rome 1990), as for the EU records of the same sites.

Conventions followed from the EU records: a site that spans several countries is one record per country, placed at one of its parts in that country; a natural site without a known start has `ap` "natural formation" and no `sy`; the Beech Forests are "Post-glacial", -10000; an ongoing period ends in 2025.

**Coordinates and `gx`.** New records carry `gx`: `wikidata` (the site's own item, or the item of its part in that country, named in the draft's `coord_from`) or `manual` (one record: the Albanian part of the Ohrid region, placed at Lin by hand). The 402 EU sites still have no `gx` (TODO).

**Base map.** `countries.json` gained Serbia, Kosovo, Malta, Georgia and Andorra (43 countries), from Natural Earth 1:50m admin-0 (public domain), simplified to the detail of the existing outlines (Douglas-Peucker at 0.03°, rounded to 0.1°). Serbia was needed for the new sites; Kosovo, Malta and Georgia already had museums (Malta also 3 UNESCO sites) that sat on blank sea; Andorra left a hole between France and Spain. San Marino and the Vatican lie on Italy's outline. `insets.json` gained three tiles for UK overseas sites, with Natural Earth 1:10m outlines: Bermuda, Henderson Island, Gough Island (11 tiles). The tile block in `flatMap.js` now has three columns and starts lower, below Iceland.

## Operations

| Task | Machine, command |
|------|------------------|
| Show hidden overseas tiles again (and the places on them) | Server or dev: `HIDDEN_INSETS=` (empty) in `.env`, then `sudo docker compose up -d backend`; or list only the tiles to keep hidden. No reseed |
| Reload seed data (wipes TimeMap tables) | Server or dev, project root: `make seed-reset` |
| Seed by hand only if empty | Server or dev, project root: `sudo docker compose exec backend python -m app.services.seed` |
| Count rows | Server or dev, project root: `sudo docker compose exec db psql -U echo_timemap -c "select src, count(*) from records group by src;"` |
| New migration after a model change | Dev, `backend/` with `DATABASE_URL` pointing at a running database: `.venv/bin/python -m alembic revision --autogenerate -m "<message>"` |

## Verification (2026-11-05, sandbox)

| Check | Result |
|-------|--------|
| `alembic upgrade head` on empty PostgreSQL 16 | Creates `sources`, `records`, `basemap_countries`, `basemap_insets` |
| Seed counts | `unesco` 402 (start years -43000 to 2025), `nemo` 92, `echo` 15; 38 countries; 8 insets |
| Second seed run | Skipped ("already seeded") |
| Backend restart | No re-seed; 509 records remain |
| API vs original prototype file (independent parser) | 509 of 509 records equal in order and content; `countries` equal to `EU_MAP`; `insets` equal to `INSETS` |
| Null handling | 319 explicit `null` values in the prototype arrays are omitted keys in API responses; every read of those fields in `TimeMap.jsx` uses `!= null`, `== null` or truthiness, which treat both the same |
| Filters | `?src=echo` 15; `?src=nemo&src=echo` 107; `?country=Spain` 50 |
| Unknown id | `GET /api/v1/records/nope` returns 404 |
| Response headers | `Content-Encoding: gzip`, `Cache-Control: public, max-age=300`; `/records` 193,648 bytes uncompressed |
| pytest (sqlite) | 8 passed |

## Known issues

- Rate-limit counters live in process memory (see TODO).
- Geocoding errors carried over from the prototype data (see TODO).
