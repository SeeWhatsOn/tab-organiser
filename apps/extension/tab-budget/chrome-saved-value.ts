import type { SavedValue, SharedValue } from './saved-value';

/**
 * Keeps a value in Chrome's storage. `local` survives restarts. `session` stays in memory and is
 * cleared when the browser closes, so use it for tab ids and page addresses.
 */
export function chromeSavedValue(area: 'local' | 'session', key: string): SavedValue {
  return {
    async get() {
      const stored: Record<string, unknown> = await browser.storage[area].get(key);
      return stored[key];
    },
    async set(value) {
      await browser.storage[area].set({ [key]: value });
    },
  };
}

/** The same, for a value that several pages and the service worker change. */
export function chromeSharedValue(area: 'local' | 'session', key: string): SharedValue {
  return {
    ...chromeSavedValue(area, key),
    // Web Locks are shared by all the extension's pages and its service worker.
    inTurn: async <T>(change: () => Promise<T>): Promise<T> =>
      await navigator.locks.request(key, change),
  };
}
