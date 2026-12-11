"""TimeMap data: source registry, map records, basemap countries and overseas insets."""

from sqlalchemy import JSON, Boolean, Float, ForeignKey, Integer, LargeBinary, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base

# JSONB on PostgreSQL, plain JSON elsewhere (sqlite in tests).
JSONType = JSON().with_variant(JSONB(), "postgresql")


class Source(Base):
    """A dataset shown on the map (UNESCO sites, NE-MO museums, ECHO partners, ...)."""

    __tablename__ = "sources"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    label: Mapped[str] = mapped_column(String(200))
    kind: Mapped[str] = mapped_column(String(10))  # "site" (time span) or "point"
    shape: Mapped[str] = mapped_column(String(20))  # sphere, diamond, cube, cone, ring
    color: Mapped[str | None] = mapped_column(String(9))  # null = per heritage layer / fallback palette
    default_on: Mapped[bool] = mapped_column(Boolean, default=False)
    note: Mapped[str | None] = mapped_column(Text)
    seq: Mapped[int] = mapped_column(Integer, index=True)  # panel order


class Record(Base):
    """One marker on the map. Years are integers, negative = BCE."""

    __tablename__ = "records"

    id: Mapped[str] = mapped_column(String(60), primary_key=True)  # "<src>-<n>"
    src: Mapped[str] = mapped_column(ForeignKey("sources.id"), index=True)
    seq: Mapped[int] = mapped_column(Integer, index=True)  # global display order
    kind_tag: Mapped[str | None] = mapped_column(String(20))

    name: Mapped[str] = mapped_column(String(300))
    country: Mapped[str] = mapped_column(String(100), index=True)
    city: Mapped[str | None] = mapped_column(String(200))
    lat: Mapped[float] = mapped_column(Float)
    lon: Mapped[float] = mapped_column(Float)
    geocoding_provenance: Mapped[str | None] = mapped_column(String(40))

    start_year: Mapped[int | None] = mapped_column(Integer, index=True)
    end_year: Mapped[int | None] = mapped_column(Integer)
    ongoing: Mapped[bool | None] = mapped_column(Boolean)
    period_text: Mapped[str | None] = mapped_column(Text)
    period_confidence: Mapped[str | None] = mapped_column(String(20))
    period_parse_flag: Mapped[str | None] = mapped_column(String(40))

    heritage_layer: Mapped[str | None] = mapped_column(String(40), index=True)
    natural_top: Mapped[bool | None] = mapped_column(Boolean)
    overseas: Mapped[bool | None] = mapped_column(Boolean)
    description: Mapped[str | None] = mapped_column(Text)
    unesco_category: Mapped[str | None] = mapped_column(String(40))
    unesco_criteria: Mapped[str | None] = mapped_column(String(60))
    inscribed_year: Mapped[int | None] = mapped_column(Integer)
    unesco_url: Mapped[str | None] = mapped_column(String(500))
    official_url: Mapped[str | None] = mapped_column(String(500))

    org_type: Mapped[str | None] = mapped_column(String(100))
    website: Mapped[str | None] = mapped_column(String(500))
    founded_year: Mapped[int | None] = mapped_column(Integer)
    role: Mapped[str | None] = mapped_column(String(200))
    network: Mapped[str | None] = mapped_column(String(200))
    associated: Mapped[bool | None] = mapped_column(Boolean)


class RecordImage(Base):
    """A photo of a record, from Wikimedia Commons.

    The row holds the credit and where the file came from; the two renditions live
    under UPLOAD_DIR/images/<record id>/ (see app/services/images.py).
    """

    __tablename__ = "record_images"
    __table_args__ = (UniqueConstraint("record_id", "position", name="uq_record_images_record_position"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    record_id: Mapped[str] = mapped_column(ForeignKey("records.id", ondelete="CASCADE"), index=True)
    position: Mapped[int] = mapped_column(Integer)  # display order, 0 first
    source: Mapped[str] = mapped_column(String(30))  # how it was found: "wikidata_p18", "wikipedia_article", "wikidata_part", "commons_category", "wikidata_related"
    commons_title: Mapped[str] = mapped_column(String(300))  # "File:..."
    commons_url: Mapped[str] = mapped_column(String(600))  # the file's page on Commons
    author: Mapped[str | None] = mapped_column(String(300))
    license: Mapped[str] = mapped_column(String(100))
    width: Mapped[int] = mapped_column(Integer)  # of the full rendition
    height: Mapped[int] = mapped_column(Integer)
    remote_url: Mapped[str] = mapped_column(String(900))  # Commons URL of the full rendition, used by the downloader


class RecordLink(Base):
    """Why record b is related to record a. Facts only; the interface words them.

    Computed from the records themselves by app/services/links.py; never edited by hand.
    """

    __tablename__ = "record_links"
    __table_args__ = (UniqueConstraint("a_id", "b_id", name="uq_record_links_pair"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    a_id: Mapped[str] = mapped_column(ForeignKey("records.id", ondelete="CASCADE"), index=True)
    b_id: Mapped[str] = mapped_column(ForeignKey("records.id", ondelete="CASCADE"))
    score: Mapped[int] = mapped_column(Integer)  # theme 2 + nearby 2 + same era 1; at least 3
    distance_km: Mapped[float] = mapped_column(Float)
    year_gap: Mapped[int | None] = mapped_column(Integer)  # b's start year minus a's; null if either is undated
    shared_layer: Mapped[str | None] = mapped_column(String(40))  # set when both have the same heritage layer
    shared_criteria: Mapped[str | None] = mapped_column(String(60))  # set when both have the same UNESCO criteria


class SearchDocument(Base):
    """The searchable text of one record. Built from the record by app/services/search.py; never edited by hand."""

    __tablename__ = "search_documents"

    record_id: Mapped[str] = mapped_column(ForeignKey("records.id", ondelete="CASCADE"), primary_key=True)
    text: Mapped[str] = mapped_column(Text)
    # Words a visitor may search with that are not in the record: its topics in other languages
    # (seed_data/search_glossary.json). Used by keyword search only; never shown and not embedded.
    keywords: Mapped[str | None] = mapped_column(Text)
    # The record's name in other languages (seed_data/search_names.json, from Wikidata). Searched like the name.
    other_names: Mapped[str | None] = mapped_column(Text)
    # Words a visitor might search the record by, written by a language model (seed_data/search_words.json).
    # An association, not the record's own text: it never decides which query words are generic (split_terms).
    words: Mapped[str | None] = mapped_column(Text)
    embedding: Mapped[bytes | None] = mapped_column(LargeBinary)  # the text as float32 numbers, for search by meaning
    embedding_model: Mapped[str | None] = mapped_column(String(120))  # which model produced it


class Story(Base):
    """A curated story: places chosen and put in order by hand, each with a note on why it belongs.

    Unlike a theme (a stored search, app/services/journeys.py THEMES), a story does not depend on search.
    Seeded from seed_data/stories.json.
    """

    __tablename__ = "stories"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)  # slug, e.g. "clocks"
    title: Mapped[str] = mapped_column(String(200))
    intro: Mapped[str] = mapped_column(Text)
    seq: Mapped[int] = mapped_column(Integer, index=True)  # order on the journey card


class StoryStop(Base):
    """One stop of a story, in the story's own order."""

    __tablename__ = "story_stops"

    story_id: Mapped[str] = mapped_column(ForeignKey("stories.id", ondelete="CASCADE"), primary_key=True)
    position: Mapped[int] = mapped_column(Integer, primary_key=True)  # 0 = first stop
    record_id: Mapped[str] = mapped_column(ForeignKey("records.id", ondelete="CASCADE"), index=True)
    # The year of what this stop tells (Prague's clock: 1410), not the place's start year (the town: 1000).
    # Integer, negative = BCE. The timeline goes there; null means the place's own start year.
    year: Mapped[int | None] = mapped_column(Integer)
    note: Mapped[str] = mapped_column(Text)  # why the place is in the story, shown at the stop


class Country(Base):
    """Basemap outline: one country with its polygon rings as [lon, lat] pairs."""

    __tablename__ = "basemap_countries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(100))
    rings: Mapped[list] = mapped_column(JSONType)
    seq: Mapped[int] = mapped_column(Integer, index=True)


class Inset(Base):
    """Overseas territory drawn on a separate tile beside the mainland."""

    __tablename__ = "basemap_insets"

    key: Mapped[str] = mapped_column(String(40), primary_key=True)
    label: Mapped[str] = mapped_column(String(100))
    bbox: Mapped[list] = mapped_column(JSONType)  # [lat_min, lat_max, lon_min, lon_max]
    tile: Mapped[list] = mapped_column(JSONType)  # [x, z, width, depth] in scene units
    outline: Mapped[list] = mapped_column(JSONType)  # rings of [lon, lat]
    seq: Mapped[int] = mapped_column(Integer, index=True)


# Prototype short key -> Record column. The API speaks the short keys so the
# map component reads records exactly as it did with the inline arrays.
RECORD_FIELDS: dict[str, str] = {
    "k": "kind_tag",
    "n": "name",
    "c": "country",
    "ci": "city",
    "la": "lat",
    "lo": "lon",
    "gx": "geocoding_provenance",
    "sy": "start_year",
    "ey": "end_year",
    "og": "ongoing",
    "ap": "period_text",
    "cf": "period_confidence",
    "fl": "period_parse_flag",
    "ht": "heritage_layer",
    "natural_top": "natural_top",
    "ov": "overseas",
    "d": "description",
    "uc": "unesco_category",
    "cr": "unesco_criteria",
    "yi": "inscribed_year",
    "up": "unesco_url",
    "ow": "official_url",
    "ot": "org_type",
    "w": "website",
    "fd": "founded_year",
    "role": "role",
    "net": "network",
    "assoc": "associated",
}
