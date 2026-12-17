import { chromeSharedValue } from '../saved-values/chrome-saved-value';
import type { LastCloseStore } from './last-close';

/**
 * Keeps the last close in `chrome.storage.session`. It outlives the popup but not the browser,
 * because tab and window ids mean nothing after a restart.
 */
export const chromeLastCloseStore: LastCloseStore = chromeSharedValue('session', 'lastClose');
