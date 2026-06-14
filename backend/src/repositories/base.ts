import type pg from 'pg';
import type { Pool, QueryConfig, QueryResult } from 'pg';
import { dbQueryDuration } from '../observability/metrics.js';
import { logger } from '../observability/logger.js';

export abstract class BaseRepository {
  constructor(protected readonly pool: Pool) {}

  protected async query<T extends pg.QueryResultRow>(
    queryConfig: QueryConfig,
    context: string,
  ): Promise<QueryResult<T>> {
    const end = dbQueryDuration.startTimer({ query: context });
    try {
      const result = await this.pool.query<T>(queryConfig);
      end({ status: 'success' });
      return result;
    } catch (err) {
      end({ status: 'error' });
      logger.error({ err, query: context }, 'Database query failed');
      throw err;
    }
  }
}
