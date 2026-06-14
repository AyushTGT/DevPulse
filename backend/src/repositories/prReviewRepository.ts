import type { Pool } from 'pg';
import { BaseRepository } from './base.js';
import type { PRReview, ReviewState } from '../types/domain.js';

interface ReviewRow {
  id: string;
  pr_id: string;
  reviewer_id: string;
  github_id: number;
  state: ReviewState;
  body: string | null;
  submitted_at: Date;
  created_at: Date;
}

function rowToEntity(row: ReviewRow): PRReview {
  return {
    id: row.id,
    prId: row.pr_id,
    reviewerId: row.reviewer_id,
    githubId: row.github_id,
    state: row.state,
    body: row.body,
    submittedAt: row.submitted_at,
    createdAt: row.created_at,
  };
}

export class PRReviewRepository extends BaseRepository {
  constructor(pool: Pool) {
    super(pool);
  }

  async upsert(data: {
    prId: string;
    reviewerId: string;
    githubId: number;
    state: ReviewState;
    body: string | null;
    submittedAt: Date;
  }): Promise<PRReview> {
    const result = await this.query<ReviewRow>(
      {
        text: `
          INSERT INTO pr_reviews (pr_id, reviewer_id, github_id, state, body, submitted_at)
          VALUES ($1, $2, $3, $4, $5, $6)
          ON CONFLICT (github_id) DO UPDATE SET
            state        = EXCLUDED.state,
            body         = EXCLUDED.body,
            submitted_at = EXCLUDED.submitted_at
          RETURNING *
        `,
        values: [
          data.prId, data.reviewerId, data.githubId,
          data.state, data.body, data.submittedAt,
        ],
      },
      'prReview.upsert',
    );
    const row = result.rows[0];
    if (!row) throw new Error('Upsert did not return a row');
    return rowToEntity(row);
  }

  async findByPR(prId: string): Promise<PRReview[]> {
    const result = await this.query<ReviewRow>(
      {
        text: 'SELECT * FROM pr_reviews WHERE pr_id = $1 ORDER BY submitted_at ASC',
        values: [prId],
      },
      'prReview.findByPR',
    );
    return result.rows.map(rowToEntity);
  }

  async getReviewerCoverage(
    repoId: string,
    days: number,
  ): Promise<Array<{ reviewerId: string; reviewCount: number; avgTurnaroundSeconds: number }>> {
    const result = await this.query<{
      reviewer_id: string;
      review_count: string;
      avg_turnaround_seconds: string;
    }>(
      {
        text: `
          SELECT
            r.reviewer_id,
            COUNT(*) AS review_count,
            AVG(EXTRACT(EPOCH FROM (r.submitted_at - pr.github_created_at))) AS avg_turnaround_seconds
          FROM pr_reviews r
          JOIN pull_requests pr ON pr.id = r.pr_id
          WHERE pr.repo_id = $1
            AND r.submitted_at > NOW() - INTERVAL '1 day' * $2
          GROUP BY r.reviewer_id
          ORDER BY review_count DESC
        `,
        values: [repoId, days],
      },
      'prReview.getReviewerCoverage',
    );
    return result.rows.map((r) => ({
      reviewerId: r.reviewer_id,
      reviewCount: parseInt(r.review_count, 10),
      avgTurnaroundSeconds: parseFloat(r.avg_turnaround_seconds ?? '0'),
    }));
  }
}
