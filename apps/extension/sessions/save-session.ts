import { errorMessage } from '../messages/error-message';
import {
  closeReadTabs,
  readTabsToClose,
  type ParkingApi,
  type TabToClose,
} from '../park-list/park-tabs';
import { loadProtectedSites, type CloseOutcome } from '../tab-cleanup/last-close';
import type { Session, SessionList, SessionPage } from './session-list';

/** How many tabs ended each way. Only `closed` tabs closed. A `waiting` tab may still close. */
export type SaveCounts = Record<CloseOutcome | 'unsupported', number>;

/** What else to keep open, and whether the session is a focus that starts now. */
export type SaveOptions = {
  /** Keeps the tabs in view in each window open. Focus uses it, so no window closes. */
  keepActive?: boolean;
  focus?: { startedAt: number };
};

/** What saving did. No session if no tab could be saved. */
export type SaveResult = { session?: Session; counts: SaveCounts; backUpError?: string };

/**
 * Saves open tabs as a new session, then closes them, with the same checks as parking: protected
 * and incognito tabs stay open and out of the session. Closes nothing if the session can't be
 * saved or the protected sites can't be read.
 */
export async function saveSession(
  tabIds: readonly number[],
  name: string,
  sessions: SessionList,
  api: ParkingApi,
  now: number,
  { keepActive = false, focus }: SaveOptions = {},
): Promise<SaveResult> {
  if (!name.trim()) throw new Error('Give the session a name.');
  const counts: SaveCounts = { closed: 0, protected: 0, waiting: 0, unsupported: 0, failed: 0 };
  const protectedSites = await loadProtectedSites(api);
  // A tab in view is treated as protected, so it is left out and stays open.
  const readTab = async (id: number) => {
    const tab = await api.readTab(id);
    return keepActive && tab.isInView ? { ...tab, pinned: true } : tab;
  };
  const tabs = await readTabsToClose(tabIds, readTab, protectedSites, counts);
  if (tabs.length === 0) return { counts };

  const session = await sessions.add({ name, pages: pagesOf(tabs), focus }, now);
  // Before closing, because closing the tab in view can close the popup running this code.
  const backUpError = await api.backUp(session.pages).then(() => undefined, errorMessage);
  await api.noteClosing(tabs.map(({ id }) => id)).catch(() => undefined);
  for (const outcome of await closeReadTabs(tabs, api, readTab, protectedSites)) {
    counts[outcome] += 1;
  }
  return { session, counts, ...(backUpError !== undefined && { backUpError }) };
}

/** The pages in the order the tabs were given, with each window numbered by when it first comes. */
function pagesOf(tabs: readonly TabToClose[]): SessionPage[] {
  const windows: number[] = [];
  return tabs.map(({ url, tab: { title, windowId, index, group } }) => {
    if (windowId !== undefined && !windows.includes(windowId)) windows.push(windowId);
    return {
      url,
      title,
      ...(windowId !== undefined &&
        index !== undefined && { place: { window: windows.indexOf(windowId), index } }),
      ...(group && { group }),
    };
  });
}
