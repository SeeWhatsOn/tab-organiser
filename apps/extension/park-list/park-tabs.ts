import { errorMessage } from '../messages/error-message';
import {
  closeUnlessProtected,
  isProtected,
  loadProtectedSites,
  type CloseOutcome,
  type LiveTab,
  type TabCloser,
} from '../tab-cleanup/last-close';
import { isWebPage } from '../open-tabs/open-tab';
import type { ParkedTab, ParkList } from './park-list';

/** An open tab, as it is right now. */
export type LiveTabDetails = LiveTab & {
  title: string;
  /** Whether it is the tab in use in its window. Closing it can close the popup. */
  active: boolean;
  /** Whether the user can see it. In a split view, that is both halves. */
  isInView: boolean;
  incognito: boolean;
  lastAccessed?: number;
  task?: string;
  /** Where the tab is, kept when it is saved in a session. */
  windowId?: number;
  index?: number;
  /** The Chrome tab group it is in, if any. */
  group?: { title: string; color: string };
};

/** The Chrome and settings calls that parking needs, so tests can pass a fake. */
export type ParkingApi = Omit<TabCloser, 'readTab'> & {
  readTab(id: number): Promise<LiveTabDetails>;
  /** Copies pages to bookmarks, if the user has turned that on. */
  backUp(pages: { url: string; title: string }[]): Promise<void>;
  /** Told which tabs are about to close, for counting them. The park goes on if it fails. */
  noteClosing(tabIds: number[]): Promise<void>;
};

/** What happened to one tab. Only `parked` tabs closed. A `waiting` tab may still close. */
export type ParkOutcome = Exclude<CloseOutcome, 'closed'> | 'parked' | 'unsupported';

/** What a park did. */
export type ParkResult = {
  /** How many tabs ended each way. */
  counts: Record<ParkOutcome, number>;
  /** The pages that were parked. Restore these to undo the park. */
  parkedUrls: string[];
  /** Why the pages could not be copied to bookmarks. They are still parked. */
  backUpError?: string;
};

/** When the tabs are parked, what else must stay open, and what to save with the tabs. */
export type ParkOptions = {
  now: number;
  /** Treats the tabs in view in each window as protected. Use it when nobody clicked. */
  keepActive?: boolean;
  /** Treats tabs used after this time as protected. Use it when nobody clicked. */
  unusedSince?: number;
  /** Snoozes the tabs: they open again by themselves at this time. */
  snoozedUntil?: number;
};

/** A tab that may be saved and closed, as it was read. */
export type TabToClose = { id: number; url: string; tab: LiveTabDetails };

/** How many tabs ended each way before any closed. */
type ReadCounts = Pick<Record<ParkOutcome, number>, 'protected' | 'unsupported' | 'failed'>;

/** Reads tabs so that one in use counts as protected, and stays open. */
export function protectTabsInUse(
  api: Pick<ParkingApi, 'readTab'>,
  { keepActive = false, unusedSince }: Pick<ParkOptions, 'keepActive' | 'unusedSince'>,
): ParkingApi['readTab'] {
  return async (id) => {
    const tab = await api.readTab(id);
    const isInUse =
      (keepActive && tab.isInView) ||
      (unusedSince !== undefined && (tab.lastAccessed ?? Infinity) > unusedSince);
    return isInUse ? { ...tab, pinned: true } : tab;
  };
}

/**
 * Saves tabs to the park list, then closes them. Each tab is checked again right before it closes.
 * Tabs that stay open don't stay on the list. Throws, with nothing closed, if saving fails or the
 * protected sites can't be read. Doesn't change what **Undo close** brings back.
 */
export async function parkTabs(
  tabIds: readonly number[],
  list: ParkList,
  api: ParkingApi,
  options: ParkOptions,
): Promise<ParkResult> {
  const counts = { parked: 0, protected: 0, waiting: 0, unsupported: 0, failed: 0 };
  const protectedSites = await loadProtectedSites(api);

  const readTab = protectTabsInUse(api, options);

  const tabs = await readTabsToClose(tabIds, readTab, protectedSites, counts);
  if (tabs.length === 0) return { counts, parkedUrls: [] };

  const { entries, replaced } = await saveEntries(tabs, list, options);
  // Before closing, because closing the tab in view can close the popup running this code.
  const backUpError = await api.backUp(entries).then(() => undefined, errorMessage);
  await api.noteClosing(tabs.map(({ id }) => id)).catch(() => undefined);

  const outcomes = await closeReadTabs(tabs, api, readTab, protectedSites);
  for (const outcome of outcomes) counts[outcome === 'closed' ? 'parked' : outcome] += 1;

  const urlsThat = (outcome: CloseOutcome) =>
    new Set(tabs.filter((_, index) => outcomes[index] === outcome).map(({ url }) => url));
  const closed = urlsThat('closed');
  const waiting = urlsThat('waiting');

  // If this fails, `closingTabIds` still keeps tabs that stayed open off the list.
  await list
    .change((current) =>
      current.flatMap((entry) => {
        const wasSavedHere = entries.some(
          ({ url, parkedAt }) => url === entry.url && parkedAt === entry.parkedAt,
        );
        if (!wasSavedHere || !entry.closingTabIds) return entry;
        if (closed.has(entry.url)) return withoutClosing(entry);
        if (waiting.has(entry.url)) return entry;
        return replaced.find(({ url }) => url === entry.url) ?? [];
      }),
    )
    .catch(() => undefined);

  return { counts, parkedUrls: [...closed], ...(backUpError !== undefined && { backUpError }) };
}

/**
 * Reads the tabs, and keeps those that can be saved and closed: not protected, and able to open
 * again. Counts the rest. The tab in view comes last, because closing it can close the popup.
 */
export async function readTabsToClose(
  tabIds: readonly number[],
  readTab: (id: number) => Promise<LiveTabDetails>,
  protectedSites: string[],
  counts: ReadCounts,
): Promise<TabToClose[]> {
  const found = await Promise.all(
    [...new Set(tabIds)].map(async (id) => ({ id, tab: await readTab(id).catch(() => undefined) })),
  );
  found.sort((a, b) => Number(a.tab?.active ?? false) - Number(b.tab?.active ?? false));
  const tabs: TabToClose[] = [];
  for (const { id, tab } of found) {
    if (!tab) counts.failed += 1;
    else if (isProtected(tab, protectedSites)) counts.protected += 1;
    else if (!canReopen(tab)) counts.unsupported += 1;
    else tabs.push({ id, url: pageOf(tab), tab });
  }
  return tabs;
}

/**
 * Closes tabs that were read and saved. Each is checked again right before it closes, and stays
 * open if it is now protected or on another page.
 */
export function closeReadTabs(
  tabs: readonly TabToClose[],
  api: TabCloser,
  readTab: (id: number) => Promise<LiveTabDetails>,
  protectedSites: string[],
): Promise<CloseOutcome[]> {
  return Promise.all(
    tabs.map(({ id, url }) => {
      const closer: TabCloser = {
        ...api,
        async readTab() {
          const tab = await readTab(id);
          if (pageOf(tab) !== url) throw new Error('The tab has moved to another page.');
          return tab;
        },
      };
      return closeUnlessProtected(id, closer, protectedSites).catch((): CloseOutcome => 'failed');
    }),
  );
}

/** Puts the tabs at the top of the list. `replaced` holds any earlier entries for the same pages. */
async function saveEntries(
  tabs: TabToClose[],
  list: ParkList,
  { now, snoozedUntil }: ParkOptions,
): Promise<{ entries: ParkedTab[]; replaced: ParkedTab[] }> {
  let entries: ParkedTab[] = [];
  let replaced: ParkedTab[] = [];
  await list.change((current) => {
    const byUrl = new Map<string, ParkedTab>();
    for (const {
      id,
      url,
      tab: { title, task },
    } of tabs) {
      const earlier = byUrl.get(url) ?? current.find((entry) => entry.url === url);
      const newTask = task ?? earlier?.task;
      const returnAt = snoozedUntil ?? earlier?.snoozedUntil;
      // Snoozing takes a page out of its focus. Ending the focus would bring it back too early.
      const focus = snoozedUntil === undefined ? earlier?.focus : undefined;
      byUrl.set(url, {
        url,
        title,
        parkedAt: now,
        ...(newTask && { task: newTask }),
        ...(earlier?.starred && { starred: true }),
        ...(returnAt !== undefined && { snoozedUntil: returnAt }),
        ...(focus && { focus }),
        closingTabIds: [...(byUrl.get(url)?.closingTabIds ?? []), id],
      });
    }
    entries = [...byUrl.values()];
    replaced = current.filter((entry) => byUrl.has(entry.url));
    return [...entries, ...current.filter((entry) => !byUrl.has(entry.url))];
  });
  return { entries, replaced };
}

/**
 * Whether the tab can be saved and opened again later. Chrome limits which other addresses an
 * extension can open, and saving an incognito tab would leave a trace of it.
 */
export function canReopen(tab: Pick<LiveTabDetails, 'url' | 'pendingUrl' | 'incognito'>): boolean {
  return !tab.incognito && isWebPage(pageOf(tab));
}

/** The page the tab is on, or the one it is loading. */
function pageOf({ url, pendingUrl }: Pick<LiveTabDetails, 'url' | 'pendingUrl'>): string {
  return pendingUrl || url;
}

function withoutClosing(entry: ParkedTab): ParkedTab {
  const { closingTabIds: _, ...rest } = entry;
  return rest;
}
