import { describe, expect, it } from 'vitest';
import { scoreGroupSuggestions } from './evals';

describe('scoreGroupSuggestions', () => {
  it('counts an expectation matched when a group contains those tabs', () => {
    const score = scoreGroupSuggestions(
      [{ name: 'Repo', tabIds: [1, 2, 3], reason: 'All of them' }],
      [{ tabIds: [1, 2] }, { tabIds: [4] }],
    );
    expect(score).toEqual({
      matched: 1,
      total: 2,
      misses: ['missing a group that contains tabs 4'],
    });
  });
});
