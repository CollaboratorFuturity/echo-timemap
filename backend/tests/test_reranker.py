from dataclasses import dataclass

import pytest

from app.core.database import get_db
from app.main import app
from app.services import journeys, reranker as reranker_module, search
from app.services.journeys import CANDIDATES
from app.services.reranker import CachedReranker, FastEmbedReranker, get_reranker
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


def test_near_best_keeps_candidates_close_to_the_best_score_in_order():
    a, b, c, d = Rec("a", 0), Rec("b", 1), Rec("c", 2), Rec("d", 3)
    kept, scores = search.near_best([(a, 4.0), (b, 3.0), (c, 2.0), (d, 1.0)], [-6.0, -1.0, -9.0, -4.5], margin=5.0)
    assert [r.id for r, _ in kept] == ["a", "b", "d"]               # c is 8 below the best (b), the others within 5
    assert scores == [-6.0, -1.0, -4.5]
    assert search.near_best([], [], margin=5.0) == ([], [])
    kept, _ = search.near_best([(a, 4.0), (c, 2.0)], [-1.0, -9.0], margin=5.0, keep={"c"})
    assert [r.id for r, _ in kept] == ["a", "c"]                    # c has every query word: kept whatever its score


def test_covers_needs_every_query_word():
    assert search.covers(["windmill"], "Öland agricultural landscape windmills")
    assert not search.covers(["moorish", "palace"], "Palace of Versailles")
    assert not search.covers([], "anything")


def test_blend_with_equal_scores_keeps_the_order():
    recs = [Rec(str(n), n) for n in range(5)]
    assert [r.id for r, _ in search.blend([(r, 1.0) for r in recs], [0.0] * 5)] == ["0", "1", "2", "3", "4"]


# ---- wiring ----

def test_reranker_is_off_when_disabled(monkeypatch):
    monkeypatch.setattr(reranker_module.settings, "RERANKER_ENABLED", False)
    assert get_reranker() is None


@pytest.mark.parametrize("size, kind", [(100, CachedReranker), (0, FastEmbedReranker)])
def test_the_reranker_remembers_scores_unless_the_cache_size_is_0(monkeypatch, size, kind):
    monkeypatch.setattr(reranker_module.settings, "RERANKER_ENABLED", True)
    monkeypatch.setattr(reranker_module.settings, "RERANKER_CACHE_SIZE", size)
    monkeypatch.setattr(reranker_module, "_model", None)            # built anew; the model itself is never loaded
    monkeypatch.setattr(reranker_module, "_reranker", None)
    assert isinstance(get_reranker(), kind)


# ---- remembered scores ----

class LengthReranker:
    """Scores a text by its length; records every call."""

    model_name = "length-reranker"

    def __init__(self):
        self.calls: list[tuple[str, list[str]]] = []

    def score(self, query, texts):
        self.calls.append((query, list(texts)))
        return [float(len(text)) for text in texts]


def test_a_repeated_search_does_not_call_the_model_again():
    inner = LengthReranker()
    cached = CachedReranker(inner, size=100)
    first = cached.score("castles", ["a", "bb", "ccc"])
    assert cached.score("castles", ["a", "bb", "ccc"]) == first == [1.0, 2.0, 3.0]
    assert len(inner.calls) == 1
    assert cached.model_name == "length-reranker"


def test_only_texts_not_seen_with_the_query_are_scored():
    inner = LengthReranker()
    cached = CachedReranker(inner, size=100)
    cached.score("castles", ["a", "bb"])
    assert cached.score("castles", ["bb", "dddd", "a"]) == [2.0, 4.0, 1.0]  # same order as asked
    cached.score("abbeys", ["a"])                                            # another query is scored anew
    assert inner.calls == [("castles", ["a", "bb"]), ("castles", ["dddd"]), ("abbeys", ["a"])]


def test_a_text_asked_twice_is_scored_once():
    inner = LengthReranker()
    assert CachedReranker(inner, size=100).score("castles", ["a", "a", "bb"]) == [1.0, 1.0, 2.0]
    assert inner.calls == [("castles", ["a", "bb"])]


def test_the_least_recently_used_scores_are_forgotten_first():
    inner = LengthReranker()
    cached = CachedReranker(inner, size=2)
    cached.score("q", ["a", "bb"])
    cached.score("q", ["a"])                                                 # "a" is now the most recent
    cached.score("q", ["ccc"])                                               # so "bb" is forgotten
    inner.calls.clear()
    cached.score("q", ["a", "bb", "ccc"])
    assert inner.calls == [("q", ["bb"])]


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


async def test_places_the_reranker_finds_far_below_its_best_are_not_stops(client, seeded, use_reranker, monkeypatch):
    # The margin alone: no candidate is kept for having every query word (tested in test_near_best_...).
    monkeypatch.setattr(journeys, "covers", lambda terms, text: False)
    shortlist = use_reranker(StubReranker())
    await _stops(client, "castles")
    chosen = shortlist.calls[0][1][0]

    class Decisive(StubReranker):
        """Scores one text far above the rest: more than RERANK_MARGIN."""
        def score(self, query, texts):
            return [journeys.RERANK_MARGIN * 2 if text == chosen else 0.0 for text in texts]

    use_reranker(Decisive())
    body = (await client.post("/api/v1/journeys", json={"q": "castles"})).json()
    assert body["matches"] == 1                                      # the only match left
    assert [s["via"] for s in body["stops"]].count("match") == 1
    assert len(body["stops"]) == journeys.MIN_STOPS                 # completed by related places, no further


async def test_the_margin_never_takes_a_journey_away(client, seeded, use_reranker, monkeypatch):
    shortlist = use_reranker(StubReranker())
    await _stops(client, "castles")
    chosen = shortlist.calls[0][1][0]

    class Decisive(StubReranker):
        def score(self, query, texts):
            return [journeys.RERANK_MARGIN * 2 if text == chosen else 0.0 for text in texts]

    async def no_related(*args, **kwargs):
        return []

    use_reranker(Decisive())
    monkeypatch.setattr(journeys, "covers", lambda terms, text: False)
    monkeypatch.setattr(journeys, "related_stops", no_related)  # the one close match cannot be completed
    body = (await client.post("/api/v1/journeys", json={"q": "castles"})).json()
    assert len(body["stops"]) >= journeys.MIN_STOPS              # so every candidate is used again
    assert all(s["via"] == "match" for s in body["stops"])


async def test_a_preset_theme_is_not_cut_by_one_runaway_score(client, seeded, use_reranker, monkeypatch):
    monkeypatch.setattr(journeys, "covers", lambda terms, text: False)
    theme = "Industrial revolution"
    shortlist = use_reranker(StubReranker())
    before = await _stops(client, theme)
    chosen = shortlist.calls[0][1][0]

    class Decisive(StubReranker):
        def score(self, query, texts):
            return [journeys.RERANK_MARGIN * 2 if text == chosen else 0.0 for text in texts]

    use_reranker(Decisive())
    body = (await client.post("/api/v1/journeys", json={"q": theme})).json()
    assert len(body["stops"]) == len(before) > journeys.MIN_STOPS     # the theme keeps its length
    assert all(s["via"] == "match" for s in body["stops"])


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
