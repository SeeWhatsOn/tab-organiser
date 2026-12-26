import type { OpenTab } from '../../open-tabs/open-tab';
import { chromeSavedValue, chromeSharedValue } from '../../saved-values/chrome-saved-value';
import { createTabGroups } from '../../tab-groups/create-tab-groups';
import { readTabsWithTasks } from '../../tab-groups/sort-open-tabs';
import { errorMessage } from '../../messages/error-message';
import { createGroupedTabs } from './grouped-before';
import { groupsToCollapse, pickTabsToGroup } from './pick-groups';
import type { AutopilotRules } from '../pick-tabs-to-park';
import type { ActionResult } from '../run-autopilot';

/** The tabs Autopilot has grouped, kept until Chrome closes. */
export const groupedTabs = createGroupedTabs(chromeSharedValue('session', 'autopilotGrouped'));

/** The groups that were all asleep last time, so one the user opens to look at isn't closed again. */
const sleepingGroups = chromeSavedValue('session', 'sleepingGroups');

/** Picks the tabs to group by the tasks that are already known. Never asks a model. */
export async function pickOpenTabsToGroup(
  tabs: OpenTab[],
  rules: AutopilotRules,
): Promise<OpenTab[]> {
  return pickTabsToGroup(tabs, rules, await groupedTabs.list());
}

/** Groups tabs of one task in one window, checking each again first. */
export async function groupOpenTabs(
  tabIds: readonly number[],
  rules: AutopilotRules,
): Promise<ActionResult> {
  const fresh = await pickOpenTabsToGroup(await readTabsWithTasks(), rules);
  const wanted = fresh.filter(({ id }) => tabIds.includes(id));
  const [first] = wanted;
  // A tab that moved to a page of another task since it was picked waits for the next run.
  const tabs = wanted.filter(
    ({ task, windowId }) => task === first?.task && windowId === first?.windowId,
  );
  const name = first?.task;
  if (!name) return { done: [] };
  try {
    const { grouped } = await createTabGroups(
      { name, tabIds: tabs.map(({ id }) => id), reason: '' },
      tabs,
    );
    if (grouped === 0) return { done: [] };
    await groupedTabs.add(tabs.map(({ id }) => [id, name]));
    return { done: tabs.map(({ url, title }) => ({ url, title, group: name })) };
  } catch (e: unknown) {
    // Chrome refuses while the user drags a tab, for example. The other groups can still be made.
    return { done: [], problem: `Could not group ${name}: ${errorMessage(e)}` };
  }
}

/** Collapses each group whose tabs have all gone to sleep since the last call. */
export async function collapseSleepingGroups(): Promise<void> {
  // Straight from Chrome, because a group that holds one of our own pages isn't all asleep.
  const tabs = (await browser.tabs.query({})).filter(({ incognito }) => !incognito);
  const asleep = groupsToCollapse(
    tabs.map(({ groupId, discarded }) => ({
      groupId: groupId === browser.tabGroups.TAB_GROUP_ID_NONE ? undefined : groupId,
      discarded,
    })),
  );
  const saved = await sleepingGroups.get();
  const before: unknown[] = Array.isArray(saved) ? saved : [];
  for (const id of asleep.filter((each) => !before.includes(each))) {
    await browser.tabGroups.update(id, { collapsed: true });
  }
  await sleepingGroups.set(asleep);
}
