import type { Pool } from 'pg';
import { BaseRepository } from './base.js';
import type { NotificationChannel } from '../types/domain.js';

export interface NotificationLogEntry {
  id: string;
  ruleId: string;
  entityType: string;
  entityId: string;
  channel: NotificationChannel;
  status: 'sent' | 'failed' | 'suppressed';
  errorMessage: string | null;
  dedupKey: string;
  sentAt: Date;
}

interface LogRow {
  id: string;
  rule_id: string;
  entity_type: string;
  entity_id: string;
  channel: NotificationChannel;
  status: 'sent' | 'failed' | 'suppressed';
  error_message: string | null;
  dedup_key: string;
  sent_at: Date;
}

function rowToEntity(row: LogRow): NotificationLogEntry {
  return {
    id: row.id,
    ruleId: row.rule_id,
    entityType: row.entity_type,
    entityId: row.entity_id,
    channel: row.channel,
    status: row.status,
    errorMessage: row.error_message,
    dedupKey: row.dedup_key,
    sentAt: row.sent_at,
  };
}

export class NotificationLogRepository extends BaseRepository {
  constructor(pool: Pool) {
    super(pool);
  }

  async findByDedupKey(dedupKey: string): Promise<NotificationLogEntry | null> {
    const result = await this.query<LogRow>(
      { text: 'SELECT * FROM notification_log WHERE dedup_key = $1', values: [dedupKey] },
      'notificationLog.findByDedupKey',
    );
    const row = result.rows[0];
    return row ? rowToEntity(row) : null;
  }

  async create(data: {
    ruleId: string;
    entityType: string;
    entityId: string;
    channel: NotificationChannel;
    status: 'sent' | 'failed' | 'suppressed';
    errorMessage: string | null;
    dedupKey: string;
  }): Promise<NotificationLogEntry> {
    const result = await this.query<LogRow>(
      {
        text: `
          INSERT INTO notification_log (rule_id, entity_type, entity_id, channel, status, error_message, dedup_key)
          VALUES ($1, $2, $3, $4, $5, $6, $7)
          ON CONFLICT (dedup_key) DO NOTHING
          RETURNING *
        `,
        values: [
          data.ruleId, data.entityType, data.entityId,
          data.channel, data.status, data.errorMessage, data.dedupKey,
        ],
      },
      'notificationLog.create',
    );
    const row = result.rows[0];
    if (!row) {
      const existing = await this.findByDedupKey(data.dedupKey);
      if (!existing) throw new Error('Log insert returned no row');
      return existing;
    }
    return rowToEntity(row);
  }

  async listRecent(limit: number): Promise<NotificationLogEntry[]> {
    const result = await this.query<LogRow>(
      {
        text: 'SELECT * FROM notification_log ORDER BY sent_at DESC LIMIT $1',
        values: [limit],
      },
      'notificationLog.listRecent',
    );
    return result.rows.map(rowToEntity);
  }
}
