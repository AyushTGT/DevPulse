-- Demo organization
INSERT INTO organizations (github_id, login, name, webhook_secret) VALUES
  (12345678, 'acme-corp', 'Acme Corporation', 'demo-webhook-secret-change-in-prod')
ON CONFLICT (github_id) DO NOTHING;

-- Demo repository
INSERT INTO repositories (org_id, github_id, name, full_name, default_branch)
SELECT
  o.id, 98765432, 'frontend', 'acme-corp/frontend', 'main'
FROM organizations o WHERE o.login = 'acme-corp'
ON CONFLICT (github_id) DO NOTHING;

-- Demo developers
INSERT INTO developers (github_id, login, name, email) VALUES
  (1001, 'alice',   'Alice Chen',   'alice@acme-corp.com'),
  (1002, 'bob',     'Bob Smith',    'bob@acme-corp.com'),
  (1003, 'charlie', 'Charlie Kim',  'charlie@acme-corp.com'),
  (1004, 'diana',   'Diana Patel',  'diana@acme-corp.com')
ON CONFLICT (github_id) DO NOTHING;

-- Demo pull requests (some merged with cycle times, some open)
INSERT INTO pull_requests (
  repo_id, author_id, github_id, number, title, state,
  head_sha, base_branch, head_branch,
  additions, deletions, changed_files,
  github_created_at, github_updated_at,
  first_review_at, approved_at, merged_at,
  cycle_time_seconds, time_to_first_review, health_score
)
SELECT
  r.id,
  d.id,
  v.github_id,
  v.number,
  v.title,
  v.state::pr_state,
  v.head_sha,
  'main', v.head_branch,
  v.additions, v.deletions, v.changed_files,
  v.created_at, v.updated_at,
  v.first_review_at, v.approved_at, v.merged_at,
  v.cycle_time_seconds, v.time_to_first_review, v.health_score
FROM repositories r
CROSS JOIN developers d
CROSS JOIN (VALUES
  (201001, 1, 'Add user authentication flow', 'merged', 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2', 'feat/auth',
   450, 120, 8, NOW() - INTERVAL '5 days', NOW() - INTERVAL '2 days',
   NOW() - INTERVAL '4 days 18 hours', NOW() - INTERVAL '4 days 12 hours', NOW() - INTERVAL '2 days',
   259200, 21600, 78, 'alice'),
  (201002, 2, 'Fix payment gateway timeout', 'merged', 'b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3', 'fix/payment',
   80, 30, 3, NOW() - INTERVAL '8 days', NOW() - INTERVAL '6 days',
   NOW() - INTERVAL '7 days 20 hours', NOW() - INTERVAL '7 days 16 hours', NOW() - INTERVAL '6 days',
   172800, 14400, 91, 'bob'),
  (201003, 3, 'Refactor dashboard components', 'open', 'c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4', 'refactor/dashboard',
   820, 650, 15, NOW() - INTERVAL '3 days', NOW() - INTERVAL '1 day',
   NULL, NULL, NULL,
   NULL, NULL, 45, 'charlie'),
  (201004, 4, 'Add Prometheus metrics endpoint', 'in_review', 'd4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5', 'feat/metrics',
   320, 45, 6, NOW() - INTERVAL '2 days', NOW() - INTERVAL '12 hours',
   NOW() - INTERVAL '1 day 18 hours', NULL, NULL,
   NULL, 21600, 62, 'diana')
) AS v(github_id, number, title, state, head_sha, head_branch,
       additions, deletions, changed_files,
       created_at, updated_at, first_review_at, approved_at, merged_at,
       cycle_time_seconds, time_to_first_review, health_score, author_login)
WHERE d.login = v.author_login AND r.full_name = 'acme-corp/frontend'
ON CONFLICT (repo_id, number) DO NOTHING;
