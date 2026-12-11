"""Load the TimeMap seed data (app/seed_data/*.json) into the database.

The seed files were extracted from the prototype with
scripts/extract_prototype_data.py. Seeding runs on startup when the sources
table is empty, and can be run by hand:

    python -m app.services.seed           # seed only if empty
    python -m app.services.seed --reset   # delete all TimeMap data, then seed
    python -m app.services.seed --images  # replace the photo list with seed_data/images.json
    python -m app.services.seed --stories # replace the curated stories with seed_data/stories.json

Photo metadata (seed_data/images.json, built by scripts/fetch_images.py) is loaded
with the rest, and also on its own when the other tables are already seeded but
record_images is empty, so an existing database picks it up without a reset.
After fetch_images.py has been run again, --images replaces the list and deletes the
downloaded files of photos that changed place; the others stay.
Related links are computed from the records (app/services/links.py) the same way:
with the rest, or on their own when record_links is empty. Search documents
(app/services/search.py) follow the same rule, and so do curated stories
(seed_data/stories.json): loaded on their own when the stories table is empty.
"""

import asyncio
import json
import logging
import sys
from pathlib import Path

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.timemap import (
    RECORD_FIELDS, Country, Inset, Record, RecordImage, RecordLink, SearchDocument, Source, Story, StoryStop,
)
from app.services.images import WIDTHS, relative_path
from app.services.links import build_links_if_empty
from app.services.search import build_search_if_empty

logger = logging.getLogger(__name__)

SEED_DIR = Path(__file__).resolve().parent.parent / "seed_data"


def _load(name: str) -> list[dict]:
    return json.loads((SEED_DIR / f"{name}.json").read_text(encoding="utf-8"))


def record_from_seed(row: dict) -> Record:
    unknown = set(row) - set(RECORD_FIELDS) - {"id", "src", "seq"}
    if unknown:
        raise ValueError(f"record {row.get('id')}: unknown fields {sorted(unknown)}")
    values = {RECORD_FIELDS[k]: v for k, v in row.items() if k in RECORD_FIELDS}
    return Record(id=row["id"], src=row["src"], seq=row["seq"], **values)


async def is_seeded(session: AsyncSession) -> bool:
    return (await session.scalar(select(func.count()).select_from(Source))) > 0


async def _insert_images(session: AsyncSession) -> int:
    known = set((await session.scalars(select(Record.id))).all())
    rows = [RecordImage(**row) for row in _load("images") if row["record_id"] in known]
    session.add_all(rows)
    await session.commit()
    return len(rows)


async def seed_images(session: AsyncSession) -> int:
    """Load photo metadata if the table is empty. Returns rows added."""
    if not (SEED_DIR / "images.json").exists() or (await session.scalar(select(func.count()).select_from(RecordImage))) > 0:
        return 0
    return await _insert_images(session)


async def seed_stories(session: AsyncSession) -> int:
    """Load the curated stories if the table is empty. Returns stories added.

    A stop whose record does not exist is an error, not skipped: a story is written by hand, and a
    silently missing stop would change what it tells.
    """
    if not (SEED_DIR / "stories.json").exists() or (await session.scalar(select(func.count()).select_from(Story))) > 0:
        return 0
    known = set((await session.scalars(select(Record.id))).all())
    stories = _load("stories")
    for seq, row in enumerate(stories):
        missing = [stop["id"] for stop in row["stops"] if stop["id"] not in known]
        if missing:
            raise ValueError(f"story {row['id']}: unknown records {missing}")
        session.add(Story(id=row["id"], title=row["title"], intro=row["intro"], seq=seq))
        await session.flush()  # stops reference the story
        session.add_all(StoryStop(story_id=row["id"], position=n, record_id=stop["id"], year=stop.get("year"), note=stop["note"])
                        for n, stop in enumerate(row["stops"]))
    await session.commit()
    return len(stories)


async def reload_stories(session: AsyncSession) -> int:
    """Replace the curated stories with the seed file's (after editing stories.json). Returns stories written."""
    await session.execute(delete(StoryStop))
    await session.execute(delete(Story))
    await session.flush()
    return await seed_stories(session)


async def reload_images(session: AsyncSession, upload_dir: Path | None = None) -> int:
    """Replace the photo list with the seed file's. Returns rows written.

    Files are stored by record and position, so a file whose place now holds another photo (or none)
    is deleted: left there, it would be shown under the new photo's author and license. Files of
    photos that kept their place stay; `make images` downloads the rest.
    """
    upload_dir = Path(settings.UPLOAD_DIR) if upload_dir is None else upload_dir
    place = lambda row: (row.record_id, row.position)  # noqa: E731
    before = {place(row): row.remote_url for row in (await session.scalars(select(RecordImage))).all()}
    await session.execute(delete(RecordImage))
    count = await _insert_images(session)
    now = {place(row): row.remote_url for row in (await session.scalars(select(RecordImage))).all()}
    for (record_id, position), url in before.items():
        if now.get((record_id, position)) != url:
            for width in WIDTHS:
                (upload_dir / relative_path(record_id, position, width)).unlink(missing_ok=True)
    return count


async def seed(session: AsyncSession, reset: bool = False) -> dict[str, int]:
    """Insert seed data. Returns row counts; empty dict if nothing was added."""
    if reset:
        for model in (StoryStop, Story, SearchDocument, RecordLink, RecordImage, Record, Source, Country, Inset):
            await session.execute(delete(model))
        await session.flush()
    elif await is_seeded(session):
        added = {"images": await seed_images(session), "links": await build_links_if_empty(session),
                 "search": await build_search_if_empty(session), "stories": await seed_stories(session)}
        return {name: count for name, count in added.items() if count}

    sources = [Source(**row) for row in _load("sources")]
    session.add_all(sources)
    await session.flush()  # records reference sources

    records = [record_from_seed(row) for row in _load("records")]
    countries = [Country(**row) for row in _load("countries")]
    insets = [Inset(**row) for row in _load("insets")]
    session.add_all(records + countries + insets)
    await session.commit()

    counts = {"sources": len(sources), "records": len(records),
              "countries": len(countries), "insets": len(insets),
              "images": await seed_images(session),
              "links": await build_links_if_empty(session),
              "search": await build_search_if_empty(session),
              "stories": await seed_stories(session)}
    logger.info("TimeMap seed loaded: %s", counts)
    return counts


async def _main(reset: bool, images: bool, stories: bool) -> None:
    from app.core.database import async_session

    async with async_session() as session:
        if stories:
            counts = {"stories": await reload_stories(session)}
        else:
            counts = {"images": await reload_images(session)} if images else await seed(session, reset=reset)
    print(counts or "already seeded, nothing done (use --reset to reload)")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    asyncio.run(_main(reset="--reset" in sys.argv, images="--images" in sys.argv, stories="--stories" in sys.argv))
