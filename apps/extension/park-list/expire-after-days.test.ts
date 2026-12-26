import { describe, expect, it } from 'vitest';
import type { SavedValue } from '../saved-values/saved-value';
import { createExpireAfterDays } from './expire-after-days';

function fakeStore(initial?: unknown): SavedValue {
  let value = initial;
  return {
    get: async () => value,
    set: async (days) => {
      value = days;
    },
  };
}

describe('createExpireAfterDays', () => {
  it('can be repaired by choosing a time again', async () => {
    const store = fakeStore('7');
    await createExpireAfterDays(store).save(90);
    expect(await createExpireAfterDays(store).load()).toBe(90);
  });

  it('is 30 days when nothing is saved', async () => {
    expect(await createExpireAfterDays(fakeStore()).load()).toBe(30);
  });

  it('keeps a changed time after a restart', async () => {
    const store = fakeStore();
    await createExpireAfterDays(store).save(90);
    expect(await createExpireAfterDays(store).load()).toBe(90);
  });

  it.each([null, '7', 0, -1, 1.5, Number.NaN, 3651])(
    'fails when the saved value is %j, so nothing expires too early',
    async (stored) => {
      await expect(createExpireAfterDays(fakeStore(stored)).load()).rejects.toThrow('damaged');
    },
  );
});
