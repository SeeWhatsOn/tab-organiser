import { checkTabs } from '@tab-organiser/suggestions';
import { isWebPage, tabsInView, type OpenTab } from '../../open-tabs/open-tab';
import type { AutopilotRules } from '../pick-tabs-to-park';

/** A tab Autopilot has grouped before, and the task it was grouped by. */
export type GroupedBefore = readonly [tabId: number, task: string];

/**
 * Picks every tab of the groups that nobody has used for the chosen time. One tab that is used,
 * protected, in view or can't be saved keeps its whole group open.
 */
export function pickTabsToSave(tabs: OpenTab[], rules: AutopilotRules, now: number): OpenTab[] {
  const { saveAfterMs } = rules;
  if (saveAfterMs === undefined) return [];
  const loading = tabs.filter(({ isLoading }) => isLoading).map(({ id }) => id);
  const unused = new Set(
    checkTabs({
      tabs,
      now,
      staleAfterMs: saveAfterMs,
      protectedSites: rules.protectedSites,
      skipTabIds: [...findTabsToLeaveAlone(tabs, rules), ...loading],
    }).staleIds,
  );
  return splitByGroup(tabs)
    .filter((groupTabs) => groupTabs.every(({ id }) => unused.has(id)))
    .flat();
}

/** The tabs of each tab group. Tabs in no group are left out. */
export function splitByGroup(tabs: readonly OpenTab[]): OpenTab[][] {
  return splitBy(tabs, ({ groupId }) => groupId?.toString());
}

/** The tabs of each task in each window. Tabs without a task are left out. */
export function splitByTask(tabs: readonly OpenTab[]): OpenTab[][] {
  return splitBy(tabs, ({ task, windowId }) => task && groupKey(task, windowId));
}

/**
 * Picks the tabs to group by task: two or more in one window, or one that fits a group already open
 * there. A tab grouped by the same task before was taken out by the user, so it is left alone.
 */
export function pickTabsToGroup(
  tabs: OpenTab[],
  rules: Pick<AutopilotRules, 'groupsTabs' | 'protectedSites'>,
  groupedBefore: readonly GroupedBefore[],
): OpenTab[] {
  if (!rules.groupsTabs) return [];
  const mustStay = findTabsToLeaveAlone(tabs, rules);
  const openGroups = new Set(
    tabs.flatMap(({ groupTitle, windowId }) => (groupTitle ? groupKey(groupTitle, windowId) : [])),
  );
  const canGroup = ({ id, task, isGrouped }: OpenTab) =>
    !isGrouped &&
    !mustStay.has(id) &&
    !groupedBefore.some(([tabId, before]) => tabId === id && before === task);
  return splitByTask(tabs.filter(canGroup))
    .filter(
      ([first, ...rest]) =>
        rest.length > 0 || openGroups.has(groupKey(first?.task ?? '', first?.windowId)),
    )
    .flat();
}

/** The ids of the groups whose tabs are all asleep. */
export function groupsToCollapse(
  tabs: readonly { groupId?: number; discarded?: boolean }[],
): number[] {
  const groupIds = new Set(tabs.flatMap(({ groupId }) => groupId ?? []));
  const awake = new Set(tabs.filter(({ discarded }) => !discarded).map(({ groupId }) => groupId));
  return [...groupIds].filter((id) => !awake.has(id));
}

function findTabsToLeaveAlone(
  tabs: OpenTab[],
  { protectedSites }: Pick<AutopilotRules, 'protectedSites'>,
): Set<number> {
  const { protectedIds } = checkTabs({ tabs, now: 0, protectedSites });
  const cannotSave = tabs.filter(({ incognito, url }) => incognito || !isWebPage(url));
  return new Set([...protectedIds, ...tabsInView(tabs), ...cannotSave.map(({ id }) => id)]);
}

/** Chrome groups stay in one window, and names that differ only in case are one task. */
function groupKey(name: string, windowId: number | undefined): string {
  return `${windowId} ${name.trim().toLowerCase()}`;
}

function splitBy(
  tabs: readonly OpenTab[],
  keyOf: (tab: OpenTab) => string | undefined,
): OpenTab[][] {
  const parts = new Map<string, OpenTab[]>();
  for (const tab of tabs) {
    const key = keyOf(tab);
    if (key) parts.set(key, [...(parts.get(key) ?? []), tab]);
  }
  return [...parts.values()];
}
