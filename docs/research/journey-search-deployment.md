# Journey Search (keyword) -- Deployment

**Status:** Built (backend 2026-11-23, interface 2026-11-24; curated stories 2026-12-11), verified on the local Docker stack; not yet on medusa. This document covers the keyword half; search by meaning is in [vector-search-deployment.md](./vector-search-deployment.md). The journey interface is built (`frontend/src/features/timemap/JourneyStart.tsx` for the welcome card, `DetailsPanel.tsx` for the stops, `flatMap.js` for the path): it sends the side-menu filters with the query, and when fewer than 3 places match it shows the preset themes.
**Design:** [guided-discovery-analysis.md](./guided-discovery-analysis.md) section 7.

## What it does

`POST /api/v1/journeys` takes what a visitor typed and returns a journey: up to 7 places in order of start year, each with its record, photos, related places off the path, and the facts leading to the next stop. `GET /api/v1/journeys/themes` lists the preset themes for the welcome card.

## Components

| Part | File |
|------|------|
| Model | `backend/app/models/timemap.py` (`SearchDocument`) |
| Migration | `backend/alembic/versions/e3a9c5d2f118_search_documents.py` |
| Searchable text and ranking | `backend/app/services/search.py` |
| Reranking of the shortlist | `backend/app/services/reranker.py`; merged by `blend` in `search.py` ([reranker-deployment.md](./reranker-deployment.md)) |
| Themes, stop rules, journey assembly | `backend/app/services/journeys.py` |
| Seeder hook | `backend/app/services/seed.py` |
| Endpoints | `backend/app/routers/timemap.py` |
| Schemas | `backend/app/schemas/timemap.py` (`JourneyIn`, `JourneyOut`, `StopOut`, `NextStopOut`) |
| Tests | `backend/tests/test_journeys.py` |

## How a journey is built

**0. The words that single out records decide what matches** (`split_terms` in `search.py`). Each query word is counted across all records. A word found in at least one record and in no more than a tenth of them is an *anchor* ("gaudi", "cathedral"); a word in more than a tenth is *generic* ("architecture", "France"); a word in no record is neither. When the query has anchors, a record must contain one of them to match by keyword, and the generic words are left out of the text that is compared by meaning. So "Gaudí architecture" no longer matches every record about architecture. A query with no anchors (only generic words, or another language) is searched whole, as before.

**A named place must be matched.** An anchor that is a whole word of a record's name and is found in at most 3 records (`NAMED_MAX`) *names* that place: "gaudi", "visby", "tokaj", "corbusier". When the query has one, a record must contain it to match, and the query is answered by keyword alone: search by meaning is left out, because the model knows little about proper names and adds places that are only about the query's other words ("catedral de Burgos" brought in six other cathedrals). Until 2026-11-25 such a query used a stricter similarity of 0.6 instead; leaving meaning out gives the same expected places and fewer others. The rule does not apply to a theme's stored words, which describe a subject. So "gaudí work" is about Gaudí and no longer returns every site with "Works" in its name ("Venetian Works of Defence"). The rare word must be in a *name*: "rivers" in "castles on rivers" is rare too, but it is only in descriptions, so it does not take over the query.

**1. Search ranks the candidates.** The request's filters (`sources`, `layers`, `country`) are applied first, so only allowed records can be ranked. Each remaining record is scored against the query words; the best 30 go forward. When a reranker is available, it reads the query with each of these 30. Those it scores more than 5 below its best (`RERANK_MARGIN`, `search.near_best`) are dropped, unless they contain every query word, hidden search words included (the reranker reads only a place's own text). Its order of the rest is merged with the search order by reciprocal rank (see [reranker-deployment.md](./reranker-deployment.md)). So a narrow subject gets a short journey instead of one padded to 7. If the places left make no journey even with related places, all 30 are used, as without the margin: it narrows a journey, it never takes one away.

**2. Rules pick the stops**, going down the list from the best match:

- A stop must have a start year.
- At most two stops per country. This rule is lifted when the request names one `country`, otherwise such a journey could never have three stops.
- A name is used once (some sites have one record per country).
- Stop at 7.

**3. Reorder by time.** The stops are sorted by start year, oldest first.

**4. Too few matches are completed with related places** (`related_stops` in `journeys.py`). When 1 or 2 places match, the journey starts with them and goes on to places related to them in `record_links` (same theme, nearby, same era), strongest link first, under the same stop rules and filters, up to 3 stops (`MIN_STOPS`). Until 2026-11-25 they filled the journey up to 7; judged place by place, most of them were not about what was asked. Every stop carries `via`: `match` or `related`. The interface says so: the introduction names the matching place and counts the related ones, and each related stop is labeled "related place" in the stop list and the details panel.

Fewer than 3 stops even then is not a journey: the response has `stops: []` and the preset `themes`.

### Why a stop matched

Each stop carries `matched` (`search.matched_phrases`): the words of the record's own text, or whole phrases of its hidden search words, that contain the query's words. The phrase explaining most words comes first ("astronomical clock" for "astronomical clock", not two separate words), the record's own text wins between equals, and at most 4 are given (`MATCHED_MAX`). A stop that keyword search did not find has an empty list, and the interface says "similar in meaning to your search"; a related stop shows no line. The details panel shows it as "Matched: …" on the stop (`DetailsPanel.tsx`, `matchedText` in `records.ts`). It does not change which places are picked.

For this the hidden search words are stored one phrase per line (`PHRASE_BREAK`). Migration `d5a3f7c91e62` empties `search_documents`, so a database built before it is rebuilt and embedded on the next start.

The line shows visitors words they could not see before, including wrong or weak ones (see Known issues).

### Searchable text

One row per record in `search_documents`, joined from whichever of these fields the record fills in: name, description, heritage layer, period, city, country, organization type, role, network (`TEXT_FIELDS` in `search.py`). A new source needs no configuration.

### Hidden search words

Three more columns of `search_documents` are searched by keyword and shown only as the phrase a stop matched by. They exist because a visitor's word is often not in the English record. All are filled by `make search` (and by seeding) from files in `backend/app/seed_data/`.

| Column | What it holds | File | How the file is made |
|--------|---------------|------|----------------------|
| `keywords` | The record's topics in French, German, Spanish, Italian, Portuguese, Dutch and Polish: a record that mentions "monastery" or "abbey" gets "monastère", "Kloster", "monasterio" and so on | `search_glossary.json`, 60 concepts | Written by hand. To add a concept, add one entry with its English words (`en`) and the translations, then run `make search` |
| `other_names` | The record's name in those seven languages ("Kölner Dom", "Catedral de Burgos") | `search_names.json`, 393 UNESCO records, 2,142 names | `python scripts/fetch_names.py` (from `backend/`, needs internet): asks Wikidata for the labels of the item with the record's World Heritage ID. Nothing is matched by name |
| `words` | Words a visitor might search the record by, in English and those seven languages: what the place is, what it is known for, people tied to it ("Leuchtturm", "phare" for the Tower of Hercules; "Kopernik" for Toruń) | `search_words.json`, all 600 records, 50,235 entries | Written by a language model from each record's line and its own knowledge of the place, following `backend/scripts/search_words_prompt.md`. On 2026-11-25 this was done by Claude in a development session, in five batches; the 91 sites added on 2026-12-11 in three more ("Le Corbusier" then taken out of La Chaux-de-Fonds' words: he was born there, but the listing is about watchmaking, and the town came first in the "Le Corbusier" journey); there is no script yet (see `docs/TODO.md`) |

- A concept applies to a record when the record's text has every word of one of the concept's English phrases ("rock art" needs both words).
- Other names count as the name: a word in them weighs three times as much, and a rare one names the place (see "A named place must be matched").
- **Generated words never decide which query words are generic.** A query word is counted in the records' own texts (text, glossary words, names); only a word that none of them has is counted in the generated words (`split_terms`). Without this, "roman" appeared in 64 records instead of 43, became generic, and "Roman engineering" returned any engineering site.
- A lower weight for a match in the generated words (0.5) was tried and measured no difference, so they weigh like the record's text.
- The generated words are associations: "windmills" now also finds the Beemster polder, Öland and open-air museums that have windmills, next to Kinderdijk. That is wanted, but it makes journeys broader.
- The file was not reviewed entry by entry. Two records the model did not recognize (`unesco-20`, `unesco-41`) and a few small organizations got words from their name and description only.
- None of the three columns is embedded. The model is multilingual already, and adding text to what it reads made its matches worse when tried (see `vector-search-deployment.md`).
- **Do not put a translation in the glossary that is also an English word with another meaning.** French "roman" (Romanesque) made every Romanesque church match the English query "Roman engineering"; the glossary uses "romane", "romanes" instead. Run `make search-check` after every change to the glossary.
- A missing file is not an error: search then works without those words.
- Museums and cultural spaces have no other names (they have no World Heritage ID); the glossary applies to every record.

### Scoring

- Words are lowercased, stripped of accents and of a plural ending ("castles" -> "castle", "universities" -> "university"); common words ("the", "interested", "places") are dropped. Until 2026-11-25 only an "s" was removed, so "old universities" could not find a "Historic university".
- A record matching more of the query's words comes first: "Moorish palaces" puts Sintra and the Alhambra (both words) before the palaces that match one; the reranker can still mix them afterwards. Among records matching as many words, a word counts more when it is rare across the records, and three times as much when it is in the record's name. Until 2026-11-25 only the sum counted, so a common word in a name ("Palace of Versailles", "Old Town") outranked places matching every word.
- Words of 6 letters or more also match by prefix ("industr" finds "industrial"); shorter words must match whole, so "roman" does not find "romanesque".
- A theme name sent as `q` is replaced by the theme's stored words (`THEMES` in `journeys.py`).
- A theme skips the reranker margin (`near_best`, see reranker-deployment.md): its words were chosen by hand, and the reranker reads only its name, which one description can echo word for word. The reranker still has its say in the order.

## Curated stories (2026-12-11)

A curated story is a journey put together by hand, beside the six themes (which are stored searches). It exists for stories search cannot tell: the places of "Clocks: keeping time since prehistory" share no word (Stonehenge is a stone circle, Greenwich an observatory), so no query brings them together, and a search result changes whenever records are added (as "Industrial revolution" did with the UK sites).

| Part | Where |
|------|-------|
| Content | `backend/app/seed_data/stories.json`: per story `id`, `title`, `intro`, and `stops` in order, each `{"id": record id, "year": integer or omitted, "note": text}` |
| Tables | `stories` (`id`, `title`, `intro`, `seq`) and `story_stops` (`story_id`, `position`, `record_id`, `year`, `note`); migration `f1b6c8e2a453_stories.py` |
| Loading | `seed_stories()` in `app/services/seed.py`: on first start and whenever `stories` is empty. A stop naming an unknown record stops the load with an error instead of being skipped |
| Endpoints | `GET /api/v1/stories` (list with stop counts), `GET /api/v1/stories/{id}` (journey shape), `app/services/stories.py` |
| Interface | `JourneyStart.tsx` (section "Curated stories" below the theme chips), `DetailsPanel.tsx` (introduction, the note at each stop), `journeys.stopYear` (timeline, stop list, map label) |

Rules:

- The stops keep the story's order; nothing is sorted, filtered by country or capped at 7. The side-menu filters do not apply. A place on a hidden overseas tile is left out.
- `year` is the year of what the note tells: Prague's stop is the clock of 1410, while the record (the historic center) starts in 1000. The timeline glides there and the "next stop" line counts from it ("63 years later, 438 km away", without "It begins"). Without a `year`, the record's start year.
- The note replaces the "Matched:" line; the place's own description follows it unchanged.

The first story, "Clocks: keeping time since prehistory", has 8 stops: Stonehenge (2500 BCE), the belfry of Bruges, the astronomical clock of Prague, Copernicus in Toruń, Greenwich, the Eisinga Planetarium, La Chaux-de-Fonds and Le Locle, Jodrell Bank (1957). Drafted with 13 stops; Newgrange, Maeshowe, Bourges, Bern and Strasbourg were taken out the same day by the owner. Its notes and years were written from the records and general knowledge and are drafts until someone checks them (see TODO).

## Differences from the design

| Design | As built | Why |
|--------|----------|-----|
| PostgreSQL full-text (`tsv` column) | Ranking in Python | Tests run on sqlite, which has no `tsvector`. With 509 records a request takes about 20 ms |
| `source_id` on `search_documents` | Filter through the join with `records` | One less column to keep in sync |
| Responses cached | No cache | Nothing to gain at 20 ms; add one if the data grows |
| "6 to 8 stops" | Up to 7 | The mock-up's value; `MAX_STOPS` in `journeys.py` |
| Not specified | Two-per-country rule lifted when `country` is set | See above |

## When search documents are built

They depend only on the `records` table and the two files of hidden search words: on first start, on startup when `search_documents` is empty (log line `TimeMap seed loaded: {'search': 509}`), with `make seed-reset`, and by hand with `make search` after records change.

## Operations

| Task | Machine, command |
|------|------------------|
| Rebuild search documents | Server or dev, project root: `make search` |
| Add a topic word in another language | Edit `backend/app/seed_data/search_glossary.json`, rebuild the backend, `make search`, `make search-check` |
| Refresh the names in other languages | Dev, from `backend/`: `python scripts/fetch_names.py`, commit `search_names.json`, rebuild the backend, `make search` |
| Regenerate the search words (new records) | Give a language model `backend/scripts/search_words_prompt.md` and the new records, add its output to `backend/app/seed_data/search_words.json`, rebuild the backend, `make search`, then `make search-check`, `make search-check-holdout` and `make search-graded` |
| Measure a change to search | `make search-check` and `make search-check-holdout` (are the expected places there?), `make search-graded` (does every stop fit? 60 queries graded place by place). Grade the stops it lists as not graded yet by the rules in `search_graded.json` and add them; do not tune against its `check` set |
| Try a journey | `curl -X POST http://localhost:8000/api/v1/journeys -H "Content-Type: application/json" -d '{"q": "Roman engineering"}'` |
| Add or change a theme | Edit `THEMES` in `backend/app/services/journeys.py`, rebuild the backend |
| Add or change a curated story | Edit `backend/app/seed_data/stories.json`, rebuild the backend (`sudo docker compose up -d --build backend`), then `make stories-reload`. Check with `curl http://localhost:8000/api/v1/stories/<id>` |

## Verification (2026-11-23, local Docker stack)

| Check | Result |
|-------|--------|
| Migration on PostgreSQL 16 | `search_documents` created; `alembic_version` = `e3a9c5d2f118` |
| Build into an already seeded database | Backend log `TimeMap seed loaded: {'search': 509}`; 509 rows |
| `{"q": "Roman engineering"}` (as first built; 21 matches, 7 stops on 2026-12-03) | 44 matches, 7 stops from 100 BCE to 1700 across France, Germany, Netherlands, Spain, Italy; photos on 5 of 7 |
| `{"q": "mining and railways"}` | 16 matches, 7 stops from 3900 BCE (Krzemionki flint mines) to 1903 (Rhaetian Railway) across 7 countries |
| `{"q": "gothic cathedrals in France", "country": "France"}` | 7 stops, all in France |
| `{"q": "museum", "sources": ["nemo"]}` | 92 matches, 7 stops, all museums |
| `{"q": "cathédrales gothiques"}` and `{"q": "zzzz"}` | 0 matches, `stops: []`, the six themes offered |
| Every preset theme | Gives a journey of at least 3 stops (test) |
| Response time | 15 to 25 ms per request after the first |
| pytest (sqlite) | 44 passed (32 existing, 12 new) |

## Known issues

- **"Matched:" shows weak matches (seen 2026-12-10).** "holy buildings with tall coloured windows" gives stops that matched only "Holy"; "lieux de silence et de prière" matches the French word "lieux" ("places") in other names. The matches behaved this way before; now they are visible.
- **`unesco-41` carries another site's UNESCO ID (found 2026-12-10).** The record is "Defence Systems of Međimurje" (Croatia), its listing link is `whc.unesco.org/en/list/1700`, and its other names and photos, fetched by that ID, are of the Landmarks of the Ancient Kingdom of Saba (Yemen). See `docs/TODO.md`.
- **Fixed 2026-12-11: a theme cut short by one place, a theme with the wrong words.** After the UK sites came in, "Industrial revolution" gave Ironbridge, Wallonia and one related place: Ironbridge's description calls it the "symbol of the Industrial Revolution", so the reranker scored it +2.2 and every continental site 6 to 11 points lower, beyond the margin of 5. Themes now skip the margin; the journey is Nord-Pas de Calais, Ironbridge, Blaenavon, Wallonia, Zollverein, the Four Lifts and Zeche Hannover. "Prehistoric art" searched for "prehistoric cave megalithic neolithic palaeolithic bronze" and left out Altamira: the Antequera dolmens and the Mediterranean rock art took Spain's two places, and a burial site and a flint mine got in. Its words are now "prehistoric cave rock art painting carving engraving palaeolithic"; the journey is Swabian Jura, Altamira, Vézère, Côa Valley, Valcamonica, the Mediterranean rock art and Tanum. Tried and not taken: measuring the margin from the 2nd or 3rd best score for every search (search check 46 and 47 of 48, but wrong stops in the graded check set, related places left out, 13% and 15% instead of 8%).
- **Fixed 2026-12-03: themes answered as place names.** Until then the place-name rule also applied to a theme's stored words: "salt" made "Wine and farming" a search for salt. A theme's words now never name a place. The test "every preset theme gives at least 3 stops" had passed throughout, because it does not look at which stops; `make search-check` now has expected places for each theme.
- **A place near the named one can come first.** "catedral de Burgos" matches Burgos Cathedral and the Archaeological Site of Atapuerca, whose description mentions Burgos. Stops are in time order, so the journey starts at Atapuerca.
- **A foreign word that happens to be a word of one record's name is taken for a named place.** Other names in seven languages make this more likely. Not seen in the check after 2026-11-25 ("arte" is now a generic word through the glossary).
- **Why this was added (2026-11-25).** "Gaudí architecture" returned one Gaudí site and six places that only shared the word "architecture" (it is also a heritage layer, in 78 records). The merge of the two rankings looks at positions only, so the Gaudí record's much higher keyword score did not keep it first, and the journey always filled up to 7 stops.
- **Articles and prepositions of French, German, Spanish, Italian, Dutch and Portuguese are stopwords**, so "Le Corbusier" does not match every name with "Le".
- **Keyword matching is literal.** For a query in another language it finds what the hidden search words hold (see "Hidden search words"); search by meaning covers the rest (see `vector-search-deployment.md`). A word in the name still wins even when incidental: "gothic cathedrals in France" also returns Mont-Saint-Michel and the Santiago routes, whose names or text contain "France".
- **One match with no related place gives no journey.** "houblon" and "Bier und Hopfen" find Žatec by keyword, but Žatec has no usable links in `record_links`, so fewer than 3 stops remain and the visitor gets the themes. The same happens to "Etruscan tombs" (Cerveteri and Tarquinia is in the data). Seen in the held-out and graded checks.
- **The best keyword match can be dropped when the two rankings are merged.** "phare romain": the Tower of Hercules is first by keyword ("phare"), but the merge looks at positions only and the many Roman sites found by both rankings fill the 7 stops. Seen in the held-out check; fixed by the reranker (2026-11-25).
- The `lang` field is accepted and ignored until then.
- Museums have no photos, so a museums-only journey shows none.
