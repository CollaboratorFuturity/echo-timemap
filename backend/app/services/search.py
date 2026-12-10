"""Keyword search over the records.

Each record has one row in search_documents holding its searchable text, assembled
from whichever descriptive fields that record has. A new data source needs no change
here: its records simply contribute the fields they fill in.

Ranking is done in Python. With a few hundred records that takes a millisecond, and
it behaves the same on PostgreSQL and on the sqlite database the tests use.

Two rankings exist and are merged: by keyword (rank) and by meaning (similar). The
second needs an embedding per document, stored next to the text.

Keyword search also looks through each record's hidden search words: its topics in the
other languages visitors type in ("monastère", "Kloster", "monasterio" for a monastery),
taken from seed_data/search_glossary.json. They are not embedded: the model is
multilingual already, and extra text made its matches worse when tried.

    python -m app.services.search     # rebuild every search document, then embed them
"""

import asyncio
import json
import logging
import math
import re
import unicodedata
from collections import Counter
from dataclasses import dataclass
from collections.abc import Iterable
from pathlib import Path

import numpy as np
from sqlalchemy import delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.timemap import Record, SearchDocument
from app.services.embeddings import Embedder

logger = logging.getLogger(__name__)

# Record columns that describe a place in words, in the order they are joined.
TEXT_FIELDS = ("name", "description", "heritage_layer", "period_text", "city", "country", "org_type", "role", "network")

# Topic words in the languages visitors type in; see the file's "about" line.
GLOSSARY_FILE = Path(__file__).resolve().parents[1] / "seed_data" / "search_glossary.json"

# Each UNESCO record's name in other languages, collected by scripts/fetch_names.py. Absent file = none.
NAMES_FILE = Path(__file__).resolve().parents[1] / "seed_data" / "search_names.json"
# Per record, the words a visitor might search it by, in eight languages; written by a language model
# (see docs/research/journey-search-deployment.md, "Hidden search words"). Absent file = none.
WORDS_FILE = Path(__file__).resolve().parents[1] / "seed_data" / "search_words.json"

NAME_WEIGHT = 3.0  # a query word found in the name counts this many times a word found elsewhere
PREFIX_MIN_LENGTH = 6  # "industr..." may match by prefix; short words must match whole
# A query word found in more than this share of all records says little on its own ("architecture", "France").
GENERIC_SHARE = 0.1
# A query word that is part of a place's name and found in at most this many records names that place ("gaudi", "visby").
NAMED_MAX = 3

# Cosine similarity below this is not "about the same thing". Measured 2026-11-23 with the multilingual MiniLM
# model: real queries put their best records at 0.59 to 0.87, nonsense ("zzzz qqqq", "pizza recipe") at 0.45 or less.
MIN_SIMILARITY = 0.5
SIMILAR_CANDIDATES = 30
FUSION_K = 60  # reciprocal rank fusion constant; the usual value
# Hidden search words are stored one phrase per line, so a match can be shown as written ("astronomical clock").
PHRASE_BREAK = "\n"
MATCHED_MAX = 4  # most phrases named for one stop; a theme has up to nine words
_EDGES = ".,;:!?()[]{}\"'“”‘’–—-"  # punctuation trimmed off a word of a record's own text

_WORD = re.compile(r"[a-z0-9]+")
# Words that carry no topic: English ones, and the articles, conjunctions and prepositions of the other
# languages visitors type in. Without the second group, "Le Corbusier" would also match every name with "Le".
_STOPWORDS = frozenset(
    "a an and are about at be by for from i in interested is it its like love me my of on or places show "
    "sites some that the things to want what with see most "
    "le la les de du des un une et en au aux "
    "der die das den dem und ein eine im von zu "
    "el los las del y una "
    "il lo gli e di da con per nel della "
    "het een van op o os as do dos em".split()
)


def _singular(word: str) -> str:
    """An English plural as its singular: "universities" -> "university", "castles" -> "castle"."""
    if len(word) > 4 and word.endswith("ies"):
        return word[:-3] + "y"
    if len(word) > 3 and word.endswith("s") and not word.endswith("ss"):
        return word[:-1]
    return word


def tokens(text: str | None) -> list[str]:
    """Lowercase words without accents, stopwords or a plural ending."""
    plain = unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode().lower()
    return [_singular(w) for w in _WORD.findall(plain) if w not in _STOPWORDS]


def document_text(record: Record) -> str:
    """The searchable text of a record: its filled-in descriptive fields."""
    return " ".join(str(value) for field in TEXT_FIELDS if (value := getattr(record, field)) not in (None, ""))


def load_glossary(path: Path = GLOSSARY_FILE) -> list[tuple[list[list[str]], str]]:
    """The glossary as (English phrases as word lists, the other languages' words joined) per concept."""
    if not path.exists():
        return []
    concepts = json.loads(path.read_text(encoding="utf-8"))["concepts"]
    return [([tokens(phrase) for phrase in concept["en"]],
             PHRASE_BREAK.join(word for lang, words in concept.items() if lang != "en" for word in words)) for concept in concepts]


def keywords_for(text: str, glossary: list[tuple[list[list[str]], str]]) -> str | None:
    """The hidden search words of a record: the translations of every glossary concept its text mentions."""
    words = set(tokens(text))
    found = [translations for phrases, translations in glossary
             if any(phrase and all(_matches(word, words) for word in phrase) for phrase in phrases)]
    return PHRASE_BREAK.join(found) or None


def load_names(path: Path = NAMES_FILE) -> dict[str, str]:
    """Record id -> its names in other languages, one per line."""
    if not path.exists():
        return {}
    return {row["record_id"]: PHRASE_BREAK.join(row["names"]) for row in json.loads(path.read_text(encoding="utf-8"))}


def load_words(path: Path = WORDS_FILE) -> dict[str, str]:
    """Record id -> its generated search words in every language, one phrase per line."""
    if not path.exists():
        return {}
    return {row["record_id"]: PHRASE_BREAK.join(word for words in row["words"].values() for word in words)
            for row in json.loads(path.read_text(encoding="utf-8"))}


def searchable(*parts: str | None) -> str:
    """Several texts of a record as one: its text, its topic words in other languages, its other names, its generated words."""
    return " ".join(part for part in parts if part)


def all_names(name: str, other_names: str | None) -> str:
    """Everything a record is called: a query word found here may name the place (see split_terms)."""
    return f"{name} {other_names}" if other_names else name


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


def split_terms(terms: list[str], documents: list[tuple[str, str]], generated: list[str | None] | None = None) -> QueryWords:
    """Sort the query words by what they tell. `documents` are (record name, searchable text) of every record.

    `generated` are the records' generated words, in the same order. A query word is counted in the
    records' own texts; only one that no own text has is counted in the generated words. So generated
    words can make a new word findable, but cannot turn a telling word ("roman") into a generic one.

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
    extra = [set(tokens(text)) for text in generated or []]
    names = [set(tokens(name)) for name, _text in documents]
    limit = GENERIC_SHARE * len(words)
    count = {term: sum(_matches(term, w) for w in words) or sum(_matches(term, w) for w in extra)
             for term in dict.fromkeys(terms)}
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


def rank(terms: list[str], documents: list[tuple[Record, str]], must: list[str] | None = None,
         names: dict[str, str] | None = None) -> list[tuple[Record, float]]:
    """Records matching any term, best first.

    A record that matches more of the query's words comes first: "Moorish palaces" is about places
    that are both, before every palace. Among records matching as many words, rare words and words
    in the name weigh more.

    `names` gives, per record id, everything the record is called; without it only record.name counts as the name.

    With `must`, a record has to match at least one of those terms to count at all.
    """
    terms = list(dict.fromkeys(terms))
    indexed = [(record, set(tokens((names or {}).get(record.id, record.name))), set(tokens(text))) for record, text in documents]
    frequency = Counter(term for term in terms for _, _, words in indexed if _matches(term, words))
    total = len(indexed)

    scored = []
    for record, name_words, words in indexed:
        if must and not any(_matches(term, words) for term in must):
            continue
        found = [term for term in terms if _matches(term, words)]
        score = sum(math.log(1 + total / frequency[term]) * (NAME_WEIGHT if _matches(term, name_words) else 1.0)
                    for term in found)
        if found:
            scored.append((record, score, len(found)))
    scored.sort(key=lambda item: (-item[2], -item[1], item[0].seq))
    return [(record, score) for record, score, _ in scored]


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


def covers(terms: list[str], text: str) -> bool:
    """Whether a text contains every one of the query's words (as rank matches them)."""
    words = set(tokens(text))
    return bool(terms) and all(_matches(term, words) for term in terms)


def matched_phrases(terms: list[str], text: str, *hidden: str | None) -> list[str]:
    """What in a record carries the query's words, as written there, for the visitor to read.

    `text` is the record's own text, offered word by word; `hidden` are its hidden search words, offered
    phrase by phrase. The phrase with most of the words still unexplained is taken first; between equals
    the record's own text wins, then `hidden` in the order given.
    """
    phrases = [word.strip(_EDGES) for word in text.split()]
    phrases += [phrase for part in hidden if part for phrase in part.split(PHRASE_BREAK)]
    offered = [(phrase, set(tokens(phrase))) for phrase in phrases]
    left = list(dict.fromkeys(terms))
    found: list[str] = []
    while left and offered and len(found) < MATCHED_MAX:
        phrase, words = max(offered, key=lambda item: sum(_matches(term, item[1]) for term in left))
        explained = [term for term in left if _matches(term, words)]
        if not explained:
            break
        found.append(phrase)
        left = [term for term in left if term not in explained]
    return found


def near_best(ranked: list[tuple[Record, float]], scores: list[float], margin: float,
              keep: set[str] = frozenset()) -> tuple[list[tuple[Record, float]], list[float]]:
    """The candidates a reranker scores within `margin` of its best one, and their scores, in the same order.

    Its scores are log-odds, so only their differences say something: a margin of 5 drops places it finds
    about 150 times less likely to fit than its best. A fixed cut-off cannot work, since every score is
    low for these short texts (measured 2026-11-25, docs/research/reranker-deployment.md).

    Records in `keep` stay whatever their score: the reranker reads only a place's own text, not the
    hidden search words that may have made it match (the windmills of Öland are in its generated words).
    """
    best = max(scores, default=0.0)
    kept = [((record, value), score) for (record, value), score in zip(ranked, scores) if score >= best - margin or record.id in keep]
    return [pair for pair, _ in kept], [score for _, score in kept]


def blend(ranked: list[tuple[Record, float]], scores: list[float]) -> list[tuple[Record, float]]:
    """Merge an order with a reranker's scores for it (same positions) by reciprocal rank: both have a say.

    Measured 2026-11-25: letting the reranker decide alone found fewer of the expected places than
    today's order; merging both orders found more than either.
    """
    reranked = sorted(zip((record for record, _ in ranked), scores), key=lambda pair: -pair[1])
    return fuse(ranked, reranked)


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
    """Replace every search document with fresh text and search words. Returns rows written."""
    records = (await session.scalars(select(Record))).all()
    glossary, names, words = load_glossary(), load_names(), load_words()
    await session.execute(delete(SearchDocument))
    for record in records:
        text = document_text(record)
        session.add(SearchDocument(record_id=record.id, text=text, keywords=keywords_for(text, glossary),
                                   other_names=names.get(record.id), words=words.get(record.id)))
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
