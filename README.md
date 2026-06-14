# DevPulse

**Real-Time Developer Activity & Code Review Intelligence Platform**

DevPulse ingests GitHub webhook events, computes PR cycle times and developer velocity metrics in real time, dispatches smart multi-channel notifications, and surfaces everything through a REST + WebSocket API backed by a React dashboard — all wired together with production-grade observability.

---

## Architecture Overview

```
GitHub Webhooks
      │
      ▼
POST /webhooks/github
  (HMAC-SHA256 verified, raw bytes preserved)
      │
      ▼
arq Job Queue  ──────────────────────────────┐
  (Redis-backed, 5 retries, exp backoff)       │
      │                                       │
      ▼                                       ▼
 Webhook Worker                     Notification Worker
  ├── pull_request_processor          (rule eval + dedup)
  ├── push_processor                       │
  ├── pr_review_processor             Slack / Email / Webhook
  └── deployment_processor
      │
      ▼
 PostgreSQL 16                 Redis 7
  (asyncpg, raw SQL, no ORM)   ├── Cache (db 0)  — REST responses
                                ├── arq (db 1)    — job queue
                                └── Pub/Sub       — real-time bridge
                                        │
                                        ▼
                                  FastAPI WebSocket
                                  (JWT auth, per-repo rooms)
                                        │
                                        ▼
                                  React Dashboard
                                  (Vite + recharts + SWR)
```

**4-layer strict separation:** Routers → Services → Repositories. SQL lives only in repositories.

---

## Features

- **GitHub Webhook Ingestion** — Constant-time HMAC-SHA256 signature verification (`hmac.compare_digest`), delivery-ID deduplication, fire-and-forget in < 100ms
- **PR Lifecycle Tracking** — Full state machine (`draft → open → in_review → approved → merged/closed`), cycle time, time-to-first-review
- **Developer Velocity Metrics** — Commit cadence, PR throughput, review participation, avg cycle time
- **Repo Analytics** — Cycle time trends (p50/p90), review coverage %, stale PR detection
- **Real-Time WebSocket Feed** — Redis pub/sub → FastAPI WebSocket broadcast as events process
- **Smart Notifications** — Slack Block Kit, aiosmtplib SMTP, custom HTTP webhooks; per-day dedup prevents spam
- **Prometheus + Grafana** — Pre-loaded dashboard, 6 custom metrics + process defaults
- **Python Test Suite** — pytest + pytest-asyncio unit tests with async mock support

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Python 3.12 |
| Framework | FastAPI (async) |
| Database | PostgreSQL 16, asyncpg (no ORM, raw SQL) |
| Cache / Queue | Redis 7 (redis.asyncio), arq |
| WebSocket | FastAPI native WebSocket + asyncio |
| Notifications | Slack Webhooks (httpx), aiosmtplib, custom HTTP |
| Frontend | React 18 (JavaScript), Vite, recharts, SWR |
| Observability | prometheus-client + Grafana + Prometheus |
| Logging | structlog (JSON in prod, colored in dev) |
| Testing | pytest + pytest-asyncio |
| Containerization | Docker + Docker Compose |

---

## Project Structure

```
devpulse/
├── backend/
│   ├── app/
│   │   ├── config.py          # Pydantic Settings (env validation)
│   │   ├── database.py        # asyncpg Pool singleton
│   │   ├── redis_client.py    # 3 Redis connections: cache, publisher, arq
│   │   ├── main.py            # FastAPI app factory with lifespan
│   │   ├── db/
│   │   │   └── migrate.py     # Migration runner (schema_migrations table)
│   │   ├── routers/           # FastAPI APIRouter per domain area
│   │   ├── services/          # Business logic + notification channels
│   │   ├── repositories/      # All SQL (Prometheus-timed via BaseRepository)
│   │   ├── jobs/
│   │   │   ├── workers.py     # arq WorkerSettings
│   │   │   └── processors/    # Domain logic per event type
│   │   ├── websocket/         # WebSocket manager + Redis subscriber bridge
│   │   ├── middleware/        # JWT / API key auth (FastAPI Depends)
│   │   ├── observability/     # structlog, prometheus-client metrics
│   │   ├── models/            # Pydantic domain models, API schemas
│   │   └── utils/             # crypto (HMAC), pagination, AppError hierarchy
│   ├── server.py              # uvicorn entry point
│   ├── worker.py              # arq worker entry point
│   ├── tests/
│   │   └── unit/              # pytest unit tests (no DB required)
│   ├── requirements.txt
│   └── pyproject.toml         # pytest config, ruff linting, coverage settings
├── frontend/
│   └── src/
│       ├── api/client.js      # Fetch wrapper with JWT
│       ├── hooks/             # useSocket, useActivityFeed, useMetrics
│       ├── components/        # MetricCard, ActivityFeed, PRCycleChart, ...
│       └── App.jsx
├── docker/
│   ├── backend.Dockerfile     # Multi-stage: base / development / production (Python)
│   ├── frontend.Dockerfile    # node build → nginx:alpine
│   ├── prometheus.yml
│   └── grafana/               # Pre-loaded datasource + dashboard
├── docker-compose.yml         # All 7 services with health checks
└── .github/workflows/ci.yml   # Python pytest + React build on every PR
```

---

## Getting Started

### Prerequisites

- Docker + Docker Compose
- Python 3.12 (for local development)
- Node.js 22 (for frontend local development)

### Run with Docker (recommended)

```bash
# Clone and enter the project
git clone <repo-url> && cd devpulse

# Copy environment template
cp .env.example .env
# Edit .env — set JWT_SECRET (min 32 chars) and GITHUB_WEBHOOK_SECRET (min 20 chars)

# Start all services
docker-compose up -d

# Run database migrations
docker-compose exec backend python -m app.db.migrate
```

Services available:

| Service | URL |
|---|---|
| API | http://localhost:3000 |
| API Docs | http://localhost:3000/docs (dev only) |
| Frontend | http://localhost:80 |
| Grafana | http://localhost:3001 (admin / devpulse_dev) |
| Prometheus | http://localhost:9090 |
| PostgreSQL | localhost:5432 |
| Redis | localhost:6379 |

### Local Development

```bash
# Backend
cd backend
pip install -r requirements.txt -r requirements-dev.txt
cp ../.env.example .env   # fill in DATABASE_URL, REDIS_URL, JWT_SECRET
python -m app.db.migrate
uvicorn server:app --reload --port 3000

# Worker (separate terminal)
python worker.py

# Frontend (separate terminal)
cd frontend
npm install
npm run dev   # Vite at :5173, proxies /api and /ws to :3000
```

---

## API Reference

All authenticated endpoints require `Authorization: Bearer <token>`.

Responses use the envelope format:
- Success: `{ "data": T, "meta"?: { "total", "limit", "offset" } }`
- Error: `{ "error": { "code": string, "message": string } }`

| Method | Path | Description |
|---|---|---|
| `POST` | `/webhooks/github` | GitHub webhook receiver |
| `GET` | `/api/v1/repos/:repoId/activity` | Repo activity (`?window=7d`) |
| `GET` | `/api/v1/repos/:repoId/prs` | PR list (`?state=open&limit=20`) |
| `GET` | `/api/v1/repos/:repoId/metrics` | Cycle time, review coverage, health |
| `GET` | `/api/v1/developers/:id/stats` | Developer velocity (`?window=30d`) |
| `GET` | `/api/v1/notifications/rules` | List notification rules |
| `POST` | `/api/v1/notifications/rules` | Create notification rule |
| `PUT` | `/api/v1/notifications/rules/:id` | Update rule |
| `DELETE` | `/api/v1/notifications/rules/:id` | Delete rule |
| `WS` | `/ws/repos/:repoId?token=<jwt>` | Live event stream |
| `GET` | `/health` | Health check (DB + Redis ping) |
| `GET` | `/metrics` | Prometheus scrape endpoint |

---

## Running Tests

```bash
cd backend

# Unit tests (no database required)
pytest tests/unit -v

# All tests
pytest tests/ -v

# With coverage
pytest tests/ --cov=app --cov-report=term-missing
```

---

## Prometheus Metrics

| Metric | Type | Labels |
|---|---|---|
| `devpulse_webhook_processing_duration_seconds` | Histogram | `event_type`, `status` |
| `devpulse_db_query_duration_seconds` | Histogram | `query`, `status` |
| `devpulse_notifications_total` | Counter | `channel`, `status` |
| `devpulse_websocket_connections` | Gauge | — |
| `devpulse_cache_operations_total` | Counter | `operation`, `result` |
| `devpulse_jobs_total` | Counter | `queue`, `status` |

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `REDIS_URL` | Yes | Redis connection string |
| `JWT_SECRET` | Yes | Min 32 chars |
| `GITHUB_WEBHOOK_SECRET` | Yes | Min 20 chars — must match GitHub webhook config |
| `NODE_ENV` | No | `development` / `production` / `test` |
| `PORT` | No | HTTP listen port (default: 3000) |
| `CORS_ORIGIN` | No | Allowed CORS origin(s), comma-separated |
| `SLACK_WEBHOOK_URL` | No | Default Slack incoming webhook |
| `SMTP_HOST` | No | SMTP server for email notifications |
| `SMTP_PORT` | No | SMTP port (default: 587) |
| `SMTP_FROM` | No | From address for emails |
| `GRAFANA_PASSWORD` | No | Grafana admin password |

---

## Key Engineering Decisions

**Why raw SQL (asyncpg) instead of an ORM?** Analytical queries — percentile calculations, window functions, multi-join aggregations — need direct query control. SQLAlchemy would either generate suboptimal SQL or require raw SQL anyway for these workloads.

**Why arq for webhook processing?** The webhook endpoint must return < 100ms. All domain processing is async via arq — Redis-backed, supports `_job_id` deduplication, exponential backoff, and TTL-based result retention. Python equivalent of BullMQ.

**Why a dedicated Redis subscriber connection?** A Redis connection in SUBSCRIBE mode cannot issue any other commands. `redis_client.duplicate()` creates an isolated connection for pub/sub.

**Why `request.body()` before JSON parsing in the webhook route?** GitHub HMAC verification requires the exact raw bytes. If FastAPI auto-parses JSON first, the original bytes are gone. Raw bytes are kept until after HMAC verification, then `json.loads()` is called manually.

**Why `hmac.compare_digest` instead of `==`?** String `==` short-circuits on the first differing character, leaking timing information that could enable timing attacks. `compare_digest` always takes the same time regardless of where strings differ.
