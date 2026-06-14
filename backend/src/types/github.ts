export interface GitHubUser {
  id: number;
  login: string;
  avatar_url: string;
  name?: string;
  email?: string;
}

export interface GitHubRepository {
  id: number;
  name: string;
  full_name: string;
  default_branch: string;
  private: boolean;
}

export interface GitHubOrganization {
  id: number;
  login: string;
}

export interface GitHubCommit {
  id: string;
  message: string;
  timestamp: string;
  author: { name: string; email: string; username?: string };
  added: string[];
  modified: string[];
  removed: string[];
}

export interface GitHubPullRequest {
  id: number;
  number: number;
  title: string;
  body: string | null;
  state: 'open' | 'closed';
  draft: boolean;
  head: { sha: string; ref: string };
  base: { ref: string };
  additions: number;
  deletions: number;
  changed_files: number;
  created_at: string;
  updated_at: string;
  merged_at: string | null;
  closed_at: string | null;
  user: GitHubUser;
  merged_by?: GitHubUser | null;
  requested_reviewers?: GitHubUser[];
}

export interface GitHubReview {
  id: number;
  state: 'APPROVED' | 'CHANGES_REQUESTED' | 'COMMENTED' | 'DISMISSED' | 'PENDING';
  body: string | null;
  submitted_at: string;
  user: GitHubUser;
}

export interface GitHubCheckRun {
  id: number;
  name: string;
  status: 'queued' | 'in_progress' | 'completed';
  conclusion: string | null;
  head_sha: string;
  started_at: string | null;
  completed_at: string | null;
}

export interface GitHubDeployment {
  id: number;
  sha: string;
  ref: string;
  environment: string;
  description: string | null;
  creator: GitHubUser;
  created_at: string;
}

export interface GitHubDeploymentStatus {
  id: number;
  state: 'error' | 'failure' | 'inactive' | 'in_progress' | 'queued' | 'pending' | 'success';
  description: string | null;
  creator: GitHubUser;
  created_at: string;
}

// ── Webhook Event Payloads ──────────────────────────────────────────────────

export interface PushEvent {
  ref: string;
  before: string;
  after: string;
  commits: GitHubCommit[];
  repository: GitHubRepository;
  organization?: GitHubOrganization;
  sender: GitHubUser;
  pusher: { name: string; email?: string };
}

export interface PullRequestEvent {
  action:
    | 'opened'
    | 'closed'
    | 'reopened'
    | 'edited'
    | 'synchronize'
    | 'review_requested'
    | 'review_request_removed'
    | 'labeled'
    | 'unlabeled'
    | 'ready_for_review'
    | 'converted_to_draft'
    | 'locked'
    | 'unlocked'
    | 'assigned'
    | 'unassigned'
    | 'milestoned'
    | 'demilestoned'
    | 'enqueued'
    | 'dequeued'
    | 'auto_merge_enabled'
    | 'auto_merge_disabled';
  number: number;
  pull_request: GitHubPullRequest;
  repository: GitHubRepository;
  organization?: GitHubOrganization;
  sender: GitHubUser;
  requested_reviewer?: GitHubUser;
}

export interface PullRequestReviewEvent {
  action: 'submitted' | 'edited' | 'dismissed';
  review: GitHubReview;
  pull_request: GitHubPullRequest;
  repository: GitHubRepository;
  organization?: GitHubOrganization;
  sender: GitHubUser;
}

export interface PullRequestReviewCommentEvent {
  action: 'created' | 'edited' | 'deleted';
  pull_request: GitHubPullRequest;
  repository: GitHubRepository;
  organization?: GitHubOrganization;
  sender: GitHubUser;
}

export interface CheckRunEvent {
  action: 'created' | 'completed' | 'rerequested' | 'requested_action';
  check_run: GitHubCheckRun;
  repository: GitHubRepository;
  organization?: GitHubOrganization;
  sender: GitHubUser;
}

export interface DeploymentEvent {
  action: 'created';
  deployment: GitHubDeployment;
  repository: GitHubRepository;
  organization?: GitHubOrganization;
  sender: GitHubUser;
}

export interface DeploymentStatusEvent {
  action: 'created';
  deployment_status: GitHubDeploymentStatus;
  deployment: GitHubDeployment;
  repository: GitHubRepository;
  organization?: GitHubOrganization;
  sender: GitHubUser;
}

export type GitHubWebhookEvent =
  | PushEvent
  | PullRequestEvent
  | PullRequestReviewEvent
  | PullRequestReviewCommentEvent
  | CheckRunEvent
  | DeploymentEvent
  | DeploymentStatusEvent;
