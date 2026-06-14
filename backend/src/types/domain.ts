export type PRState = 'draft' | 'open' | 'in_review' | 'approved' | 'merged' | 'closed';
export type ReviewState = 'pending' | 'commented' | 'approved' | 'changes_requested' | 'dismissed';
export type DeploymentState = 'pending' | 'queued' | 'in_progress' | 'success' | 'failure' | 'error' | 'inactive';
export type NotificationChannel = 'slack' | 'email' | 'webhook';
export type RuleEventType = 'pr_stale' | 'pr_review_requested' | 'pr_approved' | 'pr_merged' | 'deployment_failed' | 'review_overdue';

export interface Organization {
  id: string;
  githubId: number;
  login: string;
  name: string | null;
  avatarUrl: string | null;
  webhookSecret: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Repository {
  id: string;
  orgId: string;
  githubId: number;
  name: string;
  fullName: string;
  defaultBranch: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Developer {
  id: string;
  githubId: number;
  login: string;
  name: string | null;
  email: string | null;
  avatarUrl: string | null;
  notificationPrefs: { slack: boolean; email: boolean; webhook: boolean };
  createdAt: Date;
  updatedAt: Date;
}

export interface PullRequest {
  id: string;
  repoId: string;
  authorId: string;
  githubId: number;
  number: number;
  title: string;
  body: string | null;
  state: PRState;
  headSha: string;
  baseBranch: string;
  headBranch: string;
  additions: number;
  deletions: number;
  changedFiles: number;
  githubCreatedAt: Date;
  githubUpdatedAt: Date;
  firstReviewAt: Date | null;
  approvedAt: Date | null;
  mergedAt: Date | null;
  closedAt: Date | null;
  cycleTimeSeconds: number | null;
  timeToFirstReview: number | null;
  healthScore: number | null;
  isDraft: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface PRReview {
  id: string;
  prId: string;
  reviewerId: string;
  githubId: number;
  state: ReviewState;
  body: string | null;
  submittedAt: Date;
  createdAt: Date;
}

export interface Commit {
  id: string;
  repoId: string;
  authorId: string | null;
  prId: string | null;
  sha: string;
  message: string;
  additions: number;
  deletions: number;
  filesChanged: number;
  committedAt: Date;
  createdAt: Date;
}

export interface WebhookEvent {
  id: string;
  deliveryId: string;
  eventType: string;
  repoFullName: string | null;
  payload: Record<string, unknown>;
  processingStatus: 'pending' | 'processed' | 'failed';
  errorMessage: string | null;
  processedAt: Date | null;
  createdAt: Date;
}

export interface Deployment {
  id: string;
  repoId: string;
  deployerId: string | null;
  githubId: number;
  environment: string;
  state: DeploymentState;
  sha: string;
  ref: string;
  description: string | null;
  deployedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface NotificationRule {
  id: string;
  repoId: string | null;
  orgId: string;
  name: string;
  eventType: RuleEventType;
  channel: NotificationChannel;
  config: Record<string, unknown>;
  destination: Record<string, unknown>;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

// ── WebSocket Event Payloads (broadcast to clients) ────────────────────────

export interface WsPREvent {
  type: 'pr:opened' | 'pr:merged' | 'pr:closed' | 'pr:review_requested' | 'pr:approved' | 'pr:stale';
  repoId: string;
  payload: {
    prId: string;
    number: number;
    title: string;
    authorLogin: string;
    cycleTimeSeconds?: number;
    healthScore?: number;
  };
}

export interface WsDeploymentEvent {
  type: 'deployment:success' | 'deployment:failed';
  repoId: string;
  payload: {
    deploymentId: string;
    environment: string;
    state: DeploymentState;
    ref: string;
  };
}

export type WsEvent = WsPREvent | WsDeploymentEvent;
