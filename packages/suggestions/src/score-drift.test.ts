import { describe, expect, it } from 'vitest';
import { scoreDrift } from './evals';

// The drift starts at tab 4, and an offer is still useful up to tab 7.
const expected = { startsAt: 4, offerBy: 7 };

describe('scoreDrift', () => {
  it.each([4, 7])('gives full marks for one offer while it is useful, at tab %i', (at) => {
    expect(scoreDrift([at], expected)).toEqual({ score: 1, misses: [] });
  });

  it.each([
    ['no offer', [], 'Made no offer. The drift starts at tab 4'],
    ['an offer before the drift', [3], 'Offered too early, at tab 3'],
    ['an offer too late to help', [8], 'Offered too late, at tab 8'],
    ['a repeated offer', [4, 6], 'Offered 2 times for one drift, at tabs 4, 6'],
    [
      'an offer at every tab',
      [1, 2, 3, 4, 5],
      'Offered 5 times for one drift, at tabs 1, 2, 3, 4, 5',
    ],
  ])('gives no marks for %s', (_, offeredAt, miss) => {
    expect(scoreDrift(offeredAt, expected)).toEqual({ score: 0, misses: [miss] });
  });
});
