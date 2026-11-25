FROM python:3.11-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Bake the embedding model into the image: the server never downloads it at run time.
# Kept above "COPY . ." so a code change does not fetch the model again.
ARG EMBEDDING_MODEL=sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2
ENV EMBEDDING_MODEL=${EMBEDDING_MODEL} EMBEDDING_CACHE_DIR=/opt/fastembed
RUN python -c "import os; from fastembed import TextEmbedding; TextEmbedding(model_name=os.environ['EMBEDDING_MODEL'], cache_dir=os.environ['EMBEDDING_CACHE_DIR'])"

# The reranker, baked in the same way (0.57 GB; see app/services/reranker.py).
ARG RERANKER_MODEL=BAAI/bge-reranker-v2-m3-int8
ENV RERANKER_MODEL=${RERANKER_MODEL}
RUN python -c "import os; from fastembed.rerank.cross_encoder import TextCrossEncoder; TextCrossEncoder(model_name=os.environ['RERANKER_MODEL'], cache_dir=os.environ['EMBEDDING_CACHE_DIR'])"

COPY . .

RUN mkdir -p /app/uploads

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
