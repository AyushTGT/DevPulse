import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../../src/app.js';
import { testPool } from '../setup.js';
import { config } from '../../src/config/index.js';

const app = createApp();

async function seedActivityFixtures() {
  const { rows: orgRows } = await testPool.query<{ id: string }>(
    `INSERT INTO organizations (github_id, login, webhook_secret)
     VALUES (77777, 'activity-org', 'secret')
     ON CONFLICT (github_id) DO UPDATE SET login = 'activity-org'
     RETURNING id`,
  );
  const orgId = orgRows[0]!.id;

  const { rows: repoRows } = await testPool.query<{ id: string }>(
    `INSERT INTO repositories (org_id, github_id, name, full_name, default_branch)
     VALUES ($1, 777001, 'activity-repo', 'activity-org/activity-repo', 'main')
     ON CONFLICT (github_id) DO UPDATE SET name = 'activity-repo'
     RETURNING id`,
    [orgId],
  );
  const repoId = repoRows[0]!.id;

  const { rows: devRows } = await testPool.query<{ id: string }>(
    `INSERT INTO developers (github_id, login)
     VALUES (3001, 'activity-dev-1'), (3002, 'activity-dev-2')
     ON CONFLICT (github_id) DO UPDATE SET login = EXCLUDED.login
     RETURNING id`,
  );
  const dev1Id = devRows[0]!.id;
  const dev2Id = devRows[1]!.id;

  await testPool.query(
    `INSERT INTO commits (repo_id, author_id, sha, message, committed_at)
     VALUES
       ($1, $2, 'sha-act-001', 'feat: thing 1', NOW() - interval '2 days'),
       ($1, $2, 'sha-act-002', 'feat: thing 2', NOW() - interval '1 day'),
       ($1, $3, 'sha-act-003', 'fix: bug 1',   NOW() - interval '3 hours')
     ON CONFLICT (repo_id, sha) DO NOTHING`,
    [repoId, dev1Id, dev2Id],
  );

  await testPool.query(
    `INSERT INTO pull_requests
       (repo_id, author_id, github_id, number, title, state, head_sha, base_branch, head_branch, github_created_at, github_updated_at, merged_at)
     VALUES
       ($1, $2, 601, 10, 'PR 10', 'merged', 'sha-pr-10', 'main', 'feat/10', NOW() - interval '5 days', NOW() - interval '1 day', NOW() - interval '1 day'),
       ($1, $3, 602, 11, 'PR 11', 'open',   'sha-pr-11', 'main', 'feat/11', NOW() - interval '2 days', NOW(),                     NULL)
     ON CONFLICT (repo_id, number) DO NOTHING`,
    [repoId, dev1Id, dev2Id],
  );

  return { repoId, dev1Id };
}

let repoId: string;
let dev1Id: string;
let token: string;

beforeAll(async () => {
  const ids = await seedActivityFixtures();
  repoId = ids.repoId;
  dev1Id = ids.dev1Id;
  token = jwt.sign({ sub: 'user-001', role: 'admin' }, config.JWT_SECRET, { expiresIn: '1h' });
});

describe('GET /api/v1/repos/:repoId/activity', () => {
  it('returns 401 without auth', async () => {
    const res = await request(app).get(`/api/v1/repos/${repoId}/activity`);
    expect(res.status).toBe(401);
  });

  it('returns activity for 7d window with correct shape', async () => {
    const res = await request(app)
      .get(`/api/v1/repos/${repoId}/activity?window=7d`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      totalCommits: expect.any(Number),
      totalPRsOpened: expect.any(Number),
      totalPRsMerged: expect.any(Number),
      activeDevelopers: expect.any(Number),
    });
  });

  it('counts commits correctly within window', async () => {
    const res = await request(app)
      .get(`/api/v1/repos/${repoId}/activity?window=7d`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.totalCommits).toBeGreaterThanOrEqual(3);
  });

  it('returns topContributors array', async () => {
    const res = await request(app)
      .get(`/api/v1/repos/${repoId}/activity?window=7d`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.body.data.topContributors).toBeInstanceOf(Array);
  });
});

describe('GET /api/v1/developers/:developerId/stats', () => {
  it('returns 401 without auth', async () => {
    const res = await request(app).get(`/api/v1/developers/${dev1Id}/stats`);
    expect(res.status).toBe(401);
  });

  it('returns developer stats with correct shape', async () => {
    const res = await request(app)
      .get(`/api/v1/developers/${dev1Id}/stats?window=30d`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      commitsAuthored: expect.any(Number),
      prsOpened: expect.any(Number),
    });
  });
});
