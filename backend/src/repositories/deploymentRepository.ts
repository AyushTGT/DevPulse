import type { Pool } from 'pg';
import { BaseRepository } from './base.js';
import type { Deployment, DeploymentState } from '../types/domain.js';

interface DeploymentRow {
  id: string;
  repo_id: string;
  deployer_id: string | null;
  github_id: number;
  environment: string;
  state: DeploymentState;
  sha: string;
  ref: string;
  description: string | null;
  deployed_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

function rowToEntity(row: DeploymentRow): Deployment {
  return {
    id: row.id,
    repoId: row.repo_id,
    deployerId: row.deployer_id,
    githubId: row.github_id,
    environment: row.environment,
    state: row.state,
    sha: row.sha,
    ref: row.ref,
    description: row.description,
    deployedAt: row.deployed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class DeploymentRepository extends BaseRepository {
  constructor(pool: Pool) {
    super(pool);
  }

  async upsert(data: {
    repoId: string;
    deployerId: string | null;
    githubId: number;
    environment: string;
    state: DeploymentState;
    sha: string;
    ref: string;
    description: string | null;
    deployedAt: Date | null;
  }): Promise<Deployment> {
    const result = await this.query<DeploymentRow>(
      {
        text: `
          INSERT INTO deployments (repo_id, deployer_id, github_id, environment, state, sha, ref, description, deployed_at)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          ON CONFLICT (github_id) DO UPDATE SET
            state       = EXCLUDED.state,
            deployed_at = COALESCE(EXCLUDED.deployed_at, deployments.deployed_at),
            description = COALESCE(EXCLUDED.description, deployments.description),
            updated_at  = NOW()
          RETURNING *
        `,
        values: [
          data.repoId, data.deployerId, data.githubId,
          data.environment, data.state, data.sha, data.ref,
          data.description, data.deployedAt,
        ],
      },
      'deployment.upsert',
    );
    const row = result.rows[0];
    if (!row) throw new Error('Upsert did not return a row');
    return rowToEntity(row);
  }

  async findById(id: string): Promise<Deployment | null> {
    const result = await this.query<DeploymentRow>(
      { text: 'SELECT * FROM deployments WHERE id = $1', values: [id] },
      'deployment.findById',
    );
    const row = result.rows[0];
    return row ? rowToEntity(row) : null;
  }

  async listByRepo(
    repoId: string,
    limit: number,
    offset: number,
  ): Promise<{ rows: Deployment[]; total: number }> {
    const countResult = await this.query<{ count: string }>(
      { text: 'SELECT COUNT(*) AS count FROM deployments WHERE repo_id = $1', values: [repoId] },
      'deployment.listByRepo.count',
    );
    const total = parseInt(countResult.rows[0]?.count ?? '0', 10);

    const dataResult = await this.query<DeploymentRow>(
      {
        text: `SELECT * FROM deployments WHERE repo_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
        values: [repoId, limit, offset],
      },
      'deployment.listByRepo',
    );

    return { rows: dataResult.rows.map(rowToEntity), total };
  }
}
