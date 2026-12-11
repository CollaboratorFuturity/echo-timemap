# Vector Search (search by meaning) -- Deployment

**Status:** Backend built 2026-11-23, verified on the local Docker stack; not yet on medusa.
**Design:** [guided-discovery-analysis.md](./guided-discovery-analysis.md) section 7. **Library:** [fastembed-analysis.md](./fastembed-analysis.md). **Keyword half:** [journey-search-deployment.md](./journey-search-deployment.md).

## What it does

`POST /api/v1/journeys` now ranks records two ways and merges the results: by keyword (as before) and by meaning. A query in another language, or one that uses different words from the record ("places where people made wine"), finds stops. The request and response are unchanged.

## Components

| Part | File |
|------|------|
| Embedder (contract and FastEmbed implementation) | `backend/app/services/embeddings.py` |
| Similarity, merging, storing embeddings | `backend/app/services/search.py` (`similar`, `fuse`, `embed_missing`, `pack`) |
| Use in a journey | `backend/app/services/journeys.py` (`meaning_query`, `build_journey`) |
| Startup embedding | `backend/app/main.py` (`_embed_search_documents`) |
| Columns | `search_documents.embedding`, `.embedding_model`; migration `4d7b0e62a9f3_search_embeddings.py` |
| Model baked into the image | `backend/Dockerfile` |
| Settings | `backend/app/core/config.py` |
| Tests | `backend/tests/test_vector_search.py` (stub embedder, no model) |
| Quality check | `backend/scripts/check_search.py`, `backend/scripts/search_queries.json` (`make search-check`) |
| Graded check, every stop | `backend/scripts/grade_search.py`, `backend/scripts/search_graded.json` (`make search-graded`) |

## How it works

1. **Each record's search text is embedded once.** At startup the backend embeds every `search_documents` row that has no embedding from the configured model (509 rows take a few seconds). The embedding is stored as 384 float32 values (1,536 bytes) with the model's name. Changing `EMBEDDING_MODEL` re-embeds everything at the next start; `make search` rebuilds the text and embeds again.
2. **The query is embedded per request.** A preset theme is embedded as its name plus its stored words.
3. **Cosine similarity** against the records that passed the side-menu filters, computed with numpy. Records below `MIN_SIMILARITY` (0.5) are dropped; the best 30 remain.
4. **The two rankings are merged** by reciprocal rank fusion (`FUSION_K` = 60): a record near the top of either list ends near the top; a record in both lists does best.
5. The stop rules then apply unchanged (see the keyword document).

**Fallback.** If embeddings are switched off, or the model cannot be loaded at startup, the backend logs an error and journeys use keyword search only.

## Configuration

| Variable | Default | Meaning |
|----------|---------|---------|
| `EMBEDDINGS_ENABLED` | `true` | `false` = keyword search only; the model is never loaded |
| `EMBEDDING_MODEL` | `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` | Also a Docker build argument: the image must be built with the same model |
| `EMBEDDING_CACHE_DIR` | `/opt/fastembed` | Where the image holds the model files |
| `EMBEDDING_THREADS` | `2` | CPU threads the model may use |

`EMBEDDINGS_ENABLED` and `EMBEDDING_THREADS` are set in `.env`, which `docker-compose.yml` passes to the backend; a restart applies them. The model name and directory are fixed when the image is built.

The model is downloaded from Hugging Face **when the image is built** and loaded with `local_files_only=True`: the running server makes no download, and a visitor's query never leaves it.

## Decisions

| Considered | Chosen | Why |
|------------|--------|-----|
| pgvector | Embeddings in a binary column, compared in memory | 509 records: the comparison takes under a millisecond. pgvector needs another database image and does not exist on the sqlite test database |
| JSON column | Binary (float32) | 1.5 KB per record instead of about 4 KB, and no parsing per request |
| Weighted score mixing | Reciprocal rank fusion | Keyword scores and similarities are on different scales; ranks are comparable |
| ONNX memory arena on (default) | Off, batches of 32 | With the arena, memory stayed at 1.1 GB after the startup batch; without it, about 0.7 GB |

## Measured (local Docker stack, 2026-11-23)

| What | Value |
|------|-------|
| Backend memory, model not loaded | 70 MB |
| Backend memory, model loaded | 0.65 GB after queries; 0.71 GB after embedding all records at startup |
| Backend image | 1.18 GB (was 406 MB); model files 241 MB |
| Embedding 509 records at startup | a few seconds |
| Journey request | 25 to 75 ms; the first after a restart with nothing to embed adds about 1.3 s to load the model |
| `search_documents` | 1.5 KB of embedding per record |

Memory is higher than the 0.3 to 0.5 GB estimated in the analysis.

### Query trial

26 requests through nginx; 25 behaved as intended. (A first trial judged by eye; the repeatable check is under "Measuring search quality".)

- **Similarity of the best records:** real queries 0.54 to 0.87; nonsense ("zzzz qqqq", "asdf", "pizza recipe", "football stadium") 0.27 to 0.45. The threshold 0.5 sits between.
- **English, French, German, Spanish, Portuguese, Polish:** on topic. "cathédrales gothiques" returns Naumburg, Tournai, Modena, Chartres, Burgos, Amiens, Cologne; "kopalnie soli" (Polish, salt mines) returns Wieliczka and other mines; "minas y ferrocarriles" returns mining regions and the Semmering and Rhaetian railways.
- **Nonsense queries** return no stops and the preset themes.
- **Country filter** holds for a foreign-language query ("cathédrales" in Spain: 7 Spanish stops).
- **"windmolens en waterbeheer" (Dutch) returns the themes.** The model finds Kinderdijk (0.68), but it is the only record about windmills, and a journey needs 3 stops. A data limit, not a search fault.

## Measuring search quality

`make search-check` sends 42 fixed queries (8 languages, 4 of them nonsense; 28 until 2026-11-25) to the running backend. Each query lists places that belong in its journey and how many a good journey should contain. The output gives, per query, the expected places found and the other stops, then totals. The expected lists are not complete, so "other" stops are not all wrong: "ancient greek temples" also returns the Heraion of Samos, which is correct. A query can also name the place its journey must start with. Stops the server marks as related are counted apart.

**A second list is never tuned against.** `make search-check-holdout` sends the 24 queries of `backend/scripts/search_queries_holdout.json` (written 2026-11-25, before the generated words existed, on topics and people the glossary does not have: lighthouses, spa towns, printing, the Reformation, Copernicus, fossils, hops). The first list has been used to adjust search many times, so its score flatters; this one tells how unseen queries do. Do not change search to make one of its queries pass. Add new queries to it instead, and when a failure in it leads to a general fix, move that query to the first list.

**Current (2026-12-03, with the reranker, the fewer-wrong-stops rules and the six themes added to the list): 45 of 48 queries pass, 169 expected stops, 49 other stops; held-out list 22 of 24** (see [reranker-deployment.md](./reranker-deployment.md)). **With the generated words only (2026-11-25): 40 of 42 queries pass, 137 expected stops, 61 other stops; held-out list 21 of 24.** Before the generated words: 40 of 42, 133 / 50; held-out 14 of 24. As first built: 21 of 28. Before the hidden search words (same day): 32 of 39, with the seven failures all in other languages. Five of those seven now pass because keyword search finds the topic through the glossary ("mosteiros e conventos", "Wikingerzeit", "castelli medievali" and others). The three queries added with the names in other languages ("Kölner Dom", "catedral de Burgos", "centro storico di Firenze") pass. Still failing: "arte rupestre prehistórico" (4 expected places of the 5 needed; the others are prehistoric sites without rock art) and "città del Rinascimento" (2 of 3; "Rinascimento" is found, but matches by meaning bring in unrelated towns). Three expected lists were extended with places that plainly belong (Reichenau and Lorsch for monasteries, the Heraion of Samos for Greek temples). Run the check before and after any change to search. The held-out failures: "phare romain", "Bier und Hopfen", "houblon" (both causes are in [journey-search-deployment.md](./journey-search-deployment.md), Known issues). "windmills" no longer has to start at Kinderdijk: several places with windmills now match, in time order.

## Experiments that did not help (2026-11-23)

Each was measured with the check above. None is in the code.

| Change | Queries passed | Expected / other stops | Verdict |
|--------|---------------|------------------------|---------|
| As built (MiniLM, record text, threshold 0.5) | 21/28 | 93 / 55 | Baseline |
| Add the Wikipedia introduction (up to 400 characters, 347 of 402 UNESCO sites) to the embedded text | 13/28 | 68 / 61 | Worse. The model compares sentences of similar length; a long passage scores lower against a short query, and introductions carry unrelated wording (pronunciations, administrative districts) |
| Embed the introduction separately, take the better of the two similarities | 21/28 | 93 / 56 | No change |
| Embed the introduction separately, average the two vectors | 14/28 | 79 / 61 | Worse |
| Larger model `paraphrase-multilingual-mpnet-base-v2`, record text | 19/28 | 91 / 54 | Slightly worse, at a much higher cost (below) |
| Larger model with the introduction added | 16/28 | 78 / 53 | Worse |
| `intfloat/multilingual-e5-small` (trained for query-to-passage retrieval; not in FastEmbed's catalog, registered from its own repository), record text | 17/28 at best | 80 / 76 | Worse. Scores are squeezed into a narrow band: real queries peak at 0.81 to 0.88 and nonsense at 0.80 to 0.82, so no threshold separates them. Memory 0.95 GB |
| `intfloat/multilingual-e5-large` (the only E5 model FastEmbed ships), record text | 15/28 with nonsense rejected; 19/28 without | 66 / 40; 89 / 93 | Worse, for the same reason. Memory 1.8 GB (peak 2.0 GB), 45 ms per query, 78 s to embed the records, 2.24 GB of model files |
| Threshold 0.40 instead of 0.5 | 22/28 | 97 / 66 | One more query, 11 more unexpected stops, and "zzzz qqqq" (0.45) would count as a match. Not adopted |
| Keyword matches must also reach a minimum similarity (0.15 to 0.35) | 21/28 | 94 / 54 at best | No real change |
| 2026-11-25, with the anchor rule in place: compare by meaning only the anchor words of the query | 24/33 | 90 / 60 | Worse. A foreign word that happens to be in one record becomes the whole query ("arte" in "arte rupestre prehistórico" returned art museums). Dropping only the generic words is what was kept |
| 2026-11-25: similarity threshold 0.6 instead of 0.5 when the query has anchors | 25/34 | 101 / 63 | Worse: "monasteries" and "Bergwerke und Industrie" lose stops. Not adopted for anchors in general; used for queries that name a place until those were answered by keyword only (below) |
| 2026-11-25, with the hidden search words: a query that names a place is answered by keyword only, instead of similarity 0.6 | 40/42 | 133 / 50 | **Adopted.** Same passes as with 0.6 (40/42, 133 / 58) and 8 fewer other stops: no extra cathedrals for "catedral de Burgos", no museum for "Kölner Dom" |
| 2026-11-25: generated search words for every record, counted like the record's text | 38/42, held-out 22/24 | 128 / 71 | Worse on the tuned list: "roman" became a generic word. Fixed by counting generated words only for query words no record's own text has: 40/42, 137 / 61, held-out 21/24. **Adopted in that form** |
| 2026-11-25: generated words without the hand glossary | 37/42, held-out 21/24 | 124 / 75 | Slightly worse: the glossary gives every monastery the same words. Glossary kept |
| 2026-11-25: a match in the generated words weighs 0.5 | 39/42, held-out 21/24 | 135 / 63 | Same as weight 1.0. Not adopted |
| 2026-11-25: French "roman" as a glossary word for Romanesque | "Roman engineering" fails | | Worse: an English homograph. Replaced by "romane", "romanes" |
| 2026-11-25, for "gaudí work": keep keyword matches scoring at least 40 to 60% of the best one | 26 to 27 of 37 | 103 / 77 to 83 | Worse: "monasteries" and "châteaux de la Renaissance" lose stops, and "gaudí work" keeps an unrelated stop |
| 2026-11-25, for "gaudí work": a record must cover at least 40 to 60% of the anchors by rarity | 26/37 | 96 to 100 / 81 to 90 | Worse: an incidental rare word takes over ("rivers" in "castles on rivers" returns no castle) |

**Cost of the larger model**, measured in the same way as the current one:

| | MiniLM-L12 (in use) | mpnet-base-v2 |
|---|---|---|
| Model files | 241 MB | 1.1 GB |
| Backend image | 1.18 GB | 2.85 GB |
| Memory of a process holding the model | 0.66 GB | 1.44 GB (peak 1.89 GB) |
| Embedding 509 records | about 10 s | about 35 s |
| Embedding one query | 3 ms | 10 ms |

**What the failures have in common:** the same topic passes in English and fails in another language ("monasteries" passes, "mosteiros e conventos" does not; "vikings" passes, "Wikingerzeit" does not). The weakness is in matching a short foreign query to short English record text, and neither more text, a larger model of the same family, nor a retrieval-trained model (E5) fixes it. The paraphrase model in use is the best of the four tried: it is the only one whose scores clearly separate a real query from nonsense. Untested options are listed in `docs/TODO.md`.

## Known limitations

- **Italian is weaker.** "castelli medievali" mixes castles with Reims cathedral and Arles; "città del Rinascimento" includes Arles and Reims. Similarities are high (about 0.7) for loosely related records.
- **Words nobody generated are still found by meaning only.** Each record has about 80 generated words in eight languages; a visitor's word outside them, or a language outside the eight, depends on the model.
- **Narrow topics** (windmills, Gaudí: one or two matching records) now give a journey that starts with the match and goes on to related places, labeled as such (2026-11-25).
- **A weak match by meaning still counts as a match:** a record just above 0.5 is treated like a strong one. Queries that name a place are not matched by meaning at all.
- **A generic word in another language is recognized as generic only when the glossary has it.** "Gaudí arquitectura" is compared by meaning as a whole, so architecture sites can come back as matches.
- **`lang` is still ignored.** The model handles languages itself; the field is kept for a future use (for example answering in the visitor's language).
- **One process.** The embedder is loaded once per backend process; running several workers multiplies the memory.

## Deployment (medusa)

1. Rebuild the backend image (`make deploy`). The build downloads the model once (241 MB) and the image grows to about 1.2 GB.
2. On start, migration `4d7b0e62a9f3` adds the columns and the backend embeds the records (600 since 2026-12-11). Check the log for `Search documents embedded: 600`.
3. Expect about 0.7 GB of memory for the backend container, about 1.8 GB with the reranker ([reranker-deployment.md](./reranker-deployment.md)). Medusa had about 7 GB available on 2026-11-23 and 5.6 GB on 2026-11-25.
4. To switch it off without a rebuild: `EMBEDDINGS_ENABLED=false` in `.env`, restart the backend.
