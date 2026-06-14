import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../../src/app.js';
import { testPool } from '../setup.js';
import { config } from '../../src/config/index.js';

const app = createApp();

async function seedFixtures() {
  const { rows: orgRows } = await testPool.query<{ id: string }>(
    `INSERT INTO organizations (github_id, login, webhook_secret)
     VALUES (88888, 'pr-test-org', 'secret')
     ON CONFLICT (github_id) DO UPDATE SET login = 'pr-test-org'
     RETURNING id`,
  );
  const orgId = orgRows[0]!.id;

  const { rows: repoRows } = await testPool.query<{ id: string }>(
    `INSERT INTO repositories (org_id, github_id, name, full_name, default_branch)
     VALUES ($1, 888001, 'pr-test-repo', 'pr-test-org/pr-test-repo', 'main')
     ON CONFLICT (github_id) DO UPDATE SET name = 'pr-test-repo'
     RETURNING id`,
    [orgId],
  );
  const repoId = repoRows[0]!.id;

  const { rows: devRows } = await testPool.query<{ id: string }>(
    `INSERT INTO developers (github_id, login)
     VALUES (4001, 'pr-author')
     ON CONFLICT (github_id) DO UPDATE SET login = 'pr-author'
     RETURNING id`,
  );
  const authorId = devRows[0]!.id;

  await testPool.query(
    `INSERT INTO pull_requests
       (repo_id, author_id, github_id, number, title, state, head_sha, base_branch, head_branch, github_created_at, github_updated_at)
     VALUES
       ($1, $2, 701, 1, 'Open PR', 'open',   'sha1111', 'main', 'feat/one',   NOW(), NOW()),
       ($1, $2, 702, 2, 'Merged PR', 'merged', 'sha2222', 'main', 'feat/two', NOW(), NOW()),
       ($1, $2, 703, 3, 'Draft PR', 'draft',  'sha3333', 'main', 'feat/three', NOW(), NOW())
     ON CONFLICT (repo_id, number) DO NOTHING`,
    [repoId, authorId],
  );

  return { repoId };
}

let repoId: string;
let token: string;

beforeAll(async () => {
  const { repoId: rid } = await seedFixtures();
  repoId = rid;
  token = jwt.sign({ sub: 'user-001', role: 'admin' }, config.JWT_SECRET, { expiresIn: '1h' });
});

describe('GET /api/v1/repos/:repoId/prs', () => {
  it('returns 401 for unauthenticated requests', async () => {
    const res = await request(app).get(`/api/v1/repos/${repoId}/prs`);
    expect(res.status).toBe(401);
  });

  it('returns paginated PR list', async () => {
    const res = await request(app)
      .get(`/api/v1/repos/${repoId}/prs?limit=10&offset=0`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toBeInstanceOf(Array);
    expect(res.body.data.length).toBeGreaterThanOrEqual(3);
    expect(res.body.meta).toMatchObject({ limit: 10, offset: 0 });
  });

  it('filters by state=open', async () => {
    const res = await request(app)
      .get(`/api/v1/repos/${repoId}/prs?state=open`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.every((pr: { state: string }) => pr.state === 'open')).toBe(true);
  });

  it('filters by state=merged', async () => {
    const res = await request(app)
      .get(`/api/v1/repos/${repoId}/prs?state=merged`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.every((pr: { state: string }) => pr.state === 'merged')).toBe(true);
  });

  it('respects limit parameter', async () => {
    const res = await request(app)
      .get(`/api/v1/repos/${repoId}/prs?limit=1&offset=0`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta.limit).toBe(1);
  });

  it('returns error envelope on 401', async () => {
    const res = await request(app).get(`/api/v1/repos/${repoId}/prs`);
    expect(res.body).toHaveProperty('error');
    expect(res.body.error).toHaveProperty('code');
    expect(res.body.error).toHaveProperty('message');
  });
});
