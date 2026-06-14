import pg from 'pg';
import { beforeAll, afterEach, afterAll } from 'vitest';

const TEST_DATABASE_URL =
  process.env['DATABASE_URL'] ?? 'postgresql://devpulse:devpulse_dev@localhost:5432/devpulse_test';

export const testPool = new pg.Pool({
  connectionString: TEST_DATABASE_URL,
  connectionTimeoutMillis: 3000,
});

let dbAvailable = false;

beforeAll(async () => {
  try {
    await testPool.query('SELECT 1');
    dbAvailable = true;
  } catch {
    // DB not reachable — integration tests will be skipped/fail individually
  }
});

afterEach(async () => {
  if (!dbAvailable) return;
  await testPool.query(`
    TRUNCATE
      notification_log,
      notification_rules,
      deployments,
      pr_reviews,
      commits,
      pull_requests,
      developers,
      repositories,
      organizations,
      webhook_events
    RESTART IDENTITY CASCADE
  `);
});

afterAll(async () => {
  await testPool.end();
});
