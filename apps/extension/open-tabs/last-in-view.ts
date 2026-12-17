import { tabsInView, type OpenTab } from './open-tab';
import type { SharedValue } from '../saved-values/saved-value';

/** The tabs in view when last noted, and when each other tab was left. */
type Views = { inView: number[]; leftAt: [tabId: number, time: number][] };

/**
 * Knows when the user last looked at each tab. Chrome's `lastAccessed` is when a tab came into view,
 * so one that was read for hours and has just been left looks old.
 */
export type LastInView = {
  /** Call whenever another tab may have come into view. */
  note(tabs: readonly OpenTab[], now: number): Promise<void>;
  /** Moves `lastAccessed` on to when the tab was left, where that is later. */
  apply(tabs: OpenTab[], now: number): Promise<OpenTab[]>;
  /** Call when Chrome gives an open tab a new id, as it can when the tab goes to sleep. */
  replaceTabId(oldId: number, newId: number): Promise<void>;
};

/** Creates it on top of a store that is cleared when the browser closes, as tab ids are too. */
export function createLastInView(store: SharedValue): LastInView {
  const load = async () => parseViews(await store.get());

  return {
    note: (tabs, now) =>
      store.inTurn(async () => {
        const inView = tabsInView(tabs);
        const leftAt = whenLeft(await load(), inView, now);
        const views: Views = {
          inView: [...inView],
          leftAt: [...leftAt].filter(([id]) => tabs.some((tab) => tab.id === id)),
        };
        await store.set(views);
      }),

    async apply(tabs, now) {
      const leftAt = whenLeft(await load(), tabsInView(tabs), now);
      return tabs.map((tab) => {
        const left = leftAt.get(tab.id);
        // No known last use stays unknown, because such a tab is already left alone.
        if (left === undefined || tab.lastAccessed === undefined) return tab;
        return left > tab.lastAccessed ? { ...tab, lastAccessed: left } : tab;
      });
    },

    replaceTabId(oldId, newId) {
      const follow = (id: number) => (id === oldId ? newId : id);
      return store.inTurn(async () => {
        const { inView, leftAt } = await load();
        const views: Views = {
          inView: inView.map(follow),
          leftAt: leftAt.map(([id, time]) => [follow(id), time]),
        };
        await store.set(views);
      });
    },
  };
}

/** When each tab was left. One that was in view when last noted, and isn't now, has just been left. */
function whenLeft(
  { inView, leftAt }: Views,
  inViewNow: ReadonlySet<number>,
  now: number,
): Map<number, number> {
  const justLeft = inView.filter((id) => !inViewNow.has(id));
  return new Map([...leftAt, ...justLeft.map((id): [number, number] => [id, now])]);
}

function parseViews(stored: unknown): Views {
  const { inView, leftAt }: Record<string, unknown> =
    typeof stored === 'object' && stored !== null ? { ...stored } : {};
  return {
    inView: Array.isArray(inView)
      ? (inView as unknown[]).filter((id) => typeof id === 'number')
      : [],
    leftAt: Array.isArray(leftAt) ? (leftAt as unknown[]).filter(isLeftAt) : [],
  };
}

function isLeftAt(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) && value.length === 2 && value.every((each) => typeof each === 'number')
  );
}
