import { pageKey } from '@tab-organiser/suggestions';
import { chromeSharedValue } from '../saved-values/chrome-saved-value';
import { taskAnswers } from './chrome-task-answers';
import { findMovedTabs, type GroupedTab, type TabPlace, type TabPlaces } from './moved-tabs';

/** Which group each tab was last seen in. Cleared when Chrome closes, as tab ids are too. */
const places = chromeSharedValue('session', 'tabPlaces');

/** Saves a correction for each tab the user has moved to another named group since the last call. */
export async function saveMovedTabs(): Promise<void> {
  await places.inTurn(async () => {
    const { moved, after } = findMovedTabs(await readPlaces(), await readGroupedTabs());
    if (moved.length > 0) {
      const answered = new Set((await taskAnswers.list()).map(({ url }) => pageKey(url)));
      await taskAnswers.add(
        moved
          // The user can delete an answer, and a new name for the group must not bring it back.
          .filter(({ tab, isNewName }) => !isNewName || answered.has(pageKey(tab.url)))
          .map(({ tab: { url, title }, from, to }) => ({ url, title, task: to, notTask: from })),
      );
    }
    await places.set(after);
  });
}

/**
 * Puts tabs in a group through `move`, so that it never counts as the user's answer. Noted before
 * and not after, because Chrome can stop the service worker in between.
 */
export async function makePlannedMove<T>(
  tabIds: readonly number[],
  group: string,
  move: () => Promise<T>,
): Promise<T> {
  const before = await changePlaces(tabIds, (place) => ({ url: '', ...place, task: group }));
  try {
    return await move();
  } catch (e: unknown) {
    // Still where they were, for example because the user is dragging one of them.
    await changePlaces(tabIds, (_place, id) => before[id]);
    throw e;
  }
}

/** Changes where these tabs were, and returns all places from before that. */
async function changePlaces(
  tabIds: readonly number[],
  edit: (place: TabPlace | undefined, id: number) => TabPlace | undefined,
): Promise<TabPlaces> {
  return await places.inTurn(async () => {
    const before = await readPlaces();
    const after = { ...before };
    for (const id of tabIds) {
      const place = edit(before[id], id);
      if (place) after[id] = place;
      else delete after[id];
    }
    await places.set(after);
    return before;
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
