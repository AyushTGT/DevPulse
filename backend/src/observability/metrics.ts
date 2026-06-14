import { Registry, Counter, Histogram, Gauge, collectDefaultMetrics } from 'prom-client';

export const register = new Registry();
register.setDefaultLabels({ app: 'devpulse' });

collectDefaultMetrics({ register });

export const webhookProcessingDuration = new Histogram({
  name: 'devpulse_webhook_processing_duration_seconds',
  help: 'Time to process a GitHub webhook event end-to-end',
  labelNames: ['event_type', 'status'] as const,
  buckets: [0.01, 0.05, 0.1, 0.5, 1, 5],
  registers: [register],
});

export const dbQueryDuration = new Histogram({
  name: 'devpulse_db_query_duration_seconds',
  help: 'PostgreSQL query execution time',
  labelNames: ['query', 'status'] as const,
  buckets: [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1],
  registers: [register],
});

export const notificationCounter = new Counter({
  name: 'devpulse_notifications_total',
  help: 'Notifications dispatched by channel and status',
  labelNames: ['channel', 'status'] as const,
  registers: [register],
});

export const wsConnectionCount = new Gauge({
  name: 'devpulse_websocket_connections',
  help: 'Active WebSocket connections',
  registers: [register],
});

export const cacheCounter = new Counter({
  name: 'devpulse_cache_operations_total',
  help: 'Redis cache hits and misses',
  labelNames: ['operation', 'result'] as const,
  registers: [register],
});

export const jobCounter = new Counter({
  name: 'devpulse_jobs_total',
  help: 'BullMQ jobs processed by queue and status',
  labelNames: ['queue', 'status'] as const,
  registers: [register],
});

export const httpRequestDuration = new Histogram({
  name: 'devpulse_http_request_duration_seconds',
  help: 'HTTP request duration',
  labelNames: ['method', 'route', 'status_code'] as const,
  buckets: [0.005, 0.01, 0.05, 0.1, 0.5, 1, 5],
  registers: [register],
});
