/** One value that outlives the service worker. Reads are `unknown` because it can be damaged. */
export type SavedValue<T = unknown> = {
  get(): Promise<unknown>;
  set(value: T): Promise<void>;
};

/** A saved value that several pages and the service worker can change safely. */
export type SharedValue<T = unknown> = SavedValue<T> & {
  /** Runs changes one at a time, including changes from other pages and the service worker. */
  inTurn<R>(change: () => Promise<R>): Promise<R>;
};
