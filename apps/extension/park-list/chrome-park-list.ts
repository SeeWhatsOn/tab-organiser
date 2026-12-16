import { createExpireAfterDays } from './expire-after-days';
import { createParkList } from './park-list';

const LIST_KEY = 'parkedTabs';
const EXPIRY_KEY = 'parkExpireAfterDays';

async function read(key: string): Promise<unknown> {
  const stored: Record<string, unknown> = await browser.storage.local.get(key);
  return stored[key];
}

/** The park list, kept in `chrome.storage.local`. Works in the popup and the service worker. */
export const parkList = createParkList({
  get: () => read(LIST_KEY),
  set: (tabs) => browser.storage.local.set({ [LIST_KEY]: tabs }),
  // Web Locks are shared by all the extension's pages and its service worker.
  inTurn: async (change) => await navigator.locks.request(LIST_KEY, change),
});

/** The saved number of days a parked tab is kept. */
export const expireAfterDays = createExpireAfterDays({
  get: () => read(EXPIRY_KEY),
  set: (days) => browser.storage.local.set({ [EXPIRY_KEY]: days }),
});

/** Calls back when the list changes, from any page or the service worker. Returns a way to stop. */
export function onParkListChange(callback: () => void): () => void {
  function listener(changes: Record<string, unknown>, area: string) {
    if (area === 'local' && LIST_KEY in changes) callback();
  }
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}
