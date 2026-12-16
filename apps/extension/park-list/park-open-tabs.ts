import { bookmarkCopy } from '../read-later/chrome-bookmark-copy';
import { chromeTabCloser } from '../tab-cleanup/close-and-reopen-tabs';
import { parkList } from './chrome-park-list';
import type { ParkedTab } from './park-list';
import {
  parkTabs,
  type OpenTab,
  type ParkingApi,
  type ParkOptions,
  type ParkResult,
} from './park-tabs';
import { restoreTabs, type RestoreCounts } from './restore-tabs';

const chromeParkingApi: ParkingApi = {
  ...chromeTabCloser,
  readTab: async (id) => toOpenTab(await browser.tabs.get(id)),
  async backUp(pages) {
    await bookmarkCopy.copyIfOn(pages);
  },
};

/**
 * Parks open tabs: saves them, then closes them. Works in the popup and the service worker. Pass
 * `keepActive` when nobody clicked, so the tab in view stays open. Pass `now` to find these tabs on
 * the list again by their `parkedAt`. See `parkTabs` for what fails.
 */
export function parkOpenTabs(
  tabIds: readonly number[],
  { keepActive = false, now = Date.now() }: Partial<ParkOptions> = {},
): Promise<ParkResult> {
  return parkTabs(tabIds, parkList, chromeParkingApi, { now, keepActive });
}

/** Opens parked tabs in the background, and takes each off the list once it is open. */
export function restoreParkedTabs(urls: readonly string[]): Promise<RestoreCounts> {
  // In the background, because switching tabs can close the popup before the list is updated.
  return restoreTabs(urls, parkList, (url) => browser.tabs.create({ url, active: false }));
}

/** Reads the parked tabs, leaving out any that turned out to still be open. */
export async function readParkedTabs(): Promise<ParkedTab[]> {
  const openTabs = await browser.tabs.query({});
  return parkList.list(openTabs.map(({ id, url, pendingUrl }) => ({ id, url: pendingUrl || url })));
}

async function toOpenTab(tab: Browser.tabs.Tab): Promise<OpenTab> {
  const { url = '', pendingUrl, pinned, audible = false, active, incognito } = tab;
  const title = tab.title || pendingUrl || url;
  const topic = await groupName(tab.groupId);
  return { url, pendingUrl, title, pinned, audible, active, incognito, topic };
}

// Until tabs are sorted into topics (#30), the name of the tab group stands in for one.
async function groupName(groupId: number): Promise<string | undefined> {
  if (groupId === browser.tabGroups.TAB_GROUP_ID_NONE) return undefined;
  try {
    return (await browser.tabGroups.get(groupId)).title?.trim() || undefined;
  } catch {
    // The group has just gone. The tab can still be parked without a topic.
    return undefined;
  }
}
