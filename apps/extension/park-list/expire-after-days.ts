/** Used when nothing valid is saved. */
const DEFAULT_DAYS = 30;
const MAX_DAYS = 3650;

/** Where the time is kept. Reads are `unknown` because stored data can be old or damaged. */
export type ExpireAfterDaysStore = {
  get(): Promise<unknown>;
  set(days: number): Promise<void>;
};

/** The saved time, in whole days, that a parked tab is kept. */
export type ExpireAfterDays = {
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
  if (typeof stored !== 'number' || !Number.isInteger(stored)) return DEFAULT_DAYS;
  return stored >= 1 && stored <= MAX_DAYS ? stored : DEFAULT_DAYS;
}
