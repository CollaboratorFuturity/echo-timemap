import json

import pytest
from sqlalchemy import select

from app.core.config import settings
from app.core.database import get_db
from app.main import app
from app.models.timemap import RecordLink
from app.services.seed import SEED_DIR, seed


def _seed_file(name):
    return json.loads((SEED_DIR / f"{name}.json").read_text(encoding="utf-8"))


@pytest.fixture
async def seeded(client):
    gen = app.dependency_overrides[get_db]()
    session = await gen.__anext__()
    counts = await seed(session)
    await gen.aclose()
    return counts


@pytest.mark.asyncio
async def test_seed_counts(seeded):
    images = _seed_file("images") if (SEED_DIR / "images.json").exists() else []
    assert seeded.pop("links") > 0  # computed from the records; exact figures are checked in test_links.py
    assert seeded == {"sources": 3, "records": 600, "countries": 43, "insets": 11, "images": len(images), "search": 600,
                      "stories": len(_seed_file("stories"))}


@pytest.mark.asyncio
async def test_seed_is_idempotent(client, seeded):
    gen = app.dependency_overrides[get_db]()
    session = await gen.__anext__()
    assert await seed(session) == {}
    await gen.aclose()


@pytest.mark.asyncio
async def test_sources_in_panel_order(client, seeded):
    r = await client.get("/api/v1/sources")
    assert r.status_code == 200
    data = r.json()
    assert [s["id"] for s in data] == ["unesco", "nemo", "echo"]
    assert data[0] == {"id": "unesco", "label": "UNESCO World Heritage", "kind": "site", "shape": "sphere",
                       "color": None, "defaultOn": False, "note": "Marker color = heritage layer; height = start year"}


@pytest.mark.asyncio
async def test_records_match_seed_exactly(client, seeded):
    r = await client.get("/api/v1/records")
    assert r.status_code == 200
    assert r.headers["cache-control"] == "public, max-age=300"
    api = r.json()
    expected = [{k: v for k, v in row.items() if k != "seq" and v is not None} for row in _seed_file("records")
                if row["id"] not in HIDDEN_RECORDS]
    assert api == expected


@pytest.mark.asyncio
async def test_record_filters(client, seeded):
    echo = (await client.get("/api/v1/records", params={"src": "echo"})).json()
    assert len(echo) == 15 and all(x["src"] == "echo" for x in echo)
    two = (await client.get("/api/v1/records", params=[("src", "nemo"), ("src", "echo")])).json()
    assert len(two) == 92 + 15
    spain = (await client.get("/api/v1/records", params={"country": "Spain"})).json()
    assert spain and all(x["c"] == "Spain" for x in spain)


@pytest.mark.asyncio
async def test_single_record_and_404(client, seeded):
    r = await client.get("/api/v1/records/unesco-0")
    assert r.status_code == 200
    assert r.json()["n"] == "Historic Centre of the City of Salzburg"
    assert (await client.get("/api/v1/records/unesco-99999")).status_code == 404


@pytest.mark.asyncio
async def test_basemap_matches_seed(client, seeded):
    data = (await client.get("/api/v1/basemap")).json()
    assert data["countries"] == [[c["name"], c["rings"]] for c in _seed_file("countries")]
    assert data["insets"] == {i["key"]: {"label": i["label"], "bbox": i["bbox"], "tile": i["tile"], "outline": i["outline"]}
                              for i in _seed_file("insets") if i["key"] not in settings.hidden_insets}


# The records on the overseas tiles hidden by default (settings.HIDDEN_INSETS).
HIDDEN_RECORDS = {"unesco-116", "unesco-118", "unesco-121", "unesco-274", "unesco-469", "unesco-474", "unesco-476"}


@pytest.mark.asyncio
async def test_hidden_tiles_and_their_records_are_left_out(client, seeded, monkeypatch):
    assert set((await client.get("/api/v1/basemap")).json()["insets"]) == {"greenland", "azores", "madeira", "canaries"}
    shown = {r["id"] for r in (await client.get("/api/v1/records")).json()}
    assert len(shown) == 600 - len(HIDDEN_RECORDS) and not shown & HIDDEN_RECORDS
    assert {"unesco-300", "unesco-368", "nemo-79"} <= shown                  # Azores, Canary Islands, a museum on Tenerife
    for path in ("", "/images", "/related"):
        assert (await client.get(f"/api/v1/records/unesco-476{path}")).status_code == 404   # Bermuda
    gen = app.dependency_overrides[get_db]()
    session = await gen.__anext__()
    linking = set((await session.scalars(select(RecordLink.a_id).where(RecordLink.b_id.in_(HIDDEN_RECORDS)))).all()) - HIDDEN_RECORDS
    await gen.aclose()
    assert linking                                                           # places with a link to a hidden one
    for rid in sorted(linking)[:20]:
        related = (await client.get(f"/api/v1/records/{rid}/related")).json()
        assert not {r["id"] for r in related} & HIDDEN_RECORDS

    monkeypatch.setattr(settings, "HIDDEN_INSETS", "")                       # nothing was deleted: all come back
    assert len((await client.get("/api/v1/basemap")).json()["insets"]) == 11
    assert len((await client.get("/api/v1/records")).json()) == 600
    assert (await client.get("/api/v1/records/unesco-476")).status_code == 200
