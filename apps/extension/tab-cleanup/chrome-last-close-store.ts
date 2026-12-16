import type { LastCloseStore } from './last-close';

const STORAGE_KEY = 'lastClose';

/**
 * Keeps the last close in `chrome.storage.session`. It outlives the popup but not the browser,
 * because tab and window ids mean nothing after a restart.
 */
export const chromeLastCloseStore: LastCloseStore = {
  async get() {
    const stored: Record<string, unknown> = await browser.storage.session.get(STORAGE_KEY);
    return stored[STORAGE_KEY];
  },
  async set(tabs) {
    await browser.storage.session.set({ [STORAGE_KEY]: tabs });
  },
};
