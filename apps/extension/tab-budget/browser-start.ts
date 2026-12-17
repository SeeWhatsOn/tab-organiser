import type { SavedValue } from '../saved-values/saved-value';

/** How long Chrome gets to reopen the tabs from last time. */
const STARTING_MS = 60_000;

/** Knows whether the browser is still starting, when new tabs are restored and not opened by the user. */
export type BrowserStart = { isStarting(now: number): Promise<boolean> };

/** Creates it on top of a value that Chrome clears when the browser closes. */
export function createBrowserStart(startedAt: SavedValue): BrowserStart {
  return {
    async isStarting(now) {
      const saved = await startedAt.get();
      if (typeof saved === 'number') return now - saved < STARTING_MS;
      await startedAt.set(now);
      return true;
    },
  };
}
