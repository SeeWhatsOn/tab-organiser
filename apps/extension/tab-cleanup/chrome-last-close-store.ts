import type { SharedValue } from '../saved-values/saved-value';
import { chromeSharedValue } from '../saved-values/chrome-saved-value';

/**
 * Keeps the last close in `chrome.storage.session`. It outlives the popup but not the browser,
 * because tab and window ids mean nothing after a restart.
 */
export const chromeLastCloseStore: SharedValue = chromeSharedValue('session', 'lastClose');
