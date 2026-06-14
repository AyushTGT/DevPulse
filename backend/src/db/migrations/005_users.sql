CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  github_id       BIGINT NOT NULL UNIQUE,
  login           VARCHAR(255) NOT NULL UNIQUE,
  name            VARCHAR(255),
  email           VARCHAR(255),
  avatar_url      TEXT,
  github_token    TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE user_organizations (
  user_id  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  org_id   UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, org_id)
);

ALTER TABLE repositories ADD COLUMN IF NOT EXISTS webhook_hook_id BIGINT;
