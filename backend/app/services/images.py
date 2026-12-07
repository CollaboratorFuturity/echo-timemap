"""Record photos from Wikimedia Commons.

Photo metadata is kept in app/seed_data/images.json (built by scripts/fetch_images.py)
and loaded into the record_images table by the seeder. The files themselves are
downloaded once into UPLOAD_DIR/images/ so a visitor's browser only ever talks to
this server:

    python -m app.services.images     # download every file that is still missing
"""

import asyncio
import html
import logging
import re
from collections.abc import Awaitable, Callable
from pathlib import Path

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.timemap import RecordImage

logger = logging.getLogger(__name__)

# Wikimedia serves thumbnails only at fixed widths; both of these are on its list.
FULL_WIDTH, THUMB_WIDTH = 960, 330
WIDTHS = (FULL_WIDTH, THUMB_WIDTH)

MAX_PER_RECORD = 4
MIN_ORIGINAL_WIDTH = FULL_WIDTH  # so the 960 px rendition always exists
MIN_ASPECT, MAX_ASPECT = 0.6, 2.6  # width / height

_NOT_A_PHOTO = re.compile(r"map|locator|location|flag|coat[_ ]of|logo|icon|plan\b|blank|diagram|chart|signature|stamp", re.I)
_WHC_ID = re.compile(r"/list/(\d+)")
_TAG = re.compile(r"<[^>]*>")


def whc_id(unesco_url: str | None) -> str | None:
    """World Heritage ID from a record's UNESCO listing URL (".../list/785" -> "785")."""
    match = _WHC_ID.search(unesco_url or "")
    return match.group(1) if match else None


def is_photo_title(title: str) -> bool:
    """True for JPEG files whose name does not look like a map, flag, logo or plan."""
    return title.lower().endswith((".jpg", ".jpeg")) and not _NOT_A_PHOTO.search(title)


def clean_credit(markup: str | None) -> str:
    """Author credit as plain text; Commons stores it as HTML."""
    return " ".join(html.unescape(_TAG.sub(" ", markup or "")).split())[:300]


def choose(candidates: list[dict]) -> list[dict]:
    """Keep usable photos, in the order given, up to MAX_PER_RECORD.

    A candidate needs a license, an original at least MIN_ORIGINAL_WIDTH wide, a
    rendition whose shape fits the gallery, and a rendition URL at FULL_WIDTH.
    """
    kept = []
    for c in candidates:
        if not c.get("license") or c.get("original_width", 0) < MIN_ORIGINAL_WIDTH:
            continue
        if not c.get("height") or not MIN_ASPECT <= c["width"] / c["height"] <= MAX_ASPECT:
            continue
        if f"/{FULL_WIDTH}px-" not in c.get("remote_url", ""):
            continue
        kept.append(c)
        if len(kept) == MAX_PER_RECORD:
            break
    return kept


def relative_path(record_id: str, position: int, width: int) -> str:
    """Where a rendition lives under UPLOAD_DIR, and under /uploads/ on the site."""
    return f"images/{record_id}/{position}-{width}.jpg"


def rendition_url(remote_url: str, width: int) -> str:
    """Commons URL of the same photo at another fixed width."""
    return remote_url.replace(f"/{FULL_WIDTH}px-", f"/{width}px-")


def is_downloaded(row: RecordImage, upload_dir: Path) -> bool:
    """True when both renditions of a photo are on disk."""
    return all((upload_dir / relative_path(row.record_id, row.position, w)).is_file() for w in WIDTHS)


def image_to_api(row: RecordImage) -> dict:
    return {
        "url": "/uploads/" + relative_path(row.record_id, row.position, FULL_WIDTH),
        "thumb": "/uploads/" + relative_path(row.record_id, row.position, THUMB_WIDTH),
        "width": row.width,
        "height": row.height,
        "author": row.author,
        "license": row.license,
        "page": row.commons_url,
        "source": row.source,
    }


async def _fetch_bytes(
    client: httpx.AsyncClient, url: str, sleep: Callable[[float], Awaitable[None]], tries: int = 6
) -> bytes | None:
    """GET an image, retrying while Wikimedia rate-limits. None when it does not exist or never succeeds."""
    for attempt in range(tries):
        try:
            response = await client.get(url)
        except httpx.HTTPError as exc:
            logger.warning("download error for %s: %s", url, exc)
        else:
            if response.status_code == 200 and response.headers.get("content-type", "").startswith("image/"):
                return response.content
            if response.status_code == 404:
                return None
            logger.warning("download %s returned %s", url, response.status_code)
        await sleep(min(60.0, 2.0 * 2**attempt))
    return None


async def download_missing(
    session: AsyncSession,
    upload_dir: Path,
    client: httpx.AsyncClient,
    sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    pause: float = 0.3,
) -> dict[str, int]:
    """Download every rendition in record_images that is not on disk yet. Safe to re-run."""
    rows = (await session.scalars(select(RecordImage).order_by(RecordImage.record_id, RecordImage.position))).all()
    counts = {"downloaded": 0, "already_present": 0, "failed": 0}
    for row in rows:
        for width in WIDTHS:
            target = upload_dir / relative_path(row.record_id, row.position, width)
            if target.is_file() and target.stat().st_size > 0:
                counts["already_present"] += 1
                continue
            data = await _fetch_bytes(client, rendition_url(row.remote_url, width), sleep)
            if data is None:
                counts["failed"] += 1
                continue
            target.parent.mkdir(parents=True, exist_ok=True)
            partial = target.with_suffix(".part")
            partial.write_bytes(data)
            partial.replace(target)  # a file is either absent or complete
            counts["downloaded"] += 1
            await sleep(pause)
    return counts


async def _main() -> None:
    from app.core.database import async_session

    headers = {"User-Agent": settings.IMAGES_USER_AGENT}
    async with async_session() as session, httpx.AsyncClient(headers=headers, timeout=30, follow_redirects=True) as client:
        counts = await download_missing(session, Path(settings.UPLOAD_DIR), client)
    print(counts)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    asyncio.run(_main())
