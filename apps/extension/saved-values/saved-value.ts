/** One value that outlives the service worker. Reads are `unknown` because it can be damaged. */
export type SavedValue = {
  get(): Promise<unknown>;
  set(value: unknown): Promise<void>;
};

/** A saved value that several pages and the service worker can change safely. */
export type SharedValue = SavedValue & {
  /** Runs changes one at a time, including changes from other pages and the service worker. */
  inTurn<T>(change: () => Promise<T>): Promise<T>;
};
