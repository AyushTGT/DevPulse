import type { Pool } from 'pg';
import { BaseRepository } from './base.js';
import type { Developer } from '../types/domain.js';

interface DevRow {
  id: string;
  github_id: number;
  login: string;
  name: string | null;
  email: string | null;
  avatar_url: string | null;
  notification_prefs: { slack: boolean; email: boolean; webhook: boolean };
  created_at: Date;
  updated_at: Date;
}

function rowToEntity(row: DevRow): Developer {
  return {
    id: row.id,
    githubId: row.github_id,
    login: row.login,
    name: row.name,
    email: row.email,
    avatarUrl: row.avatar_url,
    notificationPrefs: row.notification_prefs,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class DeveloperRepository extends BaseRepository {
  constructor(pool: Pool) {
    super(pool);
  }

  async upsert(data: {
    githubId: number;
    login: string;
    name: string | null;
    email: string | null;
    avatarUrl: string;
  }): Promise<Developer> {
    const result = await this.query<DevRow>(
      {
        text: `
          INSERT INTO developers (github_id, login, name, email, avatar_url)
          VALUES ($1, $2, $3, $4, $5)
          ON CONFLICT (github_id) DO UPDATE SET
            login      = EXCLUDED.login,
            name       = COALESCE(EXCLUDED.name, developers.name),
            email      = COALESCE(EXCLUDED.email, developers.email),
            avatar_url = EXCLUDED.avatar_url,
            updated_at = NOW()
          RETURNING *
        `,
        values: [data.githubId, data.login, data.name, data.email, data.avatarUrl],
      },
      'developer.upsert',
    );
    const row = result.rows[0];
    if (!row) throw new Error('Upsert did not return a row');
    return rowToEntity(row);
  }

  async findByLogin(login: string): Promise<Developer | null> {
    const result = await this.query<DevRow>(
      { text: 'SELECT * FROM developers WHERE login = $1', values: [login] },
      'developer.findByLogin',
    );
    const row = result.rows[0];
    return row ? rowToEntity(row) : null;
  }

  async findById(id: string): Promise<Developer | null> {
    const result = await this.query<DevRow>(
      { text: 'SELECT * FROM developers WHERE id = $1', values: [id] },
      'developer.findById',
    );
    const row = result.rows[0];
    return row ? rowToEntity(row) : null;
  }

  async findByGitHubId(githubId: number): Promise<Developer | null> {
    const result = await this.query<DevRow>(
      { text: 'SELECT * FROM developers WHERE github_id = $1', values: [githubId] },
      'developer.findByGitHubId',
    );
    const row = result.rows[0];
    return row ? rowToEntity(row) : null;
  }

  async listByIds(ids: string[]): Promise<Developer[]> {
    if (ids.length === 0) return [];
    const result = await this.query<DevRow>(
      {
        text: 'SELECT * FROM developers WHERE id = ANY($1) ORDER BY login',
        values: [ids],
      },
      'developer.listByIds',
    );
    return result.rows.map(rowToEntity);
  }
}
