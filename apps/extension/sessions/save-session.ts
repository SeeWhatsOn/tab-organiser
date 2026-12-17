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
): Promise<SaveResult> {
  if (!name.trim()) throw new Error('Give the session a name.');
  const counts: SaveCounts = { closed: 0, protected: 0, waiting: 0, unsupported: 0, failed: 0 };
  const protectedSites = await loadProtectedSites(api);
  const readTab = (id: number) => api.readTab(id);
  const tabs = await readTabsToClose(tabIds, readTab, protectedSites, counts);
  if (tabs.length === 0) return { counts };

  const session = await sessions.add({ name, pages: pagesOf(tabs) }, now);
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
