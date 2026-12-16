const DAY_MS = 24 * 60 * 60_000;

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
  const read = async () => parseParkedTabs(await store.get());

  function change(edit: (tabs: ParkedTab[]) => ParkedTab[]): Promise<void> {
    return store.inTurn(async () => {
      const before = await read();
      const after = edit(before);
      if (after !== before) await store.set(after);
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

/** When a tab will be deleted, or undefined if it is starred. */
export function expiresAt(
  { parkedAt, starred }: ParkedTab,
  expireAfterDays: number,
): number | undefined {
  return starred ? undefined : parkedAt + expireAfterDays * DAY_MS;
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

function parseParkedTabs(stored: unknown): ParkedTab[] {
  if (!Array.isArray(stored)) return [];
  const byUrl = new Map<string, ParkedTab>();
  for (const value of stored as unknown[]) {
    const tab = parseParkedTab(value);
    if (tab && !byUrl.has(tab.url)) byUrl.set(tab.url, tab);
  }
  return [...byUrl.values()];
}

// A damaged optional field is dropped on its own, so it can't cost the user the whole tab.
function parseParkedTab(value: unknown): ParkedTab | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { url, title, parkedAt, topic, starred, closingTabIds }: Record<string, unknown> = {
    ...value,
  };
  if (typeof url !== 'string' || !URL.canParse(url)) return undefined;
  if (typeof title !== 'string' || typeof parkedAt !== 'number') return undefined;
  return {
    url,
    title,
    parkedAt,
    ...(typeof topic === 'string' && topic !== '' && { topic }),
    ...(starred === true && { starred }),
    ...(isNumberArray(closingTabIds) && { closingTabIds }),
  };
}

function isNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((each) => typeof each === 'number');
}
