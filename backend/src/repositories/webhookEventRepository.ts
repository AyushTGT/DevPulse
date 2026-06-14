import type { Pool } from 'pg';
import { BaseRepository } from './base.js';
import type { WebhookEvent } from '../types/domain.js';

interface WebhookEventRow {
  id: string;
  delivery_id: string;
  event_type: string;
  repo_full_name: string | null;
  payload: Record<string, unknown>;
  processing_status: 'pending' | 'processed' | 'failed';
  error_message: string | null;
  processed_at: Date | null;
  created_at: Date;
}

function rowToEntity(row: WebhookEventRow): WebhookEvent {
  return {
    id: row.id,
    deliveryId: row.delivery_id,
    eventType: row.event_type,
    repoFullName: row.repo_full_name,
    payload: row.payload,
    processingStatus: row.processing_status,
    errorMessage: row.error_message,
    processedAt: row.processed_at,
    createdAt: row.created_at,
  };
}

export class WebhookEventRepository extends BaseRepository {
  constructor(pool: Pool) {
    super(pool);
  }

  async findByDeliveryId(deliveryId: string): Promise<WebhookEvent | null> {
    const result = await this.query<WebhookEventRow>(
      {
        text: 'SELECT * FROM webhook_events WHERE delivery_id = $1',
        values: [deliveryId],
      },
      'webhookEvent.findByDeliveryId',
    );
    const row = result.rows[0];
    return row ? rowToEntity(row) : null;
  }

  async create(data: {
    deliveryId: string;
    eventType: string;
    repoFullName: string | null;
    payload: Record<string, unknown>;
  }): Promise<WebhookEvent> {
    const result = await this.query<WebhookEventRow>(
      {
        text: `
          INSERT INTO webhook_events (delivery_id, event_type, repo_full_name, payload)
          VALUES ($1, $2, $3, $4)
          RETURNING *
        `,
        values: [data.deliveryId, data.eventType, data.repoFullName, JSON.stringify(data.payload)],
      },
      'webhookEvent.create',
    );
    const row = result.rows[0];
    if (!row) throw new Error('Insert did not return a row');
    return rowToEntity(row);
  }

  async markProcessed(
    id: string,
    status: 'processed' | 'failed',
    errorMessage?: string,
  ): Promise<void> {
    await this.query(
      {
        text: `
          UPDATE webhook_events
          SET processing_status = $2,
              error_message = $3,
              processed_at = NOW()
          WHERE id = $1
        `,
        values: [id, status, errorMessage ?? null],
      },
      'webhookEvent.markProcessed',
    );
  }
}
