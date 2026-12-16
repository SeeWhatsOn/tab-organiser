import type { SavedValue } from './saved-value';

/** A saved value kept in memory, for tests. */
export function fakeSavedValue(initial?: unknown): SavedValue {
  let value = initial;
  return {
    get: async () => value,
    set: async (next) => {
      value = next;
    },
  };
}
