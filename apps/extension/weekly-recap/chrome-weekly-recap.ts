import { errorMessage } from '../read-later/error-message';
import { chromeSavedValue } from '../tab-budget/chrome-saved-value';
import { createClosingTabs } from './closing-tabs';
import { createWeeklyRecap, type SharedValue } from './weekly-recap';

/** The weekly counts, kept in `chrome.storage.local`. They never leave this computer. */
export const weeklyRecap = createWeeklyRecap(sharedValue('local', 'weeklyRecap'));

/** Tabs being parked right now, kept until Chrome closes. Tab ids mean nothing after that. */
export const closingTabs = createClosingTabs(sharedValue('session', 'closingTabs'), (closed) =>
  weeklyRecap.recordParked(closed, Date.now()),
);

/** Waits for counting to finish. Never fails, because counting must not stop a park or restore. */
export async function countQuietly(counting: Promise<void>): Promise<void> {
  try {
    await counting;
  } catch (e: unknown) {
    console.error(`Weekly recap: ${errorMessage(e)}`);
  }
}

/** Counts tabs that were put to sleep. Call it with how many really were. Never fails. */
export function countSleptTabs(count: number): Promise<void> {
  return countQuietly(weeklyRecap.recordSlept(count, Date.now()));
}

function sharedValue(area: 'local' | 'session', key: string): SharedValue {
  return {
    ...chromeSavedValue(area, key),
    // Web Locks are shared by all the extension's pages and its service worker.
    inTurn: async <T>(change: () => Promise<T>): Promise<T> =>
      await navigator.locks.request(key, change),
  };
}
