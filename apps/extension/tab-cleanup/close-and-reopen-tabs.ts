import { isProtected } from '@tab-organiser/suggestions';
import { chromeLastCloseStore } from './chrome-last-close-store';
import {
  createLastClose,
  type ClosedTab,
  type CloseCounts,
  type CloseOutcome,
  type UndoCounts,
} from './last-close';

/** A page that asks "Leave site?" holds up closing until the user answers, so stop waiting. */
const CLOSE_WAIT_MS = 2000;

const lastClose = createLastClose(chromeLastCloseStore);

/** Closes tabs and remembers them for undo. Tabs that are already gone count as failed. */
export async function closeTabs(tabIds: readonly number[]): Promise<CloseCounts> {
  const wanted = new Set(tabIds);
  const tabs = (await browser.tabs.query({})).filter(
    (tab) => tab.id !== undefined && wanted.has(tab.id),
  );
  // Closing the tab in view can close the popup, so ask Chrome to close those last.
  const ordered = tabs.toSorted((a, b) => Number(a.active) - Number(b.active));
  const counts = await lastClose.close(ordered.flatMap(toClosedTab), closeTab);
  const found = Object.values(counts).reduce((sum, count) => sum + count, 0);
  return { ...counts, failed: counts.failed + wanted.size - found };
}

/** Reopens the last closed tab or batch in the background, in its old place. */
export async function undoLastClose(): Promise<UndoCounts> {
  const newWindows = new Map<number, number>();
  return lastClose.undo(await openTabIds(), (tab) => reopenTab(tab, newWindows));
}

/** How many tabs undo would bring back. */
export async function countUndoableTabs(): Promise<number> {
  return (await lastClose.list(await openTabIds())).length;
}

function toClosedTab(tab: Browser.tabs.Tab): ClosedTab[] {
  if (tab.id === undefined || !tab.url) return [];
  const { id, url, windowId, index, incognito } = tab;
  return [{ id, url, windowId, index, incognito }];
}

async function closeTab({ id }: ClosedTab): Promise<CloseOutcome> {
  // Read again right before closing. The tab may have been pinned or started playing since.
  const tab = await browser.tabs.get(id);
  if (isProtected({ pinned: tab.pinned, audible: tab.audible ?? false })) return 'protected';

  let timer: ReturnType<typeof setTimeout> | undefined;
  const waiting = new Promise<CloseOutcome>((resolve) => {
    timer = setTimeout(() => resolve('waiting'), CLOSE_WAIT_MS);
  });
  const closed = browser.tabs.remove(id).then((): CloseOutcome => 'closed');
  return Promise.race([closed, waiting]).finally(() => clearTimeout(timer));
}

/** `newWindows` maps a window that has gone to the one made to replace it. */
async function reopenTab(tab: ClosedTab, newWindows: Map<number, number>): Promise<void> {
  const { url, index, incognito } = tab;
  const windowId = newWindows.get(tab.windowId) ?? tab.windowId;
  const isWindowOpen = (await browser.windows.getAll()).some(({ id }) => id === windowId);
  if (isWindowOpen) {
    // In the background, because switching tabs can close the popup.
    await browser.tabs.create({ url, windowId, index, active: false });
    return;
  }
  const created = await browser.windows.create({ url, incognito, focused: false });
  if (created?.id !== undefined) newWindows.set(tab.windowId, created.id);
}

async function openTabIds(): Promise<Set<number>> {
  const tabs = await browser.tabs.query({});
  return new Set(tabs.flatMap(({ id }) => id ?? []));
}
