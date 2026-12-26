import { errorMessage } from '../messages/error-message';
import {
  closeReadTabs,
  readTabsToClose,
  type LiveTabDetails,
  type ParkingApi,
  type TabToClose,
} from '../park-list/park-tabs';
import { loadProtectedSites, type CloseOutcome } from '../tab-cleanup/last-close';
import { uniquePages, type Session, type SessionList, type SessionPage } from './session-list';

/** How many tabs ended each way. Only `closed` tabs closed. A `waiting` tab may still close. */
export type SaveCounts = Record<CloseOutcome | 'unsupported', number>;

/** What else to keep open, and what kind of session it is. */
export type SaveOptions = {
  /** Keeps the tabs in view in each window open. Focus uses it, so no window closes. */
  keepActive?: boolean;
  /** Treats tabs used after this time as protected. Use it when nobody clicked. */
  unusedSince?: number;
  /** Whether the session is a focus that starts now. */
  focus?: { startedAt: number };
  /** Saves and closes nothing unless every tab can be. */
  whole?: boolean;
  /** Saves to the session of this task if there is one, instead of making a copy. */
  task?: string;
  /** Set if the group had no name, so `name` is only a stand-in. */
  needsTitle?: boolean;
};

/** What saving did. No session if no tab could be saved. */
export type SaveResult = {
  session?: Session;
  /** The pages of the tabs that closed or may still close. */
  saved: SessionPage[];
  counts: SaveCounts;
  backUpError?: string;
};

/**
 * Saves open tabs as a session, then closes them, with the same checks as parking: protected
 * and incognito tabs stay open and out of the session. Closes nothing if the session can't be
 * saved or the protected sites can't be read.
 */
export async function saveSession(
  tabIds: readonly number[],
  name: string,
  sessions: SessionList,
  api: ParkingApi,
  now: number,
  options: SaveOptions = {},
): Promise<SaveResult> {
  const { keepActive = false, unusedSince, focus, whole = false, task, needsTitle } = options;
  if (!name.trim()) throw new Error('Give the session a name.');
  const counts: SaveCounts = { closed: 0, protected: 0, waiting: 0, unsupported: 0, failed: 0 };
  const protectedSites = await loadProtectedSites(api);
  // A tab in use is treated as protected, so it is left out and stays open.
  async function readTab(id: number): Promise<LiveTabDetails> {
    const tab = await api.readTab(id);
    const isInUse =
      (keepActive && tab.isInView) ||
      (unusedSince !== undefined && (tab.lastAccessed ?? Infinity) > unusedSince);
    return isInUse ? { ...tab, pinned: true } : tab;
  }
  const tabs = await readTabsToClose(tabIds, readTab, protectedSites, counts);
  const isIncomplete = whole && tabs.length < new Set(tabIds).size;
  if (tabs.length === 0 || isIncomplete) return { saved: [], counts };

  const pages = uniquePages(pagesOf(tabs, needsTitle ? name : ''));
  const { session, earlier } =
    task === undefined
      ? { session: await sessions.add({ name, pages, focus }, now), earlier: undefined }
      : await sessions.saveTask({ task, name, pages, needsTitle }, now);
  // Before closing, because closing the tab in view can close the popup running this code.
  const backUpError = await api.backUp(pages).then(() => undefined, errorMessage);
  await api.noteClosing(tabs.map(({ id }) => id)).catch(() => undefined);
  const outcomes = await closeReadTabs(tabs, api, readTab, protectedSites);
  for (const outcome of outcomes) counts[outcome] += 1;

  // A tab that stayed open at the last check comes out of the session again. A waiting one may
  // still close, so it stays.
  const going = new Set(tabs.filter((_, index) => isGoing(outcomes[index])).map(({ url }) => url));
  const saved = pages.filter(({ url }) => going.has(url));
  const stayedOpen = new Set(pages.map(({ url }) => url).filter((url) => !going.has(url)));
  const undoStayed = (each: Session) =>
    stayedOpen.size > 0 ? withoutStayed(each, stayedOpen, saved.length > 0, earlier) : each;
  if (stayedOpen.size > 0) {
    await sessions.change((all) =>
      all.flatMap((each) => (each.id === session.id ? (undoStayed(each) ?? []) : each)),
    );
  }
  const kept = saved.length > 0 ? undoStayed(session) : undefined;
  return {
    ...(kept && { session: kept }),
    saved,
    counts,
    ...(backUpError !== undefined && { backUpError }),
  };
}

function isGoing(outcome: CloseOutcome | undefined): boolean {
  return outcome === 'closed' || outcome === 'waiting';
}

/**
 * The session without the pages whose tabs stayed open, as those pages were before if it had them.
 * Undefined if it is a new session and nothing is left.
 */
function withoutStayed(
  session: Session,
  stayedOpen: ReadonlySet<string>,
  hasSaved: boolean,
  earlier: Session | undefined,
): Session | undefined {
  // Nothing was added, so the earlier session comes back whole. Only a new name is kept.
  if (!hasSaved) return earlier && { ...earlier, name: session.name };
  const pages = session.pages.flatMap((page) =>
    stayedOpen.has(page.url) ? (earlier?.pages.find(({ url }) => url === page.url) ?? []) : page,
  );
  return { ...session, pages };
}

/** The pages in the order the tabs were given, with each window numbered by when it first comes. A group without a name gets `groupName`. */
function pagesOf(tabs: readonly TabToClose[], groupName: string): SessionPage[] {
  const windows: number[] = [];
  return tabs.map(({ url, tab: { title, windowId, index, group } }) => {
    if (windowId !== undefined && !windows.includes(windowId)) windows.push(windowId);
    return {
      url,
      title,
      ...(windowId !== undefined &&
        index !== undefined && { place: { window: windows.indexOf(windowId), index } }),
      ...(group && { group: { ...group, title: group.title || groupName } }),
    };
  });
}
