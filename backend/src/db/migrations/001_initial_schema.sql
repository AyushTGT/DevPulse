CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE organizations (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  github_id      BIGINT NOT NULL UNIQUE,
  login          VARCHAR(255) NOT NULL UNIQUE,
  name           VARCHAR(255),
  avatar_url     TEXT,
  webhook_secret TEXT NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE repositories (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id         UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  github_id      BIGINT NOT NULL UNIQUE,
  name           VARCHAR(255) NOT NULL,
  full_name      VARCHAR(511) NOT NULL UNIQUE,
  default_branch VARCHAR(255) NOT NULL DEFAULT 'main',
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE developers (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  github_id          BIGINT NOT NULL UNIQUE,
  login              VARCHAR(255) NOT NULL UNIQUE,
  name               VARCHAR(255),
  email              VARCHAR(255),
  avatar_url         TEXT,
  notification_prefs JSONB NOT NULL DEFAULT '{"slack": true, "email": false, "webhook": false}',
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TYPE pr_state AS ENUM ('draft', 'open', 'in_review', 'approved', 'merged', 'closed');

CREATE TABLE pull_requests (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  repo_id              UUID NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
  author_id            UUID NOT NULL REFERENCES developers(id),
  github_id            BIGINT NOT NULL,
  number               INTEGER NOT NULL,
  title                TEXT NOT NULL,
  body                 TEXT,
  state                pr_state NOT NULL DEFAULT 'open',
  head_sha             VARCHAR(40) NOT NULL,
  base_branch          VARCHAR(255) NOT NULL,
  head_branch          VARCHAR(255) NOT NULL,
  additions            INTEGER NOT NULL DEFAULT 0,
  deletions            INTEGER NOT NULL DEFAULT 0,
  changed_files        INTEGER NOT NULL DEFAULT 0,
  github_created_at    TIMESTAMPTZ NOT NULL,
  github_updated_at    TIMESTAMPTZ NOT NULL,
  first_review_at      TIMESTAMPTZ,
  approved_at          TIMESTAMPTZ,
  merged_at            TIMESTAMPTZ,
  closed_at            TIMESTAMPTZ,
  cycle_time_seconds   INTEGER,
  time_to_first_review INTEGER,
  health_score         SMALLINT,
  is_draft             BOOLEAN NOT NULL DEFAULT FALSE,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (repo_id, number)
);

CREATE TYPE review_state AS ENUM ('pending', 'commented', 'approved', 'changes_requested', 'dismissed');

CREATE TABLE pr_reviews (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pr_id        UUID NOT NULL REFERENCES pull_requests(id) ON DELETE CASCADE,
  reviewer_id  UUID NOT NULL REFERENCES developers(id),
  github_id    BIGINT NOT NULL UNIQUE,
  state        review_state NOT NULL,
  body         TEXT,
  submitted_at TIMESTAMPTZ NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE commits (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  repo_id       UUID NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
  author_id     UUID REFERENCES developers(id),
  pr_id         UUID REFERENCES pull_requests(id) ON DELETE SET NULL,
  sha           VARCHAR(40) NOT NULL,
  message       TEXT NOT NULL,
  additions     INTEGER NOT NULL DEFAULT 0,
  deletions     INTEGER NOT NULL DEFAULT 0,
  files_changed INTEGER NOT NULL DEFAULT 0,
  committed_at  TIMESTAMPTZ NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (repo_id, sha)
);

CREATE TABLE webhook_events (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id       VARCHAR(255) NOT NULL UNIQUE,
  event_type        VARCHAR(100) NOT NULL,
  repo_full_name    VARCHAR(511),
  payload           JSONB NOT NULL,
  processing_status VARCHAR(50) NOT NULL DEFAULT 'pending',
  error_message     TEXT,
  processed_at      TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
