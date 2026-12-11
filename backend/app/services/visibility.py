"""Overseas tiles and records left off the public map without deleting them.

The keys in settings.HIDDEN_INSETS name inset tiles that the basemap endpoint leaves out. A record
drawn on one of those tiles (flagged `ov`, coordinates inside the tile's bbox, as the map places it in
flatMap.js) would otherwise be drawn far outside the map, so the public endpoints leave it out as well:
records, a record's details, photos and related places, and journeys. The database keeps everything;
emptying the setting brings it all back.
"""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.timemap import Inset, Record


def on_tile(record: Record, bbox: list[float]) -> bool:
    lat_min, lat_max, lon_min, lon_max = bbox
    return lat_min <= record.lat <= lat_max and lon_min <= record.lon <= lon_max


async def hidden_record_ids(session: AsyncSession, hidden_insets: set[str] | None = None) -> set[str]:
    """Ids of the records drawn on a hidden tile."""
    keys = settings.hidden_insets if hidden_insets is None else hidden_insets
    if not keys:
        return set()
    boxes = [inset.bbox for inset in (await session.scalars(select(Inset).where(Inset.key.in_(keys)))).all()]
    overseas = (await session.scalars(select(Record).where(Record.overseas.is_(True)))).all()
    return {r.id for r in overseas if any(on_tile(r, box) for box in boxes)}
