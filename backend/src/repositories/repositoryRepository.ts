import type { Pool } from 'pg';
import { BaseRepository } from './base.js';
import type { Repository } from '../types/domain.js';

interface RepoRow {
  id: string;
  org_id: string;
  github_id: number;
  name: string;
  full_name: string;
  default_branch: string;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

function rowToEntity(row: RepoRow): Repository {
  return {
    id: row.id,
    orgId: row.org_id,
    githubId: row.github_id,
    name: row.name,
    fullName: row.full_name,
    defaultBranch: row.default_branch,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class RepositoryRepository extends BaseRepository {
  constructor(pool: Pool) {
    super(pool);
  }

  async upsert(data: {
    orgId: string;
    githubId: number;
    name: string;
    fullName: string;
    defaultBranch: string;
  }): Promise<Repository> {
    const result = await this.query<RepoRow>(
      {
        text: `
          INSERT INTO repositories (org_id, github_id, name, full_name, default_branch)
          VALUES ($1, $2, $3, $4, $5)
          ON CONFLICT (github_id) DO UPDATE SET
            name           = EXCLUDED.name,
            full_name      = EXCLUDED.full_name,
            default_branch = EXCLUDED.default_branch,
            updated_at     = NOW()
          RETURNING *
        `,
        values: [data.orgId, data.githubId, data.name, data.fullName, data.defaultBranch],
      },
      'repository.upsert',
    );
    const row = result.rows[0];
    if (!row) throw new Error('Upsert did not return a row');
    return rowToEntity(row);
  }

  async findByFullName(fullName: string): Promise<Repository | null> {
    const result = await this.query<RepoRow>(
      { text: 'SELECT * FROM repositories WHERE full_name = $1', values: [fullName] },
      'repository.findByFullName',
    );
    const row = result.rows[0];
    return row ? rowToEntity(row) : null;
  }

  async findById(id: string): Promise<Repository | null> {
    const result = await this.query<RepoRow>(
      { text: 'SELECT * FROM repositories WHERE id = $1', values: [id] },
      'repository.findById',
    );
    const row = result.rows[0];
    return row ? rowToEntity(row) : null;
  }

  async findActiveByOrgId(orgId: string): Promise<Repository[]> {
    const result = await this.query<RepoRow>(
      {
        text: 'SELECT * FROM repositories WHERE org_id = $1 AND is_active = TRUE ORDER BY name',
        values: [orgId],
      },
      'repository.findActiveByOrgId',
    );
    return result.rows.map(rowToEntity);
  }
}
