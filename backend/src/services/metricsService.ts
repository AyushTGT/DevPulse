import { pool } from '../config/database.js';
import { PullRequestRepository } from '../repositories/pullRequestRepository.js';
import { PRReviewRepository } from '../repositories/prReviewRepository.js';
import { cacheGet, cacheSet, CacheKeys } from './cacheService.js';

const prRepo = new PullRequestRepository(pool);
const reviewRepo = new PRReviewRepository(pool);

export interface CycleTimeStats {
  avgSeconds: number;
  p50Seconds: number;
  p95Seconds: number;
  sampleSize: number;
  window: string;
}

export interface RepoMetrics {
  repoId: string;
  openPRs: number;
  mergedPRs: number;
  avgCycleTimeSeconds: number | null;
  p50CycleTimeSeconds: number | null;
  avgTimeToFirstReview: number | null;
  avgReviewersPerPR: number;
  stalePRCount: number;
  highRiskPRCount: number;
}

export async function getRepoCycleTimeStats(repoId: string, days = 30): Promise<CycleTimeStats> {
  const merged = await prRepo.listMergedWithCycleTimes(repoId, days);
  if (merged.length === 0) {
    return { avgSeconds: 0, p50Seconds: 0, p95Seconds: 0, sampleSize: 0, window: `${days}d` };
  }

  const times = merged.map((m) => m.cycleTimeSeconds).sort((a, b) => a - b);
  const avg = times.reduce((s, t) => s + t, 0) / times.length;
  const p50 = times[Math.floor(times.length * 0.5)] ?? 0;
  const p95 = times[Math.floor(times.length * 0.95)] ?? 0;

  return {
    avgSeconds: Math.round(avg),
    p50Seconds: p50,
    p95Seconds: p95,
    sampleSize: times.length,
    window: `${days}d`,
  };
}

export async function getRepoMetrics(repoId: string): Promise<RepoMetrics> {
  const cacheKey = CacheKeys.repoMetrics(repoId);
  const cached = await cacheGet<RepoMetrics>(cacheKey);
  if (cached) return cached;

  const countsResult = await pool.query<{
    open_prs: string;
    merged_prs: string;
    avg_cycle: string | null;
    p50_cycle: string | null;
    avg_first_review: string | null;
    stale_count: string;
    high_risk_count: string;
  }>(
    `SELECT
       COUNT(*) FILTER (WHERE state IN ('open', 'in_review', 'draft'))                       AS open_prs,
       COUNT(*) FILTER (WHERE state = 'merged' AND merged_at > NOW() - INTERVAL '30 days')   AS merged_prs,
       AVG(cycle_time_seconds) FILTER (WHERE state = 'merged')                               AS avg_cycle,
       PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY cycle_time_seconds)
         FILTER (WHERE state = 'merged' AND cycle_time_seconds IS NOT NULL)                  AS p50_cycle,
       AVG(time_to_first_review) FILTER (WHERE time_to_first_review IS NOT NULL)             AS avg_first_review,
       COUNT(*) FILTER (WHERE state IN ('open', 'in_review') AND github_updated_at < NOW() - INTERVAL '24 hours') AS stale_count,
       COUNT(*) FILTER (WHERE health_score < 40 AND state NOT IN ('merged', 'closed'))        AS high_risk_count
     FROM pull_requests
     WHERE repo_id = $1`,
    [repoId],
  );

  const avgReviewResult = await pool.query<{ avg_reviewers: string }>(
    `SELECT AVG(reviewer_count) AS avg_reviewers
     FROM (
       SELECT pr_id, COUNT(DISTINCT reviewer_id) AS reviewer_count
       FROM pr_reviews
       JOIN pull_requests pr ON pr.id = pr_id
       WHERE pr.repo_id = $1
       GROUP BY pr_id
     ) sub`,
    [repoId],
  );

  const counts = countsResult.rows[0];
  const metrics: RepoMetrics = {
    repoId,
    openPRs: parseInt(counts?.open_prs ?? '0', 10),
    mergedPRs: parseInt(counts?.merged_prs ?? '0', 10),
    avgCycleTimeSeconds: counts?.avg_cycle ? Math.round(parseFloat(counts.avg_cycle)) : null,
    p50CycleTimeSeconds: counts?.p50_cycle ? Math.round(parseFloat(counts.p50_cycle)) : null,
    avgTimeToFirstReview: counts?.avg_first_review ? Math.round(parseFloat(counts.avg_first_review)) : null,
    avgReviewersPerPR: Math.round(parseFloat(avgReviewResult.rows[0]?.avg_reviewers ?? '0') * 10) / 10,
    stalePRCount: parseInt(counts?.stale_count ?? '0', 10),
    highRiskPRCount: parseInt(counts?.high_risk_count ?? '0', 10),
  };

  await cacheSet(cacheKey, metrics, 300);
  return metrics;
}

export function computePRHealthScore(data: {
  daysOpen: number;
  hasReviewers: boolean;
  totalLines: number;
}): number {
  let score = 100;
  if (data.daysOpen > 7) score -= 20;
  if (data.daysOpen > 14) score -= 20;
  if (!data.hasReviewers) score -= 25;
  if (data.totalLines > 500) score -= 15;
  if (data.totalLines > 1000) score -= 15;
  return Math.max(0, score);
}

export async function recomputeHealthScores(repoId?: string): Promise<number> {
  const where = repoId ? 'repo_id = $1 AND' : '';
  const values = repoId ? [repoId] : [];

  const result = await pool.query<{
    id: string;
    github_created_at: Date;
    additions: number;
    deletions: number;
    first_review_at: Date | null;
  }>(
    `SELECT id, github_created_at, additions, deletions, first_review_at
     FROM pull_requests
     WHERE ${where ? where + ' ' : ''}state NOT IN ('merged', 'closed')`,
    values,
  );

  const updates = result.rows.map((row) => {
    const daysOpen = Math.floor(
      (Date.now() - new Date(row.github_created_at).getTime()) / (1000 * 60 * 60 * 24),
    );
    const totalLines = row.additions + row.deletions;
    const hasReviewers = row.first_review_at !== null;
    return { id: row.id, healthScore: computePRHealthScore({ daysOpen, hasReviewers, totalLines }) };
  });

  await prRepo.updateHealthScores(updates);
  return updates.length;
}
