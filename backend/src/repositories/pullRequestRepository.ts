import type { Pool } from 'pg';
import { BaseRepository } from './base.js';
import type { PullRequest, PRState } from '../types/domain.js';

interface PRRow {
  id: string;
  repo_id: string;
  author_id: string;
  github_id: number;
  number: number;
  title: string;
  body: string | null;
  state: PRState;
  head_sha: string;
  base_branch: string;
  head_branch: string;
  additions: number;
  deletions: number;
  changed_files: number;
  github_created_at: Date;
  github_updated_at: Date;
  first_review_at: Date | null;
  approved_at: Date | null;
  merged_at: Date | null;
  closed_at: Date | null;
  cycle_time_seconds: number | null;
  time_to_first_review: number | null;
  health_score: number | null;
  is_draft: boolean;
  created_at: Date;
  updated_at: Date;
}

function rowToEntity(row: PRRow): PullRequest {
  return {
    id: row.id,
    repoId: row.repo_id,
    authorId: row.author_id,
    githubId: row.github_id,
    number: row.number,
    title: row.title,
    body: row.body,
    state: row.state,
    headSha: row.head_sha,
    baseBranch: row.base_branch,
    headBranch: row.head_branch,
    additions: row.additions,
    deletions: row.deletions,
    changedFiles: row.changed_files,
    githubCreatedAt: row.github_created_at,
    githubUpdatedAt: row.github_updated_at,
    firstReviewAt: row.first_review_at,
    approvedAt: row.approved_at,
    mergedAt: row.merged_at,
    closedAt: row.closed_at,
    cycleTimeSeconds: row.cycle_time_seconds,
    timeToFirstReview: row.time_to_first_review,
    healthScore: row.health_score,
    isDraft: row.is_draft,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PullRequestRepository extends BaseRepository {
  constructor(pool: Pool) {
    super(pool);
  }

  async upsert(data: {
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
    isDraft: boolean;
  }): Promise<PullRequest> {
    const result = await this.query<PRRow>(
      {
        text: `
          INSERT INTO pull_requests (
            repo_id, author_id, github_id, number, title, body, state,
            head_sha, base_branch, head_branch,
            additions, deletions, changed_files,
            github_created_at, github_updated_at, is_draft
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
          ON CONFLICT (repo_id, number) DO UPDATE SET
            title             = EXCLUDED.title,
            body              = EXCLUDED.body,
            state             = EXCLUDED.state,
            head_sha          = EXCLUDED.head_sha,
            additions         = EXCLUDED.additions,
            deletions         = EXCLUDED.deletions,
            changed_files     = EXCLUDED.changed_files,
            github_updated_at = EXCLUDED.github_updated_at,
            is_draft          = EXCLUDED.is_draft,
            updated_at        = NOW()
          RETURNING *
        `,
        values: [
          data.repoId, data.authorId, data.githubId, data.number,
          data.title, data.body, data.state, data.headSha,
          data.baseBranch, data.headBranch, data.additions, data.deletions,
          data.changedFiles, data.githubCreatedAt, data.githubUpdatedAt, data.isDraft,
        ],
      },
      'pullRequest.upsert',
    );
    const row = result.rows[0];
    if (!row) throw new Error('Upsert did not return a row');
    return rowToEntity(row);
  }

  async updateState(
    id: string,
    state: PRState,
    fields: {
      mergedAt?: Date;
      closedAt?: Date;
      approvedAt?: Date;
      firstReviewAt?: Date;
      cycleTimeSeconds?: number;
      timeToFirstReview?: number;
      headSha?: string;
      isDraft?: boolean;
      title?: string;
      githubUpdatedAt?: Date;
    },
  ): Promise<void> {
    const sets: string[] = ['state = $2', 'updated_at = NOW()'];
    const values: unknown[] = [id, state];
    let idx = 3;

    const add = (col: string, val: unknown) => {
      sets.push(`${col} = $${idx++}`);
      values.push(val);
    };

    if (fields.mergedAt !== undefined) add('merged_at', fields.mergedAt);
    if (fields.closedAt !== undefined) add('closed_at', fields.closedAt);
    if (fields.approvedAt !== undefined) add('approved_at', fields.approvedAt);
    if (fields.firstReviewAt !== undefined) add('first_review_at', fields.firstReviewAt);
    if (fields.cycleTimeSeconds !== undefined) add('cycle_time_seconds', fields.cycleTimeSeconds);
    if (fields.timeToFirstReview !== undefined) add('time_to_first_review', fields.timeToFirstReview);
    if (fields.headSha !== undefined) add('head_sha', fields.headSha);
    if (fields.isDraft !== undefined) add('is_draft', fields.isDraft);
    if (fields.title !== undefined) add('title', fields.title);
    if (fields.githubUpdatedAt !== undefined) add('github_updated_at', fields.githubUpdatedAt);

    await this.query(
      { text: `UPDATE pull_requests SET ${sets.join(', ')} WHERE id = $1`, values },
      'pullRequest.updateState',
    );
  }

  async findByRepoAndNumber(repoId: string, number: number): Promise<PullRequest | null> {
    const result = await this.query<PRRow>(
      {
        text: 'SELECT * FROM pull_requests WHERE repo_id = $1 AND number = $2',
        values: [repoId, number],
      },
      'pullRequest.findByRepoAndNumber',
    );
    const row = result.rows[0];
    return row ? rowToEntity(row) : null;
  }

  async findById(id: string): Promise<PullRequest | null> {
    const result = await this.query<PRRow>(
      { text: 'SELECT * FROM pull_requests WHERE id = $1', values: [id] },
      'pullRequest.findById',
    );
    const row = result.rows[0];
    return row ? rowToEntity(row) : null;
  }

  async listByRepo(
    repoId: string,
    filters: { state?: PRState; authorId?: string; limit: number; offset: number },
  ): Promise<{ rows: PullRequest[]; total: number }> {
    const conditions: string[] = ['repo_id = $1'];
    const values: unknown[] = [repoId];
    let idx = 2;

    if (filters.state) {
      conditions.push(`state = $${idx++}`);
      values.push(filters.state);
    }
    if (filters.authorId) {
      conditions.push(`author_id = $${idx++}`);
      values.push(filters.authorId);
    }

    const where = conditions.join(' AND ');

    const countResult = await this.query<{ count: string }>(
      { text: `SELECT COUNT(*) AS count FROM pull_requests WHERE ${where}`, values },
      'pullRequest.listByRepo.count',
    );
    const total = parseInt(countResult.rows[0]?.count ?? '0', 10);

    const dataValues = [...values, filters.limit, filters.offset];
    const dataResult = await this.query<PRRow>(
      {
        text: `
          SELECT * FROM pull_requests
          WHERE ${where}
          ORDER BY github_updated_at DESC
          LIMIT $${idx++} OFFSET $${idx}
        `,
        values: dataValues,
      },
      'pullRequest.listByRepo',
    );

    return { rows: dataResult.rows.map(rowToEntity), total };
  }

  async findStalePRs(thresholdHours: number): Promise<PullRequest[]> {
    const result = await this.query<PRRow>(
      {
        text: `
          SELECT * FROM pull_requests
          WHERE state IN ('open', 'in_review', 'draft')
            AND github_updated_at < NOW() - INTERVAL '1 hour' * $1
          ORDER BY github_updated_at ASC
        `,
        values: [thresholdHours],
      },
      'pullRequest.findStalePRs',
    );
    return result.rows.map(rowToEntity);
  }

  async updateHealthScores(updates: Array<{ id: string; healthScore: number }>): Promise<void> {
    if (updates.length === 0) return;
    for (const { id, healthScore } of updates) {
      await this.query(
        {
          text: 'UPDATE pull_requests SET health_score = $2, updated_at = NOW() WHERE id = $1',
          values: [id, healthScore],
        },
        'pullRequest.updateHealthScore',
      );
    }
  }

  async listMergedWithCycleTimes(
    repoId: string,
    days: number,
  ): Promise<Array<{ cycleTimeSeconds: number; mergedAt: Date; authorId: string }>> {
    const result = await this.query<{
      cycle_time_seconds: number;
      merged_at: Date;
      author_id: string;
    }>(
      {
        text: `
          SELECT cycle_time_seconds, merged_at, author_id
          FROM pull_requests
          WHERE repo_id = $1
            AND state = 'merged'
            AND merged_at > NOW() - INTERVAL '1 day' * $2
            AND cycle_time_seconds IS NOT NULL
          ORDER BY merged_at DESC
        `,
        values: [repoId, days],
      },
      'pullRequest.listMergedWithCycleTimes',
    );
    return result.rows.map((r) => ({
      cycleTimeSeconds: r.cycle_time_seconds,
      mergedAt: r.merged_at,
      authorId: r.author_id,
    }));
  }
}
