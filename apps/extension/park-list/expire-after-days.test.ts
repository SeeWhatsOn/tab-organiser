import { describe, expect, it } from 'vitest';
import { createExpireAfterDays, type ExpireAfterDaysStore } from './expire-after-days';

function fakeStore(initial?: unknown): ExpireAfterDaysStore {
  let value = initial;
  return {
    get: async () => value,
    set: async (days) => {
      value = days;
    },
  };
}

describe('createExpireAfterDays', () => {
  it('is 30 days when nothing is saved', async () => {
    expect(await createExpireAfterDays(fakeStore()).load()).toBe(30);
  });

  it('keeps a changed time after a restart', async () => {
    const store = fakeStore();
    await createExpireAfterDays(store).save(90);
    expect(await createExpireAfterDays(store).load()).toBe(90);
  });

  it.each([null, '7', 0, -1, 1.5, Number.NaN, 3651])(
    'uses 30 days when the saved value is %j',
    async (stored) => {
      expect(await createExpireAfterDays(fakeStore(stored)).load()).toBe(30);
    },
  );
});
