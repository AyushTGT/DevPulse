import type { Pool } from 'pg';
import { BaseRepository } from './base.js';
import type { Organization } from '../types/domain.js';

interface OrgRow {
  id: string;
  github_id: number;
  login: string;
  name: string | null;
  avatar_url: string | null;
  webhook_secret: string;
  created_at: Date;
  updated_at: Date;
}

function rowToEntity(row: OrgRow): Organization {
  return {
    id: row.id,
    githubId: row.github_id,
    login: row.login,
    name: row.name,
    avatarUrl: row.avatar_url,
    webhookSecret: row.webhook_secret,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class OrganizationRepository extends BaseRepository {
  constructor(pool: Pool) {
    super(pool);
  }

  async upsert(data: {
    githubId: number;
    login: string;
    name: string | null;
    avatarUrl: string | null;
    webhookSecret: string;
  }): Promise<Organization> {
    const result = await this.query<OrgRow>(
      {
        text: `
          INSERT INTO organizations (github_id, login, name, avatar_url, webhook_secret)
          VALUES ($1, $2, $3, $4, $5)
          ON CONFLICT (github_id) DO UPDATE SET
            login          = EXCLUDED.login,
            name           = COALESCE(EXCLUDED.name, organizations.name),
            avatar_url     = COALESCE(EXCLUDED.avatar_url, organizations.avatar_url),
            webhook_secret = CASE
              WHEN EXCLUDED.webhook_secret = 'pending' THEN organizations.webhook_secret
              ELSE EXCLUDED.webhook_secret
            END,
            updated_at     = NOW()
          RETURNING *
        `,
        values: [data.githubId, data.login, data.name, data.avatarUrl, data.webhookSecret],
      },
      'organization.upsert',
    );
    const row = result.rows[0];
    if (!row) throw new Error('Upsert did not return a row');
    return rowToEntity(row);
  }

  async findByLogin(login: string): Promise<Organization | null> {
    const result = await this.query<OrgRow>(
      { text: 'SELECT * FROM organizations WHERE login = $1', values: [login] },
      'organization.findByLogin',
    );
    const row = result.rows[0];
    return row ? rowToEntity(row) : null;
  }

  async findById(id: string): Promise<Organization | null> {
    const result = await this.query<OrgRow>(
      { text: 'SELECT * FROM organizations WHERE id = $1', values: [id] },
      'organization.findById',
    );
    const row = result.rows[0];
    return row ? rowToEntity(row) : null;
  }
}
