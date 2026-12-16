import type { AgeThresholdStore } from './age-threshold';

const STORAGE_KEY = 'staleAfterHours';

/** Keeps the age threshold in `chrome.storage.local`, which survives restarts. */
export const chromeAgeThresholdStore: AgeThresholdStore = {
  async get() {
    const stored: Record<string, unknown> = await browser.storage.local.get(STORAGE_KEY);
    return stored[STORAGE_KEY];
  },
  async set(hours) {
    await browser.storage.local.set({ [STORAGE_KEY]: hours });
  },
};
