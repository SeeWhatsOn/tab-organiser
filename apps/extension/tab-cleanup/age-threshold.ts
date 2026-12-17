/** Used when nothing valid is saved: seven days, the same as `suggestTabs` uses by default. */
export const DEFAULT_STALE_AFTER_HOURS = 7 * 24;

const MIN_HOURS = 1;
const MAX_HOURS = 365 * 24;
const HOUR_MS = 60 * 60_000;

/** Where the threshold is kept. Reads are `unknown` because stored data can be old or damaged. */
export type AgeThresholdStore = {
  get(): Promise<unknown>;
  set(hours: number): Promise<void>;
};

/** The saved age, in whole hours, at which an unused tab counts as stale. */
export type AgeThreshold = {
  load(): Promise<number>;
  save(hours: number): Promise<void>;
};

/** Creates the age threshold on top of a store. */
export function createAgeThreshold(store: AgeThresholdStore): AgeThreshold {
  return {
    load: async () => parseHours(await store.get()),
    save: (hours) => store.set(hours),
  };
}

/** Converts the saved hours to the milliseconds `suggestTabs` takes. */
export function hoursToMs(hours: number): number {
  return hours * HOUR_MS;
}

function parseHours(stored: unknown): number {
  if (typeof stored !== 'number' || !Number.isInteger(stored)) return DEFAULT_STALE_AFTER_HOURS;
  return stored >= MIN_HOURS && stored <= MAX_HOURS ? stored : DEFAULT_STALE_AFTER_HOURS;
}
