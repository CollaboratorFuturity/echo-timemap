from dataclasses import dataclass

import pytest
from sqlalchemy import func, select

from app.core.database import get_db
from app.main import app
from app.models.timemap import SearchDocument
from app.services import journeys, search
from app.services.embeddings import get_embedder
from app.services.seed import seed


class StubEmbedder:
    """Three made-up dimensions: churches, industry, water. Knows a few words in several languages."""

    CONCEPTS = [
        ("cathedral", "church", "abbey", "cathedrale", "kirkko", "iglesia"),
        ("mine", "mining", "railway", "factory", "bergwerk", "ferrocarril"),
        ("canal", "aqueduct", "bridge", "harbour", "aqueduc", "brucke"),
    ]

    def __init__(self, model_name="stub-1"):
        self.model_name = model_name
        self.calls = 0

    def embed(self, texts):
        self.calls += 1
        out = []
        for text in texts:
            words = search.tokens(text)
            out.append([float(sum(any(w.startswith(c) for c in concept) for w in words)) for concept in self.CONCEPTS])
        return out


@dataclass
class Rec:
    id: str
    seq: int = 0
    name: str = ""


@pytest.fixture
async def session(client):
    gen = app.dependency_overrides[get_db]()
    s = await gen.__anext__()
    await seed(s)
    yield s
    await gen.aclose()


@pytest.fixture
def stub():
    embedder = StubEmbedder()
    app.dependency_overrides[get_embedder] = lambda: embedder
    yield embedder
    del app.dependency_overrides[get_embedder]


# ---- ranking by meaning ----

def test_similar_orders_by_closeness_and_drops_the_unrelated():
    docs = [(Rec("church"), search.pack([1.0, 0.0, 0.0])), (Rec("mixed", seq=1), search.pack([1.0, 1.0, 0.0])),
            (Rec("mine", seq=2), search.pack([0.0, 1.0, 0.0])), (Rec("blank", seq=3), search.pack([0.0, 0.0, 0.0]))]
    found = search.similar([1.0, 0.0, 0.0], docs)
    assert [r.id for r, _ in found] == ["church", "mixed"]          # the mine and the blank text are not about churches
    assert found[0][1] == pytest.approx(1.0) and found[1][1] == pytest.approx(0.7071, abs=1e-3)
    assert search.similar([1.0, 0.0, 0.0], []) == []
    assert search.similar([0.0, 0.0, 0.0], docs) == []              # an empty query vector matches nothing


def test_similar_returns_a_limited_number_of_candidates():
    docs = [(Rec(f"r{i}", seq=i), search.pack([1.0, 0.0, 0.0])) for i in range(search.SIMILAR_CANDIDATES + 20)]
    assert len(search.similar([1.0, 0.0, 0.0], docs)) == search.SIMILAR_CANDIDATES


def test_fuse_rewards_a_record_found_by_both_rankings():
    a, b, c, d = Rec("a"), Rec("b", seq=1), Rec("c", seq=2), Rec("d", seq=3)
    merged = search.fuse([(a, 9.0), (b, 5.0), (c, 1.0)], [(c, 0.9), (d, 0.8)])
    assert [r.id for r, _ in merged] == ["c", "a", "b", "d"]        # c is in both lists; a is first in one; b and d tie, seq decides
    assert search.fuse([(a, 1.0)]) == [(a, pytest.approx(1 / (search.FUSION_K + 1)))]
    assert search.fuse([], []) == []


# ---- storing embeddings ----

async def test_embed_missing_embeds_once_and_again_when_the_model_changes(session):
    first = StubEmbedder("stub-1")
    assert await search.embed_missing(session, first) == 509
    assert await search.embed_missing(session, first) == 0
    assert first.calls == 1                                          # one batch, not one call per record
    stored = (await session.scalars(select(SearchDocument).where(SearchDocument.record_id == "unesco-3"))).one()
    assert stored.embedding_model == "stub-1" and len(stored.embedding) == 3 * 4   # three float32 values

    assert await search.embed_missing(session, StubEmbedder("stub-2")) == 509

    await search.rebuild_search(session)                             # new text: old embeddings are gone
    assert await session.scalar(select(func.count()).select_from(SearchDocument).where(SearchDocument.embedding.is_not(None))) == 0


# ---- journeys ----

async def _journey(client, **body):
    r = await client.post("/api/v1/journeys", json=body)
    assert r.status_code == 200, r.text
    return r.json()


async def test_a_query_in_another_language_finds_stops_by_meaning(client, session, stub):
    await search.embed_missing(session, stub)
    data = await _journey(client, q="kirkko")                        # Finnish; no record or search word contains it
    assert len(data["stops"]) >= journeys.MIN_STOPS
    text = " ".join(s["record"]["n"] + " " + s["record"].get("d", "") for s in data["stops"]).lower()
    assert any(word in text for word in ("cathedral", "church", "abbey"))
    years = [s["record"]["sy"] for s in data["stops"]]
    assert years == sorted(years)


async def test_without_embeddings_search_stays_keyword_only(client, session, stub):
    data = await _journey(client, q="kirkko")                        # embedder present, but nothing embedded yet
    assert data["stops"] == [] and data["themes"] == list(journeys.THEMES)


async def test_filters_also_apply_to_search_by_meaning(client, session, stub):
    await search.embed_missing(session, stub)
    data = await _journey(client, q="kirkko", country="Spain")
    assert data["stops"] and all(s["record"]["c"] == "Spain" for s in data["stops"])


def test_a_theme_is_embedded_with_its_name_and_words():
    assert journeys.meaning_query(" Gothic cathedrals ") == "Gothic cathedrals: gothic cathedral"
    assert journeys.meaning_query("castles on rivers") == "castles on rivers"


async def test_a_query_that_names_a_place_is_not_matched_by_meaning(client, session, stub):
    await search.embed_missing(session, stub)
    stops = (await _journey(client, q="visby church"))["stops"]      # by meaning, "church" would bring in churches
    assert [s["record"]["n"] for s in stops if s["via"] == "match"] == ["Hanseatic Town of Visby"]
