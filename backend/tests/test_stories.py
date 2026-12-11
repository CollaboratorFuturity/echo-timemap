"""Curated stories (app/services/stories.py, seed_data/stories.json, GET /stories)."""

import json

import pytest

from app.core.database import get_db
from app.main import app
from app.services.seed import SEED_DIR, reload_stories, seed

STORIES = json.loads((SEED_DIR / "stories.json").read_text(encoding="utf-8"))
RECORDS = {row["id"]: row for row in json.loads((SEED_DIR / "records.json").read_text(encoding="utf-8"))}


@pytest.fixture
async def seeded(client):
    gen = app.dependency_overrides[get_db]()
    session = await gen.__anext__()
    await seed(session)
    await gen.aclose()


def test_every_story_in_the_seed_file_is_complete():
    ids = [story["id"] for story in STORIES]
    assert len(ids) == len(set(ids))
    for story in STORIES:
        assert story["title"].strip() and story["intro"].strip()
        assert story["stops"], story["id"]
        places = [stop["id"] for stop in story["stops"]]
        assert len(places) == len(set(places)), f"{story['id']}: a place twice"
        for stop in story["stops"]:
            assert stop["id"] in RECORDS, stop["id"]
            assert stop["note"].strip(), stop["id"]
            assert stop.get("year") is None or isinstance(stop["year"], int)  # integers, negative = BCE


async def test_the_list_gives_each_story_with_its_number_of_stops(client, seeded):
    r = await client.get("/api/v1/stories")
    assert r.status_code == 200
    assert r.json() == [{"id": s["id"], "title": s["title"], "intro": s["intro"], "stops": len(s["stops"])} for s in STORIES]


async def test_a_story_is_a_journey_in_its_own_order_with_notes_and_years(client, seeded):
    story = STORIES[0]
    r = await client.get(f"/api/v1/stories/{story['id']}")
    assert r.status_code == 200
    body = r.json()
    assert body["query"] == story["title"] and body["story"] == story["id"] and body["intro"] == story["intro"]
    assert body["themes"] == [] and body["matches"] == len(story["stops"])
    assert [s["record"]["id"] for s in body["stops"]] == [stop["id"] for stop in story["stops"]]
    assert [s["note"] for s in body["stops"]] == [stop["note"] for stop in story["stops"]]
    assert all(s["via"] == "story" for s in body["stops"])
    years = [stop.get("year", RECORDS[stop["id"]].get("sy")) for stop in story["stops"]]
    assert [s["year"] for s in body["stops"]] == years
    # The way to the next stop counts from the story's years, not the places' start years.
    for stop, following, here, there in zip(body["stops"], body["stops"][1:], years, years[1:]):
        assert stop["next"]["id"] == following["record"]["id"]
        assert stop["next"]["gap"] == there - here
    assert "next" not in body["stops"][-1]


async def test_an_unknown_story_is_404(client, seeded):
    assert (await client.get("/api/v1/stories/no-such-story")).status_code == 404


async def test_a_search_journey_has_no_story_fields(client, seeded):
    body = (await client.post("/api/v1/journeys", json={"q": "Gothic cathedrals"})).json()
    assert "story" not in body and "intro" not in body
    assert all("note" not in s and "year" not in s for s in body["stops"])


async def test_a_hidden_place_is_left_out_of_a_story(client, seeded, monkeypatch):
    story = STORIES[0]
    left_out = story["stops"][1]["id"]

    async def hidden(session, hidden_insets=None):  # as if the place were on a hidden overseas tile
        return {left_out}

    monkeypatch.setattr("app.routers.timemap.hidden_record_ids", hidden)
    body = (await client.get(f"/api/v1/stories/{story['id']}")).json()
    assert left_out not in [s["record"]["id"] for s in body["stops"]]
    assert len(body["stops"]) == len(story["stops"]) - 1
    listed = (await client.get("/api/v1/stories")).json()
    assert listed[0]["stops"] == len(story["stops"]) - 1


async def test_reloading_replaces_the_stories_with_the_seed_file(client, seeded):
    gen = app.dependency_overrides[get_db]()
    session = await gen.__anext__()
    assert await reload_stories(session) == len(STORIES)
    assert await reload_stories(session) == len(STORIES)  # twice: replaced, not added to
    await gen.aclose()
    listed = (await client.get("/api/v1/stories")).json()
    assert [s["id"] for s in listed] == [s["id"] for s in STORIES]
