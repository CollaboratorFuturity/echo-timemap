"""Guided journeys: from what a visitor is interested in to an ordered list of stops.

    1. Search ranks the candidates (app/services/search.py), by keyword and, when an
       embedder is available, by meaning; the two rankings are merged. The side-menu
       filters are applied first, so only allowed records can be ranked. The best 30
       go forward.
    2. Rules pick the stops, going down the list from the best match: a stop must have
       a start year, at most two stops per country (unless the visitor filtered to one
       country), stop when the journey is full.
    3. The stops are put in order of start year, oldest first.

Each stop carries its record, its photos, a few related places off the path, and the
facts that lead to the next stop.
"""

import asyncio
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.timemap import Record, RecordImage, RecordLink, SearchDocument
from app.services.embeddings import Embedder
from app.services.images import image_to_api, is_downloaded
from app.services.links import describe, link_to_api
from app.services.search import fuse, rank, similar, tokens

CANDIDATES = 30
MAX_STOPS = 7
MIN_STOPS = 3  # fewer matches than this is not a journey; the visitor gets the themes instead
MAX_PER_COUNTRY = 2
DETOURS_PER_STOP = 2

# Preset themes offered on the welcome card. A theme is a stored search.
THEMES: dict[str, str] = {
    "Roman engineering": "roman aqueduct amphitheatre hadrian limes forum",
    "Medieval trade": "hanseatic trade trading merchant market commercial",
    "Gothic cathedrals": "gothic cathedral",
    "Industrial revolution": "industrial mine mining railway factory mill iron coal canal",
    "Prehistoric art": "prehistoric cave megalithic neolithic palaeolithic bronze",
    "Wine and farming": "wine vineyard agricultural olive salt pastoral",
}


def search_terms(query: str) -> list[str]:
    """Words to search for: a theme's stored words when the query is a theme name, else the query's own."""
    return tokens(THEMES.get(query.strip(), query))


def meaning_query(query: str) -> str:
    """Text to embed: the query itself, or a theme's name with its stored words."""
    name = query.strip()
    return f"{name}: {THEMES[name]}" if name in THEMES else name


def pick_stops(ranked: list[tuple[Record, float]], spread: bool = True) -> list[Record]:
    """Apply the stop rules to ranked candidates and return the stops in order of start year.

    spread=False drops the two-per-country rule, for a search the visitor has limited to one country.
    """
    per_country: dict[str, int] = {}
    names: set[str] = set()
    stops: list[Record] = []
    for record, _score in ranked[:CANDIDATES]:
        if record.start_year is None or record.name in names:
            continue
        if spread and per_country.get(record.country, 0) >= MAX_PER_COUNTRY:
            continue
        per_country[record.country] = per_country.get(record.country, 0) + 1
        names.add(record.name)
        stops.append(record)
        if len(stops) == MAX_STOPS:
            break
    return sorted(stops, key=lambda r: (r.start_year, r.seq))


def _next_stop(current: Record, following: Record) -> dict:
    facts = describe(current, following)
    return {"id": following.id, "n": following.name, "km": facts["distance_km"], "gap": facts["year_gap"],
            "layer": facts["shared_layer"], "criteria": facts["shared_criteria"]}


async def build_journey(
    session: AsyncSession,
    query: str,
    record_to_api,
    upload_dir: Path,
    sources: list[str] | None = None,
    layers: list[str] | None = None,
    country: str | None = None,
    embedder: Embedder | None = None,
) -> dict:
    """The journey for a query, or the themes when too few records match."""
    stmt = select(Record, SearchDocument.text, SearchDocument.embedding, SearchDocument.embedding_model).join(
        SearchDocument, SearchDocument.record_id == Record.id)
    if sources:
        stmt = stmt.where(Record.src.in_(sources))
    if layers:
        stmt = stmt.where(Record.heritage_layer.in_(layers))
    if country:
        stmt = stmt.where(Record.country == country)
    rows = (await session.execute(stmt)).all()

    ranked = rank(search_terms(query), [(record, text) for record, text, _vector, _model in rows])
    if embedder is not None:
        embedded = [(record, vector) for record, _text, vector, model in rows if vector and model == embedder.model_name]
        if embedded:
            query_vector = (await asyncio.to_thread(embedder.embed, [meaning_query(query)]))[0]
            ranked = fuse(ranked, similar(query_vector, embedded))
    stops = pick_stops(ranked, spread=country is None)
    if len(stops) < MIN_STOPS:
        return {"query": query, "matches": len(ranked), "stops": [], "themes": list(THEMES)}

    ids = [s.id for s in stops]
    images: dict[str, list[dict]] = {i: [] for i in ids}
    for row in (await session.scalars(
        select(RecordImage).where(RecordImage.record_id.in_(ids)).order_by(RecordImage.record_id, RecordImage.position)
    )).all():
        if is_downloaded(row, upload_dir):
            images[row.record_id].append(image_to_api(row))

    related: dict[str, list[dict]] = {i: [] for i in ids}
    for link, other in (await session.execute(
        select(RecordLink, Record).join(Record, Record.id == RecordLink.b_id)
        .where(RecordLink.a_id.in_(ids), RecordLink.b_id.not_in(ids))
        .order_by(RecordLink.score.desc(), RecordLink.distance_km)
    )).all():
        if len(related[link.a_id]) < DETOURS_PER_STOP:
            related[link.a_id].append(link_to_api(link, other))

    return {
        "query": query,
        "matches": len(ranked),
        "themes": [],
        "stops": [
            {"record": record_to_api(stop), "images": images[stop.id], "related": related[stop.id],
             "next": _next_stop(stop, stops[n + 1]) if n + 1 < len(stops) else None}
            for n, stop in enumerate(stops)
        ],
    }
