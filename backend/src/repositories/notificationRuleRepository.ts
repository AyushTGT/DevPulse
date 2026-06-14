import type { Pool } from 'pg';
import { BaseRepository } from './base.js';
import type { NotificationRule, NotificationChannel, RuleEventType } from '../types/domain.js';

interface RuleRow {
  id: string;
  repo_id: string | null;
  org_id: string;
  name: string;
  event_type: RuleEventType;
  channel: NotificationChannel;
  config: Record<string, unknown>;
  destination: Record<string, unknown>;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

function rowToEntity(row: RuleRow): NotificationRule {
  return {
    id: row.id,
    repoId: row.repo_id,
    orgId: row.org_id,
    name: row.name,
    eventType: row.event_type,
    channel: row.channel,
    config: row.config,
    destination: row.destination,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class NotificationRuleRepository extends BaseRepository {
  constructor(pool: Pool) {
    super(pool);
  }

  async create(data: {
    repoId: string | null;
    orgId: string;
    name: string;
    eventType: RuleEventType;
    channel: NotificationChannel;
    config: Record<string, unknown>;
    destination: Record<string, unknown>;
  }): Promise<NotificationRule> {
    const result = await this.query<RuleRow>(
      {
        text: `
          INSERT INTO notification_rules (repo_id, org_id, name, event_type, channel, config, destination)
          VALUES ($1, $2, $3, $4, $5, $6, $7)
          RETURNING *
        `,
        values: [
          data.repoId, data.orgId, data.name, data.eventType,
          data.channel, JSON.stringify(data.config), JSON.stringify(data.destination),
        ],
      },
      'notificationRule.create',
    );
    const row = result.rows[0];
    if (!row) throw new Error('Insert did not return a row');
    return rowToEntity(row);
  }

  async findById(id: string): Promise<NotificationRule | null> {
    const result = await this.query<RuleRow>(
      { text: 'SELECT * FROM notification_rules WHERE id = $1', values: [id] },
      'notificationRule.findById',
    );
    const row = result.rows[0];
    return row ? rowToEntity(row) : null;
  }

  async findActiveByRepo(repoId: string): Promise<NotificationRule[]> {
    const result = await this.query<RuleRow>(
      {
        text: `
          SELECT * FROM notification_rules
          WHERE is_active = TRUE AND (repo_id = $1 OR repo_id IS NULL)
          ORDER BY created_at ASC
        `,
        values: [repoId],
      },
      'notificationRule.findActiveByRepo',
    );
    return result.rows.map(rowToEntity);
  }

  async findActiveByOrg(orgId: string): Promise<NotificationRule[]> {
    const result = await this.query<RuleRow>(
      {
        text: `SELECT * FROM notification_rules WHERE org_id = $1 AND is_active = TRUE ORDER BY created_at ASC`,
        values: [orgId],
      },
      'notificationRule.findActiveByOrg',
    );
    return result.rows.map(rowToEntity);
  }

  async listByOrg(orgId: string, limit: number, offset: number): Promise<{ rows: NotificationRule[]; total: number }> {
    const countResult = await this.query<{ count: string }>(
      { text: 'SELECT COUNT(*) AS count FROM notification_rules WHERE org_id = $1', values: [orgId] },
      'notificationRule.listByOrg.count',
    );
    const total = parseInt(countResult.rows[0]?.count ?? '0', 10);

    const dataResult = await this.query<RuleRow>(
      {
        text: `SELECT * FROM notification_rules WHERE org_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
        values: [orgId, limit, offset],
      },
      'notificationRule.listByOrg',
    );
    return { rows: dataResult.rows.map(rowToEntity), total };
  }

  async update(
    id: string,
    fields: Partial<{
      name: string;
      isActive: boolean;
      config: Record<string, unknown>;
      destination: Record<string, unknown>;
    }>,
  ): Promise<NotificationRule | null> {
    const sets: string[] = ['updated_at = NOW()'];
    const values: unknown[] = [id];
    let idx = 2;

    if (fields.name !== undefined) { sets.push(`name = $${idx++}`); values.push(fields.name); }
    if (fields.isActive !== undefined) { sets.push(`is_active = $${idx++}`); values.push(fields.isActive); }
    if (fields.config !== undefined) { sets.push(`config = $${idx++}`); values.push(JSON.stringify(fields.config)); }
    if (fields.destination !== undefined) { sets.push(`destination = $${idx++}`); values.push(JSON.stringify(fields.destination)); }

    const result = await this.query<RuleRow>(
      { text: `UPDATE notification_rules SET ${sets.join(', ')} WHERE id = $1 RETURNING *`, values },
      'notificationRule.update',
    );
    const row = result.rows[0];
    return row ? rowToEntity(row) : null;
  }

  async delete(id: string): Promise<void> {
    await this.query(
      { text: 'DELETE FROM notification_rules WHERE id = $1', values: [id] },
      'notificationRule.delete',
    );
  }
}
