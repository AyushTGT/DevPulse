import { ValidationError } from './errors.js';

export interface PaginationParams {
  limit: number;
  offset: number;
}

export interface PaginatedResult<T> {
  data: T[];
  meta: {
    total: number;
    limit: number;
    offset: number;
  };
}

export function parsePagination(query: Record<string, unknown>): PaginationParams {
  const limit = Math.min(Number(query['limit'] ?? 20), 100);
  const offset = Number(query['offset'] ?? 0);

  if (!Number.isInteger(limit) || limit < 1) {
    throw new ValidationError('limit must be a positive integer (max 100)');
  }
  if (!Number.isInteger(offset) || offset < 0) {
    throw new ValidationError('offset must be a non-negative integer');
  }

  return { limit, offset };
}
