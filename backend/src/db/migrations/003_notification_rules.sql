CREATE TYPE notification_channel AS ENUM ('slack', 'email', 'webhook');

CREATE TYPE rule_event_type AS ENUM (
  'pr_stale',
  'pr_review_requested',
  'pr_approved',
  'pr_merged',
  'deployment_failed',
  'review_overdue'
);

CREATE TABLE notification_rules (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  repo_id     UUID REFERENCES repositories(id) ON DELETE CASCADE,
  org_id      UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name        VARCHAR(255) NOT NULL,
  event_type  rule_event_type NOT NULL,
  channel     notification_channel NOT NULL,
  config      JSONB NOT NULL DEFAULT '{}',
  destination JSONB NOT NULL,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE notification_log (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_id       UUID NOT NULL REFERENCES notification_rules(id) ON DELETE CASCADE,
  entity_type   VARCHAR(50) NOT NULL,
  entity_id     UUID NOT NULL,
  channel       notification_channel NOT NULL,
  status        VARCHAR(50) NOT NULL,
  error_message TEXT,
  dedup_key     VARCHAR(255) NOT NULL,
  sent_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_notif_log_dedup ON notification_log(dedup_key);
CREATE INDEX idx_notif_rules_org ON notification_rules(org_id);
CREATE INDEX idx_notif_rules_repo ON notification_rules(repo_id) WHERE repo_id IS NOT NULL;
CREATE INDEX idx_notif_log_entity ON notification_log(entity_type, entity_id);
