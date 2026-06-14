import type { Pool } from 'pg';
import { BaseRepository } from './base.js';
import type { Commit } from '../types/domain.js';

interface CommitRow {
  id: string;
  repo_id: string;
  author_id: string | null;
  pr_id: string | null;
  sha: string;
  message: string;
  additions: number;
  deletions: number;
  files_changed: number;
  committed_at: Date;
  created_at: Date;
}

function rowToEntity(row: CommitRow): Commit {
  return {
    id: row.id,
    repoId: row.repo_id,
    authorId: row.author_id,
    prId: row.pr_id,
    sha: row.sha,
    message: row.message,
    additions: row.additions,
    deletions: row.deletions,
    filesChanged: row.files_changed,
    committedAt: row.committed_at,
    createdAt: row.created_at,
  };
}

export class CommitRepository extends BaseRepository {
  constructor(pool: Pool) {
    super(pool);
  }

  async upsert(data: {
    repoId: string;
    authorId: string | null;
    prId: string | null;
    sha: string;
    message: string;
    additions: number;
    deletions: number;
    filesChanged: number;
    committedAt: Date;
  }): Promise<Commit> {
    const result = await this.query<CommitRow>(
      {
        text: `
          INSERT INTO commits (repo_id, author_id, pr_id, sha, message, additions, deletions, files_changed, committed_at)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          ON CONFLICT (repo_id, sha) DO UPDATE SET
            author_id     = COALESCE(EXCLUDED.author_id, commits.author_id),
            pr_id         = COALESCE(EXCLUDED.pr_id, commits.pr_id),
            additions     = EXCLUDED.additions,
            deletions     = EXCLUDED.deletions,
            files_changed = EXCLUDED.files_changed
          RETURNING *
        `,
        values: [
          data.repoId, data.authorId, data.prId, data.sha,
          data.message, data.additions, data.deletions,
          data.filesChanged, data.committedAt,
        ],
      },
      'commit.upsert',
    );
    const row = result.rows[0];
    if (!row) throw new Error('Upsert did not return a row');
    return rowToEntity(row);
  }

  async getAuthorStats(
    authorId: string,
    days: number,
  ): Promise<{ commitCount: number; totalAdditions: number; totalDeletions: number; filesChanged: number }> {
    const result = await this.query<{
      commit_count: string;
      total_additions: string;
      total_deletions: string;
      files_changed: string;
    }>(
      {
        text: `
          SELECT
            COUNT(*) AS commit_count,
            COALESCE(SUM(additions), 0) AS total_additions,
            COALESCE(SUM(deletions), 0) AS total_deletions,
            COALESCE(SUM(files_changed), 0) AS files_changed
          FROM commits
          WHERE author_id = $1
            AND committed_at > NOW() - INTERVAL '1 day' * $2
        `,
        values: [authorId, days],
      },
      'commit.getAuthorStats',
    );
    const row = result.rows[0];
    return {
      commitCount: parseInt(row?.commit_count ?? '0', 10),
      totalAdditions: parseInt(row?.total_additions ?? '0', 10),
      totalDeletions: parseInt(row?.total_deletions ?? '0', 10),
      filesChanged: parseInt(row?.files_changed ?? '0', 10),
    };
  }

  async getRepoActivity(
    repoId: string,
    days: number,
  ): Promise<Array<{ authorId: string; commitCount: number; lastCommitAt: Date }>> {
    const result = await this.query<{ author_id: string; commit_count: string; last_commit_at: Date }>(
      {
        text: `
          SELECT author_id, COUNT(*) AS commit_count, MAX(committed_at) AS last_commit_at
          FROM commits
          WHERE repo_id = $1
            AND author_id IS NOT NULL
            AND committed_at > NOW() - INTERVAL '1 day' * $2
          GROUP BY author_id
          ORDER BY commit_count DESC
        `,
        values: [repoId, days],
      },
      'commit.getRepoActivity',
    );
    return result.rows.map((r) => ({
      authorId: r.author_id,
      commitCount: parseInt(r.commit_count, 10),
      lastCommitAt: r.last_commit_at,
    }));
  }
}
