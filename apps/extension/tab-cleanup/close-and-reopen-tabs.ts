import { createBudgetSettings } from '../tab-budget/budget-settings';
import { chromeBudgetSettingsStore } from '../tab-budget/chrome-budget-settings-store';
import { chromeLastCloseStore } from './chrome-last-close-store';
import {
  createLastClose,
  type ClosedTab,
  type CloseCounts,
  type TabCloser,
  type UndoCounts,
} from './last-close';

/** A page that asks "Leave site?" holds up closing until the user answers, so stop waiting. */
const CLOSE_WAIT_MS = 2000;

const lastClose = createLastClose(chromeLastCloseStore);
const budgetSettings = createBudgetSettings(chromeBudgetSettingsStore);

/** Closes tabs through Chrome. Parking uses it too, so both check tabs the same way. */
export const chromeTabCloser: TabCloser = {
  loadProtectedSites: async () => (await budgetSettings.load()).protectedSites,
  async readTab(id) {
    const { url = '', pendingUrl, pinned, audible = false } = await browser.tabs.get(id);
    return { url, pendingUrl, pinned, audible };
  },
  removeTab,
};

/**
 * Closes tabs and remembers them for undo. Protected tabs are kept, and tabs that are already gone
 * count as failed. Throws, with nothing closed, if the protected sites can't be read.
 */
export async function closeTabs(tabIds: readonly number[]): Promise<CloseCounts> {
  const wanted = new Set(tabIds);
  const tabs = (await browser.tabs.query({})).filter(
    (tab) => tab.id !== undefined && wanted.has(tab.id),
  );
  // Closing the tab in view can close the popup, so ask Chrome to close those last.
  const ordered = tabs.toSorted((a, b) => Number(a.active) - Number(b.active));
  const counts = await lastClose.close(ordered.flatMap(toClosedTab), chromeTabCloser);
  const found = Object.values(counts).reduce((sum, count) => sum + count, 0);
  return { ...counts, failed: counts.failed + wanted.size - found };
}

/** Reopens the last closed tab or batch in the background, in its old place. */
export async function undoLastClose(): Promise<UndoCounts> {
  const newWindows = new Map<number, number>();
  return lastClose.undo(await openTabIds(), (tab) => reopenTab(tab, newWindows));
}

/** Keeps the undo record right when Chrome gives an open tab a new id. */
export function followTabInUndo(oldId: number, newId: number): Promise<void> {
  return lastClose.replaceTabId(oldId, newId);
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

async function removeTab(id: number): Promise<'closed' | 'waiting'> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const waiting = new Promise<'waiting'>((resolve) => {
    timer = setTimeout(() => resolve('waiting'), CLOSE_WAIT_MS);
  });
  const closed = browser.tabs.remove(id).then(() => 'closed' as const);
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
