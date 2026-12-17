import { chromeSavedValue, chromeSharedValue } from '../saved-values/chrome-saved-value';
import { createExpireAfterDays } from './expire-after-days';
import { createParkList } from './park-list';

const LIST_KEY = 'parkedTabs';
/** Where the number of days is kept in `chrome.storage.local`, for noticing changes. */
export const EXPIRY_KEY = 'parkExpireAfterDays';

/** The park list, kept in `chrome.storage.local`. Works in the popup and the service worker. */
export const parkList = createParkList(chromeSharedValue('local', LIST_KEY));

/** The saved number of days a parked tab is kept. */
export const expireAfterDays = createExpireAfterDays(chromeSavedValue('local', EXPIRY_KEY));

/** Calls back when the list changes, from any page or the service worker. Returns a way to stop. */
export function onParkListChange(callback: () => void): () => void {
  function listener(changes: Record<string, unknown>, area: string) {
    if (area === 'local' && LIST_KEY in changes) callback();
  }
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}
