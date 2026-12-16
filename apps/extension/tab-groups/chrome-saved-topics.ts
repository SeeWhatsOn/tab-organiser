import { chromeSavedValue } from '../tab-budget/chrome-saved-value';
import { createSavedTopics } from './saved-topics';

/** The key in `chrome.storage.local`, for noticing changes. */
export const TOPICS_KEY = 'tabTopics';

/** The topics found so far. They stay on this computer until the user clears them. */
export const savedTopics = createSavedTopics({
  ...chromeSavedValue('local', TOPICS_KEY),
  // Web Locks are shared by all the extension's pages and its service worker.
  inTurn: async (change) => await navigator.locks.request(TOPICS_KEY, change),
});
