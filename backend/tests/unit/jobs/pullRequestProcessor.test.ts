import { describe, it, expect } from 'vitest';
import { isValidTransition } from '../../../src/jobs/processors/pullRequestProcessor.js';
import type { PRState } from '../../../src/types/domain.js';

describe('isValidTransition', () => {
  const valid: Array<[PRState, PRState]> = [
    ['draft', 'open'],
    ['draft', 'closed'],
    ['open', 'in_review'],
    ['open', 'closed'],
    ['open', 'draft'],
    ['in_review', 'approved'],
    ['in_review', 'open'],
    ['in_review', 'closed'],
    ['approved', 'merged'],
    ['approved', 'open'],
    ['approved', 'closed'],
    ['closed', 'open'],
  ];

  const invalid: Array<[PRState, PRState]> = [
    ['merged', 'open'],
    ['merged', 'closed'],
    ['merged', 'approved'],
    ['draft', 'in_review'],
    ['draft', 'merged'],
    ['open', 'merged'],
    ['open', 'approved'],
    ['closed', 'merged'],
    ['closed', 'draft'],
    ['closed', 'in_review'],
    ['closed', 'approved'],
  ];

  it.each(valid)('%s → %s is valid', (from, to) => {
    expect(isValidTransition(from, to)).toBe(true);
  });

  it.each(invalid)('%s → %s is invalid', (from, to) => {
    expect(isValidTransition(from, to)).toBe(false);
  });

  it('same-state self-transition is invalid', () => {
    const states: PRState[] = ['draft', 'open', 'in_review', 'approved', 'merged', 'closed'];
    for (const state of states) {
      expect(isValidTransition(state, state)).toBe(false);
    }
  });
});
