"""Public, read-only TimeMap API."""

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.rate_limit import limiter
from app.models.timemap import RECORD_FIELDS, Country, Inset, Record, RecordImage, RecordLink, Source
from app.schemas.timemap import BasemapOut, ImageOut, JourneyIn, JourneyOut, RecordOut, RelatedOut, SourceOut, StoryOut
from app.services.embeddings import Embedder, get_embedder
from app.services.images import image_to_api, is_downloaded
from app.services.journeys import THEMES, build_journey
from app.services.links import link_to_api
from app.services.reranker import Reranker, get_reranker
from app.services.stories import build_story, list_stories
from app.services.visibility import hidden_record_ids

router = APIRouter(prefix="/api/v1", tags=["timemap"])

PUBLIC_LIMIT = "120/minute"
CACHE = "public, max-age=300"


async def _shown_record(db: AsyncSession, record_id: str) -> Record:
    """The record, or 404 when it does not exist or sits on a hidden overseas tile."""
    rec = await db.get(Record, record_id)
    if rec is None or record_id in await hidden_record_ids(db):
        raise HTTPException(status_code=404, detail="Record not found")
    return rec


def record_to_api(rec: Record) -> dict:
    """Record -> prototype short keys, null fields left out."""
    out = {"id": rec.id, "src": rec.src}
    for key, col in RECORD_FIELDS.items():
        value = getattr(rec, col)
        if value is not None:
            out[key] = value
    return out


@router.get("/sources", response_model=list[SourceOut])
@limiter.limit(PUBLIC_LIMIT)
async def list_sources(request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    """Source registry in panel order."""
    rows = (await db.scalars(select(Source).order_by(Source.seq))).all()
    response.headers["Cache-Control"] = CACHE
    return [
        {"id": s.id, "label": s.label, "kind": s.kind, "shape": s.shape,
         "color": s.color, "defaultOn": s.default_on, "note": s.note}
        for s in rows
    ]


@router.get("/records", response_model=list[RecordOut], response_model_exclude_none=True)
@limiter.limit(PUBLIC_LIMIT)
async def list_records(
    request: Request,
    response: Response,
    src: list[str] | None = Query(None, description="Filter by source id; repeat for several"),
    country: str | None = Query(None, description="Filter by country name, exact match"),
    db: AsyncSession = Depends(get_db),
):
    """All map records in display order."""
    stmt = select(Record).order_by(Record.seq)
    if src:
        stmt = stmt.where(Record.src.in_(src))
    if country:
        stmt = stmt.where(Record.country == country)
    hidden = await hidden_record_ids(db)
    rows = (await db.scalars(stmt)).all()
    response.headers["Cache-Control"] = CACHE
    return [record_to_api(r) for r in rows if r.id not in hidden]


@router.get("/records/{record_id}", response_model=RecordOut, response_model_exclude_none=True)
@limiter.limit(PUBLIC_LIMIT)
async def get_record(request: Request, response: Response, record_id: str, db: AsyncSession = Depends(get_db)):
    """One record."""
    rec = await _shown_record(db, record_id)
    response.headers["Cache-Control"] = CACHE
    return record_to_api(rec)


@router.get("/records/{record_id}/images", response_model=list[ImageOut])
@limiter.limit(PUBLIC_LIMIT)
async def list_record_images(request: Request, response: Response, record_id: str, db: AsyncSession = Depends(get_db)):
    """Photos of one record, in display order. Only photos whose files are on this server are listed."""
    await _shown_record(db, record_id)
    rows = (await db.scalars(
        select(RecordImage).where(RecordImage.record_id == record_id).order_by(RecordImage.position)
    )).all()
    upload_dir = Path(settings.UPLOAD_DIR)
    response.headers["Cache-Control"] = CACHE
    return [image_to_api(r) for r in rows if is_downloaded(r, upload_dir)]


@router.get("/records/{record_id}/related", response_model=list[RelatedOut], response_model_exclude_none=True)
@limiter.limit(PUBLIC_LIMIT)
async def list_related_records(request: Request, response: Response, record_id: str, db: AsyncSession = Depends(get_db)):
    """Records related to this one, strongest link first, with the facts behind each link."""
    await _shown_record(db, record_id)
    hidden = await hidden_record_ids(db)
    rows = (await db.execute(
        select(RecordLink, Record)
        .join(Record, Record.id == RecordLink.b_id)
        .where(RecordLink.a_id == record_id)
        .order_by(RecordLink.score.desc(), RecordLink.distance_km)
    )).all()
    response.headers["Cache-Control"] = CACHE
    return [link_to_api(link, related) for link, related in rows if related.id not in hidden]


@router.get("/journeys/themes", response_model=list[str])
@limiter.limit(PUBLIC_LIMIT)
async def list_journey_themes(request: Request, response: Response):
    """Preset themes for the welcome card. Send a theme's name as `q` to get its journey."""
    response.headers["Cache-Control"] = CACHE
    return list(THEMES)


@router.post("/journeys", response_model=JourneyOut, response_model_exclude_none=True)
@limiter.limit(PUBLIC_LIMIT)
async def create_journey(
    request: Request,
    body: JourneyIn,
    db: AsyncSession = Depends(get_db),
    embedder: Embedder | None = Depends(get_embedder),
    reranker: Reranker | None = Depends(get_reranker),
):
    """A guided journey for what the visitor typed: up to 7 dated stops in order of start year."""
    return await build_journey(
        db, body.q, record_to_api, Path(settings.UPLOAD_DIR),
        sources=body.sources, layers=body.layers, country=body.country, embedder=embedder, reranker=reranker,
        hidden=await hidden_record_ids(db),
    )


@router.get("/stories", response_model=list[StoryOut])
@limiter.limit(PUBLIC_LIMIT)
async def get_stories(request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    """Curated stories for the journey card, in their order there."""
    response.headers["Cache-Control"] = CACHE
    return await list_stories(db, hidden=await hidden_record_ids(db))


@router.get("/stories/{story_id}", response_model=JourneyOut, response_model_exclude_none=True)
@limiter.limit(PUBLIC_LIMIT)
async def get_story(request: Request, response: Response, story_id: str, db: AsyncSession = Depends(get_db)):
    """A curated story as a journey: its stops in the story's order, each with its note."""
    story = await build_story(db, story_id, record_to_api, Path(settings.UPLOAD_DIR), hidden=await hidden_record_ids(db))
    if story is None:
        raise HTTPException(status_code=404, detail="Story not found")
    response.headers["Cache-Control"] = CACHE
    return story


@router.get("/basemap", response_model=BasemapOut)
@limiter.limit(PUBLIC_LIMIT)
async def get_basemap(request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    """Country outlines and overseas inset tiles, without the hidden ones (settings.HIDDEN_INSETS)."""
    countries = (await db.scalars(select(Country).order_by(Country.seq))).all()
    insets = [i for i in (await db.scalars(select(Inset).order_by(Inset.seq))).all() if i.key not in settings.hidden_insets]
    response.headers["Cache-Control"] = CACHE
    return {
        "countries": [[c.name, c.rings] for c in countries],
        "insets": {i.key: {"label": i.label, "bbox": i.bbox, "tile": i.tile, "outline": i.outline} for i in insets},
    }
