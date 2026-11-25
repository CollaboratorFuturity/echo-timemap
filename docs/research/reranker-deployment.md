# Reranker for journeys: deployment

**Status:** Built and measured on the local Docker stack (2026-11-25); not yet on medusa.

## What it does

Keyword search and search by meaning find a shortlist of up to 30 places for a journey (see [journey-search-deployment.md](./journey-search-deployment.md) and [vector-search-deployment.md](./vector-search-deployment.md)). A reranker then reads the visitor's words together with each place's text and scores how well they fit. That judgement is more accurate than comparing embeddings, but too slow to run on all 509 records, so it only sees the shortlist.

Its order is not used alone. It is merged with the search order by reciprocal rank (`blend` in `search.py`), so both have a say. The stop rules then pick the stops from the merged order, as before.

## Components

| Part | File |
|------|------|
| Reranker (contract, FastEmbed implementation, remembered scores) | `backend/app/services/reranker.py` |
| Merging the two orders | `backend/app/services/search.py` (`blend`) |
| Use in a journey | `backend/app/services/journeys.py` (`build_journey`) |
| Loaded and run once at startup | `backend/app/main.py` (`_load_reranker`) |
| Model baked into the image | `backend/Dockerfile` |
| Settings | `backend/app/core/config.py` |
| Tests | `backend/tests/test_reranker.py` (stub reranker, no model) |

## Configuration

| Variable | Default | Meaning |
|----------|---------|---------|
| `RERANKER_ENABLED` | `true` | `false` = journeys are ranked as before; the model is never loaded |
| `RERANKER_MODEL` | `BAAI/bge-reranker-v2-m3-int8` | Also a Docker build argument: the image must be built with the same model |
| `RERANKER_THREADS` | `4` | CPU threads the model may use |
| `RERANKER_CACHE_SIZE` | `20000` | Scores remembered, one per (query, place) pair; `0` = none (see below) |

`RERANKER_ENABLED`, `RERANKER_THREADS` and `RERANKER_CACHE_SIZE` are set in `.env`, which `docker-compose.yml` passes to the backend; a restart applies them. Until 2026-11-25 compose did not pass them (nor `EMBEDDINGS_ENABLED`), so setting them in `.env` had no effect.

The model files sit next to the embedding model's, in `EMBEDDING_CACHE_DIR` (`/opt/fastembed`). They are downloaded from Hugging Face **when the image is built** and loaded with `local_files_only=True`: the running server makes no download, and a visitor's query never leaves it. If the model cannot be loaded at startup, the log says `Reranking is off` and search works as before.

## Speed: remembered scores and warm-up

Scoring 30 places takes the model about 1.1 s, and trimming the texts does not help: they average 114 characters, and cutting them to 250 or fewer changed nothing measurable. So the reranker remembers its scores instead (`CachedReranker`):

- A score is kept per pair of query and place text. A repeated search, such as one of the six themes, skips the model. A search with other filters only scores the places it has not yet seen with that query.
- Up to `RERANKER_CACHE_SIZE` pairs are kept (20,000 is about 650 searches of 30 places, a few MB); the least recently used are forgotten first. They live in the backend's memory and are lost on restart.
- The scores are the model's own, so results do not change: `make search-check` gives the same output from memory as from the model.

At startup, the backend runs the reranker and the embedding model once each. Before that, the first visitor waited about 2 s for the reranker's first run and the first search by meaning about 1.4 s more for the embedding model to load.

## Choice of model

| Model (FastEmbed 0.9.1) | Languages | License | Result |
|---|---|---|---|
| `BAAI/bge-reranker-v2-m3-int8` | Multilingual | Apache 2.0 | **Chosen.** 0.57 GB |
| `BAAI/bge-reranker-v2-m3` | Multilingual | Apache 2.0 | Same model unquantized, 2.27 GB: not tried |
| `jinaai/jina-reranker-v2-base-multilingual` | Multilingual | CC BY-NC 4.0 | Rejected: non-commercial only |
| `Xenova/ms-marco-MiniLM-L-6-v2`, `-L-12-v2` | English | Apache 2.0 | Rejected: every foreign query got the same score for every place |
| `BAAI/bge-reranker-base` | English, Chinese | MIT | Not tried: not the visitors' languages. The Futurity knowledgebase on pegasus uses it |

No server (medusa, pegasus, unicorn) runs a multilingual reranker or embedding model that another app could call (checked 2026-11-25), so the TimeMap carries its own.

## Judged accuracy and fewer wrong stops (2026-11-25)

The query lists above only check whether chosen places appear. To judge every stop, two sets of 30 new queries were written before any run (16 English, 2 in each other language, on subjects neither list covers). Every stop of every variant was graded by a separate model, which was not told which variant produced it: fits, loosely related, or does not fit. The first set was used to choose the changes, the second only to check them. The query sets and grades are in `backend/scripts/search_graded.json` (set `tuned` and set `check`); `make search-graded` reruns the measurement (`backend/scripts/grade_search.py`).

| Variant | First set: fit · wrong | Second set (not tuned on): fit · wrong |
|---|---|---|
| Reranker off | 77 of 193 (40%) · 73 (38%) | |
| Reranker on, padded journeys (before) | 93 of 193 (48%) · 58 (30%) | 94 of 177 (53%) · 42 (24%) |
| **Fewer wrong stops (adopted)** | **104 of 164 (63%) · 32 (20%)** | **95 of 147 (65%) · 18 (12%)** |

What changed, each from a traced failure:

- **Places the reranker finds far below its best are not stops** (`near_best`, margin 5). Margins 4 and 3 lost more good stops and left two queries without a journey. A place containing every query word is kept whatever its score: the reranker cannot see the hidden search words, and without this rule the windmills of Öland and the Beemster were dropped.
- **Related places complete a journey to 3, not 7.** With the margin, journeys got shorter and the related places filling them up were mostly wrong.
- **Ranking by words matched, and "-ies" plurals** (`search.py`, see journey-search-deployment.md, Scoring).
- **The margin never takes a journey away.** "places to learn about printing" matches two places; the margin left one, which has one related place, so the visitor got the themes. Now all candidates are used when the close ones make no journey.

Named-place lists: held-out 22 of 24 (unchanged). Tuned list 39 of 42 (was 41): "römische Brücken und Aquädukte" no longer gets Roman walls, a Roman theatre and the Via Appia (Roman, but neither bridges nor aqueducts; the list counts them as expected), and "Le Corbusier houses" passed through related modernist houses that filled the journey to 7.

## Measured (local Docker stack, 2026-11-25)

Quality, with `make search-check` and `make search-check-holdout`:

| Variant | Tuned list (42) | Held-out list (24) |
|---|---|---|
| Without reranker | 40 pass · 137 expected · 61 other | 21 pass · 29 expected · 49 other |
| **Search order merged with reranker order (adopted)** | **41 pass · 142 expected · 56 other** | **22 pass · 30 expected · 48 other** |
| Reranker order alone | 41 · 132 · 66 | 22 · 30 · 48 |
| Reranker drops candidates below a score (-6 to 0) | 22 to 38 | 4 to 13 |
| Merged, shortlist of 20 instead of 30 | 40 · 143 · 55 | 22 · 30 · 48 |
| Merged, shortlist of 15 | 40 · 143 · 55 | 21 · 29 · 49 |
| Score-aware merges of keyword and meaning, without reranker | 38 to 40 | 22 |

- Fixed by the reranker: "phare romain" (the Tower of Hercules is back) and "arte rupestre prehistórico".
- Its scores cannot filter: they are low for every place, because the records are short English texts, so any cut-off drops good places.
- One held-out pass ("Kopernik") is not a fair test: the instructions that generated the search words use it as an example.

Cost:

| | Without | With |
|---|---|---|
| Backend image | | +588 MB (the reranker layer) |
| Backend memory after searches | about 0.7 GB | **about 1.6 GB** (the reranker alone peaked at 1.0 GB in a separate process) |
| Warm search, narrow query (few candidates) | | about 0.4 s |
| Warm search, broad query (30 candidates) | | **about 1.5 s** |
| Repeated search (scores remembered) | | **about 0.2 s** |
| First search after a restart, broad query | | about 1.5 s (was about 5.9 s before the startup warm-up) |
| Scoring 30 candidates, by threads | | 2: 1.9 s · 4: 1.1 s · 6: 1.1 s |

## Deployment (medusa)

1. Rebuild the backend image. The build downloads the reranker once (0.57 GB) after the embedding model.
2. On start, check the log for `Reranker loaded: BAAI/bge-reranker-v2-m3-int8`. Startup takes a few seconds longer: both search models are run once before the first visitor.
3. Expect about 1.6 GB of memory for the backend container. Medusa had 5.6 GB available on 2026-11-25 (15.9 GB total, shared with about 68 containers).
4. To switch it off without a rebuild: `RERANKER_ENABLED=false` in `.env`, restart the backend.

## Known limitations

- **Slow for new broad queries:** about 1.5 s on this machine with 4 threads the first time a query is asked, about 0.2 s after (scores remembered). Medusa's CPU is shared, so it may be slower there. A shortlist of 20 is faster but lost one tuned query.
- **Memory:** it more than doubles the backend's memory.
- **Gains are modest:** one more query passes on each list. Real visitor searches would show whether it is worth its cost (see `docs/TODO.md`).
