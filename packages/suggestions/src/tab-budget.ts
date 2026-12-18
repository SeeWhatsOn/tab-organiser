import type { TabSnapshot } from './tab-snapshot';

/** The most tabs and tasks to keep open. A limit left out uses the default. `Infinity` means no limit. */
export type TabBudget = {
  maxTabs?: number;
  maxTasks?: number;
};

/** The limits used when none are given. */
export const DEFAULT_BUDGET = { maxTabs: 30, maxTasks: 8 } satisfies TabBudget;

/** How many there are, the most allowed, and how many that is over. `over` is 0 within budget. */
export type BudgetUse = {
  count: number;
  max: number;
  over: number;
};

/** Compares a count with its limit. */
export function measureBudget(count: number, max: number): BudgetUse {
  return { count, max, over: Math.max(0, count - max) };
}

/** Groups the tabs that have a task by that task. */
export function groupByTask(tabs: TabSnapshot[]): Map<string, TabSnapshot[]> {
  const byTask = new Map<string, TabSnapshot[]>();
  for (const tab of tabs) {
    if (tab.task) byTask.set(tab.task, [...(byTask.get(tab.task) ?? []), tab]);
  }
  return byTask;
}

/**
 * Picks the tabs to park to get back within budget, the longest unseen first. Picks fewer if
 * there aren't enough tabs that `canPick` allows.
 */
export function pickTabsOverBudget(
  tabs: TabSnapshot[],
  tabsOver: number,
  tasksOver: number,
  canPick: (tab: TabSnapshot) => boolean,
): number[] {
  // Parking part of a task doesn't lower the task count, so only whole tasks are picked.
  const fromTasks = [...groupByTask(tabs).values()]
    .filter((taskTabs) => taskTabs.every(canPick))
    .map((taskTabs) => taskTabs.toSorted(byLongestUnseen))
    .toSorted((a, b) => byLongestUnseen(a.at(-1)!, b.at(-1)!))
    .slice(0, tasksOver)
    .flat();

  const rest = tabs
    .filter((tab) => canPick(tab) && !fromTasks.includes(tab))
    .toSorted(byLongestUnseen)
    .slice(0, Math.max(0, tabsOver - fromTasks.length));

  return [...fromTasks, ...rest].toSorted(byLongestUnseen).map((tab) => tab.id);
}

/** Tabs with no known time go last, because they may be in use. Ties go to the lowest id. */
function byLongestUnseen(a: TabSnapshot, b: TabSnapshot): number {
  const aTime = a.lastAccessed ?? Number.MAX_VALUE;
  const bTime = b.lastAccessed ?? Number.MAX_VALUE;
  return aTime - bTime || a.id - b.id;
}
