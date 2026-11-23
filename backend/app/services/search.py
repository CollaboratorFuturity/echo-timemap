"""Keyword search over the records.

Each record has one row in search_documents holding its searchable text, assembled
from whichever descriptive fields that record has. A new data source needs no change
here: its records simply contribute the fields they fill in.

Ranking is done in Python. With a few hundred records that takes a millisecond, and
it behaves the same on PostgreSQL and on the sqlite database the tests use.

    python -m app.services.search     # rebuild every search document from the records table
"""

import asyncio
import logging
import math
import re
import unicodedata
from collections import Counter
from collections.abc import Iterable

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.timemap import Record, SearchDocument

logger = logging.getLogger(__name__)

# Record columns that describe a place in words, in the order they are joined.
TEXT_FIELDS = ("name", "description", "heritage_layer", "period_text", "city", "country", "org_type", "role", "network")

NAME_WEIGHT = 3.0  # a query word found in the name counts this many times a word found elsewhere
PREFIX_MIN_LENGTH = 6  # "industr..." may match by prefix; short words must match whole

_WORD = re.compile(r"[a-z0-9]+")
_STOPWORDS = frozenset(
    "a an and are about at be by for from i in interested is it its like love me my of on or places show "
    "sites some that the things to want what with".split()
)


def tokens(text: str | None) -> list[str]:
    """Lowercase words without accents, stopwords or a plural "s"."""
    plain = unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode().lower()
    words = (w for w in _WORD.findall(plain) if w not in _STOPWORDS)
    return [w[:-1] if len(w) > 3 and w.endswith("s") and not w.endswith("ss") else w for w in words]


def document_text(record: Record) -> str:
    """The searchable text of a record: its filled-in descriptive fields."""
    return " ".join(str(value) for field in TEXT_FIELDS if (value := getattr(record, field)) not in (None, ""))


def _matches(term: str, words: Iterable[str]) -> bool:
    if len(term) >= PREFIX_MIN_LENGTH:
        return any(w.startswith(term) for w in words)
    return term in words


def rank(terms: list[str], documents: list[tuple[Record, str]]) -> list[tuple[Record, float]]:
    """Records matching any term, best first. Rare words and words in the name weigh more."""
    terms = list(dict.fromkeys(terms))
    indexed = [(record, set(tokens(record.name)), set(tokens(text))) for record, text in documents]
    frequency = Counter(term for term in terms for _, _, words in indexed if _matches(term, words))
    total = len(indexed)

    scored = []
    for record, name_words, words in indexed:
        score = 0.0
        for term in terms:
            if _matches(term, words):
                rarity = math.log(1 + total / frequency[term])
                score += rarity * (NAME_WEIGHT if _matches(term, name_words) else 1.0)
        if score > 0:
            scored.append((record, score))
    scored.sort(key=lambda pair: (-pair[1], pair[0].seq))
    return scored


async def rebuild_search(session: AsyncSession) -> int:
    """Replace every search document with fresh text. Returns rows written."""
    records = (await session.scalars(select(Record))).all()
    await session.execute(delete(SearchDocument))
    session.add_all(SearchDocument(record_id=r.id, text=document_text(r)) for r in records)
    await session.commit()
    return len(records)


async def build_search_if_empty(session: AsyncSession) -> int:
    """Build the search documents when the table is empty."""
    if (await session.scalar(select(func.count()).select_from(SearchDocument))) > 0:
        return 0
    return await rebuild_search(session)


async def _main() -> None:
    from app.core.database import async_session

    async with async_session() as session:
        print({"search": await rebuild_search(session)})


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    asyncio.run(_main())
