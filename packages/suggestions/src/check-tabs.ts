import { findDuplicates, type DuplicateSet } from './duplicate-tabs';
import { createSiteMatcher } from './protected-sites';
import {
  DEFAULT_BUDGET,
  groupByTopic,
  measureBudget,
  pickTabsOverBudget,
  type BudgetUse,
  type TabBudget,
} from './tab-budget';
import type { TabSnapshot } from './tab-snapshot';

const DEFAULT_STALE_AFTER_MS = 7 * 24 * 60 * 60_000;

/** What `checkTabs` needs. */
export type CheckTabsInput = {
  tabs: TabSnapshot[];
  now: number;
  /** How long a tab can go unused before it counts as stale. Seven days if left out. */
  staleAfterMs?: number;
  /** Limits left out come from `DEFAULT_BUDGET`. */
  budget?: TabBudget;
  /** Sites whose tabs are protected, such as `example.com`. Subdomains are included. */
  protectedSites?: string[];
  /**
   * Tabs to leave alone this time, such as the one the user is on. They count towards the budget
   * and aren't reported as protected, but are never listed as tabs to act on.
   */
  skipTabIds?: number[];
};

/**
 * What the rules found. `staleIds`, `parkFirstIds` and each duplicate set's `extraIds` never hold
 * a protected or skipped tab, so they are the only lists to park, sleep or close from.
 */
export type TabCheck = {
  /** All open tabs, including protected ones, against the budget. */
  tabs: BudgetUse;
  /** Distinct topics against the budget. Tabs without a topic are not counted. */
  topics: BudgetUse;
  protectedIds: number[];
  staleIds: number[];
  duplicates: DuplicateSet[];
  /** Just enough tabs to get back within budget, the longest unseen first. */
  parkFirstIds: number[];
};

/** Checks the open tabs against the rules. Needs no AI, and does nothing to the tabs. */
export function checkTabs({
  tabs,
  now,
  staleAfterMs = DEFAULT_STALE_AFTER_MS,
  budget: { maxTabs = DEFAULT_BUDGET.maxTabs, maxTopics = DEFAULT_BUDGET.maxTopics } = {},
  protectedSites = [],
  skipTabIds = [],
}: CheckTabsInput): TabCheck {
  const isOnProtectedSite = createSiteMatcher(protectedSites);
  const protectedIds = new Set(
    tabs
      .filter((tab) => tab.pinned || tab.audible || isOnProtectedSite(tab.url))
      .map((tab) => tab.id),
  );
  const leaveAlone = new Set([...protectedIds, ...skipTabIds]);
  const canPick = (tab: TabSnapshot) => !leaveAlone.has(tab.id);
  const isStale = (tab: TabSnapshot) =>
    tab.lastAccessed !== undefined && now - tab.lastAccessed >= staleAfterMs;

  const tabUse = measureBudget(tabs.length, maxTabs);
  const topicUse = measureBudget(groupByTopic(tabs).size, maxTopics);

  return {
    tabs: tabUse,
    topics: topicUse,
    protectedIds: [...protectedIds],
    staleIds: tabs.filter((tab) => canPick(tab) && isStale(tab)).map((tab) => tab.id),
    duplicates: findDuplicates(tabs, protectedIds, canPick),
    parkFirstIds: pickTabsOverBudget(tabs, tabUse.over, topicUse.over, canPick),
  };
}
