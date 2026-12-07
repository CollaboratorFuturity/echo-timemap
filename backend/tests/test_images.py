from pathlib import Path

import httpx
import pytest
from sqlalchemy import delete

from app.core.config import settings
from app.core.database import get_db
from app.main import app
from app.models.timemap import RecordImage
from app.services import images
from app.services.seed import seed

REMOTE = "https://upload.example/thumb/a/ab/Site.jpg/960px-Site.jpg"


def _row(position=0, record_id="unesco-0", **over):
    values = dict(record_id=record_id, position=position, source="wikidata_p18", commons_title="File:Site.jpg",
                  commons_url="https://commons.wikimedia.org/wiki/File:Site.jpg", author="A. Photographer",
                  license="CC BY-SA 4.0", width=960, height=640, remote_url=REMOTE)
    return RecordImage(**{**values, **over})


def _candidate(**over):
    return {**dict(license="CC BY 4.0", original_width=2000, width=960, height=640, remote_url=REMOTE), **over}


async def _no_sleep(_seconds):
    return None


@pytest.fixture
async def session(client):
    gen = app.dependency_overrides[get_db]()
    s = await gen.__anext__()
    await seed(s)
    await s.execute(delete(RecordImage))  # start from records only, whatever images.json holds
    await s.commit()
    yield s
    await gen.aclose()


def _write_files(row, upload_dir=None):
    for width in images.WIDTHS:
        path = Path(upload_dir or settings.UPLOAD_DIR) / images.relative_path(row.record_id, row.position, width)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(b"jpeg")


# ---- pure helpers ----

def test_whc_id_from_listing_url():
    assert images.whc_id("https://whc.unesco.org/en/list/785") == "785"
    assert images.whc_id("https://whc.unesco.org/en/list/1363/") == "1363"
    assert images.whc_id(None) is None
    assert images.whc_id("https://example.org/") is None


def test_only_jpeg_photos_pass_the_title_check():
    assert images.is_photo_title("File:Pont du Gard BLS.jpg")
    assert images.is_photo_title("File:Salzburg.JPEG")
    assert not images.is_photo_title("File:Semmeringbahn.png")
    assert not images.is_photo_title("File:Location map of Austria.jpg")
    assert not images.is_photo_title("File:Flag of France.jpg")


def test_credit_is_reduced_to_plain_text():
    assert images.clean_credit('<a href="//commons.wikimedia.org/wiki/User:X">Fred &amp; Co</a>\n ') == "Fred & Co"
    assert images.clean_credit(None) == ""


def test_choose_applies_every_rule_and_caps_the_count():
    good = _candidate()
    rejected = [
        _candidate(license=""),             # no license
        _candidate(original_width=700),     # original too small
        _candidate(width=960, height=2000),  # too tall
        _candidate(width=960, height=300),   # too wide
        _candidate(remote_url="https://upload.example/a/ab/Site.jpg"),  # no 960 px rendition
    ]
    assert images.choose(rejected + [good]) == [good]
    assert len(images.choose([good] * 9)) == images.MAX_PER_RECORD


def test_paths_and_rendition_urls():
    assert images.relative_path("unesco-3", 1, 330) == "images/unesco-3/1-330.jpg"
    assert images.rendition_url(REMOTE, 330) == "https://upload.example/thumb/a/ab/Site.jpg/330px-Site.jpg"
    assert images.rendition_url(REMOTE, 960) == REMOTE


# ---- API ----

async def test_reload_images_replaces_the_list_with_the_seed_file(session):
    from sqlalchemy import func, select

    from app.services.seed import reload_images, seed_images

    total = await seed_images(session)                                             # the fixture starts with no photos
    assert total > 0
    await session.execute(delete(RecordImage).where(RecordImage.position > 0))   # a list that is out of date
    await session.commit()
    assert await seed_images(session) == 0                                         # not empty: left alone
    assert await reload_images(session) == total
    assert await session.scalar(select(func.count()).select_from(RecordImage)) == total


async def test_reload_images_deletes_the_files_of_photos_that_changed_place(session, tmp_path):
    from sqlalchemy import select

    from app.services.seed import reload_images, seed_images

    await seed_images(session)
    kept, changed = (await session.scalars(select(RecordImage).order_by(RecordImage.record_id, RecordImage.position).limit(2))).all()
    _write_files(kept, tmp_path)
    _write_files(changed, tmp_path)
    changed.remote_url = "https://example.org/an-older-photo.jpg"            # the list on the server is out of date here
    await session.commit()
    path = lambda row, width: tmp_path / images.relative_path(row.record_id, row.position, width)  # noqa: E731

    await reload_images(session, tmp_path)
    assert all(path(kept, width).is_file() for width in images.WIDTHS)           # same photo, same place: file kept
    assert not any(path(changed, width).exists() for width in images.WIDTHS)     # another photo now: old file gone


async def test_images_endpoint_lists_only_downloaded_photos(client, session):
    first, second = _row(0), _row(1, author=None)
    session.add_all([first, second])
    await session.commit()
    _write_files(first)  # the second photo's files are not on disk

    r = await client.get("/api/v1/records/unesco-0/images")
    assert r.status_code == 200
    assert r.headers["cache-control"] == "public, max-age=300"
    assert r.json() == [{
        "url": "/uploads/images/unesco-0/0-960.jpg", "thumb": "/uploads/images/unesco-0/0-330.jpg",
        "width": 960, "height": 640, "author": "A. Photographer", "license": "CC BY-SA 4.0",
        "page": "https://commons.wikimedia.org/wiki/File:Site.jpg", "source": "wikidata_p18",
    }]
    assert (await client.get("/uploads/images/unesco-0/0-960.jpg")).content == b"jpeg"


async def test_images_endpoint_empty_and_404(client, session):
    assert (await client.get("/api/v1/records/unesco-1/images")).json() == []
    assert (await client.get("/api/v1/records/unesco-99999/images")).status_code == 404


# ---- downloader ----

async def test_download_missing_fetches_both_sizes_then_skips(session, tmp_path):
    session.add(_row(0, record_id="unesco-2"))
    await session.commit()
    seen = []

    def handler(request):
        seen.append(str(request.url))
        return httpx.Response(200, content=b"jpeg-bytes", headers={"content-type": "image/jpeg"})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
        first = await images.download_missing(session, tmp_path, http, sleep=_no_sleep)
        second = await images.download_missing(session, tmp_path, http, sleep=_no_sleep)

    assert first == {"downloaded": 2, "already_present": 0, "failed": 0}
    assert second == {"downloaded": 0, "already_present": 2, "failed": 0}
    assert seen == [REMOTE, images.rendition_url(REMOTE, 330)]
    assert (tmp_path / "images/unesco-2/0-960.jpg").read_bytes() == b"jpeg-bytes"
    assert not list(tmp_path.rglob("*.part"))


async def test_download_retries_when_rate_limited_and_gives_up_on_404(session, tmp_path):
    session.add_all([_row(0, record_id="unesco-2"),
                     _row(1, record_id="unesco-2", remote_url=REMOTE.replace("Site", "Gone"))])
    await session.commit()
    calls = {}

    def handler(request):
        url = str(request.url)
        calls[url] = calls.get(url, 0) + 1
        if "Gone" in url:
            return httpx.Response(404)
        if calls[url] == 1:
            return httpx.Response(429)  # rate limited on the first try
        return httpx.Response(200, content=b"ok", headers={"content-type": "image/jpeg"})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
        counts = await images.download_missing(session, tmp_path, http, sleep=_no_sleep)

    assert counts == {"downloaded": 2, "already_present": 0, "failed": 2}
    assert calls[REMOTE] == 2
    assert not (tmp_path / "images/unesco-2/1-960.jpg").exists()
