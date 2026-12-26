import type { SharedValue } from '../../saved-values/saved-value';
import type { GroupedBefore } from './pick-groups';

/**
 * The tabs Autopilot has grouped since Chrome started. One of them that is in no group now was
 * taken out by the user, so it must not be grouped again.
 */
export type GroupedTabs = {
  list(): Promise<GroupedBefore[]>;
  add(tabs: readonly GroupedBefore[]): Promise<void>;
  /** Call when Chrome gives an open tab a new id, as it can when the tab goes to sleep. */
  replaceTabId(oldId: number, newId: number): Promise<void>;
};

/** Creates it on top of a store that is cleared when the browser closes, as tab ids are too. */
export function createGroupedTabs(store: SharedValue): GroupedTabs {
  const list = async () => parseGrouped(await store.get());
  return {
    list,
    add: (tabs) =>
      store.inTurn(async () => {
        await store.set([...new Map([...(await list()), ...tabs])]);
      }),
    replaceTabId: (oldId, newId) =>
      store.inTurn(async () => {
        const tabs = await list();
        if (!tabs.some(([id]) => id === oldId)) return;
        await store.set(tabs.map(([id, task]) => [id === oldId ? newId : id, task]));
      }),
  };
}

function parseGrouped(stored: unknown): GroupedBefore[] {
  if (!Array.isArray(stored)) return [];
  return (stored as unknown[]).flatMap((value): GroupedBefore[] => {
    if (!Array.isArray(value)) return [];
    const [id, task]: unknown[] = value;
    return typeof id === 'number' && typeof task === 'string' ? [[id, task]] : [];
  });
}
