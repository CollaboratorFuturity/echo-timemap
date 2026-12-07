"""Text embeddings for search by meaning.

An embedder turns a text into a list of numbers; texts that mean similar things get
similar numbers, in whatever language they are written. The model runs inside this
process on the CPU (FastEmbed, ONNX Runtime). Its files are baked into the Docker
image (see backend/Dockerfile) and the server is told never to download them, so a
visitor's query stays here.
"""

import logging
import threading
from typing import Protocol

from app.core.config import settings

logger = logging.getLogger(__name__)


BATCH_SIZE = 32  # texts per model call; small batches keep memory low when all records are embedded


class Embedder(Protocol):
    """Anything that can embed texts. Tests pass a stub."""

    model_name: str

    def embed(self, texts: list[str]) -> list[list[float]]: ...


class FastEmbedEmbedder:
    """The configured FastEmbed model, loaded on first use and then kept."""

    def __init__(self, model_name: str, cache_dir: str, threads: int) -> None:
        self.model_name = model_name
        self._cache_dir = cache_dir
        self._threads = threads
        self._model = None
        self._lock = threading.Lock()

    def _load(self):
        with self._lock:
            if self._model is None:
                from fastembed import TextEmbedding  # imported late: the library is heavy and tests do not need it

                # The memory arena keeps the peak of the largest batch for the life of the process; without it,
                # memory falls back after the one-time embedding of all records.
                self._model = TextEmbedding(
                    model_name=self.model_name, cache_dir=self._cache_dir, local_files_only=True,
                    threads=self._threads, enable_cpu_mem_arena=False,
                )
        return self._model

    def embed(self, texts: list[str]) -> list[list[float]]:
        return [vector.tolist() for vector in self._load().embed(texts, batch_size=BATCH_SIZE)]


_embedder: FastEmbedEmbedder | None = None
_unavailable = False


def mark_unavailable() -> None:
    """Stop offering the embedder for the rest of this process (the model could not be loaded)."""
    global _unavailable
    _unavailable = True


def get_embedder() -> Embedder | None:
    """The process-wide embedder, or None when search by meaning is switched off or unavailable."""
    global _embedder
    if not settings.EMBEDDINGS_ENABLED or _unavailable:
        return None
    if _embedder is None:
        _embedder = FastEmbedEmbedder(settings.EMBEDDING_MODEL, settings.EMBEDDING_CACHE_DIR, settings.EMBEDDING_THREADS)
    return _embedder
