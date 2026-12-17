/** Used until the user picks a time. */
const DEFAULT_DAYS = 30;
const MAX_DAYS = 3650;

/** Where the time is kept. Reads are `unknown` because stored data can be old or damaged. */
export type ExpireAfterDaysStore = {
  get(): Promise<unknown>;
  set(days: number): Promise<void>;
};

/** The saved time, in whole days, that a parked tab is kept. */
export type ExpireAfterDays = {
  /** Fails if the saved time is damaged. Guessing it could delete tabs the user wants to keep. */
  load(): Promise<number>;
  save(days: number): Promise<void>;
};

/** Creates the saved time on top of a store. */
export function createExpireAfterDays(store: ExpireAfterDaysStore): ExpireAfterDays {
  return {
    load: async () => parseDays(await store.get()),
    save: (days) => store.set(days),
  };
}

function parseDays(stored: unknown): number {
  if (stored === undefined) return DEFAULT_DAYS;
  const isValid = typeof stored === 'number' && Number.isInteger(stored);
  if (isValid && stored >= 1 && stored <= MAX_DAYS) return stored;
  throw new Error(
    'The saved time to keep parked tabs is damaged, so none are deleted. Open Settings and choose it again.',
  );
}
