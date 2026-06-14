import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createHmac } from 'crypto';
import { createApp } from '../../src/app.js';
import { testPool } from '../setup.js';
import pg from 'pg';

const TEST_SECRET = 'integration-test-secret-32chars!!';
const DELIVERY_ID = 'test-delivery-integration-001';

async function seedOrg() {
  const { rows } = await testPool.query<{ id: string; webhook_secret: string }>(
    `INSERT INTO organizations (github_id, login, webhook_secret)
     VALUES (99999, 'test-org', $1)
     ON CONFLICT (github_id) DO UPDATE SET webhook_secret = $1
     RETURNING id, webhook_secret`,
    [TEST_SECRET],
  );
  return rows[0]!;
}

const PAYLOAD = JSON.stringify({
  action: 'opened',
  number: 42,
  pull_request: {
    id: 900001,
    number: 42,
    title: 'Test PR',
    body: null,
    state: 'open',
    draft: false,
    head: { sha: 'abc123def456abc123def456abc123def456abc1', ref: 'feat/test' },
    base: { ref: 'main' },
    additions: 10,
    deletions: 5,
    changed_files: 2,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    merged_at: null,
    closed_at: null,
    user: { id: 5001, login: 'testuser', avatar_url: 'https://avatars.githubusercontent.com/u/5001' },
  },
  repository: { id: 800001, name: 'test-repo', full_name: 'test-org/test-repo', default_branch: 'main' },
  organization: { id: 99999, login: 'test-org' },
  sender: { id: 5001, login: 'testuser' },
});

function sign(body: string, secret: string): string {
  return `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;
}

describe('POST /webhooks/github', () => {
  const app = createApp();

  beforeAll(async () => {
    await seedOrg();
  });

  it('returns 400 when X-Hub-Signature-256 header is missing', async () => {
    const res = await request(app)
      .post('/webhooks/github')
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'pull_request')
      .set('X-GitHub-Delivery', DELIVERY_ID)
      .send(PAYLOAD);

    expect(res.status).toBe(401);
  });

  it('returns 401 for an invalid signature', async () => {
    const res = await request(app)
      .post('/webhooks/github')
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'pull_request')
      .set('X-GitHub-Delivery', DELIVERY_ID)
      .set('X-Hub-Signature-256', 'sha256=badhashbadhashbadhashbadhashbadhashbadhashbadhashbadhashbadhash')
      .send(PAYLOAD);

    expect(res.status).toBe(401);
  });

  it('returns 200 and stores event for a valid signed webhook', async () => {
    const validSig = sign(PAYLOAD, TEST_SECRET);
    const deliveryId = `delivery-valid-${Date.now()}`;

    const res = await request(app)
      .post('/webhooks/github')
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'pull_request')
      .set('X-GitHub-Delivery', deliveryId)
      .set('X-Hub-Signature-256', validSig)
      .send(PAYLOAD);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ data: { accepted: true, deduplicated: false } });

    const { rows } = await testPool.query<pg.QueryResultRow>(
      'SELECT * FROM webhook_events WHERE delivery_id = $1',
      [deliveryId],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]!['event_type']).toBe('pull_request');
  });

  it('returns 200 idempotently for a duplicate delivery ID', async () => {
    const validSig = sign(PAYLOAD, TEST_SECRET);
    const deliveryId = `delivery-dedup-${Date.now()}`;

    await request(app)
      .post('/webhooks/github')
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'pull_request')
      .set('X-GitHub-Delivery', deliveryId)
      .set('X-Hub-Signature-256', validSig)
      .send(PAYLOAD);

    const res2 = await request(app)
      .post('/webhooks/github')
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'pull_request')
      .set('X-GitHub-Delivery', deliveryId)
      .set('X-Hub-Signature-256', validSig)
      .send(PAYLOAD);

    expect(res2.status).toBe(200);
    expect(res2.body).toMatchObject({ data: { accepted: true, deduplicated: true } });

    const { rows } = await testPool.query<pg.QueryResultRow>(
      'SELECT COUNT(*) FROM webhook_events WHERE delivery_id = $1',
      [deliveryId],
    );
    expect(Number(rows[0]!['count'])).toBe(1);
  });
});
