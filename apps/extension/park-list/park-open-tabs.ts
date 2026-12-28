import { pageKey, withAnswers } from '@tab-organiser/suggestions';
import { bookmarkCopy } from '../read-later/chrome-bookmark-copy';
import { chromeTabCloser } from '../tab-cleanup/close-and-reopen-tabs';
import { savedTasks } from '../tab-groups/chrome-saved-tasks';
import { taskAnswers } from '../task-answers/chrome-task-answers';
import { tabsInView } from '../open-tabs/open-tab';
import { readOpenTabs } from '../open-tabs/read-open-tabs';
import { closingTabs, countQuietly, weeklyRecap } from '../weekly-recap/chrome-weekly-recap';
import { parkList } from './chrome-park-list';
import { openInNormalWindow } from '../open-tabs/normal-window';
import type { OpenPage, ParkedTab } from './park-list';
import {
  parkTabs,
  type LiveTabDetails,
  type ParkingApi,
  type ParkOptions,
  type ParkResult,
} from './park-tabs';
import { restoreTabs, type RestoreCounts } from './restore-tabs';

/** Parking's Chrome calls. Saving a session uses them too, so it closes tabs the same way. */
export const chromeParkingApi: ParkingApi = {
  ...chromeTabCloser,
  readTab: async (id) => readLiveTab(await browser.tabs.get(id)),
  async backUp(pages) {
    await bookmarkCopy.copyIfOn(pages);
  },
  noteClosing: (tabIds) => closingTabs.add(tabIds),
};

/**
 * Parks open tabs: saves them, then closes them. Works in the popup and the service worker. Pass
 * `keepActive` when nobody clicked, so the tabs in view stay open, and `unusedSince` to keep
 * tabs used after that time too. Pass `now` to find these tabs on
 * the list again by their `parkedAt`, and `snoozedUntil` to snooze them. See `parkTabs` for what
 * fails.
 */
export async function parkOpenTabs(
  tabIds: readonly number[],
  { now = Date.now(), ...options }: Partial<ParkOptions> = {},
): Promise<ParkResult> {
  const result = await parkTabs(tabIds, parkList, chromeParkingApi, { ...options, now });
  await countParkedTabs();
  return result;
}

/**
 * Counts the parked tabs that have closed since the last call, for the weekly recap. Parking calls
 * it, and so does the service worker when tabs change, because parking can close the popup first.
 */
export async function countParkedTabs(): Promise<void> {
  await countQuietly(
    closingTabs.settle(async () => {
      // The list is read first. A tab that closes in between is then seen as closed, not as kept.
      const entries = await parkList.list([]);
      const openTabs = await browser.tabs.query({});
      const isClosing = ({ id, url, pendingUrl }: Browser.tabs.Tab) =>
        entries.some(
          (entry) =>
            id !== undefined &&
            entry.closingTabIds?.includes(id) &&
            entry.url === (pendingUrl || url),
        );
      return { open: idsOf(openTabs), stillClosing: idsOf(openTabs.filter(isClosing)) };
    }),
  );
}

/**
 * Opens parked tabs in the background, and takes each off the list once it is open. They open in
 * a normal window, never an incognito one, unless you pass another.
 */
export async function restoreParkedTabs(
  urls: readonly string[],
  windowId?: number,
): Promise<RestoreCounts> {
  // One at a time, so a click at the moment a snoozed tab returns can't open the page twice.
  return await navigator.locks.request('restoreParkedTabs', () => openAndCount(urls, windowId));
}

async function openAndCount(urls: readonly string[], windowId?: number): Promise<RestoreCounts> {
  const counting: Promise<void>[] = [];
  const counts = await restoreTabs(urls, parkList, async (url) => {
    await openInNormalWindow(url, windowId);
    // Counted one by one, in case the popup is closed half way. Not waited for until the end.
    counting.push(countQuietly(weeklyRecap.recordRestored(1, Date.now())));
  });
  await Promise.all(counting);
  return counts;
}

/**
 * Opens pages saved in a session in the background of a normal window, and counts them for the
 * weekly recap. The parked list isn't touched.
 */
export async function openSavedPages(
  urls: readonly string[],
): Promise<{ opened: number; failed: number }> {
  const counts = { opened: 0, failed: 0 };
  for (const url of urls) {
    try {
      await openInNormalWindow(url);
      counts.opened += 1;
    } catch {
      counts.failed += 1;
    }
  }
  await countReopenedPages(counts.opened);
  return counts;
}

/** Counts pages opened again from a session for the weekly recap. A failed count is ignored. */
export async function countReopenedPages(count: number): Promise<void> {
  if (count > 0) await countQuietly(weeklyRecap.recordRestored(count, Date.now()));
}

/** Reads the parked tabs, leaving out any that turned out to still be open. */
export async function readParkedTabs(): Promise<ParkedTab[]> {
  return parkList.list(await readOpenPages());
}

/** Reads the page each open tab is on, or is loading. */
export async function readOpenPages(): Promise<OpenPage[]> {
  const openTabs = await browser.tabs.query({});
  return openTabs.map(({ id, url, pendingUrl }) => ({ id, url: pendingUrl || url }));
}

function idsOf(tabs: Browser.tabs.Tab[]): number[] {
  return tabs.flatMap(({ id }) => id ?? []);
}

async function readLiveTab(tab: Browser.tabs.Tab): Promise<LiveTabDetails> {
  const { url = '', pendingUrl, pinned, audible = false, active, incognito } = tab;
  const title = tab.title || pendingUrl || url;
  const [saved, answers] = await Promise.all([savedTasks.load(Date.now()), taskAnswers.list()]);
  const savedTask = withAnswers(saved, answers).get(pageKey(url) ?? '');
  const group = await readGroup(tab.groupId);
  const task = group?.title || (typeof savedTask === 'string' ? savedTask : undefined);
  // Only one half of a split view is active, so the other tabs are needed to know.
  const openTabs = await readOpenTabs();
  const isInView = tab.id !== undefined && tabsInView(openTabs).has(tab.id);
  const lastAccessed = openTabs.find(({ id }) => id === tab.id)?.lastAccessed;
  return {
    url,
    pendingUrl,
    title,
    pinned,
    audible,
    active,
    isInView,
    incognito,
    lastAccessed,
    task,
    windowId: tab.windowId,
    index: tab.index,
    ...(group && { group }),
  };
}

// The user's own name for the tab's group comes before a task the AI found.
async function readGroup(groupId: number): Promise<{ title: string; color: string } | undefined> {
  if (groupId === browser.tabGroups.TAB_GROUP_ID_NONE) return undefined;
  try {
    const { title, color } = await browser.tabGroups.get(groupId);
    return { title: title?.trim() ?? '', color };
  } catch {
    // The group has just gone. The tab can still be parked without a task.
    return undefined;
  }
}
