import type { ParkedTab } from './park-list';

/** The parked tabs of one topic, split by the day they were parked. */
export type ParkedTopic = {
  /** Undefined for tabs without a topic. */
  topic: string | undefined;
  days: { startsAt: number; tabs: ParkedTab[] }[];
};

/**
 * Groups the tabs that match a search by topic, then by day. Newest first, with tabs that have no
 * topic last. Every word has to appear in the title, address or topic.
 */
export function groupParkedTabs(tabs: readonly ParkedTab[], search: string): ParkedTopic[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const found = tabs
    .filter(({ title, url, topic = '' }) => {
      const text = `${title} ${url} ${topic}`.toLowerCase();
      return words.every((word) => text.includes(word));
    })
    .toSorted((a, b) => b.parkedAt - a.parkedAt);

  return [...groupBy(found, ({ topic }) => topic)]
    .map(([topic, topicTabs]) => ({
      topic,
      days: [...groupBy(topicTabs, ({ parkedAt }) => startOfDay(parkedAt))].map(
        ([startsAt, dayTabs]) => ({ startsAt, tabs: dayTabs }),
      ),
    }))
    .toSorted((a, b) => Number(a.topic === undefined) - Number(b.topic === undefined));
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
