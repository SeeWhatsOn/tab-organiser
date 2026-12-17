import type { ProviderStore } from './provider-choice';

/** The key in `chrome.storage.local`, for noticing changes. */
export const PROVIDER_KEY = 'aiProvider';

/** Keeps the provider choice in `chrome.storage.local`, which survives restarts. */
export const chromeProviderStore: ProviderStore = {
  async get() {
    const stored: Record<string, unknown> = await browser.storage.local.get(PROVIDER_KEY);
    return stored[PROVIDER_KEY];
  },
  async set(settings) {
    await browser.storage.local.set({ [PROVIDER_KEY]: settings });
  },
};
