from dataclasses import dataclass

import pytest

from app.core.database import get_db
from app.main import app
from app.services import reranker as reranker_module, search
from app.services.journeys import CANDIDATES
from app.services.reranker import get_reranker
from app.services.seed import seed


@dataclass
class Rec:
    id: str
    seq: int = 0


class StubReranker:
    """Scores a text by how often it contains a chosen word; records every call."""

    model_name = "stub-reranker"

    def __init__(self, favorite: str = ""):
        self.favorite = favorite.lower()
        self.calls: list[tuple[str, list[str]]] = []

    def score(self, query, texts):
        self.calls.append((query, list(texts)))
        return [float(text.lower().count(self.favorite)) if self.favorite else 0.0 for text in texts]


@pytest.fixture
async def seeded(client):
    gen = app.dependency_overrides[get_db]()
    session = await gen.__anext__()
    await seed(session)
    await gen.aclose()


@pytest.fixture
def use_reranker():
    """Install a stub reranker for the request; returns a function to choose it."""
    def install(stub):
        app.dependency_overrides[get_reranker] = lambda: stub
        return stub
    yield install
    app.dependency_overrides.pop(get_reranker, None)


async def _stops(client, q):
    r = await client.post("/api/v1/journeys", json={"q": q})
    assert r.status_code == 200, r.text
    return [s["record"]["id"] for s in r.json()["stops"]]


# ---- blend ----

def test_blend_gives_the_search_order_and_the_reranker_order_a_say():
    a, b, c = Rec("a", 0), Rec("b", 1), Rec("c", 2)
    blended = search.blend([(a, 3.0), (b, 2.0), (c, 1.0)], [0.0, -5.0, 9.0])
    assert [r.id for r, _ in blended] == ["a", "c", "b"]           # c, the reranker's favorite, passes b; a, high in both, stays first


def test_blend_with_equal_scores_keeps_the_order():
    recs = [Rec(str(n), n) for n in range(5)]
    assert [r.id for r, _ in search.blend([(r, 1.0) for r in recs], [0.0] * 5)] == ["0", "1", "2", "3", "4"]


# ---- wiring ----

def test_reranker_is_off_when_disabled(monkeypatch):
    monkeypatch.setattr(reranker_module.settings, "RERANKER_ENABLED", False)
    assert get_reranker() is None


async def test_the_shortlist_and_the_query_go_to_the_reranker(client, seeded, use_reranker):
    stub = use_reranker(StubReranker())
    await _stops(client, "gothic cathedrals")
    assert len(stub.calls) == 1
    query, texts = stub.calls[0]
    assert query == "gothic cathedrals"
    assert 0 < len(texts) <= CANDIDATES and all(texts)


async def test_a_reranker_with_no_opinion_changes_nothing(client, seeded, use_reranker):
    without = await _stops(client, "gothic cathedrals")
    use_reranker(StubReranker())
    assert await _stops(client, "gothic cathedrals") == without


async def _stop_names(client, q):
    r = await client.post("/api/v1/journeys", json={"q": q})
    assert r.status_code == 200, r.text
    return [s["record"]["n"] for s in r.json()["stops"]]


async def test_a_place_the_reranker_prefers_can_become_a_stop(client, seeded, use_reranker):
    without = await _stop_names(client, "castles")
    shortlist = use_reranker(StubReranker())
    await _stop_names(client, "castles")
    texts = shortlist.calls[0][1]
    assert len(texts) > len(without)                                 # more candidates than stops, so there is a choice
    # The first few candidates that are not stops: favoring one of them must bring it in.
    outside = [t for t in texts if not any(t.startswith(name) for name in without)][:3]
    brought_in = []
    for text in outside:
        use_reranker(StubReranker(favorite=text))
        names = await _stop_names(client, "castles")
        brought_in += [name for name in names if text.startswith(name) and name not in without]
    assert brought_in
