import { describe, expect, it } from 'vitest';
import type { ParkResult } from '../park-list/park-tabs';
import { describeShortfall } from './park-shortfall';

function result(
  counts: Partial<ParkResult['counts']>,
  extra: Partial<ParkResult> = {},
): ParkResult {
  return {
    counts: { parked: 0, protected: 0, waiting: 0, unsupported: 0, failed: 0, ...counts },
    parkedUrls: [],
    ...extra,
  };
}

describe('describeShortfall', () => {
  it('says nothing when every offered tab was parked', () => {
    expect(describeShortfall(3, result({ parked: 3 }))).toBeUndefined();
  });

  it('says how many were parked when some had to stay open', () => {
    expect(describeShortfall(3, result({ parked: 1, protected: 1 }))).toBe(
      'Parked 1 of 3. The rest changed, or no longer needed parking.',
    );
  });

  it('says when nothing was parked', () => {
    expect(describeShortfall(1, result({}))).toBe(
      'Parked 0 of 1. The rest changed, or no longer needed parking.',
    );
  });

  it('mentions tabs waiting for an answer', () => {
    expect(describeShortfall(2, result({ parked: 1, waiting: 1 }))).toBe(
      'Parked 1 of 2. 1 may be asking if you want to leave.',
    );
  });

  it('passes on why pages were not copied to bookmarks', () => {
    expect(describeShortfall(2, result({ parked: 2 }, { backUpError: 'No access' }))).toBe(
      'Parked 2 of 2. Not copied to bookmarks: No access',
    );
  });
});
