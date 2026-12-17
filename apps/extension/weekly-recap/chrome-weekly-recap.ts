import { errorMessage } from '../messages/error-message';
import { chromeSharedValue } from '../saved-values/chrome-saved-value';
import { createClosingTabs } from './closing-tabs';
import { createWeeklyRecap } from './weekly-recap';

/** The weekly counts, kept in `chrome.storage.local`. They never leave this computer. */
export const weeklyRecap = createWeeklyRecap(chromeSharedValue('local', 'weeklyRecap'));

/** Tabs being parked right now, kept until Chrome closes. Tab ids mean nothing after that. */
export const closingTabs = createClosingTabs(
  chromeSharedValue('session', 'closingTabs'),
  (closed) => weeklyRecap.recordParked(closed, Date.now()),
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
