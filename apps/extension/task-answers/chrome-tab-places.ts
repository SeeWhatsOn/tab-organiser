import { chromeSharedValue } from '../saved-values/chrome-saved-value';
import { taskAnswers } from './chrome-task-answers';
import { findMovedTabs, type GroupedTab, type TabPlaces } from './moved-tabs';

/** Which group each tab was last seen in. Cleared when Chrome closes, as tab ids are too. */
const places = chromeSharedValue('session', 'tabPlaces');

/** Saves a correction for each tab the user has moved to another named group since the last call. */
export async function saveMovedTabs(): Promise<void> {
  await places.inTurn(async () => {
    const { moved, after } = findMovedTabs(await readPlaces(), await readGroupedTabs());
    if (moved.length > 0) {
      await taskAnswers.add(
        moved.map(({ tab: { url, title }, from, to }) => ({ url, title, task: to, notTask: from })),
      );
    }
    await places.set(after);
  });
}

/**
 * Call before this extension puts tabs in a group, so the move never counts as the user's answer.
 * Before and not after, because Chrome can stop the service worker in between.
 */
export async function notePlannedMove(tabIds: readonly number[], group: string): Promise<void> {
  await places.inTurn(async () => {
    const before = await readPlaces();
    const planned = tabIds.map((id) => [id, { url: '', ...before[id], task: group }]);
    await places.set({ ...before, ...Object.fromEntries(planned) });
  });
}

/** Call when Chrome gives an open tab a new id, as it can when the tab goes to sleep. */
export async function followTabPlace(oldId: number, newId: number): Promise<void> {
  await places.inTurn(async () => {
    const { [oldId]: place, ...others } = await readPlaces();
    if (place) await places.set({ ...others, [newId]: place });
  });
}

// Only this file writes it, and it is gone once Chrome closes, so its shape isn't checked.
async function readPlaces(): Promise<TabPlaces> {
  return ((await places.get()) ?? {}) as TabPlaces;
}

async function readGroupedTabs(): Promise<GroupedTab[]> {
  const [tabs, groups] = await Promise.all([browser.tabs.query({}), browser.tabGroups.query({})]);
  const names = new Map(groups.map(({ id, title }) => [id, title?.trim()]));
  return tabs.flatMap(({ id, url = '', title = '', groupId, incognito }) => {
    if (id === undefined || incognito) return [];
    const isGrouped = groupId !== browser.tabGroups.TAB_GROUP_ID_NONE;
    const groupTitle = names.get(groupId);
    return [{ id, url, title, ...(isGrouped && { groupId }), ...(groupTitle && { groupTitle }) }];
  });
}
