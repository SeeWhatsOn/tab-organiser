/** What is needed to reopen a closed tab where it was. */
export type ClosedTab = {
  /** The id it had while open. Chrome doesn't reuse ids until it restarts. */
  id: number;
  url: string;
  windowId: number;
  index: number;
  incognito: boolean;
};

/** Where the last close is kept. Reads are `unknown` because stored data can be damaged. */
export type LastCloseStore = {
  get(): Promise<unknown>;
  set(tabs: ClosedTab[]): Promise<void>;
};

/** What happened to one tab. A `waiting` tab is asking the user if they want to leave the page. */
export type CloseOutcome = 'closed' | 'protected' | 'waiting' | 'failed';

/** How many tabs ended each way. */
export type CloseCounts = Record<CloseOutcome, number>;

/** How many tabs an undo brought back. */
export type UndoCounts = { reopened: number; failed: number };

/** The last closed tab or batch. Each new close replaces the one before. */
export type LastClose = {
  /** The tabs undo would reopen. `openIds` are the tabs open right now. */
  list(openIds: ReadonlySet<number>): Promise<ClosedTab[]>;
  close(
    tabs: ClosedTab[],
    closeTab: (tab: ClosedTab) => Promise<CloseOutcome>,
  ): Promise<CloseCounts>;
  undo(
    openIds: ReadonlySet<number>,
    openTab: (tab: ClosedTab) => Promise<void>,
  ): Promise<UndoCounts>;
};

/** Creates the undo record on top of a store. */
export function createLastClose(store: LastCloseStore): LastClose {
  // Actions run one at a time, so two quick clicks can't overwrite each other.
  let lastAction: Promise<unknown> = Promise.resolve();

  function inTurn<T>(action: () => Promise<T>): Promise<T> {
    const result = lastAction.then(action);
    // A failed action must not block the next one. The caller still sees the error.
    lastAction = result.catch(() => undefined);
    return result;
  }

  async function list(openIds: ReadonlySet<number>): Promise<ClosedTab[]> {
    return parseTabs(await store.get()).filter((tab) => !openIds.has(tab.id));
  }

  return {
    list,

    close: (tabs, closeTab) =>
      inTurn(async () => {
        const previous = parseTabs(await store.get());
        // Saved first, because closing a tab can also close the popup running this code.
        await store.set(tabs);
        const outcomes = await Promise.all(
          tabs.map((tab) => closeTab(tab).catch((): CloseOutcome => 'failed')),
        );
        // A waiting tab stays in the record, as it may still close. `list` skips it while it's open.
        const kept = tabs.filter(
          (_, index) => outcomes[index] === 'closed' || outcomes[index] === 'waiting',
        );
        if (kept.length < tabs.length) await store.set(kept.length > 0 ? kept : previous);

        const counts: CloseCounts = { closed: 0, protected: 0, waiting: 0, failed: 0 };
        for (const outcome of outcomes) counts[outcome] += 1;
        return counts;
      }),

    undo: (openIds, openTab) =>
      inTurn(async () => {
        // Left to right, so each tab's old position is right by the time it is reopened.
        const tabs = (await list(openIds)).toSorted(
          (a, b) => a.windowId - b.windowId || a.index - b.index,
        );
        let remaining = tabs;
        for (const tab of tabs) {
          try {
            await openTab(tab);
          } catch {
            continue;
          }
          remaining = remaining.filter((other) => other !== tab);
          // Saved after every tab, so an interrupted undo can't open the same tab twice.
          await store.set(remaining);
        }
        return { reopened: tabs.length - remaining.length, failed: remaining.length };
      }),
  };
}

function parseTabs(stored: unknown): ClosedTab[] {
  if (!Array.isArray(stored)) return [];
  return (stored as unknown[]).flatMap((value) => parseTab(value) ?? []);
}

function parseTab(value: unknown): ClosedTab | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  if (!('id' in value && 'url' in value && 'windowId' in value)) return undefined;
  if (!('index' in value && 'incognito' in value)) return undefined;
  const { id, url, windowId, index, incognito } = value;
  if (typeof id !== 'number' || typeof windowId !== 'number') return undefined;
  if (typeof url !== 'string' || !URL.canParse(url)) return undefined;
  if (typeof index !== 'number' || typeof incognito !== 'boolean') return undefined;
  return { id, url, windowId, index, incognito };
}
