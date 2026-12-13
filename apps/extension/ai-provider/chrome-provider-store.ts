import type { ProviderStore } from './provider-choice';

const STORAGE_KEY = 'aiProvider';

/** Keeps the provider choice in `chrome.storage.local`, which survives restarts. */
export const chromeProviderStore: ProviderStore = {
  async get() {
    const stored: Record<string, unknown> = await browser.storage.local.get(STORAGE_KEY);
    return stored[STORAGE_KEY];
  },
  async set(settings) {
    await browser.storage.local.set({ [STORAGE_KEY]: settings });
  },
};
