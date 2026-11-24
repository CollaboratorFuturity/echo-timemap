"""Keyword search over the records.

Each record has one row in search_documents holding its searchable text, assembled
from whichever descriptive fields that record has. A new data source needs no change
here: its records simply contribute the fields they fill in.

Ranking is done in Python. With a few hundred records that takes a millisecond, and
it behaves the same on PostgreSQL and on the sqlite database the tests use.

Two rankings exist and are merged: by keyword (rank) and by meaning (similar). The
second needs an embedding per document, stored next to the text.

    python -m app.services.search     # rebuild every search document, then embed them
"""

import asyncio
import logging
import math
import re
import unicodedata
from collections import Counter
from dataclasses import dataclass
from collections.abc import Iterable

import numpy as np
from sqlalchemy import delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.timemap import Record, SearchDocument
from app.services.embeddings import Embedder

logger = logging.getLogger(__name__)

# Record columns that describe a place in words, in the order they are joined.
TEXT_FIELDS = ("name", "description", "heritage_layer", "period_text", "city", "country", "org_type", "role", "network")

NAME_WEIGHT = 3.0  # a query word found in the name counts this many times a word found elsewhere
PREFIX_MIN_LENGTH = 6  # "industr..." may match by prefix; short words must match whole
# A query word found in more than this share of all records says little on its own ("architecture", "France").
GENERIC_SHARE = 0.1
# A query word that is part of a place's name and found in at most this many records names that place ("gaudi", "visby").
NAMED_MAX = 3

# Cosine similarity below this is not "about the same thing". Measured 2026-11-23 with the multilingual MiniLM
# model: real queries put their best records at 0.59 to 0.87, nonsense ("zzzz qqqq", "pizza recipe") at 0.45 or less.
MIN_SIMILARITY = 0.5
# When the query names a place, keyword search finds it, and the model knows little about proper names:
# a record then counts as a match by meaning only when it is clearly close. Measured with scripts/search_queries.json.
STRICT_SIMILARITY = 0.6
SIMILAR_CANDIDATES = 30
FUSION_K = 60  # reciprocal rank fusion constant; the usual value

_WORD = re.compile(r"[a-z0-9]+")
# Words that carry no topic: English ones, and the articles, conjunctions and prepositions of the other
# languages visitors type in. Without the second group, "Le Corbusier" would also match every name with "Le".
_STOPWORDS = frozenset(
    "a an and are about at be by for from i in interested is it its like love me my of on or places show "
    "sites some that the things to want what with "
    "le la les de du des un une et en au aux "
    "der die das den dem und ein eine im von zu "
    "el los las del y una "
    "il lo gli e di da con per nel della "
    "het een van op o os as do dos em".split()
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


@dataclass(frozen=True)
class QueryWords:
    """The words of a query, sorted by what they tell (see split_terms)."""

    anchors: list[str]
    generic: list[str]
    named: list[str]

    @property
    def required(self) -> list[str] | None:
        """The words of which a record must contain at least one to match by keyword; None = any query word."""
        return self.named or self.anchors or None


def split_terms(terms: list[str], documents: list[tuple[str, str]]) -> QueryWords:
    """Sort the query words by what they tell. `documents` are (record name, searchable text) of every record.

    generic   found in more than GENERIC_SHARE of the records ("architecture", "France"): says little.
    anchors   found in at least one record and in no more than that share ("cathedral", "work", "gaudi").
    named     anchors that are a whole word of a record's name and in at most NAMED_MAX records
              ("gaudi", "visby"): the visitor is asking for that place.
    Words found in no record (another language, a typo) are in none of the three.

    These decide what matches by keyword. When the query names a place, a record must contain that
    name: "gaudí work" is about Gaudí, not about everything with "Works" in its name. Otherwise a
    record must contain an anchor, when there are any: one that only shares a generic word with the
    query is not about the same thing.
    """
    words = [set(tokens(text)) for _name, text in documents]
    names = [set(tokens(name)) for name, _text in documents]
    limit = GENERIC_SHARE * len(words)
    count = {term: sum(_matches(term, w) for w in words) for term in dict.fromkeys(terms)}
    anchors = [t for t, n in count.items() if 0 < n <= limit]
    return QueryWords(
        anchors=anchors,
        generic=[t for t, n in count.items() if n > limit],
        named=[t for t in anchors if count[t] <= NAMED_MAX and any(t in name for name in names)],
    )


def without_generic(query: str, generic: list[str]) -> str:
    """The query without its generic words, in the visitor's own spelling; the whole query when nothing else is left."""
    kept = " ".join(word for word in query.split() if not any(token in generic for token in tokens(word)))
    return kept if tokens(kept) else query.strip()


def rank(terms: list[str], documents: list[tuple[Record, str]], must: list[str] | None = None) -> list[tuple[Record, float]]:
    """Records matching any term, best first. Rare words and words in the name weigh more.

    With `must`, a record has to match at least one of those terms to count at all.
    """
    terms = list(dict.fromkeys(terms))
    indexed = [(record, set(tokens(record.name)), set(tokens(text))) for record, text in documents]
    frequency = Counter(term for term in terms for _, _, words in indexed if _matches(term, words))
    total = len(indexed)

    scored = []
    for record, name_words, words in indexed:
        if must and not any(_matches(term, words) for term in must):
            continue
        score = 0.0
        for term in terms:
            if _matches(term, words):
                rarity = math.log(1 + total / frequency[term])
                score += rarity * (NAME_WEIGHT if _matches(term, name_words) else 1.0)
        if score > 0:
            scored.append((record, score))
    scored.sort(key=lambda pair: (-pair[1], pair[0].seq))
    return scored


def pack(vector: list[float]) -> bytes:
    """An embedding as stored: float32 values, 4 bytes each."""
    return np.asarray(vector, dtype=np.float32).tobytes()


def similar(query_vector: list[float], embedded: list[tuple[Record, bytes]], minimum: float = MIN_SIMILARITY) -> list[tuple[Record, float]]:
    """Records whose text means something close to the query, closest first."""
    if not embedded:
        return []
    matrix = np.frombuffer(b"".join(blob for _, blob in embedded), dtype=np.float32).reshape(len(embedded), -1)
    query = np.asarray(query_vector, dtype=np.float32)
    lengths = np.linalg.norm(matrix, axis=1) * np.linalg.norm(query)
    scores = np.divide(matrix @ query, lengths, out=np.zeros(len(embedded), dtype=np.float32), where=lengths > 0)
    best = np.argsort(-scores, kind="stable")[:SIMILAR_CANDIDATES]
    return [(embedded[i][0], float(scores[i])) for i in best if scores[i] >= minimum]


def fuse(*rankings: list[tuple[Record, float]]) -> list[tuple[Record, float]]:
    """Merge rankings by reciprocal rank: a record near the top of any list ends up near the top."""
    scores: dict[str, float] = {}
    records: dict[str, Record] = {}
    for ranking in rankings:
        for position, (record, _score) in enumerate(ranking, start=1):
            scores[record.id] = scores.get(record.id, 0.0) + 1.0 / (FUSION_K + position)
            records[record.id] = record
    return sorted(((records[i], score) for i, score in scores.items()), key=lambda pair: (-pair[1], pair[0].seq))


async def embed_missing(session: AsyncSession, embedder: Embedder) -> int:
    """Embed the documents that have no embedding from this model yet. Returns how many."""
    rows = (await session.scalars(select(SearchDocument).where(
        or_(SearchDocument.embedding_model.is_(None), SearchDocument.embedding_model != embedder.model_name)
    ))).all()
    if not rows:
        return 0
    vectors = await asyncio.to_thread(embedder.embed, [row.text for row in rows])
    for row, vector in zip(rows, vectors):
        row.embedding = pack(vector)
        row.embedding_model = embedder.model_name
    await session.commit()
    return len(rows)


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

    from app.services.embeddings import get_embedder

    async with async_session() as session:
        counts = {"search": await rebuild_search(session)}
        if (embedder := get_embedder()) is not None:
            counts["embedded"] = await embed_missing(session, embedder)
        print(counts)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    asyncio.run(_main())
