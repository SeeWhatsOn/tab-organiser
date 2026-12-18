import type { ParkedFocus, ParkedTab } from './park-list';

/** Parked tabs that belong together, split by the day they were parked. */
export type ParkedTask = {
  /** Unique among the groups. */
  key: string;
  /** Set if these tabs were set aside for a focus. */
  focus?: ParkedFocus;
  /** Set if these tabs are snoozed. */
  isSnoozed?: true;
  /** Undefined for tabs without a task. */
  task: string | undefined;
  days: { startsAt: number; tabs: ParkedTab[] }[];
};

/**
 * Groups the tabs that match a search by task, then by day. Newest first, with tabs that have no
 * task last. Each focus is a group of its own, and so are snoozed tabs. Every word has to appear
 * in the title, address, task or name of the focus.
 */
export function groupParkedTabs(tabs: readonly ParkedTab[], search: string): ParkedTask[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const found = tabs
    .filter(({ title, url, task = '', focus }) => {
      const text = `${title} ${url} ${task} ${focus?.name ?? ''}`.toLowerCase();
      return words.every((word) => text.includes(word));
    })
    .toSorted((a, b) => b.parkedAt - a.parkedAt);

  return [...groupBy(found, groupKeyOf)]
    .map(([key, taskTabs]) => ({
      key,
      ...nameOf(taskTabs),
      days: [...groupBy(taskTabs, ({ parkedAt }) => startOfDay(parkedAt))].map(
        ([startsAt, dayTabs]) => ({ startsAt, tabs: dayTabs }),
      ),
    }))
    .toSorted((a, b) => Number(a.key === NO_TASK) - Number(b.key === NO_TASK));
}

const NO_TASK = 'none';

function groupKeyOf({ focus, snoozedUntil, task }: ParkedTab): string {
  if (focus) return `focus ${focus.startedAt}`;
  if (snoozedUntil !== undefined) return 'snoozed';
  return task === undefined ? NO_TASK : `task ${task}`;
}

function nameOf([first]: ParkedTab[]): Pick<ParkedTask, 'focus' | 'isSnoozed' | 'task'> {
  if (first?.focus) return { task: undefined, focus: first.focus };
  if (first?.snoozedUntil !== undefined) return { task: undefined, isSnoozed: true };
  return { task: first?.task };
}

/** Midnight at the start of the day, in the user's time zone. */
export function startOfDay(time: number): number {
  return new Date(time).setHours(0, 0, 0, 0);
}

function groupBy<K>(tabs: ParkedTab[], keyOf: (tab: ParkedTab) => K): Map<K, ParkedTab[]> {
  const groups = new Map<K, ParkedTab[]>();
  for (const tab of tabs) {
    const key = keyOf(tab);
    groups.set(key, [...(groups.get(key) ?? []), tab]);
  }
  return groups;
}
