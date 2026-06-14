from prometheus_client import Counter, Gauge, Histogram, CollectorRegistry, multiprocess

registry = CollectorRegistry()

webhook_processing_duration = Histogram(
    "devpulse_webhook_processing_duration_seconds",
    "Time to process a GitHub webhook event end-to-end",
    ["event_type", "status"],
    buckets=[0.01, 0.05, 0.1, 0.5, 1, 5],
    registry=registry,
)

db_query_duration = Histogram(
    "devpulse_db_query_duration_seconds",
    "PostgreSQL query execution time",
    ["query", "status"],
    buckets=[0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1],
    registry=registry,
)

notifications_total = Counter(
    "devpulse_notifications_total",
    "Notifications dispatched by channel and status",
    ["channel", "status"],
    registry=registry,
)

websocket_connections = Gauge(
    "devpulse_websocket_connections",
    "Active WebSocket connections",
    registry=registry,
)

cache_operations_total = Counter(
    "devpulse_cache_operations_total",
    "Redis cache hits and misses",
    ["operation", "result"],
    registry=registry,
)

jobs_total = Counter(
    "devpulse_jobs_total",
    "arq jobs processed by queue and status",
    ["queue", "status"],
    registry=registry,
)

http_request_duration = Histogram(
    "devpulse_http_request_duration_seconds",
    "HTTP request duration",
    ["method", "route", "status_code"],
    buckets=[0.005, 0.01, 0.05, 0.1, 0.5, 1, 5],
    registry=registry,
)
