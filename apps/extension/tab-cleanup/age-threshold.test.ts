import { describe, expect, it } from 'vitest';
import type { SavedValue } from '../saved-values/saved-value';
import { createAgeThreshold } from './age-threshold';

const SEVEN_DAYS_IN_HOURS = 168;

function fakeStore(initial?: unknown): SavedValue {
  let value = initial;
  return {
    get: async () => value,
    set: async (hours) => {
      value = hours;
    },
  };
}

describe('createAgeThreshold', () => {
  it('starts at seven days when nothing is saved', async () => {
    expect(await createAgeThreshold(fakeStore()).load()).toBe(SEVEN_DAYS_IN_HOURS);
  });

  it('keeps a changed threshold after a restart', async () => {
    const store = fakeStore();
    await createAgeThreshold(store).save(72);
    expect(await createAgeThreshold(store).load()).toBe(72);
  });

  it.each([1, 8760])('accepts %s hours, the edge of the allowed range', async (hours) => {
    expect(await createAgeThreshold(fakeStore(hours)).load()).toBe(hours);
  });

  it.each([null, '72', { hours: 72 }, Number.NaN, 1.5, 0, -24, 8761])(
    'goes back to seven days when the saved value is %j',
    async (stored) => {
      expect(await createAgeThreshold(fakeStore(stored)).load()).toBe(SEVEN_DAYS_IN_HOURS);
    },
  );
});
