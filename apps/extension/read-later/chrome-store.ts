import type { ReadLaterStore } from './read-later-list';

const STORAGE_KEY = 'readLater';

/** Keeps the read-later list in `chrome.storage.local`, which survives restarts. */
export const chromeStore: ReadLaterStore = {
  async get() {
    const stored: Record<string, unknown> = await browser.storage.local.get(STORAGE_KEY);
    return stored[STORAGE_KEY];
  },
  async set(items) {
    await browser.storage.local.set({ [STORAGE_KEY]: items });
  },
};
