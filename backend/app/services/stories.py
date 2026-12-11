"""Curated stories: journeys whose stops were chosen and ordered by hand (seed_data/stories.json).

A story is answered in the same shape as a search journey (app/services/journeys.py), so the interface
follows it the same way. The differences: the stops keep the story's order; each stop carries the note
that says why it is in the story ("via": "story", "note"), and the year of what the note tells ("year"),
which the timeline goes to and the "next stop" facts count from. A place left off the public map
(app/services/visibility.py) is left out of the story too.
"""

from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.timemap import Record, Story, StoryStop
from app.services.journeys import _next_stop, stop_extras


async def list_stories(session: AsyncSession, hidden: set[str] | None = None) -> list[dict]:
    """Every story, in the order of the journey card, with how many stops it shows."""
    counts = select(StoryStop.story_id, func.count().label("n")).group_by(StoryStop.story_id)
    if hidden:
        counts = counts.where(StoryStop.record_id.not_in(hidden))
    counted = {story_id: n for story_id, n in (await session.execute(counts)).all()}
    stories = (await session.scalars(select(Story).order_by(Story.seq))).all()
    return [{"id": s.id, "title": s.title, "intro": s.intro, "stops": counted.get(s.id, 0)} for s in stories]


async def build_story(session: AsyncSession, story_id: str, record_to_api, upload_dir: Path,
                      hidden: set[str] | None = None) -> dict | None:
    """The story as a journey, or None when there is no story with this id."""
    story = await session.get(Story, story_id)
    if story is None:
        return None
    stmt = (select(StoryStop, Record).join(Record, Record.id == StoryStop.record_id)
            .where(StoryStop.story_id == story_id).order_by(StoryStop.position))
    if hidden:
        stmt = stmt.where(StoryStop.record_id.not_in(hidden))
    rows = (await session.execute(stmt)).all()
    stops = [record for _, record in rows]
    years = [stop.year if stop.year is not None else record.start_year for stop, record in rows]
    images, related = await stop_extras(session, stops, upload_dir, hidden)

    def gap(n: int) -> int | None:
        return years[n + 1] - years[n] if years[n] is not None and years[n + 1] is not None else None

    return {
        "query": story.title,
        "story": story.id,
        "intro": story.intro,
        "matches": len(stops),
        "themes": [],
        "stops": [
            {"record": record_to_api(record), "via": "story", "matched": [], "note": stop.note, "year": years[n],
             "images": images[record.id], "related": related[record.id],
             "next": _next_stop(record, stops[n + 1], gap(n)) if n + 1 < len(stops) else None}
            for n, (stop, record) in enumerate(rows)
        ],
    }
