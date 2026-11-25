"""Reranking of search candidates.

A reranker reads the query and one candidate's text together and scores how well they
fit. That is more accurate than comparing embeddings, and slower, so it only judges the
shortlist that keyword search and search by meaning have already found (see
journeys.build_journey). The model runs inside this process on the CPU (FastEmbed,
ONNX Runtime). Like the embedding model, its files are baked into the Docker image
(backend/Dockerfile) and never downloaded at run time, so a visitor's query stays here.
"""

import threading
from typing import Protocol

from app.core.config import settings

BATCH_SIZE = 32  # candidates per model call; a journey's shortlist is at most 30


class Reranker(Protocol):
    """Anything that can score how well texts fit a query, higher is better. Tests pass a stub."""

    model_name: str

    def score(self, query: str, texts: list[str]) -> list[float]: ...


class FastEmbedReranker:
    """The configured FastEmbed cross-encoder, loaded once and then kept."""

    def __init__(self, model_name: str, cache_dir: str, threads: int) -> None:
        self.model_name = model_name
        self._cache_dir = cache_dir
        self._threads = threads
        self._model = None
        self._lock = threading.Lock()

    def load(self):
        """Load the model now, so the first visitor does not wait for it (called at startup)."""
        with self._lock:
            if self._model is None:
                from fastembed.rerank.cross_encoder import TextCrossEncoder  # heavy; tests do not need it

                # Without the memory arena, memory falls back after each search instead of keeping its peak.
                self._model = TextCrossEncoder(
                    model_name=self.model_name, cache_dir=self._cache_dir, local_files_only=True,
                    threads=self._threads, enable_cpu_mem_arena=False,
                )
        return self._model

    def score(self, query: str, texts: list[str]) -> list[float]:
        return [float(value) for value in self.load().rerank(query, texts, batch_size=BATCH_SIZE)]


_reranker: FastEmbedReranker | None = None
_unavailable = False


def mark_unavailable() -> None:
    """Stop offering the reranker for the rest of this process (the model could not be loaded)."""
    global _unavailable
    _unavailable = True


def get_reranker() -> Reranker | None:
    """The process-wide reranker, or None when reranking is switched off or unavailable."""
    global _reranker
    if not settings.RERANKER_ENABLED or _unavailable:
        return None
    if _reranker is None:
        # The model files sit next to the embedding model's, in the image's model directory.
        _reranker = FastEmbedReranker(settings.RERANKER_MODEL, settings.EMBEDDING_CACHE_DIR, settings.RERANKER_THREADS)
    return _reranker
