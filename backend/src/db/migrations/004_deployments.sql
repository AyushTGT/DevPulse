CREATE TYPE deployment_state AS ENUM (
  'pending',
  'queued',
  'in_progress',
  'success',
  'failure',
  'error',
  'inactive'
);

CREATE TABLE deployments (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  repo_id      UUID NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
  deployer_id  UUID REFERENCES developers(id),
  github_id    BIGINT NOT NULL UNIQUE,
  environment  VARCHAR(255) NOT NULL,
  state        deployment_state NOT NULL DEFAULT 'pending',
  sha          VARCHAR(40) NOT NULL,
  ref          VARCHAR(255) NOT NULL,
  description  TEXT,
  deployed_at  TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_deployments_repo ON deployments(repo_id, created_at DESC);
CREATE INDEX idx_deployments_state ON deployments(state) WHERE state IN ('failure', 'error');
CREATE INDEX idx_deployments_env ON deployments(repo_id, environment);
