CREATE INDEX idx_webhook_events_delivery_id ON webhook_events(delivery_id);
CREATE INDEX idx_webhook_events_status ON webhook_events(processing_status) WHERE processing_status = 'pending';

CREATE INDEX idx_prs_repo_state ON pull_requests(repo_id, state);
CREATE INDEX idx_prs_author ON pull_requests(author_id);
CREATE INDEX idx_prs_github_updated ON pull_requests(github_updated_at DESC);
CREATE INDEX idx_prs_merged_at ON pull_requests(merged_at) WHERE merged_at IS NOT NULL;
CREATE INDEX idx_prs_health ON pull_requests(health_score) WHERE state NOT IN ('merged', 'closed');

CREATE INDEX idx_commits_author_time ON commits(author_id, committed_at DESC);
CREATE INDEX idx_commits_repo_time ON commits(repo_id, committed_at DESC);

CREATE INDEX idx_pr_reviews_pr ON pr_reviews(pr_id);
CREATE INDEX idx_pr_reviews_reviewer ON pr_reviews(reviewer_id);
CREATE INDEX idx_pr_reviews_submitted ON pr_reviews(submitted_at DESC);

CREATE INDEX idx_repos_org ON repositories(org_id);
CREATE INDEX idx_repos_active ON repositories(is_active) WHERE is_active = TRUE;
