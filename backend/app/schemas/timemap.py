"""Public TimeMap API schemas. Field names follow the prototype's short keys."""

from pydantic import BaseModel, Field


class SourceOut(BaseModel):
    id: str
    label: str
    kind: str = Field(description='"site" (time-spanning) or "point" (present-day)')
    shape: str
    color: str | None = Field(None, description="Marker color; null = heritage-layer color or fallback palette")
    defaultOn: bool
    note: str | None = None


class RecordOut(BaseModel):
    id: str
    src: str = Field(description="Source id")
    k: str | None = Field(None, description="Kind tag")
    n: str = Field(description="Name")
    c: str = Field(description="Country")
    ci: str | None = Field(None, description="City")
    la: float = Field(description="Latitude, WGS84")
    lo: float = Field(description="Longitude, WGS84")
    gx: str | None = Field(None, description="Geocoding provenance")
    sy: int | None = Field(None, description="Start year, negative = BCE")
    ey: int | None = Field(None, description="End year, negative = BCE")
    og: bool | None = Field(None, description="Ongoing")
    ap: str | None = Field(None, description="Period as written in the source")
    cf: str | None = Field(None, description="Period confidence")
    fl: str | None = Field(None, description="Period parse flag")
    ht: str | None = Field(None, description="Heritage layer")
    natural_top: bool | None = Field(None, description="Natural site drawn at the top of the scale")
    ov: bool | None = Field(None, description="Overseas, drawn on an inset tile")
    d: str | None = Field(None, description="Description")
    uc: str | None = Field(None, description="UNESCO category")
    cr: str | None = Field(None, description="UNESCO criteria")
    yi: int | None = Field(None, description="Year inscribed")
    up: str | None = Field(None, description="UNESCO listing URL")
    ow: str | None = Field(None, description="Official website")
    ot: str | None = Field(None, description="Organization type")
    w: str | None = Field(None, description="Website")
    fd: int | None = Field(None, description="Founding year")
    role: str | None = Field(None, description="Consortium role")
    net: str | None = Field(None, description="Network")
    assoc: bool | None = Field(None, description="Associated partner")


class ImageOut(BaseModel):
    url: str = Field(description="Photo at 960 px wide, served from this site")
    thumb: str = Field(description="Photo at 330 px wide, served from this site")
    width: int = Field(description="Width of the 960 px rendition")
    height: int = Field(description="Height of the 960 px rendition")
    author: str | None = Field(None, description="Author credit, shown with the photo")
    license: str = Field(description="License short name, shown with the photo")
    page: str = Field(description="The file's page on Wikimedia Commons")
    source: str = Field(description='"wikidata_p18" (the item\'s lead image) or "wikipedia_article"')


class RelatedOut(BaseModel):
    id: str = Field(description="Id of the related record")
    src: str = Field(description="Source id of the related record")
    n: str = Field(description="Name of the related record")
    c: str = Field(description="Country of the related record")
    sy: int | None = Field(None, description="Start year of the related record, negative = BCE")
    score: int = Field(description="Link strength: same theme 2 + within 150 km 2 + start years within 50 = 1; always 3 or more")
    km: float = Field(description="Distance between the two records in kilometers")
    gap: int | None = Field(None, description="Related record's start year minus this record's; positive = it began later")
    layer: str | None = Field(None, description="Heritage layer, when both records share it")
    criteria: str | None = Field(None, description="UNESCO criteria, when both records have the same")


class InsetOut(BaseModel):
    label: str
    bbox: list = Field(description="[lat_min, lat_max, lon_min, lon_max]")
    tile: list = Field(description="[x, z, width, depth] in scene units")
    outline: list


class BasemapOut(BaseModel):
    countries: list = Field(description='EU_MAP format: [[name, rings], ...], rings of [lon, lat]')
    insets: dict[str, InsetOut]
