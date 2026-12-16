import type { ParkedFocus, ParkedTab } from './park-list';

/** Parked tabs that belong together, split by the day they were parked. */
export type ParkedTopic = {
  /** Unique among the groups. */
  key: string;
  /** Set if these tabs were set aside for a focus. */
  focus?: ParkedFocus;
  /** Set if these tabs are snoozed. */
  isSnoozed?: true;
  /** Undefined for tabs without a topic. */
  topic: string | undefined;
  days: { startsAt: number; tabs: ParkedTab[] }[];
};

/**
 * Groups the tabs that match a search by topic, then by day. Newest first, with tabs that have no
 * topic last. Each focus is a group of its own, and so are snoozed tabs. Every word has to appear
 * in the title, address, topic or name of the focus.
 */
export function groupParkedTabs(tabs: readonly ParkedTab[], search: string): ParkedTopic[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const found = tabs
    .filter(({ title, url, topic = '', focus }) => {
      const text = `${title} ${url} ${topic} ${focus?.name ?? ''}`.toLowerCase();
      return words.every((word) => text.includes(word));
    })
    .toSorted((a, b) => b.parkedAt - a.parkedAt);

  return [...groupBy(found, groupKeyOf)]
    .map(([key, topicTabs]) => ({
      key,
      ...nameOf(topicTabs),
      days: [...groupBy(topicTabs, ({ parkedAt }) => startOfDay(parkedAt))].map(
        ([startsAt, dayTabs]) => ({ startsAt, tabs: dayTabs }),
      ),
    }))
    .toSorted((a, b) => Number(a.key === NO_TOPIC) - Number(b.key === NO_TOPIC));
}

const NO_TOPIC = 'none';

function groupKeyOf({ focus, snoozedUntil, topic }: ParkedTab): string {
  if (focus) return `focus ${focus.startedAt}`;
  if (snoozedUntil !== undefined) return 'snoozed';
  return topic === undefined ? NO_TOPIC : `topic ${topic}`;
}

function nameOf([first]: ParkedTab[]): Pick<ParkedTopic, 'focus' | 'isSnoozed' | 'topic'> {
  if (first?.focus) return { topic: undefined, focus: first.focus };
  if (first?.snoozedUntil !== undefined) return { topic: undefined, isSnoozed: true };
  return { topic: first?.topic };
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
