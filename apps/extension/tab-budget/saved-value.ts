/** One value that outlives the service worker. Reads are `unknown` because it can be damaged. */
export type SavedValue = {
  get(): Promise<unknown>;
  set(value: unknown): Promise<void>;
};
