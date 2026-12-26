import { describe, expect, it } from 'vitest';
import { nextSortAt } from './next-sort-time';

const NOW = Date.UTC(2026, 11, 26, 12);
const MINUTE = 60_000;

describe('nextSortAt', () => {
  it('waits for a quiet minute', () => {
    expect(nextSortAt(NOW, {})).toBe(NOW + MINUTE);
    const changedBefore = { firstChangeAt: NOW - 3 * MINUTE };
    expect(nextSortAt(NOW, changedBefore)).toBe(NOW + MINUTE);
  });

  it('sorts every five minutes at most', () => {
    expect(nextSortAt(NOW, { lastSortAt: NOW - MINUTE })).toBe(NOW + 4 * MINUTE);
    expect(nextSortAt(NOW, { lastSortAt: NOW - 30 * MINUTE })).toBe(NOW + MINUTE);
  });

  it('stops waiting for quiet after ten minutes of changes', () => {
    expect(nextSortAt(NOW, { firstChangeAt: NOW - 9.5 * MINUTE })).toBe(NOW + 0.5 * MINUTE);
    expect(nextSortAt(NOW, { firstChangeAt: NOW - 20 * MINUTE })).toBe(NOW);
  });

  it('ignores times in the future, from a changed clock', () => {
    const later = NOW + 60 * MINUTE;
    expect(nextSortAt(NOW, { firstChangeAt: later, lastSortAt: later })).toBe(NOW + MINUTE);
  });
});
