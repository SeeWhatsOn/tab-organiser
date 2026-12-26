const MINUTE_MS = 60_000;
const QUIET_MS = MINUTE_MS;
const MIN_GAP_MS = 5 * MINUTE_MS;
const MAX_WAIT_MS = 10 * MINUTE_MS;

/** When tabs last changed and were last sorted, in milliseconds since the epoch. */
export type SortTimes = {
  /** The first change since the last sort. */
  firstChangeAt?: number;
  lastSortAt?: number;
};

/**
 * When to sort after a change at `now`: once nothing has changed for a minute, but not soon after
 * the last sort, and not held up for ever by tabs that keep changing.
 */
export function nextSortAt(now: number, { firstChangeAt = now, lastSortAt }: SortTimes): number {
  const longestWait = Math.min(firstChangeAt, now) + MAX_WAIT_MS;
  const quiet = Math.min(now + QUIET_MS, longestWait);
  const afterGap = lastSortAt === undefined || lastSortAt > now ? now : lastSortAt + MIN_GAP_MS;
  return Math.max(now, quiet, afterGap);
}
