import type { Pool } from 'pg';
import type { CheckRunEvent } from '../../types/github.js';
import { logger } from '../../observability/logger.js';

export async function processCheckRunEvent(
  payload: CheckRunEvent,
  _pool: Pool,
): Promise<void> {
  logger.debug(
    {
      checkName: payload.check_run.name,
      status: payload.check_run.status,
      conclusion: payload.check_run.conclusion,
      repo: payload.repository.full_name,
    },
    'Check run event processed',
  );
}
