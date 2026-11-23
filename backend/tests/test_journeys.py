from dataclasses import dataclass

import pytest

from app.core.database import get_db
from app.main import app
from app.services import journeys, search
from app.services.seed import seed


@dataclass
class Rec:
    id: str
    name: str
    seq: int = 0
    country: str = "France"
    start_year: int | None = 1200


@pytest.fixture
async def seeded(client):
    gen = app.dependency_overrides[get_db]()
    session = await gen.__anext__()
    await seed(session)
    await gen.aclose()


async def _journey(client, **body):
    r = await client.post("/api/v1/journeys", json=body)
    assert r.status_code == 200, r.text
    return r.json()


# ---- words ----

def test_tokens_drop_accents_stopwords_and_plural_s():
    assert search.tokens("The Gothic cathédrales of Île-de-France") == ["gothic", "cathedrale", "ile", "de", "france"]
    assert search.tokens("I am interested in mines and glass") == ["am", "mine", "glass"]
    assert search.tokens(None) == []


def test_a_theme_name_searches_its_stored_words():
    assert journeys.search_terms("Gothic cathedrals") == ["gothic", "cathedral"]
    assert "aqueduct" in journeys.search_terms("Roman engineering")
    assert journeys.search_terms("  castles  ") == ["castle"]


# ---- ranking ----

def test_rank_prefers_the_name_and_rare_words():
    docs = [
        (Rec("a", "Old Town"), "Old Town medieval castle market"),
        (Rec("b", "Castle Hill", seq=1), "Castle Hill medieval town"),
        (Rec("c", "Salt Works", seq=2), "Salt Works medieval town"),
    ]
    ranked = search.rank(["castle"], docs)
    assert [r.id for r, _ in ranked] == ["b", "a"]                 # in the name beats elsewhere; "c" does not match
    both = dict((r.id, score) for r, score in search.rank(["medieval", "salt"], docs))
    assert both["c"] > both["a"] == both["b"]                      # "salt" is rare, "medieval" is everywhere


def test_long_words_match_by_prefix_short_words_whole():
    docs = [(Rec("a", "Industrial Landscape"), "Industrial Landscape"), (Rec("b", "Romanesque Church", seq=1), "Romanesque Church")]
    assert [r.id for r, _ in search.rank(["industr"], docs)] == ["a"]
    assert search.rank(["roman"], docs) == []                      # "roman" must not match "romanesque"


# ---- stop rules ----

def _ranked(*recs):
    return [(r, float(len(recs) - i)) for i, r in enumerate(recs)]


def test_stops_need_a_year_and_come_back_oldest_first():
    stops = journeys.pick_stops(_ranked(
        Rec("a", "A", country="Italy", start_year=1500), Rec("b", "B", country="Spain", start_year=None),
        Rec("c", "C", country="Greece", start_year=-400), Rec("d", "D", country="Malta", start_year=900)))
    assert [s.id for s in stops] == ["c", "d", "a"]


def test_at_most_two_stops_per_country_unless_one_country_is_chosen():
    french = [Rec(f"f{i}", f"F{i}", seq=i, start_year=1000 + i) for i in range(5)]
    assert [s.id for s in journeys.pick_stops(_ranked(*french))] == ["f0", "f1"]
    assert len(journeys.pick_stops(_ranked(*french), spread=False)) == 5


def test_a_journey_is_capped_and_ignores_repeated_names():
    many = [Rec(f"r{i}", f"Place {i}", seq=i, country=f"Country {i}", start_year=i) for i in range(12)]
    assert len(journeys.pick_stops(_ranked(*many))) == journeys.MAX_STOPS
    twins = [Rec("x", "Erzgebirge", country="Germany"), Rec("y", "Erzgebirge", country="Czechia"), Rec("z", "Other", country="Poland")]
    assert [s.id for s in journeys.pick_stops(_ranked(*twins))] == ["x", "z"]


# ---- API on the seed data ----

async def test_journey_for_a_theme_follows_every_rule(client, seeded):
    data = await _journey(client, q="Roman engineering")
    stops = data["stops"]
    assert journeys.MIN_STOPS <= len(stops) <= journeys.MAX_STOPS
    assert data["matches"] >= len(stops) and data["themes"] == []

    years = [s["record"]["sy"] for s in stops]
    assert years == sorted(years)
    countries = [s["record"]["c"] for s in stops]
    assert max(countries.count(c) for c in countries) <= journeys.MAX_PER_COUNTRY

    for stop, following in zip(stops, stops[1:]):
        assert stop["next"]["id"] == following["record"]["id"]
        assert stop["next"]["gap"] == following["record"]["sy"] - stop["record"]["sy"]
        assert stop["next"]["km"] >= 0
    assert "next" not in stops[-1]

    on_the_path = {s["record"]["id"] for s in stops}
    for stop in stops:
        assert len(stop["related"]) <= journeys.DETOURS_PER_STOP
        assert not on_the_path & {r["id"] for r in stop["related"]}


async def test_every_theme_gives_a_journey(client, seeded):
    themes = (await client.get("/api/v1/journeys/themes")).json()
    assert themes == list(journeys.THEMES)
    for theme in themes:
        assert len((await _journey(client, q=theme))["stops"]) >= journeys.MIN_STOPS, theme


async def test_filters_limit_what_can_be_a_stop(client, seeded):
    museums = await _journey(client, q="museum", sources=["nemo"])
    assert museums["stops"] and all(s["record"]["src"] == "nemo" for s in museums["stops"])

    religion = await _journey(client, q="cathedral church abbey", layers=["religion"])
    assert religion["stops"] and all(s["record"]["ht"] == "religion" for s in religion["stops"])

    france = await _journey(client, q="cathedral church abbey", country="France")
    assert len(france["stops"]) >= journeys.MIN_STOPS            # one country: the two-per-country rule is lifted
    assert all(s["record"]["c"] == "France" for s in france["stops"])


async def test_too_few_matches_returns_the_themes(client, seeded):
    data = await _journey(client, q="zzzzqqq")
    assert data == {"query": "zzzzqqq", "matches": 0, "stops": [], "themes": list(journeys.THEMES)}


async def test_query_is_validated(client, seeded):
    assert (await client.post("/api/v1/journeys", json={"q": ""})).status_code == 422
    assert (await client.post("/api/v1/journeys", json={"q": "x" * 201})).status_code == 422
    assert (await client.post("/api/v1/journeys", json={})).status_code == 422
