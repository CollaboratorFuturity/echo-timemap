from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # Database
    DATABASE_URL: str = "postgresql+asyncpg://echo_timemap:echo_timemap@db:5432/echo_timemap"

    # Auth / JWT
    SECRET_KEY: str = "CHANGE_ME_TO_LONG_RANDOM_STRING"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # CORS
    ALLOWED_ORIGINS: str = "http://localhost:5173,http://localhost:3000"

    # Admin panel integration
    ADMIN_API_KEY: str = "CHANGE_ME_TO_LONG_RANDOM_STRING"

    # App
    APP_NAME: str = "echo-timemap"
    APP_VERSION: str = "0.1.0"
    DEBUG: bool = False

    # File uploads
    UPLOAD_DIR: str = "/app/uploads"
    MAX_UPLOAD_SIZE_MB: int = 10

    # Search by meaning. The model files are baked into the Docker image (backend/Dockerfile).
    EMBEDDINGS_ENABLED: bool = True
    EMBEDDING_MODEL: str = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
    EMBEDDING_CACHE_DIR: str = "/opt/fastembed"
    EMBEDDING_THREADS: int = 2  # CPU threads the model may use; the server is shared

    # Reranking of a journey's shortlist (app/services/reranker.py). Its files are baked into the image
    # next to the embedding model's, in EMBEDDING_CACHE_DIR. Off: search works as before, without it.
    RERANKER_ENABLED: bool = True
    RERANKER_MODEL: str = "BAAI/bge-reranker-v2-m3-int8"
    RERANKER_THREADS: int = 4  # 4 threads score 30 candidates in about 1.1 s, 2 threads in about 1.9 s
    # Scores remembered, one per (query, place) pair: a repeated search skips the model. 20,000 pairs are
    # about 650 searches of 30 candidates and a few MB of memory. 0 = remember nothing.
    RERANKER_CACHE_SIZE: int = 20000

    # Overseas tiles left off the public map, by key in basemap_insets (comma-separated). The records placed
    # on them are hidden too (app/services/visibility.py); nothing is deleted. Empty = every tile is shown.
    # Since 2026-12-11 only Greenland, the Azores, Madeira and the Canary Islands are shown.
    HIDDEN_INSETS: str = "martinique,curacao,polynesia,austral,bermuda,henderson,gough"

    # Sent to Wikimedia when collecting and downloading record photos (their policy asks for a contact)
    IMAGES_USER_AGENT: str = "echo-timemap/0.1 (https://5dtimemap.echoimmersive.eu; ECHO project)"

    @property
    def hidden_insets(self) -> set[str]:
        return {key.strip() for key in self.HIDDEN_INSETS.split(",") if key.strip()}

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.ALLOWED_ORIGINS.split(",")]

    model_config = {"env_file": ".env", "extra": "ignore"}


settings = Settings()
