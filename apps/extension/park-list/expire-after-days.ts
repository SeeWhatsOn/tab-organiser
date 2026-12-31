import type { SavedValue } from '../saved-values/saved-value';

/** How many days a parked tab is kept, or "never" if it is never deleted. */
export type ParkExpiry = number | 'never';

/** Used until the user picks a time, so a parked link is never lost unless they chose that. */
const DEFAULT_EXPIRY = 'never';
const MAX_DAYS = 3650;

/** The saved time, in whole days, that a parked tab is kept. It can be never deleted. */
export type ExpireAfterDays = {
  /** Fails if the saved time is damaged. Guessing it could delete tabs the user wants to keep. */
  load(): Promise<ParkExpiry>;
  save(expiry: ParkExpiry): Promise<void>;
};

/** Creates the saved time on top of a store. */
export function createExpireAfterDays(store: SavedValue<ParkExpiry>): ExpireAfterDays {
  return {
    load: async () => parseExpiry(await store.get()),
    save: (expiry) => store.set(expiry),
  };
}

function parseExpiry(stored: unknown): ParkExpiry {
  if (stored === undefined) return DEFAULT_EXPIRY;
  if (stored === 'never') return stored;
  const isValid = typeof stored === 'number' && Number.isInteger(stored);
  if (isValid && stored >= 1 && stored <= MAX_DAYS) return stored;
  throw new Error(
    'The saved time to keep parked tabs is damaged, so none are deleted. Open Settings and choose it again.',
  );
}
