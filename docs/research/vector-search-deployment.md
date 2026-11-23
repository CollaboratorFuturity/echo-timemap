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

26 requests through nginx; 25 behaved as intended.

- **Similarity of the best records:** real queries 0.54 to 0.87; nonsense ("zzzz qqqq", "asdf", "pizza recipe", "football stadium") 0.27 to 0.45. The threshold 0.5 sits between.
- **English, French, German, Spanish, Portuguese, Polish:** on topic. "cathédrales gothiques" returns Naumburg, Tournai, Modena, Chartres, Burgos, Amiens, Cologne; "kopalnie soli" (Polish, salt mines) returns Wieliczka and other mines; "minas y ferrocarriles" returns mining regions and the Semmering and Rhaetian railways.
- **Nonsense queries** return no stops and the preset themes.
- **Country filter** holds for a foreign-language query ("cathédrales" in Spain: 7 Spanish stops).
- **"windmolens en waterbeheer" (Dutch) returns the themes.** The model finds Kinderdijk (0.68), but it is the only record about windmills, and a journey needs 3 stops. A data limit, not a search fault.

## Known limitations

- **Italian is weaker.** "castelli medievali" mixes castles with Reims cathedral and Arles; "città del Rinascimento" includes Arles and Reims. Similarities are high (about 0.7) for loosely related records.
- **Keyword noise from foreign words.** "arte rupestre prehistórico" ends with Centro de Arte Oliva (2013) because "arte" matches its name.
- **Narrow topics have too few records** for a journey (windmills, Vikings: one to two records above the threshold).
- **`lang` is still ignored.** The model handles languages itself; the field is kept for a future use (for example answering in the visitor's language).
- **One process.** The embedder is loaded once per backend process; running several workers multiplies the memory.

## Deployment (medusa)

1. Rebuild the backend image (`make deploy`). The build downloads the model once (241 MB) and the image grows to about 1.2 GB.
2. On start, migration `4d7b0e62a9f3` adds the columns and the backend embeds the 509 records. Check the log for `Search documents embedded: 509`.
3. Expect about 0.7 GB of memory for the backend container (medusa had about 7 GB available on 2026-11-23).
4. To switch it off without a rebuild: `EMBEDDINGS_ENABLED=false` in `.env`, restart the backend.
