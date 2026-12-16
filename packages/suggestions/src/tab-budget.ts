import type { TabSnapshot } from './tab-snapshot';

/** The most tabs and topics to keep open. A limit that is left out is not checked. */
export type TabBudget = {
  maxTabs?: number;
  maxTopics?: number;
};

/** The budget used when none is given. */
export const DEFAULT_BUDGET = { maxTabs: 30, maxTopics: 8 } satisfies TabBudget;

/** How many there are, the most allowed, and how many that is over. `over` is 0 within budget. */
export type BudgetUse = {
  count: number;
  max: number | undefined;
  over: number;
};

/** Compares a count with its limit. */
export function measureBudget(count: number, max: number | undefined): BudgetUse {
  return { count, max, over: max === undefined ? 0 : Math.max(0, count - max) };
}

/** Groups the tabs that have a topic by that topic. */
export function groupByTopic(tabs: TabSnapshot[]): Map<string, TabSnapshot[]> {
  const byTopic = new Map<string, TabSnapshot[]>();
  for (const tab of tabs) {
    if (tab.topic) byTopic.set(tab.topic, [...(byTopic.get(tab.topic) ?? []), tab]);
  }
  return byTopic;
}

/**
 * Picks the tabs to park to get back within budget, the longest unseen first. Picks fewer if
 * there aren't enough tabs that `canPick` allows.
 */
export function pickTabsToPark(
  tabs: TabSnapshot[],
  tabsOver: number,
  topicsOver: number,
  canPick: (tab: TabSnapshot) => boolean,
): number[] {
  // Parking part of a topic doesn't lower the topic count, so only whole topics are picked.
  const fromTopics = [...groupByTopic(tabs).values()]
    .filter((topicTabs) => topicTabs.every(canPick))
    .map((topicTabs) => topicTabs.toSorted(byLongestUnseen))
    .toSorted((a, b) => byLongestUnseen(a.at(-1)!, b.at(-1)!))
    .slice(0, topicsOver)
    .flat();

  const rest = tabs
    .filter((tab) => canPick(tab) && !fromTopics.includes(tab))
    .toSorted(byLongestUnseen)
    .slice(0, Math.max(0, tabsOver - fromTopics.length));

  return [...fromTopics, ...rest].toSorted(byLongestUnseen).map((tab) => tab.id);
}

/** Tabs with no known time go last, because they may be in use. Ties go to the lowest id. */
function byLongestUnseen(a: TabSnapshot, b: TabSnapshot): number {
  const aTime = a.lastAccessed ?? Number.MAX_VALUE;
  const bTime = b.lastAccessed ?? Number.MAX_VALUE;
  return aTime - bTime || a.id - b.id;
}
