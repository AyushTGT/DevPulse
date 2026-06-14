export type PRState = 'draft' | 'open' | 'in_review' | 'approved' | 'merged' | 'closed';

export interface Developer {
  id: string;
  login: string;
  name: string | null;
  avatarUrl: string | null;
}

export interface PullRequest {
  id: string;
  number: number;
  title: string;
  state: PRState;
  authorId: string;
  authorLogin?: string;
  additions: number;
  deletions: number;
  changedFiles: number;
  cycleTimeSeconds: number | null;
  timeToFirstReview: number | null;
  healthScore: number | null;
  githubCreatedAt: string;
  mergedAt: string | null;
}

export interface DeveloperStats {
  developerId: string;
  login: string;
  name: string | null;
  avatarUrl: string | null;
  prsOpened: number;
  prsMerged: number;
  reviewsGiven: number;
  commitsAuthored: number;
  avgCycleTimeSeconds: number | null;
  avgTimeToFirstReviewSeconds: number | null;
}

export interface RepoActivity {
  repoId: string;
  window: string;
  totalCommits: number;
  totalPRsOpened: number;
  totalPRsMerged: number;
  totalReviews: number;
  activeDevelopers: number;
  avgCycleTimeSeconds: number | null;
  topContributors: Array<{
    developerId: string;
    login: string;
    avatarUrl: string | null;
    commits: number;
    prs: number;
  }>;
}

export interface RepoMetrics {
  repoId: string;
  avgCycleTimeSeconds: number | null;
  p50CycleTimeSeconds: number | null;
  p90CycleTimeSeconds: number | null;
  reviewCoveragePercent: number;
  deploymentFrequency: number;
  changeFailureRate: number;
  openPRCount: number;
  stalePRCount: number;
  highRiskPRs: Array<{ id: string; number: number; title: string; healthScore: number }>;
  cycleTimeTrend: Array<{ date: string; avgSeconds: number }>;
}

export interface NotificationRule {
  id: string;
  orgId: string;
  repoId: string | null;
  name: string;
  eventType: string;
  channel: 'slack' | 'email' | 'webhook';
  isActive: boolean;
  createdAt: string;
}

export interface NotificationLog {
  id: string;
  ruleId: string;
  ruleName?: string;
  entityType: string;
  entityId: string;
  channel: string;
  status: string;
  errorMessage: string | null;
  sentAt: string;
}

export interface ActivityEvent {
  type: 'pr:opened' | 'pr:merged' | 'pr:review_requested' | 'pr:stale' | 'deployment:failed';
  payload: {
    repoId: string;
    prId?: string;
    prNumber?: number;
    prTitle?: string;
    authorLogin?: string;
    environment?: string;
    timestamp: string;
  };
  receivedAt: string;
}

export interface ApiResponse<T> {
  data: T;
  meta?: {
    total: number;
    limit: number;
    offset: number;
  };
}
