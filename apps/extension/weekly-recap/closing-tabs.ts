import type { SharedValue } from '../saved-values/saved-value';

/** The tabs that are open now, and those of them that parking is still waiting to close. */
export type TabsNow = { open: readonly number[]; stillClosing: readonly number[] };

/**
 * The ids of tabs being parked, noted before they close. Parking the tab in view closes the popup
 * and stops its code, so something else has to be able to finish the count.
 */
export type ClosingTabs = {
  add(tabIds: readonly number[]): Promise<void>;
  /** Counts the tabs that have closed, and forgets those that are staying open. */
  settle(readTabs: () => Promise<TabsNow>): Promise<void>;
  /** Call when Chrome gives an open tab a new id, as it can when the tab goes to sleep. */
  replaceTabId(oldId: number, newId: number): Promise<void>;
};

/** Creates the note of closing tabs on top of a store. `count` is told how many have closed. */
export function createClosingTabs(
  store: SharedValue,
  count: (closed: number) => Promise<void>,
): ClosingTabs {
  const load = async () => parseIds(await store.get());

  return {
    add: (tabIds) =>
      store.inTurn(async () => store.set([...new Set([...(await load()), ...tabIds])])),

    settle: (readTabs) =>
      store.inTurn(async () => {
        const ids = await load();
        if (ids.length === 0) return;
        const { open, stillClosing } = await readTabs();
        const closed = ids.filter((id) => !open.includes(id));
        // Saved before counting, so a tab can't be counted twice if this is cut off.
        await store.set(ids.filter((id) => open.includes(id) && stillClosing.includes(id)));
        if (closed.length > 0) await count(closed.length);
      }),

    replaceTabId: (oldId, newId) =>
      store.inTurn(async () => {
        const ids = await load();
        if (!ids.includes(oldId)) return;
        await store.set(ids.map((id) => (id === oldId ? newId : id)));
      }),
  };
}

function parseIds(stored: unknown): number[] {
  if (!Array.isArray(stored)) return [];
  return (stored as unknown[]).filter((id) => typeof id === 'number');
}
