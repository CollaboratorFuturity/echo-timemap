# Research, Analysis & Deployment Docs

This folder contains all technical research, package analysis, and deployment documentation for echo-timemap. It follows a three-stage pipeline for integrating new packages and features.

---

## The Pipeline

Every new package or major feature goes through three stages:

1. **Research** -- Evaluate the package using [HOW_TO_RESEARCH_PACKAGES.md](./HOW_TO_RESEARCH_PACKAGES.md) and write the analysis using [RESEARCH_TEMPLATE.md](./RESEARCH_TEMPLATE.md).
2. **Analysis** -- Document the decision: why this package, how it fits the stack, pros/cons, alternatives considered. Named `{feature}-analysis.md`.
3. **Deployment** -- Track integration, configuration, known issues, and troubleshooting. Named `{feature}-deployment.md`.

Not every feature needs all three stages. Some only need a deployment doc (e.g., Docker setup). But any new third-party library **must** have at least an analysis doc.

---

## Documents in This Folder

### Research Guides
| File | Purpose |
|------|---------|
| [HOW_TO_RESEARCH_PACKAGES.md](./HOW_TO_RESEARCH_PACKAGES.md) | Step-by-step process for evaluating packages |
| [RESEARCH_TEMPLATE.md](./RESEARCH_TEMPLATE.md) | 15-section template for analysis docs |

### Analysis Docs
| File | Feature | Recommendation |
|------|---------|----------------|
| [guided-discovery-analysis.md](./guided-discovery-analysis.md) | Phases 4 and 5: photos from Wikimedia, related links, journey search across all sources, interface redesign | ✅ YES (built 2026-11-24, local only) |
| [vitest-analysis.md](./vitest-analysis.md) | Frontend unit-test runner; frontend image moved to Node 22 for it | ✅ YES (built) |
| [fastembed-analysis.md](./fastembed-analysis.md) | Embedding library and multilingual model for vector search (Phase 5) | ✅ YES (built) |

<!--
  Add rows as you create analysis docs. Format:
  | [package-analysis.md](./package-analysis.md) | What it does | ✅ YES / ❌ NO / ⚠️ CONDITIONAL |
-->

### Deployment Docs
| File | Feature | Status |
|------|---------|--------|
| [timemap-frontend-deployment.md](./timemap-frontend-deployment.md) | Map component in the React frontend, data loading from the API, self-hosted fonts, overseas tile layout, server steps | Deployed 2026-11-09; the map component it describes was replaced locally on 2026-11-24 (see its opening note); overseas tile block moved 2026-12-11, not deployed |
| [record-images-deployment.md](./record-images-deployment.md) | Record photos from Wikimedia Commons: lookup script, photo list in the seed data, downloader, endpoint, gallery | Built 2026-11-24 (backend and interface; lookup fixed and extended 2026-11-24/25), local only |
| [record-links-deployment.md](./record-links-deployment.md) | Related links between records ("Did you know?"): rules, computation, endpoint | Built 2026-11-24 (backend and interface), local only |
| [journey-search-deployment.md](./journey-search-deployment.md) | Guided journeys: searchable text, keyword ranking, stop rules, endpoints; curated stories | Built 2026-11-24 (backend and interface), curated stories 2026-12-11, local only |
| [vector-search-deployment.md](./vector-search-deployment.md) | Search by meaning for journeys: embedding model in the backend image, stored embeddings, merged ranking, memory, query trial, quality check and the models and ideas tried and rejected | Built 2026-11-24, local only |
| [reranker-deployment.md](./reranker-deployment.md) | Reranker for journeys: model choice, merging its order with the search order, remembered scores, graded accuracy and its limits, memory and speed measured | Built 2026-11-25, local only |
| [timemap-api-deployment.md](./timemap-api-deployment.md) | PostgreSQL tables, seed data and provenance, public read API, operations | Deployed 2026-11-09; 91 World Heritage sites of 14 non-EU European countries added 2026-12-11, local only |

<!--
  Add rows as you create deployment docs. Format:
  | [feature-deployment.md](./feature-deployment.md) | Brief description | Deployed YYYY-MM-DD / In progress |
-->

### Prototype Reference
| File | Content |
|------|---------|
| [wcag-audit-5d-timemap.md](./wcag-audit-5d-timemap.md) | WCAG 2.2 AA audit of the earlier `5d-timemap-a11y.jsx` build (2026-06-08), with addenda: controls of 2026-11-18, and two measured re-checks of the redesigned and rebuilt page (2026-11-24) |
| [prototype-handoff-DEPLOYMENT.md](./prototype-handoff-DEPLOYMENT.md) | Data team's handoff notes for the single-file `5d-timemap-v2.html` (2026-11-02) |

---

## Adding New Docs

- **New package?** Follow [HOW_TO_RESEARCH_PACKAGES.md](./HOW_TO_RESEARCH_PACKAGES.md) -> create `{package}-analysis.md` using [RESEARCH_TEMPLATE.md](./RESEARCH_TEMPLATE.md)
- **Deploying a feature?** Create `{feature}-deployment.md` with setup steps, configuration, and troubleshooting
- **Update RESEARCH.md** when adding new docs -- keep the tables current

---

## Quick Links

- [Project README](../../README.md) -- Tech stack, structure, architecture
- [CHANGES.md](../CHANGES.md) -- Everything built since `main`, how it was checked, known problems
- [PROGRESS.md](../PROGRESS.md) -- What's built, what's next
- [TODO.md](../TODO.md) -- Pending tasks

---

**Last Updated:** 2026-12-02
