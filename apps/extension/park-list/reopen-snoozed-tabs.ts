import type { OpenPage, ParkedTab, ParkList } from './park-list';

const RETRY_MS = 5 * 60_000;

/** The Chrome calls that reopening needs, so tests can pass a fake. */
export type ReopenApi = {
  /** A window to open tabs in. Undefined if there is none. */
  findWindow(): Promise<number | undefined>;
  /** The pages open in normal windows. */
  readOpenPages(): Promise<OpenPage[]>;
  /** Opens parked tabs in the background, taking each off the list once it is open. */
  restore(urls: string[], windowId: number): Promise<unknown>;
};

/**
 * Opens the snoozed tabs whose time has come. One that won't open stays on the list, and is due
 * again in 5 minutes. Safe to call at any time, and twice at once.
 */
export async function reopenSnoozedTabs(
  list: ParkList,
  api: ReopenApi,
  now: number,
): Promise<void> {
  if (!(await list.list([])).some((tab) => isDue(tab, now))) return;
  const windowId = await api.findWindow();
  // The tabs stay due, so they open once there is a window.
  if (windowId === undefined) return;

  // Saved before opening anything, so no other call opens the same tabs. If Chrome stops this half
  // way, they are simply due again later.
  let due: ParkedTab[] = [];
  await list.change((tabs) => {
    due = tabs.filter((tab) => isDue(tab, now));
    if (due.length === 0) return tabs;
    return tabs.map((tab) => (isDue(tab, now) ? { ...tab, snoozedUntil: now + RETRY_MS } : tab));
  });

  const openPages = await api.readOpenPages();
  const toOpen: string[] = [];
  for (const { url, closingTabIds = [] } of due) {
    const openIds = openPages.filter((page) => page.url === url).map(({ id }) => id);
    if (openIds.length === 0) toOpen.push(url);
    // Already open: the user opened it, or the last try was stopped before it left the list. The tab
    // that was snoozed doesn't count while it is still closing, because then the page would be lost.
    else if (openIds.some((id) => id === undefined || !closingTabIds.includes(id))) {
      await list.remove(url);
    }
  }
  await api.restore(toOpen, windowId);
}

/** When to wake up next. Undefined if nothing is snoozed. A tab still overdue is tried later. */
export function nextReopenAt(tabs: readonly ParkedTab[], now: number): number | undefined {
  const times = tabs.flatMap((tab) => {
    if (tab.snoozedUntil === undefined) return [];
    return isDue(tab, now) ? now + RETRY_MS : tab.snoozedUntil;
  });
  return times.length > 0 ? Math.min(...times) : undefined;
}

function isDue({ snoozedUntil }: ParkedTab, now: number): boolean {
  return snoozedUntil !== undefined && snoozedUntil <= now;
}
