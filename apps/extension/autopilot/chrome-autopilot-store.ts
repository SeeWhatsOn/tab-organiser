import { chromeSavedValue } from '../tab-budget/chrome-saved-value';
import { createActivityLog } from './activity-log';
import { createAutopilotState } from './autopilot-state';

/** The key in `chrome.storage.local` for the on, off and pause state, for noticing changes. */
export const AUTOPILOT_KEY = 'autopilot';
const LOG_KEY = 'autopilotLog';

/** Whether Autopilot is on or paused, kept in `chrome.storage.local`. */
export const autopilotState = createAutopilotState(lockedStore(AUTOPILOT_KEY));

/** The activity log, kept in `chrome.storage.local`. It never leaves this computer. */
export const activityLog = createActivityLog(lockedStore(LOG_KEY));

/** Calls back when the state or the log changes, from any page or the service worker. */
export function onAutopilotChange(callback: () => void): () => void {
  function listener(changes: Record<string, unknown>) {
    if (AUTOPILOT_KEY in changes || LOG_KEY in changes) callback();
  }
  browser.storage.local.onChanged.addListener(listener);
  return () => browser.storage.local.onChanged.removeListener(listener);
}

function lockedStore(key: string) {
  return {
    ...chromeSavedValue('local', key),
    // Web Locks are shared by all the extension's pages and its service worker.
    inTurn: async <T>(change: () => Promise<T>): Promise<T> =>
      await navigator.locks.request(key, change),
  };
}
