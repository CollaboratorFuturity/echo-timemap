"""Related links between records ("Did you know?" notes).

Every pair of records is compared on what the data already says about them. A link
is kept only when two reasons hold, and each record keeps its strongest few. The
table stores the facts behind a link, never a sentence, so the interface can word
them in any language.

    python -m app.services.links     # recompute every link from the records table
"""

import asyncio
import logging
import math
from collections.abc import Iterable
from typing import Protocol

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.timemap import Record, RecordLink

logger = logging.getLogger(__name__)

NEARBY_KM = 150.0
SAME_ERA_YEARS = 50
WEIGHT_THEME, WEIGHT_NEARBY, WEIGHT_ERA = 2, 2, 1
MIN_SCORE = 3  # no single signal reaches it, so a link always has two reasons
MAX_PER_RECORD = 8

_EARTH_RADIUS_KM = 6371.0


class Place(Protocol):
    """The fields of a record that links are computed from."""

    id: str
    seq: int
    lat: float
    lon: float
    start_year: int | None
    heritage_layer: str | None
    unesco_criteria: str | None


def distance_km(a: Place, b: Place) -> float:
    """Great-circle distance (haversine)."""
    lat_a, lat_b = math.radians(a.lat), math.radians(b.lat)
    d_lat, d_lon = lat_b - lat_a, math.radians(b.lon - a.lon)
    h = math.sin(d_lat / 2) ** 2 + math.cos(lat_a) * math.cos(lat_b) * math.sin(d_lon / 2) ** 2
    return 2 * _EARTH_RADIUS_KM * math.asin(math.sqrt(h))


def describe(a: Place, b: Place) -> dict:
    """Facts about b as seen from a, with the link score, whether or not it is high enough to be a link."""
    km = distance_km(a, b)
    same_layer = a.heritage_layer is not None and a.heritage_layer == b.heritage_layer
    dated = a.start_year is not None and b.start_year is not None
    gap = b.start_year - a.start_year if dated else None  # positive: b began later

    score = 0
    if same_layer:
        score += WEIGHT_THEME
    if km <= NEARBY_KM:
        score += WEIGHT_NEARBY
    if dated and abs(gap) <= SAME_ERA_YEARS:
        score += WEIGHT_ERA
    same_criteria = a.unesco_criteria is not None and a.unesco_criteria == b.unesco_criteria
    return {
        "score": score,
        "distance_km": round(km, 1),
        "year_gap": gap,
        "shared_layer": a.heritage_layer if same_layer else None,
        "shared_criteria": a.unesco_criteria if same_criteria else None,
    }


def compare(a: Place, b: Place) -> dict | None:
    """Facts linking a to b, or None when fewer than two reasons hold."""
    facts = describe(a, b)
    return facts if facts["score"] >= MIN_SCORE else None


def build_links(records: Iterable[Place]) -> list[dict]:
    """For each record, its strongest links: highest score first, then nearest."""
    places = sorted(records, key=lambda r: r.seq)
    rows: list[dict] = []
    for a in places:
        found = []
        for b in places:
            if b.id == a.id:
                continue
            facts = compare(a, b)
            if facts:
                found.append({"a_id": a.id, "b_id": b.id, **facts})
        found.sort(key=lambda link: (-link["score"], link["distance_km"]))
        rows.extend(found[:MAX_PER_RECORD])
    return rows


async def rebuild_links(session: AsyncSession) -> int:
    """Replace every link with a fresh computation. Returns rows written."""
    records = (await session.scalars(select(Record))).all()
    await session.execute(delete(RecordLink))
    rows = build_links(records)
    session.add_all(RecordLink(**row) for row in rows)
    await session.commit()
    return len(rows)


async def build_links_if_empty(session: AsyncSession) -> int:
    """Compute links when the table is empty (first start, or a database seeded before links existed)."""
    if (await session.scalar(select(func.count()).select_from(RecordLink))) > 0:
        return 0
    return await rebuild_links(session)


def link_to_api(link: RecordLink, related: Record) -> dict:
    return {
        "id": related.id,
        "src": related.src,
        "n": related.name,
        "c": related.country,
        "sy": related.start_year,
        "score": link.score,
        "km": link.distance_km,
        "gap": link.year_gap,
        "layer": link.shared_layer,
        "criteria": link.shared_criteria,
    }


async def _main() -> None:
    from app.core.database import async_session

    async with async_session() as session:
        print({"links": await rebuild_links(session)})


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    asyncio.run(_main())
