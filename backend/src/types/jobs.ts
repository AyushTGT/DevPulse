export interface WebhookJobData {
  webhookEventId: string;
  eventType: string;
  repoFullName: string | null;
  requestId: string;
}

export interface NotificationJobData {
  ruleId: string;
  entityType: 'pull_request' | 'deployment';
  entityId: string;
  repoId: string;
  requestId: string;
}

export interface MetricsAggregationJobData {
  repoId?: string;
  requestId: string;
}
