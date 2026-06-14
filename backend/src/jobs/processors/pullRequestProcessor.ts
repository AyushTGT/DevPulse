import type { Pool } from 'pg';
import type { PullRequestEvent, PullRequestReviewEvent } from '../../types/github.js';
import type { PRState } from '../../types/domain.js';
import { logger } from '../../observability/logger.js';
import { OrganizationRepository } from '../../repositories/organizationRepository.js';
import { RepositoryRepository } from '../../repositories/repositoryRepository.js';
import { DeveloperRepository } from '../../repositories/developerRepository.js';
import { PullRequestRepository } from '../../repositories/pullRequestRepository.js';
import { PRReviewRepository } from '../../repositories/prReviewRepository.js';

const VALID_TRANSITIONS: Record<PRState, PRState[]> = {
  draft: ['open', 'closed'],
  open: ['in_review', 'closed', 'draft'],
  in_review: ['approved', 'open', 'closed'],
  approved: ['merged', 'open', 'closed'],
  merged: [],
  closed: ['open'],
};

export function isValidTransition(from: PRState, to: PRState): boolean {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

export async function processPullRequestEvent(
  payload: PullRequestEvent,
  pool: Pool,
): Promise<void> {
  const orgRepo = new OrganizationRepository(pool);
  const repoRepo = new RepositoryRepository(pool);
  const devRepo = new DeveloperRepository(pool);
  const prRepo = new PullRequestRepository(pool);

  const { action, pull_request: pr, repository, organization } = payload;

  const orgData = organization ?? { id: 0, login: repository.full_name.split('/')[0] ?? 'unknown' };
  const org = await orgRepo.upsert({
    githubId: orgData.id,
    login: orgData.login,
    name: null,
    avatarUrl: null,
    webhookSecret: 'pending',
  });

  const repo = await repoRepo.upsert({
    orgId: org.id,
    githubId: repository.id,
    name: repository.name,
    fullName: repository.full_name,
    defaultBranch: repository.default_branch,
  });

  const author = await devRepo.upsert({
    githubId: pr.user.id,
    login: pr.user.login,
    name: pr.user.name ?? null,
    email: pr.user.email ?? null,
    avatarUrl: pr.user.avatar_url,
  });

  const existing = await prRepo.findByRepoAndNumber(repo.id, pr.number);

  if (action === 'opened' || action === 'reopened' || !existing) {
    const state: PRState = pr.draft ? 'draft' : 'open';
    await prRepo.upsert({
      repoId: repo.id,
      authorId: author.id,
      githubId: pr.id,
      number: pr.number,
      title: pr.title,
      body: pr.body,
      state,
      headSha: pr.head.sha,
      baseBranch: pr.base.ref,
      headBranch: pr.head.ref,
      additions: pr.additions,
      deletions: pr.deletions,
      changedFiles: pr.changed_files,
      githubCreatedAt: new Date(pr.created_at),
      githubUpdatedAt: new Date(pr.updated_at),
      isDraft: pr.draft,
    });
    logger.debug({ prNumber: pr.number, repo: repository.full_name, state }, 'PR upserted');
    return;
  }

  const currentState = existing.state;

  if (action === 'closed') {
    const isMerged = pr.merged_at !== null;
    const targetState: PRState = isMerged ? 'merged' : 'closed';

    if (!isValidTransition(currentState, targetState)) {
      logger.warn({ prNumber: pr.number, from: currentState, to: targetState }, 'Invalid PR state transition — skipping');
      return;
    }

    const cycleTimeSeconds = isMerged && existing.githubCreatedAt
      ? Math.floor((new Date(pr.merged_at!).getTime() - existing.githubCreatedAt.getTime()) / 1000)
      : null;

    const stateUpdate: Parameters<typeof prRepo.updateState>[2] = {
      closedAt: new Date(pr.updated_at),
      headSha: pr.head.sha,
      githubUpdatedAt: new Date(pr.updated_at),
    };
    if (isMerged) stateUpdate.mergedAt = new Date(pr.merged_at!);
    if (cycleTimeSeconds !== null) stateUpdate.cycleTimeSeconds = cycleTimeSeconds;

    await prRepo.updateState(existing.id, targetState, stateUpdate);

    logger.info({ prNumber: pr.number, repo: repository.full_name, state: targetState, cycleTimeSeconds }, 'PR state updated');
    return;
  }

  if (action === 'ready_for_review') {
    if (isValidTransition(currentState, 'open')) {
      await prRepo.updateState(existing.id, 'open', {
        isDraft: false,
        githubUpdatedAt: new Date(pr.updated_at),
      });
    }
    return;
  }

  if (action === 'converted_to_draft') {
    if (isValidTransition(currentState, 'draft')) {
      await prRepo.updateState(existing.id, 'draft', {
        isDraft: true,
        githubUpdatedAt: new Date(pr.updated_at),
      });
    }
    return;
  }

  if (action === 'review_requested') {
    if (isValidTransition(currentState, 'in_review')) {
      await prRepo.updateState(existing.id, 'in_review', {
        githubUpdatedAt: new Date(pr.updated_at),
      });
    }
    return;
  }

  if (action === 'synchronize' || action === 'edited') {
    await prRepo.updateState(existing.id, currentState, {
      headSha: pr.head.sha,
      githubUpdatedAt: new Date(pr.updated_at),
      title: pr.title,
    });
  }
}

export async function processPRReviewEvent(
  payload: PullRequestReviewEvent,
  pool: Pool,
): Promise<void> {
  const devRepo = new DeveloperRepository(pool);
  const prRepo = new PullRequestRepository(pool);
  const reviewRepo = new PRReviewRepository(pool);
  const repoRepo = new RepositoryRepository(pool);

  const { review, pull_request: pr, repository } = payload;

  const repo = await repoRepo.findByFullName(repository.full_name);
  if (!repo) {
    logger.warn({ repoFullName: repository.full_name }, 'Repo not found for PR review event');
    return;
  }

  const existing = await prRepo.findByRepoAndNumber(repo.id, pr.number);
  if (!existing) {
    logger.warn({ prNumber: pr.number }, 'PR not found for review event');
    return;
  }

  const reviewer = await devRepo.upsert({
    githubId: review.user.id,
    login: review.user.login,
    name: review.user.name ?? null,
    email: review.user.email ?? null,
    avatarUrl: review.user.avatar_url,
  });

  const reviewState = review.state.toLowerCase() as 'approved' | 'changes_requested' | 'commented' | 'dismissed';

  await reviewRepo.upsert({
    prId: existing.id,
    reviewerId: reviewer.id,
    githubId: review.id,
    state: reviewState,
    body: review.body,
    submittedAt: new Date(review.submitted_at),
  });

  if (!existing.firstReviewAt) {
    await prRepo.updateState(existing.id, existing.state, {
      firstReviewAt: new Date(review.submitted_at),
      timeToFirstReview: Math.floor(
        (new Date(review.submitted_at).getTime() - existing.githubCreatedAt.getTime()) / 1000,
      ),
    });
  }

  if (review.state === 'APPROVED' && isValidTransition(existing.state, 'approved')) {
    await prRepo.updateState(existing.id, 'approved', {
      approvedAt: new Date(review.submitted_at),
    });
  }

  logger.debug({ prNumber: pr.number, reviewState, reviewer: reviewer.login }, 'PR review processed');
}
