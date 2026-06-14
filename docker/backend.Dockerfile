# syntax=docker/dockerfile:1
FROM python:3.12-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    dumb-init \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# ─── Development ──────────────────────────────────────────────────────────────
FROM base AS development

COPY backend/requirements-dev.txt .
RUN pip install --no-cache-dir -r requirements-dev.txt

COPY backend/ .
EXPOSE 3000
ENTRYPOINT ["dumb-init", "--"]
CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "3000", "--reload"]

# ─── Production ───────────────────────────────────────────────────────────────
FROM base AS production

COPY backend/ .
EXPOSE 3000
ENTRYPOINT ["dumb-init", "--"]
CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "3000", "--workers", "2"]
