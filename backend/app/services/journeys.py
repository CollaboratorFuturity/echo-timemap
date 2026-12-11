"""Guided journeys: from what a visitor is interested in to an ordered list of stops.

    0. The query words that single out records (search.split_terms) decide what matches by keyword.
       A generic word ("architecture", "France") does not make a match on its own next to a specific one.
    1. Search ranks the candidates (app/services/search.py), by keyword and, when an
       embedder is available, by meaning; the two rankings are merged. The side-menu
       filters are applied first, so only allowed records can be ranked. The best 30
       go forward.
    2. Rules pick the stops, going down the list from the best match: a stop must have
       a start year, at most two stops per country (unless the visitor filtered to one
       country), stop when the journey is full.
       When a reranker is available, it reads the query with each of the 30. Those it scores far
       below its best are dropped (search.near_best); its order of the rest and the search order
       are merged (search.blend). So a narrow subject gets a short journey, not one padded to 7.
       A preset theme skips the drop: its words were chosen by hand, and the reranker sees only its
       name, which one description can echo word for word ("Industrial revolution" and Ironbridge).
       With fewer than 3 matches, related places complete the journey to 3, each marked as such.
    3. The stops are put in order of start year, oldest first.

Each stop carries its record, the words it matched by (search.matched_phrases), its photos,
a few related places off the path, and the facts that lead to the next stop.
"""

import asyncio
from dataclasses import replace
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.timemap import Record, RecordImage, RecordLink, SearchDocument
from app.services.embeddings import Embedder
from app.services.reranker import Reranker
from app.services.images import image_to_api, is_downloaded
from app.services.links import describe, link_to_api
from app.services.search import (
    all_names, blend, covers, fuse, matched_phrases, near_best, rank, searchable, similar, split_terms, tokens,
    without_generic,
)

CANDIDATES = 30
MAX_STOPS = 7
MIN_STOPS = 3  # fewer stops than this is not a journey; the visitor gets the themes instead
MAX_PER_COUNTRY = 2
# A candidate the reranker scores this far below its best one is not a match (search.near_best). Measured on
# 30 queries judged place by place, 2026-11-25: 5 dropped 18 wrong stops for 9 good ones; 4 and less emptied
# journeys that had good stops.
RERANK_MARGIN = 5.0
DETOURS_PER_STOP = 2

# Preset themes offered on the welcome card. A theme is a stored search.
THEMES: dict[str, str] = {
    "Roman engineering": "roman aqueduct amphitheatre hadrian limes forum",
    "Medieval trade": "hanseatic trade trading merchant market commercial",
    "Gothic cathedrals": "gothic cathedral",
    "Industrial revolution": "industrial mine mining railway factory mill iron coal canal",
    # Art, not every prehistoric site: "megalithic neolithic bronze" filled Spain's two places with tombs and
    # left out Altamira (changed 2026-12-11).
    "Prehistoric art": "prehistoric cave rock art painting carving engraving palaeolithic",
    "Wine and farming": "wine vineyard agricultural olive salt pastoral",
}


def is_theme(query: str) -> bool:
    return query.strip() in THEMES


def search_terms(query: str) -> list[str]:
    """Words to search for: a theme's stored words when the query is a theme name, else the query's own."""
    return tokens(THEMES.get(query.strip(), query))


def meaning_query(query: str, generic: list[str] | None = None) -> str:
    """Text to embed: a theme's name with its stored words, or the query without its generic words
    (see search.split_terms), so that "architecture" next to "Gaudí" does not pull in every record
    about architecture."""
    name = query.strip()
    return f"{name}: {THEMES[name]}" if is_theme(name) else without_generic(name, generic or [])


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


async def related_stops(session: AsyncSession, matched: list[Record], allowed: dict[str, Record], spread: bool) -> list[Record]:
    """Places related to the matched stops (record_links), to complete a journey that has too few matches.

    They complete it to MIN_STOPS, no further: a related place is not what the visitor asked for, and
    judged place by place most were not about it (2026-11-25).

    They obey the stop rules (dated, a name once, at most two per country unless one country was chosen)
    and the side-menu filters, are taken strongest link first, and are returned in order of start year.
    """
    names = {record.name for record in matched}
    per_country: dict[str, int] = {}
    for record in matched:
        per_country[record.country] = per_country.get(record.country, 0) + 1
    found: list[Record] = []
    links = await session.scalars(
        select(RecordLink.b_id).where(RecordLink.a_id.in_([r.id for r in matched]))
        .order_by(RecordLink.score.desc(), RecordLink.distance_km)
    )
    for other_id in links.all():
        if len(matched) + len(found) >= MIN_STOPS:
            break
        record = allowed.get(other_id)
        if record is None or record.start_year is None or record.name in names:
            continue
        if spread and per_country.get(record.country, 0) >= MAX_PER_COUNTRY:
            continue
        per_country[record.country] = per_country.get(record.country, 0) + 1
        names.add(record.name)
        found.append(record)
    return sorted(found, key=lambda r: (r.start_year, r.seq))


def _next_stop(current: Record, following: Record, gap: int | None = None) -> dict:
    """Facts leading to the following stop. gap replaces the difference of start years (a story's own years)."""
    facts = describe(current, following)
    return {"id": following.id, "n": following.name, "km": facts["distance_km"],
            "gap": facts["year_gap"] if gap is None else gap,
            "layer": facts["shared_layer"], "criteria": facts["shared_criteria"]}


async def stop_extras(session: AsyncSession, stops: list[Record], upload_dir: Path,
                      hidden: set[str] | None) -> tuple[dict[str, list[dict]], dict[str, list[dict]]]:
    """Each stop's downloaded photos, and a few related places off the path (never a stop, never hidden)."""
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
        .where(RecordLink.a_id.in_(ids), RecordLink.b_id.not_in([*ids, *(hidden or ())]))
        .order_by(RecordLink.score.desc(), RecordLink.distance_km)
    )).all():
        if len(related[link.a_id]) < DETOURS_PER_STOP:
            related[link.a_id].append(link_to_api(link, other))
    return images, related


async def build_journey(
    session: AsyncSession,
    query: str,
    record_to_api,
    upload_dir: Path,
    sources: list[str] | None = None,
    layers: list[str] | None = None,
    country: str | None = None,
    embedder: Embedder | None = None,
    reranker: Reranker | None = None,
    hidden: set[str] | None = None,
) -> dict:
    """The journey for a query, or the themes when too few records match.

    hidden: ids of records left off the public map (app/services/visibility.py); they are never a stop or a detour.
    """
    stmt = select(Record, SearchDocument).join(SearchDocument, SearchDocument.record_id == Record.id)
    if sources:
        stmt = stmt.where(Record.src.in_(sources))
    if layers:
        stmt = stmt.where(Record.heritage_layer.in_(layers))
    if country:
        stmt = stmt.where(Record.country == country)
    if hidden:
        stmt = stmt.where(Record.id.not_in(hidden))
    rows = (await session.execute(stmt)).all()

    # Which query words single out records is judged against every record, not only those the filters allow.
    terms = search_terms(query)
    everything = (await session.execute(
        select(Record.name, SearchDocument.text, SearchDocument.keywords, SearchDocument.other_names, SearchDocument.words)
        .join(SearchDocument, SearchDocument.record_id == Record.id))).all()
    words = split_terms(terms, [(all_names(name, other), searchable(text, keywords, other)) for name, text, keywords, other, _ in everything],
                        generated=[row.words for row in everything])
    if is_theme(query):
        # A theme's words describe a subject: "salt" in "Wine and farming" does not ask for a place with salt in its name.
        words = replace(words, named=[])
    ranked = rank(terms, [(record, searchable(doc.text, doc.keywords, doc.other_names, doc.words)) for record, doc in rows],
                  must=words.required, names={record.id: all_names(record.name, doc.other_names) for record, doc in rows})
    by_keyword = {record.id for record, _ in ranked}  # the others on the final list were found by meaning
    # A query that names a place is answered by keyword alone: the name finds it, and the model, which
    # knows little about proper names, would add places that are only about the query's other words.
    if embedder is not None and not words.named:
        embedded = [(record, doc.embedding) for record, doc in rows if doc.embedding and doc.embedding_model == embedder.model_name]
        if embedded:
            query_vector = (await asyncio.to_thread(embedder.embed, [meaning_query(query, words.generic)]))[0]
            ranked = fuse(ranked, similar(query_vector, embedded))
    orders = [ranked]
    if reranker is not None and ranked:
        shortlist = ranked[:CANDIDATES]
        texts = {record.id: doc.text for record, doc in rows}
        scores = await asyncio.to_thread(reranker.score, query, [texts[record.id] for record, _ in shortlist])
        # The places the reranker finds close to its best first; all of them when those make no journey:
        # the margin narrows a journey, it never takes one away.
        # A place with every query word, hidden search words included, is a match whatever the reranker says.
        complete = {record.id for record, doc in rows
                    if covers(terms, searchable(doc.text, doc.keywords, doc.other_names, doc.words))}
        every = blend(shortlist, scores) + ranked[CANDIDATES:]
        # A theme keeps every candidate: the margin is measured from the best score, so one place whose text
        # says the theme's name (Ironbridge, "symbol of the Industrial Revolution") cut "Industrial revolution"
        # to 2 matches (2026-12-11). The reranker still has its say in the order.
        orders = [every] if is_theme(query) else [blend(*near_best(shortlist, scores, RERANK_MARGIN, keep=complete)), every]

    spread = country is None
    allowed = {row[0].id: row[0] for row in rows}
    for ranked in orders:
        matched = pick_stops(ranked, spread=spread)
        stops = list(matched)
        if 0 < len(matched) < MIN_STOPS:
            # Too few places are about what was asked: the journey starts with them and goes on to places
            # related to them. Each stop says which it is, so the interface never presents one as the other.
            stops += await related_stops(session, matched, allowed, spread)
        if len(stops) >= MIN_STOPS:
            break
    if len(stops) < MIN_STOPS:
        return {"query": query, "matches": len(ranked), "stops": [], "themes": list(THEMES)}
    matched_ids = {record.id for record in matched}
    documents = {record.id: doc for record, doc in rows}

    def words_found(stop: Record) -> list[str]:
        """Why a stop is in the journey, in words. None for a related place, or one found by meaning."""
        if stop.id not in matched_ids or stop.id not in by_keyword:
            return []
        doc = documents[stop.id]
        return matched_phrases(terms, doc.text, doc.other_names, doc.keywords, doc.words)

    images, related = await stop_extras(session, stops, upload_dir, hidden)
    return {
        "query": query,
        "matches": len(ranked),
        "themes": [],
        "stops": [
            {"record": record_to_api(stop), "via": "match" if stop.id in matched_ids else "related",
             "matched": words_found(stop),
             "images": images[stop.id], "related": related[stop.id],
             "next": _next_stop(stop, stops[n + 1]) if n + 1 < len(stops) else None}
            for n, stop in enumerate(stops)
        ],
    }
