const DAY_MS = 24 * 60 * 60_000;

/** The focus a tab was set aside for. `startedAt` tells apart two with the same name. */
export type ParkedFocus = { name: string; startedAt: number };

/** A tab that was closed and saved. The URL identifies it. */
export type ParkedTab = {
  url: string;
  title: string;
  /** Milliseconds since the epoch. The time until it expires starts here. */
  parkedAt: number;
  /** What the tab was about. For now, the name of the Chrome tab group it was in. */
  topic?: string;
  /** Starred tabs never expire. */
  starred?: true;
  /** Set on a snoozed tab: when it opens again. It never expires. */
  snoozedUntil?: number;
  /** Set until the focus ends. The tab never expires before that. */
  focus?: ParkedFocus;
  /** Set until the tabs are known to have closed. The entry isn't parked while one is open. */
  closingTabIds?: number[];
};

/** Where the list is kept. Reads are `unknown` because stored data can be old or damaged. */
export type ParkListStore = {
  get(): Promise<unknown>;
  set(tabs: ParkedTab[]): Promise<void>;
  /** Runs changes one at a time, including changes from other pages and the service worker. */
  inTurn<T>(change: () => Promise<T>): Promise<T>;
};

/** The parts of an open tab needed to tell if a parked entry really closed. */
export type OpenPage = { id?: number; url?: string };

/** The saved list of parked tabs, the most recently parked first. */
export type ParkList = {
  /** Leaves out entries whose tab is still open, because closing it failed or never finished. */
  list(openPages: readonly OpenPage[]): Promise<ParkedTab[]>;
  /** Replaces the saved tabs with what `edit` returns. Return the same array to save nothing. */
  change(edit: (tabs: ParkedTab[]) => ParkedTab[]): Promise<void>;
  /** Call when Chrome gives an open tab a new id, as it can when the tab goes to sleep. */
  replaceTabId(oldId: number, newId: number): Promise<void>;
  remove(url: string): Promise<void>;
  setStarred(url: string, isStarred: boolean): Promise<void>;
  /** Deletes the tabs that have been parked for this many days, and returns them. */
  removeExpired(now: number, days: number): Promise<ParkedTab[]>;
  /** How many tabs `removeExpired` would delete. */
  countExpired(now: number, days: number): Promise<number>;
};

/** Creates a park list on top of a store. */
export function createParkList(store: ParkListStore): ParkList {
  const read = async () => (await readStored(store)).tabs;

  function change(edit: (tabs: ParkedTab[]) => ParkedTab[]): Promise<void> {
    return store.inTurn(async () => {
      const { tabs: before, unreadable } = await readStored(store);
      const after = edit(before);
      // Entries that can't be read are saved again as they were, so a change never deletes them.
      if (after !== before) await store.set([...after, ...(unreadable as ParkedTab[])]);
    });
  }

  return {
    change,

    list: async (openPages) => (await read()).filter((tab) => !isStillOpen(tab, openPages)),

    replaceTabId: (oldId, newId) =>
      change((tabs) => {
        if (!tabs.some(({ closingTabIds }) => closingTabIds?.includes(oldId))) return tabs;
        return tabs.map((tab) =>
          tab.closingTabIds
            ? { ...tab, closingTabIds: tab.closingTabIds.map((id) => (id === oldId ? newId : id)) }
            : tab,
        );
      }),

    remove: (url) => change((tabs) => tabs.filter((tab) => tab.url !== url)),

    setStarred: (url, isStarred) =>
      change((tabs) =>
        tabs.map((tab) => {
          if (tab.url !== url) return tab;
          const { starred: _, ...rest } = tab;
          return isStarred ? { ...rest, starred: true } : rest;
        }),
      ),

    async removeExpired(now, days) {
      let expired: ParkedTab[] = [];
      await change((tabs) => {
        expired = tabs.filter((tab) => isExpired(tab, now, days));
        return expired.length > 0 ? tabs.filter((tab) => !expired.includes(tab)) : tabs;
      });
      return expired;
    },

    countExpired: async (now, days) =>
      (await read()).filter((tab) => isExpired(tab, now, days)).length,
  };
}

/** When a tab will be deleted. Undefined if it is starred, snoozed or set aside for a focus. */
export function expiresAt(
  { parkedAt, starred, snoozedUntil, focus }: ParkedTab,
  expireAfterDays: number,
): number | undefined {
  const isKept = starred || snoozedUntil !== undefined || focus;
  return isKept ? undefined : parkedAt + expireAfterDays * DAY_MS;
}

function isExpired(tab: ParkedTab, now: number, days: number): boolean {
  const end = expiresAt(tab, days);
  return end !== undefined && now >= end;
}

// Chrome can reuse a tab id after a restart, so the page has to match too.
function isStillOpen({ url, closingTabIds }: ParkedTab, openPages: readonly OpenPage[]): boolean {
  if (!closingTabIds) return false;
  return openPages.some(
    (page) => page.id !== undefined && closingTabIds.includes(page.id) && page.url === url,
  );
}

/** The saved tabs, and the saved entries that can't be read. */
type StoredTabs = { tabs: ParkedTab[]; unreadable: unknown[] };

/**
 * Reads the saved list. Throws if what is saved isn't a list at all, because saving over it would
 * delete every parked tab in it.
 */
async function readStored(store: ParkListStore): Promise<StoredTabs> {
  const stored = await store.get();
  if (stored === undefined) return { tabs: [], unreadable: [] };
  if (!Array.isArray(stored)) {
    throw new Error(
      'Your parked tabs are damaged, so nothing was changed. They are still saved on this computer.',
    );
  }
  const byUrl = new Map<string, ParkedTab>();
  const unreadable: unknown[] = [];
  for (const value of stored as unknown[]) {
    const tab = parseParkedTab(value);
    if (!tab) unreadable.push(value);
    // A repeat of a page already on the list adds nothing, so it isn't kept.
    else if (!byUrl.has(tab.url)) byUrl.set(tab.url, tab);
  }
  return { tabs: [...byUrl.values()], unreadable };
}

// A damaged optional field is dropped on its own, so it can't cost the user the whole tab.
function parseParkedTab(value: unknown): ParkedTab | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { url, title, parkedAt, topic, starred, snoozedUntil, focus, closingTabIds } =
    value as Record<string, unknown>;
  if (typeof url !== 'string' || !URL.canParse(url)) return undefined;
  if (typeof title !== 'string' || typeof parkedAt !== 'number') return undefined;
  return {
    url,
    title,
    parkedAt,
    ...(typeof topic === 'string' && topic !== '' && { topic }),
    ...(starred === true && { starred }),
    // A damaged return time counts as now. Dropping it would let the tab expire unseen.
    ...(snoozedUntil !== undefined && {
      snoozedUntil: Number.isFinite(snoozedUntil) ? Number(snoozedUntil) : 0,
    }),
    ...(isFocus(focus) && { focus: { name: focus.name, startedAt: focus.startedAt } }),
    ...(isNumberArray(closingTabIds) && { closingTabIds }),
  };
}

function isFocus(value: unknown): value is ParkedFocus {
  return (
    typeof value === 'object' &&
    value !== null &&
    'name' in value &&
    typeof value.name === 'string' &&
    'startedAt' in value &&
    Number.isFinite(value.startedAt)
  );
}

function isNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((each) => typeof each === 'number');
}
