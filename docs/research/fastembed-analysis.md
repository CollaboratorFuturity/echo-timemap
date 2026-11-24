# FastEmbed Integration Analysis

**Date:** 2026-11-23
**Analyzed Library:** [FastEmbed](https://github.com/qdrant/fastembed) (Qdrant)
**License:** Apache-2.0
**For:** Phase 5 - Guided journeys (vector search). Feature design: [guided-discovery-analysis.md](./guided-discovery-analysis.md)

---

## Executive Summary

**Recommendation:** YES - use FastEmbed with `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` to turn record text and visitor queries into vectors inside the backend container.

FastEmbed runs embedding models on the CPU through ONNX Runtime, without PyTorch. It is already used by other Futurity apps (`futurity-backend` on medusa, the knowledgebase, `futurity-rag`), so the team operates it today. The chosen model is multilingual, 384 dimensions and a 0.22 GB download.

The main cost is memory: the backend measured about 0.7 GB with the model loaded (70 MB without), above the 0.3 to 0.5 GB first estimated. Search quality was tried with 26 requests in 8 languages. Results: [vector-search-deployment.md](./vector-search-deployment.md).

---

## 1. Library Overview

### What is FastEmbed?

A Python library that downloads a pre-converted embedding model and runs it locally. Text goes in, a list of numbers comes out; two texts with similar meaning get similar numbers.

### Key Features

- **CPU only, no PyTorch**: the PyPI page states it uses ONNX Runtime and does not download PyTorch.
- **Model catalog**: includes `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` (384 dimensions, 0.220 GB, Apache-2.0, multilingual).
- **Generator API**: `model.embed(documents)` yields one vector per text.

**For this project:** text embeddings only. No GPU build, no sparse or image models.

---

## 2. Technical Compatibility

| Technology | Project Uses | Package Supports | Status |
|------------|-------------|------------------|--------|
| Python | 3.11 (`python:3.11-slim`) | >= 3.10.0 | OK |
| Framework | FastAPI, async | Synchronous call; run in a worker thread | OK |
| Database | PostgreSQL 16 + SQLAlchemy 2 async | Not involved; output is a list of floats | OK |
| Tests | pytest on sqlite | Model must be replaceable by a stub in tests | Needs care |
| Runtime rule | No third-party requests at visit time | Model is fetched from Hugging Face on first use | Needs care |

**Verdict:** compatible. Two points need handling: the model download and tests (section 5).

---

## 3. Installation & Setup

### Step 1: Install Package

**Backend:**
```bash
pip install fastembed
```

Latest on PyPI when checked: 0.9.1 (2026-10-24). Pin the version in `backend/requirements.txt`.

### Step 2: Import and Use

```python
from fastembed import TextEmbedding

model = TextEmbedding(model_name="sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2")
vectors = list(model.embed(["Monumental three-tier Roman aqueduct bridge."]))  # embed() is a generator
```

### Step 3: Connect to Backend

- `scripts/build_search.py` embeds each record's text once and stores the result.
- `POST /api/v1/journeys` embeds the visitor's query once per request.

---

## 4. Data Structure Requirements

```python
# search_documents.embedding: 384 float32 values per record, stored as bytes
embedding: bytes
```

**Backend models needed:** `SearchDocument` (pending, Phase 5).

---

## 5. Integration with Existing Stack

### Model loading

Load one `TextEmbedding` instance at startup in the FastAPI lifespan and reuse it. Each request embeds a single short query.

### Model download

FastEmbed downloads the model from Hugging Face the first time it is used. To keep the server from reaching out at run time, download it while building the image, or keep it in a named volume. Other Futurity projects pass a `cache_dir` to `TextEmbedding` for this (`futurity-rag/backend/core/llm_client.py`); confirmed in FastEmbed 0.9.1, together with `local_files_only=True`. As built, the model is downloaded while building the image (`backend/Dockerfile`).

### Tests

Tests run on sqlite without Docker. The search service should receive the embedder as a dependency so tests can pass a stub that returns fixed vectors, with no model download.

---

## 6. Requirements Coverage (Phase 5)

| Requirement | Package Coverage | Notes |
|------------|------------------|-------|
| Search by meaning | Full | Cosine similarity over 509 vectors, computed in memory |
| Queries in several European languages | Full, untested on our data | Model card lists about 50 languages |
| No third-party request at visit time | Full, once the model is cached | See section 5 |
| Runs on medusa without a GPU | Full | CPU only |

**Additional Components Needed:** none. Keyword search uses PostgreSQL full-text search.

---

## 7. Pros and Cons

### Pros

1. **Already operated by the team**
   - `futurity-backend` on medusa runs `BAAI/bge-base-en-v1.5` and `all-MiniLM-L6-v2` through it; the knowledgebase defaults to `bge-small-en-v1.5`.

2. **Small image**
   - No PyTorch, which would add gigabytes to the backend image.

3. **Fits the data size**
   - 509 short texts embed in seconds; one query embeds in milliseconds on a CPU.

### Cons

1. **Memory**
   - The loaded model stays in memory. Estimate 0.3 to 0.5 GB; for scale, the `futurity-backend` acquisition worker holding the larger `bge-base-en-v1.5` uses about 490 MB in total.
   - **Measured 2026-11-23**: 0.65 GB after queries, 0.71 GB after embedding all records at startup. ONNX Runtime's memory arena is switched off (`enable_cpu_mem_arena=False`) and texts are embedded in batches of 32; with the defaults the container stayed at 1.1 GB.
   - **Mitigation**: medusa has about 7 GB available; `EMBEDDINGS_ENABLED=false` returns to keyword search without a rebuild.

2. **First-use download**
   - **Mitigation**: cache at build time or in a volume (section 5).

3. **The model is from 2020**
   - Newer multilingual models score higher on benchmarks but are 5 to 10 times larger.
   - **Mitigation**: the query trial in section 13; the model name is one configuration value.

---

## 8. Alternative Libraries Comparison

| Library | License | Pros | Cons |
|---------|---------|------|------|
| **FastEmbed** | Apache-2.0 | CPU, no PyTorch, used across Futurity | Catalog limited to converted models |
| sentence-transformers | Apache-2.0 | Every model on Hugging Face | Pulls in PyTorch |
| Hosted embedding API | Commercial | No memory cost | Sends the visitor's query to a third party; ruled out |
| Keyword search only | N/A | No new dependency | "Roman engineering" would not find an aqueduct whose text lacks the word |

**Models compared** (sizes from FastEmbed's supported-models list):

| Model | Languages | Dimensions | Download |
|-------|-----------|------------|----------|
| `BAAI/bge-small-en-v1.5` | English | 384 | 0.067 GB |
| `sentence-transformers/all-MiniLM-L6-v2` | English | 384 | 0.09 GB |
| `BAAI/bge-base-en-v1.5` | English | 768 | 0.21 GB |
| **`sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`** | about 50 | 384 | 0.22 GB |
| `sentence-transformers/paraphrase-multilingual-mpnet-base-v2` (tried 2026-11-23: no better on our queries, 1.44 GB memory) | about 50 | 768 | 1.0 GB |
| `intfloat/multilingual-e5-large` (tried 2026-11-24: worse on our queries, 1.8 GB memory) | about 100 | 1024 | 2.24 GB |

**Verdict:** the smallest multilingual model wins. English-only models are out because visitors may search in other languages.

---

## 9. Development Effort Estimate

No day estimate is given; the work is three small pieces:

1. `SearchDocument` model, migration and `build_search.py`.
2. Embedder loaded in the lifespan, injected into the journey service.
3. Tests with a stub embedder.

---

## 10. Packages to Install

### Backend

```bash
pip install fastembed
```

---

## 11. Integration Approach

1. Ship journey search with keyword matching first (no FastEmbed).
2. Add the `embedding` column and `build_search.py`.
3. Merge the vector ranking into the search and run the query trial.

---

## 12. Will It Make Our Lives Easier?

### YES - for free-text search

**Reasons:**
1. **Meaning, not words** - records have one-line descriptions (61 characters on average), so keyword matching alone misses most intents.
2. **Other languages** - "cathédrales gothiques" finds English records.
3. **Known tool** - no new operational knowledge.

**Challenges:**
- Memory on a shared server.
- Search quality has to be judged by trying real queries.

**Net Benefit:** positive, provided the memory figure is confirmed.

---

## 13. Recommendation

### **Adopt FastEmbed with the multilingual MiniLM model**

**Next Steps:**
1. Run about 20 real queries in several languages against this model and one alternative, and compare the top results.
2. Measure memory in the backend container.
3. Decide where the model file is cached.

**Risk Mitigation:**
- **If memory is too high:** fall back to keyword search only; the journey still works.
- **If quality is poor:** change the model name and rebuild `search_documents`.

---

## 14. Additional Resources

- [FastEmbed on PyPI](https://pypi.org/project/fastembed/) - version, license, Python support (read 2026-11-23)
- [Supported models](https://qdrant.github.io/fastembed/examples/Supported_Models/) - model list with dimensions and sizes (read 2026-11-23)
- [GitHub repository](https://github.com/qdrant/fastembed)

---

## 15. Conclusion

FastEmbed is the lowest-risk way to add search by meaning: it is already in use at Futurity, needs no GPU and keeps the visitor's query on our server. The open questions are measurements, not design: memory in the container and result quality on our records.

---

**End of Analysis**

*Compiled by: Claude (AI assistant)*
*Date: 2026-11-23*
*Confidence Level: High for integration (built and measured locally 2026-11-23); medium for search quality (one model tried, 26 requests)*
