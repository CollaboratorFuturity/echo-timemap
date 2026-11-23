from dataclasses import dataclass

import pytest
from sqlalchemy import func, select

from app.core.database import get_db
from app.main import app
from app.models.timemap import RecordLink
from app.services import links
from app.services.seed import seed


@dataclass
class Place:
    id: str
    seq: int = 0
    lat: float = 48.0
    lon: float = 10.0
    start_year: int | None = 1200
    heritage_layer: str | None = "religion"
    unesco_criteria: str | None = "i, ii"


NEAR = dict(lat=48.5, lon=10.0)   # about 56 km north of the default place
FAR = dict(lat=58.0, lon=10.0)    # about 1,100 km north


@pytest.fixture
async def session(client):
    gen = app.dependency_overrides[get_db]()
    s = await gen.__anext__()
    await seed(s)
    yield s
    await gen.aclose()


# ---- scoring ----

def test_distance_is_great_circle_kilometers():
    paris, berlin = Place("p", lat=48.8566, lon=2.3522), Place("b", lat=52.52, lon=13.405)
    assert links.distance_km(paris, berlin) == pytest.approx(878, abs=3)
    assert links.distance_km(paris, paris) == 0


def test_all_three_reasons_score_five_and_carry_the_facts():
    a, b = Place("a"), Place("b", start_year=1230, **NEAR)
    assert links.compare(a, b) == {"score": 5, "distance_km": pytest.approx(55.6, abs=0.5), "year_gap": 30,
                                   "shared_layer": "religion", "shared_criteria": "i, ii"}
    assert links.compare(b, a)["year_gap"] == -30  # the gap is signed: the other record minus this one


@pytest.mark.parametrize("other, score", [
    (dict(start_year=1900, **NEAR), 4),                                  # same theme + nearby
    (dict(start_year=1210, **FAR), 3),                                   # same theme + same era
    (dict(heritage_layer="military", start_year=1210, **NEAR), 3),       # nearby + same era
])
def test_any_two_reasons_make_a_link(other, score):
    assert links.compare(Place("a"), Place("b", **other))["score"] == score


@pytest.mark.parametrize("other", [
    dict(start_year=1900, **FAR),                                        # same theme only
    dict(heritage_layer="military", start_year=1900, **NEAR),            # nearby only
    dict(heritage_layer="military", start_year=1210, **FAR),             # same era only
    dict(heritage_layer=None, start_year=None, **NEAR),                  # an undated partner next door
])
def test_one_reason_is_not_enough(other):
    assert links.compare(Place("a"), Place("b", **other)) is None


def test_missing_values_never_count_as_shared():
    a = Place("a", heritage_layer=None, unesco_criteria=None, start_year=None)
    b = Place("b", heritage_layer=None, unesco_criteria=None, start_year=None, **NEAR)
    assert links.compare(a, b) is None  # two unknown themes are not "the same theme"
    museum = Place("m", heritage_layer=None, unesco_criteria=None, start_year=1210, **NEAR)
    facts = links.compare(Place("a"), museum)
    assert facts["score"] == 3 and facts["shared_layer"] is None and facts["shared_criteria"] is None


def test_thresholds_are_inclusive():
    at_limit = Place("b", start_year=1200 + links.SAME_ERA_YEARS, **FAR)
    past_limit = Place("c", start_year=1201 + links.SAME_ERA_YEARS, **FAR)
    assert links.compare(Place("a"), at_limit)["score"] == 3
    assert links.compare(Place("a"), past_limit) is None


def test_each_record_keeps_its_strongest_links_nearest_first():
    center = Place("center", seq=0)
    strong = [Place(f"s{i}", seq=1 + i, lat=48.0 + 0.1 * (i + 1), start_year=1200 + i) for i in range(6)]   # score 5
    weak = [Place(f"w{i}", seq=10 + i, lat=48.0 + 0.05 * (i + 1), start_year=1900) for i in range(6)]       # score 4, closer
    rows = [r for r in links.build_links([center, *strong, *weak]) if r["a_id"] == "center"]
    assert len(rows) == links.MAX_PER_RECORD
    assert [r["b_id"] for r in rows] == ["s0", "s1", "s2", "s3", "s4", "s5", "w0", "w1"]
    assert all(r["a_id"] != r["b_id"] for r in links.build_links([center, *strong, *weak]))


# ---- on the seed data ----

async def test_seeding_builds_links_within_the_rules(session):
    total = await session.scalar(select(func.count()).select_from(RecordLink))
    assert total > 0
    worst = await session.scalar(select(func.min(RecordLink.score)))
    assert worst >= links.MIN_SCORE
    busiest = await session.scalar(
        select(func.count()).select_from(RecordLink).group_by(RecordLink.a_id).order_by(func.count().desc()).limit(1))
    assert busiest == links.MAX_PER_RECORD
    assert await links.build_links_if_empty(session) == 0   # already built: nothing to do
    assert await links.rebuild_links(session) == total      # recomputing gives the same links


async def test_related_endpoint_returns_facts_strongest_first(client, session):
    r = await client.get("/api/v1/records/unesco-3/related")   # Semmering Railway: linked to other industrial sites
    assert r.status_code == 200
    assert r.headers["cache-control"] == "public, max-age=300"
    data = r.json()
    assert 0 < len(data) <= links.MAX_PER_RECORD
    assert [(-d["score"], d["km"]) for d in data] == sorted((-d["score"], d["km"]) for d in data)
    first = data[0]
    assert {"id", "src", "n", "c", "score", "km"} <= set(first)
    assert first["id"] != "unesco-3" and first["score"] >= links.MIN_SCORE
    record = (await client.get(f"/api/v1/records/{first['id']}")).json()
    assert (first["n"], first["c"]) == (record["n"], record["c"])


async def test_related_endpoint_empty_and_404(client, session):
    partner = await client.get("/api/v1/records/echo-0/related")   # partners have no year and no theme
    assert partner.status_code == 200 and partner.json() == []
    alone = await client.get("/api/v1/records/unesco-0/related")  # Salzburg: nothing nearby shares its theme or era
    assert alone.status_code == 200 and alone.json() == []
    assert (await client.get("/api/v1/records/unesco-99999/related")).status_code == 404
