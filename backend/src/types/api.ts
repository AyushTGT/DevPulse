import { z } from 'zod';
import { ValidationError } from '../utils/errors.js';

export const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const windowSchema = z.object({
  window: z.enum(['1d', '7d', '30d', '90d']).default('7d'),
});

export const prListSchema = paginationSchema.merge(
  z.object({
    state: z.enum(['draft', 'open', 'in_review', 'approved', 'merged', 'closed']).optional(),
    authorId: z.string().uuid().optional(),
  }),
);

export type PaginationQuery = z.infer<typeof paginationSchema>;
export type WindowQuery = z.infer<typeof windowSchema>;
export type PRListQuery = z.infer<typeof prListSchema>;

export function parseQuery<T>(schema: z.ZodType<T>, query: unknown): T {
  const result = schema.safeParse(query);
  if (!result.success) {
    const msg = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', ');
    throw new ValidationError(`Invalid query parameters: ${msg}`);
  }
  return result.data;
}
