import { pool } from '../config/database.js';
import { DeveloperRepository } from '../repositories/developerRepository.js';
import { CommitRepository } from '../repositories/commitRepository.js';
import { PullRequestRepository } from '../repositories/pullRequestRepository.js';
import { PRReviewRepository } from '../repositories/prReviewRepository.js';
import { cacheGet, cacheSet, CacheKeys } from './cacheService.js';

const devRepo = new DeveloperRepository(pool);
const commitRepo = new CommitRepository(pool);
const prRepo = new PullRequestRepository(pool);
const reviewRepo = new PRReviewRepository(pool);

const WINDOW_DAYS: Record<string, number> = { '1d': 1, '7d': 7, '30d': 30, '90d': 90 };

export interface DeveloperStats {
  developer: { id: string; login: string; name: string | null; avatarUrl: string | null };
  commits: { count: number; additions: number; deletions: number; filesChanged: number };
  pullRequests: { opened: number; merged: number; avgCycleTimeSeconds: number | null };
  reviews: { count: number; avgTurnaroundSeconds: number };
  window: string;
}

export async function getDeveloperStats(devId: string, window: string): Promise<DeveloperStats | null> {
  const cacheKey = CacheKeys.devStats(devId, window);
  const cached = await cacheGet<DeveloperStats>(cacheKey);
  if (cached) return cached;

  const days = WINDOW_DAYS[window] ?? 7;
  const dev = await devRepo.findById(devId);
  if (!dev) return null;

  const commits = await commitRepo.getAuthorStats(devId, days);

  const prsResult = await pool.query<{
    opened: string;
    merged: string;
    avg_cycle_time: string | null;
  }>(
    `SELECT
       COUNT(*) FILTER (WHERE github_created_at > NOW() - INTERVAL '1 day' * $2) AS opened,
       COUNT(*) FILTER (WHERE state = 'merged' AND merged_at > NOW() - INTERVAL '1 day' * $2) AS merged,
       AVG(cycle_time_seconds) FILTER (WHERE state = 'merged' AND merged_at > NOW() - INTERVAL '1 day' * $2) AS avg_cycle_time
     FROM pull_requests
     WHERE author_id = $1`,
    [devId, days],
  );
  const prStats = prsResult.rows[0];

  const reviewCoverage = await reviewRepo.getReviewerCoverage(
    '',
    days,
  );
  const myReviews = reviewCoverage.find((r) => r.reviewerId === devId);

  const stats: DeveloperStats = {
    developer: { id: dev.id, login: dev.login, name: dev.name, avatarUrl: dev.avatarUrl },
    commits: {
      count: commits.commitCount,
      additions: commits.totalAdditions,
      deletions: commits.totalDeletions,
      filesChanged: commits.filesChanged,
    },
    pullRequests: {
      opened: parseInt(prStats?.opened ?? '0', 10),
      merged: parseInt(prStats?.merged ?? '0', 10),
      avgCycleTimeSeconds: prStats?.avg_cycle_time ? parseFloat(prStats.avg_cycle_time) : null,
    },
    reviews: {
      count: myReviews?.reviewCount ?? 0,
      avgTurnaroundSeconds: myReviews?.avgTurnaroundSeconds ?? 0,
    },
    window,
  };

  await cacheSet(cacheKey, stats, 120);
  return stats;
}

export interface RepoActivity {
  repoId: string;
  window: string;
  developers: Array<{
    developerId: string;
    login: string;
    commitCount: number;
    lastCommitAt: Date;
    prsMerged: number;
    reviewsGiven: number;
  }>;
}

export async function getRepoActivity(repoId: string, window: string): Promise<RepoActivity> {
  const cacheKey = CacheKeys.repoActivity(repoId, window);
  const cached = await cacheGet<RepoActivity>(cacheKey);
  if (cached) return cached;

  const days = WINDOW_DAYS[window] ?? 7;
  const commitActivity = await commitRepo.getRepoActivity(repoId, days);
  const reviewCoverage = await reviewRepo.getReviewerCoverage(repoId, days);

  const mergedPRsResult = await pool.query<{ author_id: string; count: string }>(
    `SELECT author_id, COUNT(*) AS count
     FROM pull_requests
     WHERE repo_id = $1 AND state = 'merged' AND merged_at > NOW() - INTERVAL '1 day' * $2
     GROUP BY author_id`,
    [repoId, days],
  );

  const devIds = [...new Set(commitActivity.map((c) => c.authorId))];
  const developers = devIds.length > 0 ? await devRepo.listByIds(devIds) : [];
  const devMap = new Map(developers.map((d) => [d.id, d]));
  const reviewMap = new Map(reviewCoverage.map((r) => [r.reviewerId, r.reviewCount]));
  const mergedMap = new Map(mergedPRsResult.rows.map((r) => [r.author_id, parseInt(r.count, 10)]));

  const activity: RepoActivity = {
    repoId,
    window,
    developers: commitActivity.map((c) => ({
      developerId: c.authorId,
      login: devMap.get(c.authorId)?.login ?? 'unknown',
      commitCount: c.commitCount,
      lastCommitAt: c.lastCommitAt,
      prsMerged: mergedMap.get(c.authorId) ?? 0,
      reviewsGiven: reviewMap.get(c.authorId) ?? 0,
    })),
  };

  await cacheSet(cacheKey, activity, 300);
  return activity;
}
